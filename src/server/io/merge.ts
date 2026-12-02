/**
 * CSV / Excel 导入合并纯逻辑。
 *
 * 本模块不读写数据库、不读取环境变量，仅做行值与既有记录的合并计算。
 * 合并语义（对应 plan.md §7）：
 * - 未提供（`undefined`）的列保留旧值，空字符串在解析层已归一为 `undefined`；
 * - 空数组 `[]` 是显式值，表示清空该字段（如 `pitfall_tags` 的 `NONE` / `无硬伤`）；
 * - 嵌套对象（potentialScores / schoolCard / qualityScores）按子字段合并；
 * - 更新既有行时 `dataSource` 永远保持旧值，新建行才写 `import`。
 */
import type {
  CommunityRow,
  PlateRow,
  communities,
  plates,
} from "@/lib/db/schema";
import type { CommunityImportRow, PlateImportRow } from "@/lib/validation/io";
import type {
  PotentialScores,
  QualityScores,
  SchoolCard,
  StarRating,
} from "@/lib/scoring/types";

/** 递归比较 JSON-like 值；对象按键集合逐键比较，不依赖 key 顺序。 */
export function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1) {
      if (!valuesEqual(a[index], b[index])) return false;
    }
    return true;
  }

  if (typeof a === "object" && typeof b === "object") {
    const aRecord = a as Record<string, unknown>;
    const bRecord = b as Record<string, unknown>;
    const aKeys = Object.keys(aRecord);
    const bKeys = Object.keys(bRecord);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(bRecord, key)) return false;
      if (!valuesEqual(aRecord[key], bRecord[key])) return false;
    }
    return true;
  }

  return false;
}

/** 合并板块潜力评分：仅覆盖行中已定义的子字段。 */
export function mergePotentialScores(
  existing: PotentialScores,
  row: PlateImportRow,
): { value: PotentialScores; changed: boolean } {
  const next: PotentialScores = { ...existing };
  let provided = false;

  if (row.industry_transit_stars !== undefined) {
    next.industryTransitStars = row.industry_transit_stars;
    provided = true;
  }
  if (row.industry_transit_rationale !== undefined) {
    next.industryTransitRationale = row.industry_transit_rationale;
    provided = true;
  }
  if (row.liquidity_supply_stars !== undefined) {
    next.liquiditySupplyStars = row.liquidity_supply_stars;
    provided = true;
  }
  if (row.liquidity_supply_rationale !== undefined) {
    next.liquiditySupplyRationale = row.liquidity_supply_rationale;
    provided = true;
  }

  // 无任何已定义入参时保持原对象引用，避免产生无意义的新对象。
  if (!provided) return { value: existing, changed: false };
  return { value: next, changed: !valuesEqual(existing, next) };
}

/** 合并学校卡片：既有为 null 时不因空行创建对象；有任一学校字段才生成对象。 */
export function mergeSchoolCard(
  existing: SchoolCard | null,
  row: {
    school_zone_name?: string;
    school_combo_rating?: StarRating;
    school_risk_tags?: string[];
    school_schools_summary?: string;
    school_policy_notes?: string;
  },
): { value: SchoolCard | null; changed: boolean } {
  const next: SchoolCard = { ...(existing ?? {}) };
  let provided = false;

  if (row.school_zone_name !== undefined) {
    next.zoneName = row.school_zone_name;
    provided = true;
  }
  if (row.school_combo_rating !== undefined) {
    next.comboRating = row.school_combo_rating;
    provided = true;
  }
  if (row.school_risk_tags !== undefined) {
    // 空数组 [] 是显式“清空风险标签”，不能被当作缺失。
    next.riskTags = row.school_risk_tags;
    provided = true;
  }
  if (row.school_schools_summary !== undefined) {
    next.schoolsSummary = row.school_schools_summary;
    provided = true;
  }
  if (row.school_policy_notes !== undefined) {
    next.policyNotes = row.school_policy_notes;
    provided = true;
  }

  if (!provided) return { value: existing, changed: false };
  return { value: next, changed: !valuesEqual(existing, next) };
}

/** 合并小区品质评分：仅覆盖行中已定义的子字段。 */
export function mergeQualityScores(
  existing: QualityScores | null,
  row: CommunityImportRow,
): { value: QualityScores | null; changed: boolean } {
  const next: QualityScores = { ...(existing ?? {}) };
  let provided = false;

  if (row.community_stars !== undefined) {
    next.communityStars = row.community_stars;
    provided = true;
  }
  if (row.community_rationale !== undefined) {
    next.communityRationale = row.community_rationale;
    provided = true;
  }
  if (row.plot_ratio !== undefined) {
    next.plotRatio = row.plot_ratio;
    provided = true;
  }
  if (row.parking_ratio !== undefined) {
    next.parkingRatio = row.parking_ratio;
    provided = true;
  }
  if (row.property_fee !== undefined) {
    next.propertyFee = row.property_fee;
    provided = true;
  }
  if (row.heating_type !== undefined) {
    next.heatingType = row.heating_type;
    provided = true;
  }

  if (!provided) return { value: existing, changed: false };
  return { value: next, changed: !valuesEqual(existing, next) };
}

/** 合并板块导入行，返回最终落库字段；changed 只比较业务字段，忽略 id/时间戳。 */
export function mergePlateImport(
  existing: PlateRow,
  row: PlateImportRow,
  target: { districtId: string; centerLng: number; centerLat: number },
): { changed: boolean; values: Record<string, unknown> } {
  const potentialScores = mergePotentialScores(
    existing.potentialScores,
    row,
  );
  const schoolCardDefault = mergeSchoolCard(existing.schoolCardDefault, row);

  const values: Record<string, unknown> = {
    name: row.name.trim(),
    districtId: target.districtId,
    centerLng: target.centerLng,
    centerLat: target.centerLat,
    coordSystem: "gcj02",
    avgPriceSqm: row.avg_price_sqm,
    potentialScores: potentialScores.value,
    schoolCardDefault: schoolCardDefault.value,
    // 标签：未提供保留原值；[] 为显式清空。
    tags: row.tags ?? existing.tags,
  };

  const previous = {
    name: existing.name,
    districtId: existing.districtId,
    centerLng: existing.centerLng,
    centerLat: existing.centerLat,
    coordSystem: existing.coordSystem,
    avgPriceSqm: existing.avgPriceSqm,
    potentialScores: existing.potentialScores,
    schoolCardDefault: existing.schoolCardDefault,
    tags: existing.tags,
  };

  return { changed: !valuesEqual(previous, values), values };
}

/** 合并小区导入行，返回最终落库字段；changed 只比较业务字段，忽略 id/时间戳。 */
export function mergeCommunityImport(
  existing: CommunityRow,
  row: CommunityImportRow,
  target: { plateId: string; lng: number | null; lat: number | null },
): { changed: boolean; values: Record<string, unknown> } {
  const qualityScores = mergeQualityScores(existing.qualityScores, row);
  const schoolCard = mergeSchoolCard(existing.schoolCard, row);

  const values: Record<string, unknown> = {
    name: row.name.trim(),
    plateId: target.plateId,
    isBenchmark: row.is_benchmark ?? existing.isBenchmark,
    lng: target.lng,
    lat: target.lat,
    coordSystem: "gcj02",
    avgPriceSqm: row.avg_price_sqm,
    builtYear: row.built_year ?? existing.builtYear,
    buildingType: row.building_type ?? existing.buildingType,
    propertyType: row.property_type ?? existing.propertyType,
    qualityScores: qualityScores.value,
    schoolCard: schoolCard.value,
    // null 表示未采集，[] 表示已确认没有硬伤，二者都需保留。
    pitfallTags: row.pitfall_tags ?? existing.pitfallTags,
    // 更新既有行时不改变数据来源。
    dataSource: existing.dataSource,
  };

  const previous = {
    name: existing.name,
    plateId: existing.plateId,
    isBenchmark: existing.isBenchmark,
    lng: existing.lng,
    lat: existing.lat,
    coordSystem: existing.coordSystem,
    avgPriceSqm: existing.avgPriceSqm,
    builtYear: existing.builtYear,
    buildingType: existing.buildingType,
    propertyType: existing.propertyType,
    qualityScores: existing.qualityScores,
    schoolCard: existing.schoolCard,
    pitfallTags: existing.pitfallTags,
    dataSource: existing.dataSource,
  };

  return { changed: !valuesEqual(previous, values), values };
}

/** 构造板块新建行：潜力评分与学校卡片从空值开始合并。 */
export function buildPlateInsert(
  id: string,
  row: PlateImportRow,
  target: { districtId: string; centerLng: number; centerLat: number },
): typeof plates.$inferInsert {
  const potentialScores = mergePotentialScores({}, row);
  const schoolCardDefault = mergeSchoolCard(null, row);

  return {
    id,
    districtId: target.districtId,
    name: row.name.trim(),
    centerLng: target.centerLng,
    centerLat: target.centerLat,
    coordSystem: "gcj02",
    avgPriceSqm: row.avg_price_sqm,
    potentialScores: potentialScores.value,
    schoolCardDefault: schoolCardDefault.value,
    tags: row.tags ?? [],
  };
}

/** 构造小区新建行：品质评分与学校卡片从空值开始合并，dataSource 标记为 import。 */
export function buildCommunityInsert(
  id: string,
  row: CommunityImportRow,
  target: { plateId: string; lng: number | null; lat: number | null },
): typeof communities.$inferInsert {
  const qualityScores = mergeQualityScores(null, row);
  const schoolCard = mergeSchoolCard(null, row);

  return {
    id,
    plateId: target.plateId,
    name: row.name.trim(),
    isBenchmark: row.is_benchmark ?? true,
    lng: target.lng,
    lat: target.lat,
    coordSystem: "gcj02",
    avgPriceSqm: row.avg_price_sqm,
    builtYear: row.built_year ?? null,
    buildingType: row.building_type ?? null,
    propertyType: row.property_type ?? null,
    qualityScores: qualityScores.value,
    schoolCard: schoolCard.value,
    // 未提供避坑标签时写 null（未采集），而非空数组。
    pitfallTags: row.pitfall_tags === undefined ? null : row.pitfall_tags,
    dataSource: "import",
  };
}
