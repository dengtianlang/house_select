import type { PoiSummary, StarRating } from "../scoring/types";

/** POI 原始计数：按半径分组的配套设施数量。 */
export interface PoiCounts {
  /** 1km 内商超/菜场数量。 */
  commercial1km: number;
  /** 3km 内三甲/综合医院数量。 */
  hospital3km: number;
  /** 1.5km 内公园绿地数量。 */
  park1500m: number;
}

/** 各 POI 指标达到满分所需的计数上限。 */
export const POI_CAPS = {
  commercial1km: 8,
  hospital3km: 3,
  park1500m: 3,
} as const;

/** 各 POI 指标在便利度得分中的权重，合计为 1。 */
export const POI_WEIGHTS = {
  commercial1km: 0.45,
  hospital3km: 0.3,
  park1500m: 0.25,
} as const;

type PoiKey = keyof PoiCounts;

/**
 * 将单个计数值净化为非负整数：负值、NaN、Infinity 一律按 0 处理。
 */
function sanitizeCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/**
 * 计数 → 0–1 便利度得分，供星级换算与可解释文案复用。
 *
 * 规则：normalized_i = min(1, max(0, count_i) / cap_i)，
 * score = 0.45*n_commercial + 0.30*n_hospital + 0.25*n_park。
 */
export function poiStarScore(counts: PoiCounts): number {
  const keys: readonly PoiKey[] = [
    "commercial1km",
    "hospital3km",
    "park1500m",
  ];
  let score = 0;
  for (const key of keys) {
    const cap = POI_CAPS[key];
    const normalized = Math.min(1, sanitizeCount(counts[key]) / cap);
    score += POI_WEIGHTS[key] * normalized;
  }
  return score;
}

/**
 * 计数 → 星级 + 备注 + 原始计数；负值/非有限值按 0 处理。
 *
 * stars = clamp(round(1 + 4*score), 1, 5)，备注如实记录各项原始计数（含 0）。
 */
export function ratePoi(counts: PoiCounts): PoiSummary {
  const commercial1km = sanitizeCount(counts.commercial1km);
  const hospital3km = sanitizeCount(counts.hospital3km);
  const park1500m = sanitizeCount(counts.park1500m);

  const score = poiStarScore({ commercial1km, hospital3km, park1500m });
  const stars = Math.min(5, Math.max(1, Math.round(1 + 4 * score))) as StarRating;

  const notes = `1km 商超/菜场 ${commercial1km} 处；3km 三甲/综合医院 ${hospital3km} 家；1.5km 公园 ${park1500m} 处`;

  return {
    convenienceStars: stars,
    notes,
    counts: { commercial1km, hospital3km, park1500m },
  };
}
