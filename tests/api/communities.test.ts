import { describe, expect, it } from "vitest";
import type {
  CommunityDetailResponse,
  CommunityMutationResponse,
} from "@/client/types";
import {
  handleCreateCommunity,
  handleGetCommunity,
  handleUpdateCommunity,
} from "@/server/http/handlers/communities";
import { createTestDb } from "../helpers/db";
import { apiRequest, jsonRequest, responseJson } from "./helpers";

describe("GET/POST/PATCH /api/communities", () => {
  it("GET 返回 CommunityDTO + EvaluationResult", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetCommunity(
        apiRequest("/api/communities/community-wangjing-02"),
        "community-wangjing-02",
        db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<CommunityDetailResponse>(response);
      expect(body.community.id).toBe("community-wangjing-02");
      expect(body.evaluation.totalScore).not.toBeNull();
      expect(body.evaluation.dimensions).toHaveLength(5);
    } finally {
      close();
    }
  });

  it("极简 POST 返回 201、manual，并即时返回评估", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = await handleCreateCommunity(
        jsonRequest("/api/communities", "POST", {
          name: `API 极简小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 95000,
        }),
        db,
      );
      expect(response.status).toBe(201);
      const body = await responseJson<CommunityMutationResponse>(response);
      expect(body.community.dataSource).toBe("manual");
      expect(body.community.isBenchmark).toBe(true);
      expect(body.evaluation.confidence).toBeLessThan(1);
      expect(body.evaluation.lowConfidenceWarning).toBe(true);
    } finally {
      close();
    }
  });

  it("同名小区返回 409 DUPLICATE_COMMUNITY", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const name = `重复 API 小区-${Date.now()}`;
      await handleCreateCommunity(
        jsonRequest("/api/communities", "POST", {
          name,
          plateId: "plate-wangjing",
          avgPriceSqm: 90000,
        }),
        db,
      );
      const duplicate = await handleCreateCommunity(
        jsonRequest("/api/communities", "POST", {
          name,
          plateId: "plate-wangjing",
          avgPriceSqm: 80000,
        }),
        db,
      );
      expect(duplicate.status).toBe(409);
      const body = (await duplicate.json()) as { error: { code: string } };
      expect(body.error.code).toBe("DUPLICATE_COMMUNITY");
    } finally {
      close();
    }
  });

  it("无效板块/缺字段/缺 rationale 返回 400", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const invalidPlate = await handleCreateCommunity(
        jsonRequest("/api/communities", "POST", {
          name: "无效板块小区",
          plateId: "plate-missing",
          avgPriceSqm: 80000,
        }),
        db,
      );
      expect(invalidPlate.status).toBe(400);

      const missingPrice = await handleCreateCommunity(
        jsonRequest("/api/communities", "POST", {
          name: "缺均价",
          plateId: "plate-wangjing",
        }),
        db,
      );
      expect(missingPrice.status).toBe(400);

      const missingRationale = await handleUpdateCommunity(
        jsonRequest("/api/communities/community-wangjing-02", "PATCH", {
          qualityScores: { communityStars: 4 },
        }),
        "community-wangjing-02",
        db,
      );
      expect(missingRationale.status).toBe(400);
    } finally {
      close();
    }
  });

  it("PATCH 学区/质量/标签后 Confidence 提升并持久化", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const created = await handleCreateCommunity(
        jsonRequest("/api/communities", "POST", {
          name: `待补充小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 95000,
        }),
        db,
      );
      const createdBody = await responseJson<CommunityMutationResponse>(created);
      const before = createdBody.evaluation.confidence;

      const updated = await handleUpdateCommunity(
        jsonRequest(
          `/api/communities/${createdBody.community.id}`,
          "PATCH",
          {
            builtYear: 2010,
            buildingType: "板楼",
            propertyType: "商品房",
            qualityScores: {
              communityStars: 4,
              communityRationale: "API 测试物业依据",
            },
            schoolCard: {
              zoneName: "望京片区",
              comboRating: 4,
              riskTags: ["稳健多校派位"],
              schoolsSummary: "测试代表校",
              policyNotes: "测试政策",
            },
            pitfallTags: [],
          },
        ),
        createdBody.community.id,
        db,
      );
      expect(updated.status).toBe(200);
      const body = await responseJson<CommunityMutationResponse>(updated);
      expect(body.community.builtYear).toBe(2010);
      expect(body.community.pitfallTags).toEqual([]);
      expect(body.evaluation.confidence).toBeGreaterThan(before);
      expect(body.evaluation.confidence).toBeCloseTo(0.65, 5);
    } finally {
      close();
    }
  });

  it("不存在的 community 返回 404", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetCommunity(
        apiRequest("/api/communities/unknown"),
        "unknown",
        db,
      );
      expect(response.status).toBe(404);
    } finally {
      close();
    }
  });
});
