import { describe, expect, it } from "vitest";
import type { HouseDb } from "@/lib/db/client";
import { DEFAULT_PROFILE_ID } from "@/lib/scoring/constants";
import type {
  CommuteResult,
  EvaluationResult,
  MetricKey,
  MetricResult,
  NearestMetro,
  PoiSummary,
} from "@/lib/scoring/types";
import { createWorkplaceHash } from "@/lib/scoring/workplace-hash";
import { AppError } from "@/server/errors";
import { findGeoCacheRow } from "@/server/repositories/geo-repository";
import { evaluateCommunity } from "@/server/services/evaluation-service";
import { applyManualGeoPatch } from "@/server/services/geo-manual-service";
import { getProfile } from "@/server/services/profile-service";
import { createTestDb } from "../helpers/db";

const COMMUNITY_ID = "community-wangjing-01";
const WANGJING_ID = "wp-wangjing";
const GUOMAO_ID = "wp-guomao";

function defaultWorkplaceHash(db: HouseDb): string {
  return createWorkplaceHash(getProfile(DEFAULT_PROFILE_ID, db).workplaces);
}

function expectAppError(fn: () => unknown, code: string) {
  try {
    fn();
    throw new Error("expected AppError");
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
  }
}

function findMetric(result: EvaluationResult, key: MetricKey): MetricResult {
  const metric = result.dimensions
    .flatMap((dimension) => dimension.metrics)
    .find((item) => item.key === key);
  if (metric === undefined) {
    throw new Error(`metric not found: ${key}`);
  }
  return metric;
}

interface CommuteRawValue {
  workplaces: Array<{
    id: string;
    name: string;
    minutes: number;
    weight: number;
  }>;
}

function rawCommuteWorkplaces(result: EvaluationResult): CommuteRawValue["workplaces"] {
  const metric = findMetric(result, "amenities.commute");
  return (metric.rawValue as CommuteRawValue).workplaces;
}

function minutesFor(workplaces: CommuteResult["workplaces"], workplaceId: string): number {
  const entry = workplaces.find((workplace) => workplace.workplaceId === workplaceId);
  if (entry === undefined) {
    throw new Error(`workplace not found in commute result: ${workplaceId}`);
  }
  return entry.minutes;
}

describe("手工校准地理数据", () => {
  it("按 workplaceId 部分合并，未提供的工作地保留旧值", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const workplaceHash = defaultWorkplaceHash(db);
      const existing = findGeoCacheRow(db, "community", COMMUNITY_ID, workplaceHash);
      expect(existing).toBeDefined();

      const existingCommute = existing!.commuteResult;
      expect(existingCommute).not.toBeNull();
      const existingWangjingMinutes = minutesFor(
        existingCommute!.workplaces,
        WANGJING_ID,
      );
      const existingGuomaoMinutes = minutesFor(
        existingCommute!.workplaces,
        GUOMAO_ID,
      );
      // 种子数据：望京 15 分钟、国贸 45 分钟。
      expect(existingWangjingMinutes).toBe(15);
      expect(existingGuomaoMinutes).toBe(45);

      const response = applyManualGeoPatch(
        {
          targetType: "community",
          targetId: COMMUNITY_ID,
          commuteResult: {
            workplaces: [{ workplaceId: WANGJING_ID, minutes: 10 }],
          },
        },
        db,
      );

      expect(response.source).toBe("manual");
      const merged = response.commuteResult;
      expect(merged).not.toBeNull();
      expect(minutesFor(merged!.workplaces, WANGJING_ID)).toBe(10);
      // 未提供的工作地保留旧值。
      expect(minutesFor(merged!.workplaces, GUOMAO_ID)).toBe(existingGuomaoMinutes);
      expect(response.nearestMetro).toEqual(existing!.nearestMetro);
      expect(response.poiSummary).toEqual(existing!.poiSummary);

      const persisted = findGeoCacheRow(db, "community", COMMUNITY_ID, workplaceHash);
      expect(persisted?.source).toBe("manual");
      expect(persisted?.commuteResult).toEqual(merged);
      expect(persisted?.nearestMetro).toEqual(existing!.nearestMetro);
      expect(persisted?.poiSummary).toEqual(existing!.poiSummary);
    } finally {
      close();
    }
  });

  it("单独更新地铁 / POI 不改变通勤", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const workplaceHash = defaultWorkplaceHash(db);
      const existing = findGeoCacheRow(db, "community", COMMUNITY_ID, workplaceHash);
      expect(existing).toBeDefined();

      const newMetro: NearestMetro = {
        stationName: "望京站",
        distanceMeters: 300,
        lines: 2,
      };

      const metroResponse = applyManualGeoPatch(
        {
          targetType: "community",
          targetId: COMMUNITY_ID,
          nearestMetro: newMetro,
        },
        db,
      );

      expect(metroResponse.source).toBe("manual");
      expect(metroResponse.commuteResult).toEqual(existing!.commuteResult);
      expect(metroResponse.poiSummary).toEqual(existing!.poiSummary);
      expect(metroResponse.nearestMetro).toEqual(newMetro);

      const newPoi: PoiSummary = {
        convenienceStars: 5,
        notes: "周边成熟",
        counts: { commercial1km: 9, hospital3km: 3, park1500m: 4 },
      };

      const poiResponse = applyManualGeoPatch(
        {
          targetType: "community",
          targetId: COMMUNITY_ID,
          poiSummary: newPoi,
        },
        db,
      );

      expect(poiResponse.source).toBe("manual");
      // 通勤与已手工更新的地铁保持不变。
      expect(poiResponse.commuteResult).toEqual(existing!.commuteResult);
      expect(poiResponse.nearestMetro).toEqual(newMetro);
      expect(poiResponse.poiSummary).toEqual(newPoi);
    } finally {
      close();
    }
  });

  it("非法输入与不存在目标", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      expectAppError(
        () =>
          applyManualGeoPatch(
            {
              targetType: "community",
              targetId: COMMUNITY_ID,
              commuteResult: {
                workplaces: [{ workplaceId: "", minutes: 10 }],
              },
            },
            db,
          ),
        "VALIDATION_ERROR",
      );

      expectAppError(
        () =>
          applyManualGeoPatch(
            {
              targetType: "plate",
              targetId: "plate-not-exist",
              nearestMetro: { stationName: "不存在站", distanceMeters: 100 },
            },
            db,
          ),
        "NOT_FOUND",
      );

      expectAppError(
        () =>
          applyManualGeoPatch(
            {
              targetType: "community",
              targetId: "community-not-exist",
              nearestMetro: { stationName: "不存在站", distanceMeters: 100 },
            },
            db,
          ),
        "NOT_FOUND",
      );

      expectAppError(
        () =>
          applyManualGeoPatch(
            { targetType: "community", targetId: COMMUNITY_ID },
            db,
          ),
        "VALIDATION_ERROR",
      );
    } finally {
      close();
    }
  });

  it("手工校准立即影响评估", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const before = evaluateCommunity(COMMUNITY_ID, {}, db);
      const beforeMetric = findMetric(before, "amenities.commute");
      expect(beforeMetric.source).toBe("fallback");
      const beforeWorkplaces = rawCommuteWorkplaces(before);
      const beforeWangjingMinutes = beforeWorkplaces.find(
        (workplace) => workplace.id === WANGJING_ID,
      )?.minutes;
      expect(beforeWangjingMinutes).toBe(15);

      applyManualGeoPatch(
        {
          targetType: "community",
          targetId: COMMUNITY_ID,
          commuteResult: {
            workplaces: [
              { workplaceId: WANGJING_ID, minutes: 5 },
              { workplaceId: GUOMAO_ID, minutes: 120 },
            ],
          },
        },
        db,
      );

      const after = evaluateCommunity(COMMUNITY_ID, {}, db);
      const afterMetric = findMetric(after, "amenities.commute");
      const afterWorkplaces = rawCommuteWorkplaces(after);

      expect(afterWorkplaces.find((workplace) => workplace.id === WANGJING_ID)?.minutes).toBe(5);
      expect(afterWorkplaces.find((workplace) => workplace.id === GUOMAO_ID)?.minutes).toBe(120);
      // 缓存来源为 manual 时，通勤指标 source 同步标记为 manual。
      expect(afterMetric.source).toBe("manual");
    } finally {
      close();
    }
  });
});
