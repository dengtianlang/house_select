import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAmapClient, type AmapClient } from "@/server/amap/client";
import { insertCommunityRow } from "@/server/repositories/community-repository";
import { findGeoCacheRow } from "@/server/repositories/geo-repository";
import {
  getGeoStatus,
  nextBeijingWeekdayDate,
  resetGeoEnrichmentStateForTests,
  runGeoEnrichment,
} from "@/server/services/geo-enrichment-service";
import { applyManualGeoPatch } from "@/server/services/geo-manual-service";
import { getProfile } from "@/server/services/profile-service";
import { createWorkplaceHash } from "@/lib/scoring/workplace-hash";
import {
  amapFail,
  createFakeAmapClient,
  createFakeAmapTransport,
  createNoWaitRateLimiter,
  defaultAmapHandlers,
} from "../fixtures/amap";
import { createTestDb } from "../helpers/db";

const PLATE_ID = "plate-wangjing";

function hashForDefaultProfile(db: ReturnType<typeof createTestDb>["db"]): string {
  return createWorkplaceHash(getProfile("default", db).workplaces);
}

describe("地理数据补全集成", () => {
  beforeEach(() => {
    resetGeoEnrichmentStateForTests();
  });

  afterEach(() => {
    resetGeoEnrichmentStateForTests();
  });

  it("Mock 模式首轮升级 fallback 为 amap，第二轮零外呼", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const { client, calls } = createFakeAmapClient();
      const workplaceHash = hashForDefaultProfile(db);

      const first = await runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: false },
        db,
        { client, now: () => 1700000000000 },
      );

      expect(first.requested).toBe(4);
      expect(first.enriched).toBe(4);
      expect(calls.length).toBeGreaterThan(0);

      const plateRow = findGeoCacheRow(db, "plate", PLATE_ID, workplaceHash);
      expect(plateRow?.source).toBe("amap");
      expect(plateRow?.fetchedAt).toBe(1700000000000);

      const firstCallCount = calls.length;
      const second = await runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: false },
        db,
        { client, now: () => 1700000000000 },
      );

      expect(second.skippedCache).toBe(4);
      expect(second.enriched).toBe(0);
      expect(calls.length).toBe(firstCallCount);
    } finally {
      close();
    }
  });

  it("manual 保护与 overwriteManual", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const { client } = createFakeAmapClient();
      const workplaceHash = hashForDefaultProfile(db);

      applyManualGeoPatch(
        {
          targetType: "plate",
          targetId: PLATE_ID,
          commuteResult: {
            workplaces: [{ workplaceId: "wp-wangjing", minutes: 9 }],
          },
        },
        db,
      );

      const manualRow = findGeoCacheRow(db, "plate", PLATE_ID, workplaceHash);
      expect(manualRow?.source).toBe("manual");

      const protectedRun = await runGeoEnrichment(
        {
          scope: "plate",
          plateId: PLATE_ID,
          forceRefresh: true,
          overwriteManual: false,
        },
        db,
        { client },
      );

      expect(protectedRun.skippedManual).toBe(1);
      expect(protectedRun.enriched).toBe(3);
      const plateItem = protectedRun.items.find(
        (item) => item.targetId === PLATE_ID,
      );
      expect(plateItem?.status).toBe("skipped_manual");

      const rowAfterProtected = findGeoCacheRow(
        db,
        "plate",
        PLATE_ID,
        workplaceHash,
      );
      expect(rowAfterProtected?.source).toBe("manual");
      expect(
        rowAfterProtected?.commuteResult?.workplaces.find(
          (workplace) => workplace.workplaceId === "wp-wangjing",
        )?.minutes,
      ).toBe(9);

      const overwriteRun = await runGeoEnrichment(
        {
          scope: "plate",
          plateId: PLATE_ID,
          forceRefresh: true,
          overwriteManual: true,
        },
        db,
        { client },
      );

      expect(overwriteRun.enriched).toBe(4);
      const rowAfterOverwrite = findGeoCacheRow(
        db,
        "plate",
        PLATE_ID,
        workplaceHash,
      );
      expect(rowAfterOverwrite?.source).toBe("amap");
    } finally {
      close();
    }
  });

  it("并发触发返回 ENRICHMENT_IN_PROGRESS", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const base = createFakeAmapClient();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });

      const slowClient: AmapClient = {
        ...base.client,
        async transitRoute(from, to, options) {
          await gate;
          return base.client.transitRoute(from, to, options);
        },
      };

      const firstPromise = runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: true },
        db,
        { client: slowClient },
      );

      await expect(
        runGeoEnrichment(
          { scope: "plate", plateId: PLATE_ID, forceRefresh: true },
          db,
          { client: base.client },
        ),
      ).rejects.toMatchObject({ code: "ENRICHMENT_IN_PROGRESS" });

      release();
      const firstResult = await firstPromise;
      expect(firstResult.enriched).toBe(4);
      expect(base.calls.length).toBeGreaterThan(0);
    } finally {
      close();
    }
  });

  it("全局高德错误立即中止", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const { client, calls } = createFakeAmapClient({
        handlers: {
          "/v3/direction/transit/integrated": () =>
            amapFail("10001", "INVALID_USER_KEY"),
        },
      });
      const workplaceHash = hashForDefaultProfile(db);

      const result = await runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: true },
        db,
        { client },
      );

      expect(result.globalError).toContain("INVALID_USER_KEY");
      expect(result.failed).toBeGreaterThanOrEqual(1);
      expect(calls.length).toBe(1);

      const plateRow = findGeoCacheRow(db, "plate", PLATE_ID, workplaceHash);
      expect(plateRow?.source).toBe("fallback");
    } finally {
      close();
    }
  });

  it("无 Key 模式零外呼并生成 fallback", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const { transport, calls } = createFakeAmapTransport(
        defaultAmapHandlers(),
      );
      const client = createAmapClient({
        key: null,
        transport,
        rateLimiter: createNoWaitRateLimiter(),
      });
      expect(client.hasKey).toBe(false);

      const workplaceHash = hashForDefaultProfile(db);
      const result = await runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: true },
        db,
        { client },
      );

      expect(result.fallbackGenerated).toBe(4);
      expect(calls.length).toBe(0);

      const plateRow = findGeoCacheRow(db, "plate", PLATE_ID, workplaceHash);
      expect(plateRow?.source).toBe("fallback");
      expect(
        plateRow?.commuteResult?.workplaces.map(
          (workplace) => workplace.workplaceId,
        ),
      ).toEqual(["wp-wangjing", "wp-guomao"]);
      expect(plateRow?.nearestMetro).toBeNull();
      expect(plateRow?.poiSummary).toBeNull();
    } finally {
      close();
    }
  });

  it("小区无坐标回退板块中心并标注 origin", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const newId = "community-test-no-coordinate";
      insertCommunityRow(db, {
        id: newId,
        plateId: PLATE_ID,
        name: "无坐标测试小区",
        isBenchmark: true,
        lng: null,
        lat: null,
        avgPriceSqm: 90000,
      });

      const { transport, calls } = createFakeAmapTransport(
        defaultAmapHandlers(),
      );
      const client = createAmapClient({
        key: null,
        transport,
        rateLimiter: createNoWaitRateLimiter(),
      });
      expect(client.hasKey).toBe(false);

      const workplaceHash = hashForDefaultProfile(db);
      const result = await runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: true },
        db,
        { client },
      );

      expect(result.requested).toBe(5);
      expect(result.fallbackGenerated).toBe(5);
      expect(calls.length).toBe(0);

      const row = findGeoCacheRow(db, "community", newId, workplaceHash);
      expect(row?.source).toBe("fallback");
      expect(row?.commuteResult?.origin?.source).toBe("plate_center");
      expect(row?.commuteResult?.origin?.note).toContain("板块中心");

      const item = result.items.find((entry) => entry.targetId === newId);
      expect(item?.coordinateSource).toBe("plate_center");
    } finally {
      close();
    }
  });

  it("公交规划固定传北京时间下一个工作日 08:30，状态返回工作地列表", async () => {
    // 2026-12-04 周五 10:00 (北京时间) -> 下一个工作日为周一 2026-12-07
    const fridayMorningMs = new Date("2026-12-04T10:00:00+08:00").getTime();
    expect(nextBeijingWeekdayDate(fridayMorningMs)).toBe("2026-12-07");
    // 2026-12-01 周二 -> 周三 2026-12-02
    const tuesdayMs = new Date("2026-12-01T21:00:00+08:00").getTime();
    expect(nextBeijingWeekdayDate(tuesdayMs)).toBe("2026-12-02");

    const { db, close } = createTestDb({ seed: true });
    try {
      const status = getGeoStatus(db);
      expect(status.workplaces).toEqual([
        { id: "wp-wangjing", name: "望京", mode: "transit" },
        { id: "wp-guomao", name: "国贸", mode: "transit" },
      ]);

      const { client, calls } = createFakeAmapClient();
      await runGeoEnrichment(
        { scope: "plate", plateId: PLATE_ID, forceRefresh: true },
        db,
        { client, now: () => fridayMorningMs },
      );

      const transitUrls = calls.filter((url) =>
        url.includes("/v3/direction/transit/integrated"),
      );
      expect(transitUrls.length).toBeGreaterThan(0);
      for (const url of transitUrls) {
        expect(url).toContain("date=2026-12-07");
        expect(url).toContain("time=08%3A30");
      }
    } finally {
      close();
    }
  });
});
