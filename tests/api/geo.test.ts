import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type {
  EnrichmentRunResult,
  GeocodeResponse,
  GeoStatusResponse,
  ManualGeoResponse,
} from "@/lib/geo/contracts";
import { AppError } from "@/server/errors";
import {
  handleGeoEnrich,
  handleGeoGeocode,
  handleGeoManual,
  handleGeoStatus,
} from "@/server/http/handlers/geo";
import { errorResponse } from "@/server/http/respond";
import { resetGeoEnrichmentStateForTests } from "@/server/services/geo-enrichment-service";
import { createFakeAmapClient } from "../fixtures/amap";
import { createTestDb, type TestDatabase } from "../helpers/db";
import { apiRequest, jsonRequest, responseJson } from "./helpers";
import {
  createDeferredAmapClient,
  createNoKeyAmapClient,
  saveAmapEnv,
} from "./geo-helpers";

/** 种子数据规模：18 个板块 + 51 个标杆小区。 */
const SEED_TARGET_TOTAL = 69;
/** plate-wangjing 下：1 个板块 + 3 个标杆小区。 */
const WANGJING_TARGET_TOTAL = 4;

const ENRICH_BODY = {
  scope: "plate",
  plateId: "plate-wangjing",
  forceRefresh: true,
} as const;

describe("Geo API", () => {
  let testDb: TestDatabase;
  let restoreEnv: () => void;

  beforeEach(() => {
    restoreEnv = saveAmapEnv();
    delete process.env.AMAP_WEB_SERVICE_KEY;
    resetGeoEnrichmentStateForTests();
    testDb = createTestDb({ seed: true });
  });

  afterEach(() => {
    resetGeoEnrichmentStateForTests();
    testDb.close();
    restoreEnv();
  });

  describe("GET /api/geo/status", () => {
    it("无 Key 时返回 fallback 汇总，默认不返回 targets", async () => {
      const response = handleGeoStatus(apiRequest("/api/geo/status"), testDb.db);
      expect(response.status).toBe(200);

      const body = await responseJson<GeoStatusResponse>(response);
      expect(body.mode).toBe("fallback");
      expect(body.hasWebServiceKey).toBe(false);
      expect(body.counts.total).toBe(SEED_TARGET_TOTAL);
      expect(body.counts.fallback).toBe(SEED_TARGET_TOTAL);
      expect(body.counts.missing).toBe(0);
      expect(body).not.toHaveProperty("targets");
    });

    it("?includeTargets=1 返回全部 69 个目标明细", async () => {
      const response = handleGeoStatus(
        apiRequest("/api/geo/status?includeTargets=1"),
        testDb.db,
      );
      expect(response.status).toBe(200);

      const body = await responseJson<GeoStatusResponse>(response);
      expect(body.targets).toHaveLength(SEED_TARGET_TOTAL);

      for (const target of body.targets ?? []) {
        expect(target.source).toBe("fallback");
        expect(["community", "plate_center"]).toContain(
          target.coordinateSource,
        );
      }
    });

    it("配置环境 Key 时返回 amap，且响应不泄漏 Key", async () => {
      process.env.AMAP_WEB_SERVICE_KEY = "fake-env-key";

      const response = handleGeoStatus(apiRequest("/api/geo/status"), testDb.db);
      expect(response.status).toBe(200);

      // 先读文本再解析，确保能对原始响应做泄漏断言。
      const text = await response.text();
      expect(text).not.toContain("fake-env-key");

      const body = JSON.parse(text) as GeoStatusResponse;
      expect(body.mode).toBe("amap");
      expect(body.hasWebServiceKey).toBe(true);
    });
  });

  describe("POST /api/geo/enrich", () => {
    it("无 Key 客户端只生成 fallback，且零外呼、不泄漏 Key", async () => {
      const { client, calls } = createNoKeyAmapClient();

      const response = await handleGeoEnrich(
        jsonRequest("/api/geo/enrich", "POST", ENRICH_BODY),
        testDb.db,
        { client },
      );
      expect(response.status).toBe(200);

      const text = await response.text();
      const body = JSON.parse(text) as EnrichmentRunResult;
      expect(body.fallbackGenerated).toBe(WANGJING_TARGET_TOTAL);
      expect(calls).toHaveLength(0);
      expect(text).not.toMatch(
        /fake-test-key|fake-env-key|AMAP_WEB_SERVICE_KEY|[?&]key=/i,
      );
    });

    it("scope=plate 缺少 plateId 返回 400 VALIDATION_ERROR", async () => {
      const response = await handleGeoEnrich(
        jsonRequest("/api/geo/enrich", "POST", { scope: "plate" }),
        testDb.db,
      );
      expect(response.status).toBe(400);

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("未知 plateId 返回 404 NOT_FOUND", async () => {
      const response = await handleGeoEnrich(
        jsonRequest("/api/geo/enrich", "POST", {
          scope: "plate",
          plateId: "plate-missing",
        }),
        testDb.db,
      );
      expect(response.status).toBe(404);

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("NOT_FOUND");
    });

    it("并发触发时第二个请求返回 409 ENRICHMENT_IN_PROGRESS", async () => {
      const deferred = createDeferredAmapClient();

      const firstPromise = handleGeoEnrich(
        jsonRequest("/api/geo/enrich", "POST", ENRICH_BODY),
        testDb.db,
        { client: deferred.client },
      );

      // 等到首个请求真正到达客户端，确认运行锁已被持有。
      await deferred.started;

      const second = await handleGeoEnrich(
        jsonRequest("/api/geo/enrich", "POST", ENRICH_BODY),
        testDb.db,
        { client: deferred.client },
      );
      expect(second.status).toBe(409);

      const secondBody = (await second.json()) as {
        error: { code: string };
      };
      expect(secondBody.error.code).toBe("ENRICHMENT_IN_PROGRESS");

      deferred.release();
      const first = await firstPromise;
      expect(first.status).toBe(200);
    });
  });

  describe("PATCH /api/geo/manual", () => {
    it("手工校准返回 manual 并保留合并后的通勤数据", async () => {
      const response = await handleGeoManual(
        jsonRequest("/api/geo/manual", "PATCH", {
          targetType: "plate",
          targetId: "plate-wangjing",
          commuteResult: {
            workplaces: [{ workplaceId: "wp-wangjing", minutes: 8 }],
          },
        }),
        testDb.db,
      );
      expect(response.status).toBe(200);

      const body = await responseJson<ManualGeoResponse>(response);
      expect(body.targetType).toBe("plate");
      expect(body.targetId).toBe("plate-wangjing");
      expect(body.source).toBe("manual");

      const workplace = body.commuteResult?.workplaces.find(
        (item) => item.workplaceId === "wp-wangjing",
      );
      expect(workplace?.minutes).toBe(8);
    });

    it("缺少可编辑字段返回 400 VALIDATION_ERROR", async () => {
      const response = await handleGeoManual(
        jsonRequest("/api/geo/manual", "PATCH", {
          targetType: "plate",
          targetId: "plate-wangjing",
        }),
        testDb.db,
      );
      expect(response.status).toBe(400);

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("未知目标返回 404 NOT_FOUND", async () => {
      const response = await handleGeoManual(
        jsonRequest("/api/geo/manual", "PATCH", {
          targetType: "plate",
          targetId: "plate-missing",
          commuteResult: {
            workplaces: [{ workplaceId: "wp-wangjing", minutes: 8 }],
          },
        }),
        testDb.db,
      );
      expect(response.status).toBe(404);

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("NOT_FOUND");
    });
  });

  describe("GET /api/geo/geocode", () => {
    const geocodePath = `/api/geo/geocode?q=${encodeURIComponent("望京")}`;

    it("无 Key 客户端返回 fallback 与提示", async () => {
      const { client, calls } = createNoKeyAmapClient();

      const response = await handleGeoGeocode(
        apiRequest(geocodePath),
        testDb.db,
        { client },
      );
      expect(response.status).toBe(200);

      const body = await responseJson<GeocodeResponse>(response);
      expect(body.mode).toBe("fallback");
      expect(body.results).toEqual([]);
      expect(body.warning).toBeTruthy();
      expect(calls).toHaveLength(0);
    });

    it("假 Key 客户端返回至多 5 条北京范围内候选", async () => {
      const { client } = createFakeAmapClient();

      const response = await handleGeoGeocode(
        apiRequest(geocodePath),
        testDb.db,
        { client },
      );
      expect(response.status).toBe(200);

      const body = await responseJson<GeocodeResponse>(response);
      expect(body.mode).toBe("amap");
      expect(body.results.length).toBeGreaterThan(0);
      expect(body.results.length).toBeLessThanOrEqual(5);

      for (const result of body.results) {
        expect(result.lng).toBeGreaterThanOrEqual(115.4);
        expect(result.lng).toBeLessThanOrEqual(117.6);
        expect(result.lat).toBeGreaterThanOrEqual(39.4);
        expect(result.lat).toBeLessThanOrEqual(41.1);
      }
    });
  });

  describe("错误码映射", () => {
    it("AMAP_UPSTREAM_ERROR -> 502", async () => {
      const response = errorResponse(
        new AppError("AMAP_UPSTREAM_ERROR", "高德服务暂不可用"),
      );
      expect(response.status).toBe(502);

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("AMAP_UPSTREAM_ERROR");
    });

    it("ENRICHMENT_IN_PROGRESS -> 409", async () => {
      const response = errorResponse(
        new AppError("ENRICHMENT_IN_PROGRESS", "地理补全正在进行中"),
      );
      expect(response.status).toBe(409);

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe("ENRICHMENT_IN_PROGRESS");
    });
  });
});
