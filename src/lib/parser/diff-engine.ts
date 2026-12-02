import type { NearestMetro } from "../scoring/types";
import type {
  DiffFieldGroup,
  DiffFieldItem,
  DiffFieldStatus,
  ExistingCommunitySnapshot,
  MetroCacheSnapshot,
  ParsedCommunityFields,
  WritableFieldKey,
} from "./types";

const FIELD_META: Record<
  WritableFieldKey,
  { label: string; group: DiffFieldGroup }
> = {
  avgPriceSqm: { label: "小区均价", group: "basic" },
  builtYear: { label: "建成年份", group: "basic" },
  buildingType: { label: "建筑形态", group: "basic" },
  propertyType: { label: "产权性质", group: "basic" },
  "qualityScores.plotRatio": { label: "容积率", group: "quality" },
  "qualityScores.parkingRatio": { label: "车位比", group: "quality" },
  "qualityScores.propertyFee": { label: "物业费（元/㎡/月）", group: "quality" },
  "qualityScores.heatingType": { label: "供暖方式", group: "quality" },
  "schoolCard.zoneName": { label: "学区片区", group: "school" },
  "schoolCard.riskTags": { label: "学区风险标签", group: "school" },
  "schoolCard.schoolsSummary": { label: "代表学校摘要", group: "school" },
  "schoolCard.policyNotes": { label: "入学政策备忘", group: "school" },
  pitfallTags: { label: "避坑标签", group: "pitfall" },
  nearestMetro: { label: "最近地铁", group: "geo" },
};

const FIELD_ORDER: WritableFieldKey[] = [
  "avgPriceSqm",
  "builtYear",
  "buildingType",
  "propertyType",
  "qualityScores.plotRatio",
  "qualityScores.parkingRatio",
  "qualityScores.propertyFee",
  "qualityScores.heatingType",
  "schoolCard.zoneName",
  "schoolCard.riskTags",
  "schoolCard.schoolsSummary",
  "schoolCard.policyNotes",
  "pitfallTags",
  "nearestMetro",
];

function isMissing(value: unknown): boolean {
  return value === null || value === undefined;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  if (
    a !== null &&
    b !== null &&
    typeof a === "object" &&
    typeof b === "object"
  ) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return a === b;
}

function dedupeUnion(existing: readonly string[], incoming: readonly string[]): string[] {
  const result: string[] = [];
  for (const value of [...existing, ...incoming]) {
    if (!result.includes(value)) result.push(value);
  }
  return result;
}

function baseItem(
  field: WritableFieldKey,
  status: DiffFieldStatus,
  oldValue: unknown,
  newValue: unknown,
  defaultChecked: boolean,
  protectedByManual: boolean,
  reason?: string,
): DiffFieldItem {
  const meta = FIELD_META[field];
  return {
    field,
    label: meta.label,
    group: meta.group,
    status,
    oldValue: oldValue ?? null,
    newValue,
    defaultChecked,
    protectedByManual,
    ...(reason === undefined ? {} : { reason }),
  };
}

function scalarItem(
  field: WritableFieldKey,
  newValue: unknown,
  oldValue: unknown,
  protectedByManual: boolean,
): DiffFieldItem {
  if (isMissing(oldValue)) {
    return baseItem(field, "add", null, newValue, true, false);
  }
  if (valuesEqual(oldValue, newValue)) {
    return baseItem(field, "unchanged", oldValue, oldValue, false, false);
  }
  return baseItem(
    field,
    "overwrite",
    oldValue,
    newValue,
    false,
    protectedByManual,
    protectedByManual
      ? "人工核定保护（默认不覆盖）"
      : "库内已有不同值，默认不覆盖",
  );
}

function values(snapshot: ExistingCommunitySnapshot | null) {
  const quality = snapshot?.qualityScores ?? null;
  const school = snapshot?.schoolCard ?? null;
  return {
    avgPriceSqm: snapshot?.avgPriceSqm,
    builtYear: snapshot?.builtYear,
    buildingType: snapshot?.buildingType,
    propertyType: snapshot?.propertyType,
    plotRatio: quality?.plotRatio,
    parkingRatio: quality?.parkingRatio,
    propertyFee: quality?.propertyFee,
    heatingType: quality?.heatingType,
    zoneName: school?.zoneName,
    riskTags: school?.riskTags ?? null,
    schoolsSummary: school?.schoolsSummary,
    policyNotes: school?.policyNotes,
    pitfallTags: snapshot?.pitfallTags ?? null,
  };
}

function tagArrayItem(
  field: WritableFieldKey,
  extracted: readonly string[],
  existing: readonly string[] | null,
  manualProtected: boolean,
  emptyIsConfirmed: boolean,
): DiffFieldItem {
  if (existing === null || existing === undefined) {
    return baseItem(field, "add", null, [...extracted], true, false);
  }

  if (existing.length === 0) {
    if (emptyIsConfirmed) {
      return baseItem(
        field,
        "overwrite",
        [],
        [...extracted],
        false,
        manualProtected,
        "已确认无硬伤，默认不破坏人工结论",
      );
    }
    return baseItem(field, "add", [], [...extracted], true, false);
  }

  const union = dedupeUnion(existing, extracted);
  if (union.length === existing.length) {
    return baseItem(field, "unchanged", [...existing], [...existing], false, false);
  }
  return baseItem(
    field,
    "add",
    [...existing],
    union,
    true,
    false,
    "合并保留既有标签并补全新标签",
  );
}

function metroItem(
  extracted: NearestMetro,
  metro: MetroCacheSnapshot | null,
): DiffFieldItem {
  const existing = metro?.nearestMetro ?? null;
  if (existing === null) {
    return baseItem("nearestMetro", "add", null, extracted, true, false);
  }
  if (valuesEqual(existing, extracted)) {
    return baseItem("nearestMetro", "unchanged", existing, existing, false, false);
  }

  const realSource = metro?.source === "amap" || metro?.source === "manual";
  return baseItem(
    "nearestMetro",
    "overwrite",
    existing,
    extracted,
    false,
    metro?.source === "manual",
    realSource
      ? "已有实测/人工地铁缓存，默认不覆盖"
      : "既有地铁缓存为估算值，确认后可更新",
  );
}

/**
 * 生成字段级 Diff 与默认勾选策略（纯函数，零数据库依赖）。
 * `snapshot = null` 表示新建小区，所有已抽取字段均为 add 且默认勾选。
 */
export function buildDiffFields(
  parsed: ParsedCommunityFields,
  snapshot: ExistingCommunitySnapshot | null,
  metroSnapshot: MetroCacheSnapshot | null = null,
): DiffFieldItem[] {
  const items: DiffFieldItem[] = [];
  const old = values(snapshot);
  const manual = snapshot?.dataSource === "manual";

  const scalarNew: Record<string, unknown> = {
    avgPriceSqm: parsed.avgPriceSqm,
    builtYear: parsed.builtYear,
    buildingType: parsed.buildingType,
    propertyType: parsed.propertyType,
    "qualityScores.plotRatio": parsed.qualityScores?.plotRatio,
    "qualityScores.parkingRatio": parsed.qualityScores?.parkingRatio,
    "qualityScores.propertyFee": parsed.qualityScores?.propertyFee,
    "qualityScores.heatingType": parsed.qualityScores?.heatingType,
    "schoolCard.zoneName": parsed.schoolCard?.zoneName,
    "schoolCard.schoolsSummary": parsed.schoolCard?.schoolsSummary,
    "schoolCard.policyNotes": parsed.schoolCard?.policyNotes,
  };

  const scalarOld: Record<string, unknown> = {
    avgPriceSqm: old.avgPriceSqm,
    builtYear: old.builtYear,
    buildingType: old.buildingType,
    propertyType: old.propertyType,
    "qualityScores.plotRatio": old.plotRatio,
    "qualityScores.parkingRatio": old.parkingRatio,
    "qualityScores.propertyFee": old.propertyFee,
    "qualityScores.heatingType": old.heatingType,
    "schoolCard.zoneName": old.zoneName,
    "schoolCard.schoolsSummary": old.schoolsSummary,
    "schoolCard.policyNotes": old.policyNotes,
  };

  const arrayNew = new Set<WritableFieldKey>([
    "schoolCard.riskTags",
    "pitfallTags",
    "nearestMetro",
  ]);

  for (const field of FIELD_ORDER) {
    if (arrayNew.has(field)) {
      if (field === "schoolCard.riskTags") {
        const extracted = parsed.schoolCard?.riskTags;
        if (extracted === undefined || extracted.length === 0) continue;
        items.push(
          tagArrayItem(field, extracted, old.riskTags, manual, false),
        );
        continue;
      }
      if (field === "pitfallTags") {
        const extracted = parsed.pitfallTags;
        if (extracted === undefined || extracted.length === 0) continue;
        items.push(tagArrayItem(field, extracted, old.pitfallTags, manual, true));
        continue;
      }
      const extractedMetro = parsed.nearestMetro;
      if (extractedMetro === undefined) continue;
      items.push(metroItem(extractedMetro, metroSnapshot));
      continue;
    }

    const newValue = scalarNew[field];
    if (newValue === undefined) continue;
    items.push(scalarItem(field, newValue, scalarOld[field], manual));
  }

  return items;
}
