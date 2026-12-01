import { describe, expect, it } from "vitest";
import type { DashboardEvaluationResponse } from "@/client/types";
import { handleGetEvaluations, handlePostEvaluations } from "@/server/http/handlers/evaluations";
import { createCommunity } from "@/server/services/community-service";
import { createTestDb } from "../helpers/db";
import { apiRequest, jsonRequest, responseJson } from "./helpers";

describe("GET/POST /api/evaluations", () => {
  it("GET 返回 EvaluateAllResult + districts + mapPoints", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetEvaluations(
        apiRequest("/api/evaluations"),
        db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<DashboardEvaluationResponse>(response);
      expect(body.plates).toHaveLength(18);
      expect(body.districts).toHaveLength(6);
      expect(body.mapPoints.length).toBeGreaterThan(0);
      expect(
        body.mapPoints.some((point) => point.kind === "plate"),
      ).toBe(true);
      expect(
        body.mapPoints.some((point) => point.kind === "community"),
      ).toBe(true);
    } finally {
      close();
    }
  });

  it("POST preset 与显式 weights 生效，weights 优先", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const presetResponse = await handlePostEvaluations(
        jsonRequest("/api/evaluations", "POST", { preset: "school" }),
        db,
      );
      expect(presetResponse.status).toBe(200);
      const presetBody = await responseJson<DashboardEvaluationResponse>(
        presetResponse,
      );
      expect(presetBody.weightsUsed.school).toBe(35);

      const weightsResponse = await handlePostEvaluations(
        jsonRequest("/api/evaluations", "POST", {
          preset: "school",
          weights: {
            potential: 10,
            school: 10,
            quality: 50,
            amenities: 20,
            finance: 10,
          },
        }),
        db,
      );
      const weightsBody = await responseJson<DashboardEvaluationResponse>(
        weightsResponse,
      );
      expect(weightsBody.weightsUsed.quality).toBe(50);
    } finally {
      close();
    }
  });

  it("includeRejected=false 只返回合格板块", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetEvaluations(
        apiRequest("/api/evaluations?includeRejected=false"),
        db,
      );
      const body = await responseJson<DashboardEvaluationResponse>(response);
      expect(
        body.plates.every((plate) => plate.representative.passedHardFilters),
      ).toBe(true);
      expect(body.plates.length).toBeLessThan(18);
    } finally {
      close();
    }
  });

  it("无坐标的新增小区不产生 community mapPoint", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const community = createCommunity(
        {
          name: `无坐标小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 90000,
        },
        db,
      );
      const response = handleGetEvaluations(
        apiRequest("/api/evaluations"),
        db,
      );
      const body = await responseJson<DashboardEvaluationResponse>(response);
      expect(
        body.mapPoints.some((point) => point.id === community.id),
      ).toBe(false);
      const plate = body.plates.find(
        (item) => item.plate.id === "plate-wangjing",
      );
      expect(
        plate?.communities.some((item) => item.targetId === community.id),
      ).toBe(true);
    } finally {
      close();
    }
  });

  it("非法 preset/weights 返回 400", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const badPreset = await handlePostEvaluations(
        jsonRequest("/api/evaluations", "POST", { preset: "unknown" }),
        db,
      );
      expect(badPreset.status).toBe(400);

      const zeroWeights = await handlePostEvaluations(
        jsonRequest("/api/evaluations", "POST", {
          weights: {
            potential: 0,
            school: 0,
            quality: 0,
            amenities: 0,
            finance: 0,
          },
        }),
        db,
      );
      expect(zeroWeights.status).toBe(400);

      const badQuery = handleGetEvaluations(
        apiRequest("/api/evaluations?includeRejected=maybe"),
        db,
      );
      expect(badQuery.status).toBe(400);
    } finally {
      close();
    }
  });
});
