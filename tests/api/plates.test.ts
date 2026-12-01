import { describe, expect, it } from "vitest";
import type { PlateDetailResponse, PlatesResponse } from "@/client/types";
import {
  handleGetPlate,
  handleGetPlates,
} from "@/server/http/handlers/plates";
import { createTestDb } from "../helpers/db";
import { apiRequest, responseJson } from "./helpers";

describe("GET /api/plates & /api/plates/[id]", () => {
  it("列表返回板块、行政区与名称映射", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetPlates(apiRequest("/api/plates"), db);
      expect(response.status).toBe(200);
      const body = await responseJson<PlatesResponse>(response);
      expect(body.plates).toHaveLength(18);
      expect(body.districts).toHaveLength(6);
      expect(body.districtNames["district-chaoyang"]).toBe("朝阳");
    } finally {
      close();
    }
  });

  it("详情返回 PlateEvaluation + CommunityDTO 列表", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetPlate(
        apiRequest("/api/plates/plate-wangjing"),
        "plate-wangjing",
        db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<PlateDetailResponse>(response);
      expect(body.evaluation.plate.id).toBe("plate-wangjing");
      expect(body.evaluation.communities).toHaveLength(3);
      expect(body.communities).toHaveLength(3);
      expect(body.districtName).toBe("朝阳");
      expect(body.evaluation.representative.dimensions).toHaveLength(5);
    } finally {
      close();
    }
  });

  it("不存在的板块返回 404 NOT_FOUND", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleGetPlate(
        apiRequest("/api/plates/unknown"),
        "unknown",
        db,
      );
      expect(response.status).toBe(404);
      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("NOT_FOUND");
    } finally {
      close();
    }
  });
});
