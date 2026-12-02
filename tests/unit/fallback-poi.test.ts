import { describe, expect, it } from "vitest";
import type { CommuteResult } from "@/lib/scoring/types";
import {
  EARTH_RADIUS_METERS,
  haversineKm,
  haversineMeters,
} from "@/lib/geo/haversine";
import {
  DRIVING_BASE_MINUTES,
  DRIVING_SPEED_KMH,
  estimateCommute,
  estimateMinutes,
  TRANSIT_BASE_MINUTES,
  TRANSIT_SPEED_KMH,
  withOrigin,
} from "@/lib/geo/fallback-estimator";
import {
  POI_CAPS,
  POI_WEIGHTS,
  poiStarScore,
  ratePoi,
} from "@/lib/geo/poi-rating";

const ORIGIN = { lng: 116.4, lat: 39.9 };

describe("Haversine 球面距离", () => {
  it("同一点距离为 0", () => {
    expect(haversineMeters(ORIGIN, { ...ORIGIN })).toBe(0);
  });

  it("距离满足对称性", () => {
    const a = { lng: 116.4, lat: 39.9 };
    const b = { lng: 116.48, lat: 39.95 };
    expect(Math.abs(haversineMeters(a, b) - haversineMeters(b, a))).toBeLessThan(
      1e-9,
    );
  });

  it("北京纬度下 1 经度差约 85.5 km", () => {
    const km = haversineKm(
      { lng: 116.4, lat: 39.9 },
      { lng: 117.4, lat: 39.9 },
    );
    expect(km).toBeGreaterThanOrEqual(85.2);
    expect(km).toBeLessThanOrEqual(85.8);
  });

  it("约 1 km 的邻点落在 950–1050 米区间", () => {
    const meters = haversineMeters(
      { lng: 116.4, lat: 39.9 },
      { lng: 116.4115, lat: 39.9 },
    );
    expect(meters).toBeGreaterThanOrEqual(950);
    expect(meters).toBeLessThanOrEqual(1050);
  });

  it("距离恒为非负数", () => {
    const points = [
      { lng: 116.3, lat: 39.8 },
      { lng: 116.6, lat: 40.1 },
      { lng: 115.9, lat: 39.6 },
    ];
    for (const point of points) {
      expect(haversineMeters(ORIGIN, point)).toBeGreaterThanOrEqual(0);
      expect(haversineMeters(point, ORIGIN)).toBeGreaterThanOrEqual(0);
    }
    expect(EARTH_RADIUS_METERS).toBeGreaterThan(6_000_000);
  });
});

describe("Fallback 通勤估算", () => {
  it("零距离时返回各模式基础分钟数", () => {
    expect(estimateMinutes(0, "transit")).toBe(TRANSIT_BASE_MINUTES);
    expect(estimateMinutes(0, "driving")).toBe(DRIVING_BASE_MINUTES);
    expect(TRANSIT_BASE_MINUTES).toBe(12);
    expect(DRIVING_BASE_MINUTES).toBe(8);
  });

  it("10 km 按公式向上取整：公交 46 分钟、驾车 32 分钟", () => {
    expect(TRANSIT_SPEED_KMH).toBe(18);
    expect(DRIVING_SPEED_KMH).toBe(26);
    expect(estimateMinutes(10_000, "transit")).toBe(
      Math.ceil(12 + (10 / 18) * 60),
    );
    expect(estimateMinutes(10_000, "driving")).toBe(
      Math.ceil(8 + (10 / 26) * 60),
    );
    expect(estimateMinutes(10_000, "transit")).toBe(46);
    expect(estimateMinutes(10_000, "driving")).toBe(32);
  });

  it("负距离按 0 处理", () => {
    expect(estimateMinutes(-5_000, "transit")).toBe(12);
    expect(estimateMinutes(-5_000, "driving")).toBe(8);
  });

  it("estimateCommute 保持工作地顺序并为各自模式估算分钟数", () => {
    const workplaces = [
      { id: "wp-transit", lng: 116.4, lat: 39.9, mode: "transit" as const },
      { id: "wp-driving", lng: 116.4, lat: 39.9, mode: "driving" as const },
      { id: "wp-far-transit", lng: 116.48, lat: 39.92, mode: "transit" as const },
      { id: "wp-far-driving", lng: 116.48, lat: 39.92, mode: "driving" as const },
    ];
    const result = estimateCommute(ORIGIN, workplaces);

    expect(result.workplaces.map((w) => w.workplaceId)).toEqual([
      "wp-transit",
      "wp-driving",
      "wp-far-transit",
      "wp-far-driving",
    ]);

    // 原点即工作地：公交 12、驾车 8。
    expect(result.workplaces[0].minutes).toBe(12);
    expect(result.workplaces[1].minutes).toBe(8);

    // 远处工作地：分钟数与各自模式对应的公式一致。
    const far = { lng: 116.48, lat: 39.92 };
    expect(result.workplaces[2].minutes).toBe(
      estimateMinutes(haversineMeters(ORIGIN, far), "transit"),
    );
    expect(result.workplaces[3].minutes).toBe(
      estimateMinutes(haversineMeters(ORIGIN, far), "driving"),
    );
  });
});

describe("withOrigin 来源标注", () => {
  it("返回新对象、写入来源并保留备注，且不修改原结果", () => {
    const original: CommuteResult = {
      workplaces: [{ workplaceId: "wp-a", minutes: 30 }],
    };
    const before = JSON.parse(JSON.stringify(original)) as typeof original;

    const result = withOrigin(original, "plate_center", "小区缺少坐标，使用板块中心");

    expect(result).not.toBe(original);
    expect(result.workplaces).not.toBe(original.workplaces);
    expect(result.origin).toBeDefined();
    expect(result.origin?.source).toBe("plate_center");
    expect(result.origin?.note).toBe("小区缺少坐标，使用板块中心");

    expect(original).toEqual(before);
    expect(original.origin).toBeUndefined();
  });

  it("source 为 community 且不传备注时不产生 note 字段", () => {
    const result = withOrigin(
      { workplaces: [{ workplaceId: "wp-a", minutes: 20 }] },
      "community",
    );
    expect(result.origin).toEqual({ source: "community" });
    expect(result.origin?.note).toBeUndefined();
  });
});

describe("POI 星级评分", () => {
  it("全 0 → 1 星且得分为 0；全达上限（8/3/3）→ 5 星且得分为 1", () => {
    expect(POI_CAPS).toEqual({
      commercial1km: 8,
      hospital3km: 3,
      park1500m: 3,
    });

    const zero = { commercial1km: 0, hospital3km: 0, park1500m: 0 };
    expect(poiStarScore(zero)).toBe(0);
    expect(ratePoi(zero).convenienceStars).toBe(1);

    const full = { commercial1km: 8, hospital3km: 3, park1500m: 3 };
    expect(poiStarScore(full)).toBeCloseTo(1, 12);
    expect(ratePoi(full).convenienceStars).toBe(5);
  });

  it("仅商业满分 → 0.45 分 → 3 星", () => {
    const counts = { commercial1km: 8, hospital3km: 0, park1500m: 0 };
    expect(poiStarScore(counts)).toBeCloseTo(0.45, 12);
    expect(ratePoi(counts).convenienceStars).toBe(3);
  });

  it("仅医院满分 → 0.30 分 → 2 星", () => {
    const counts = { commercial1km: 0, hospital3km: 3, park1500m: 0 };
    expect(poiStarScore(counts)).toBeCloseTo(0.3, 12);
    expect(ratePoi(counts).convenienceStars).toBe(2);
  });

  it("仅公园满分 → 0.25 分 → 2 星", () => {
    const counts = { commercial1km: 0, hospital3km: 0, park1500m: 3 };
    expect(poiStarScore(counts)).toBeCloseTo(0.25, 12);
    expect(ratePoi(counts).convenienceStars).toBe(2);
  });

  it("负值与 NaN 计数按 0 处理且不抛错", () => {
    const counts = {
      commercial1km: -3,
      hospital3km: Number.NaN,
      park1500m: -0.5,
    };
    expect(() => ratePoi(counts)).not.toThrow();
    const summary = ratePoi(counts);
    expect(summary.counts).toEqual({
      commercial1km: 0,
      hospital3km: 0,
      park1500m: 0,
    });
    expect(summary.convenienceStars).toBe(1);
    expect(poiStarScore(counts)).toBe(0);
  });

  it("notes 包含三项原始计数文本", () => {
    const summary = ratePoi({
      commercial1km: 2,
      hospital3km: 1,
      park1500m: 3,
    });
    expect(summary.notes).toMatch(/1km/);
    expect(summary.notes).toMatch(/3km/);
    expect(summary.notes).toMatch(/1\.5km/);
    expect(summary.notes).toContain("2");
    expect(summary.notes).toContain("1");
    expect(summary.notes).toContain("3");
  });

  it("POI 权重之和为 1", () => {
    const sum =
      POI_WEIGHTS.commercial1km +
      POI_WEIGHTS.hospital3km +
      POI_WEIGHTS.park1500m;
    expect(Math.abs(sum - 1)).toBeLessThanOrEqual(1e-12);
  });
});
