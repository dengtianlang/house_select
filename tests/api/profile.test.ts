import { describe, expect, it } from "vitest";
import type { ProfileResponse } from "@/client/types";
import {
  handleGetProfile,
  handlePatchProfile,
} from "@/server/http/handlers/profile";
import { createTestDb } from "../helpers/db";
import { apiRequest, jsonRequest, responseJson } from "./helpers";

describe("GET/PATCH /api/profile", () => {
  it("读取默认画像并返回通勤缓存状态", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetProfile(apiRequest("/api/profile"), db);
      expect(response.status).toBe(200);
      const body = await responseJson<ProfileResponse>(response);
      expect(body.profile.id).toBe("default");
      expect(body.profile.workplaces).toHaveLength(2);
      expect(body.commuteCache.available).toBe(true);
      expect(body.commuteCache.rowCount).toBe(69);
    } finally {
      close();
    }
  });

  it("PATCH 预算与权重并归一化", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = await handlePatchProfile(
        jsonRequest("/api/profile", "PATCH", {
          budgetMaxWan: 700,
          weights: {
            potential: 10,
            school: 30,
            quality: 20,
            amenities: 30,
            finance: 10,
          },
        }),
        db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<ProfileResponse>(response);
      expect(body.profile.budgetMaxWan).toBe(700);
      expect(body.profile.weights.school).toBe(30);
      expect(body.commuteCache.available).toBe(true);
    } finally {
      close();
    }
  });

  it("工作地变更后 commuteCache 变为不可用", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = await handlePatchProfile(
        jsonRequest("/api/profile", "PATCH", {
          workplaces: [
            {
              id: "wp-new",
              name: "新工作地",
              lng: 116.3,
              lat: 39.95,
              mode: "transit",
              weight: 0.2,
            },
          ],
        }),
        db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<ProfileResponse>(response);
      expect(body.profile.workplaces[0].weight).toBe(1);
      expect(body.commuteCache.available).toBe(false);
      expect(body.commuteCache.rowCount).toBe(0);
    } finally {
      close();
    }
  });

  it("非法画像字段返回 400", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = await handlePatchProfile(
        jsonRequest("/api/profile", "PATCH", {
          budgetMinWan: 900,
          budgetMaxWan: 800,
          interestRate: 30,
        }),
        db,
      );
      expect(response.status).toBe(400);
      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("VALIDATION_ERROR");
    } finally {
      close();
    }
  });
});
