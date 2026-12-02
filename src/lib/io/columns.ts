import type { ImportEntity } from "./contracts";

/** 列值解析类型。 */
export type ColumnKind =
  | "text"
  | "integer"
  | "number"
  | "star"
  | "boolean"
  | "tags"
  | "coordSystem";

/** 稳定列定义：key 即规范列名，同时作为导出表头。 */
export interface ColumnDefinition {
  /** 规范列名，等同 header。 */
  key: string;
  /** 与 key 相同，CSV/Excel 导出表头。 */
  header: string;
  /** 中文/别名表头。 */
  aliases: string[];
  kind: ColumnKind;
  /** 新建导入时是否必填。 */
  requiredOnCreate: boolean;
}

/** 板块导入/导出列（规范名 = 表头）。 */
export const PLATE_COLUMNS: readonly ColumnDefinition[] = [
  {
    key: "name",
    header: "name",
    aliases: ["名称", "板块名称", "板块"],
    kind: "text",
    requiredOnCreate: true,
  },
  {
    key: "district_name",
    header: "district_name",
    aliases: ["行政区", "区县", "所属行政区"],
    kind: "text",
    requiredOnCreate: true,
  },
  {
    key: "center_lng",
    header: "center_lng",
    aliases: ["经度", "中心经度", "lng"],
    kind: "number",
    requiredOnCreate: true,
  },
  {
    key: "center_lat",
    header: "center_lat",
    aliases: ["纬度", "中心纬度", "lat"],
    kind: "number",
    requiredOnCreate: true,
  },
  {
    key: "coord_system",
    header: "coord_system",
    aliases: ["坐标系", "坐标系统"],
    kind: "coordSystem",
    requiredOnCreate: false,
  },
  {
    key: "avg_price_sqm",
    header: "avg_price_sqm",
    aliases: ["均价", "挂牌均价", "均价元每平"],
    kind: "integer",
    requiredOnCreate: true,
  },
  {
    key: "industry_transit_stars",
    header: "industry_transit_stars",
    aliases: ["产业轨道星级", "产业星级"],
    kind: "star",
    requiredOnCreate: false,
  },
  {
    key: "industry_transit_rationale",
    header: "industry_transit_rationale",
    aliases: ["产业依据", "产业轨道依据"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "liquidity_supply_stars",
    header: "liquidity_supply_stars",
    aliases: ["流动性星级"],
    kind: "star",
    requiredOnCreate: false,
  },
  {
    key: "liquidity_supply_rationale",
    header: "liquidity_supply_rationale",
    aliases: ["流动性依据"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "school_zone_name",
    header: "school_zone_name",
    aliases: ["学区片区", "片区"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "school_combo_rating",
    header: "school_combo_rating",
    aliases: ["小升初组合星级", "组合星级"],
    kind: "star",
    requiredOnCreate: false,
  },
  {
    key: "school_risk_tags",
    header: "school_risk_tags",
    aliases: ["学区风险标签", "政策风险标签"],
    kind: "tags",
    requiredOnCreate: false,
  },
  {
    key: "school_schools_summary",
    header: "school_schools_summary",
    aliases: ["代表学校", "学校备忘"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "school_policy_notes",
    header: "school_policy_notes",
    aliases: ["学区政策备注"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "tags",
    header: "tags",
    aliases: ["板块标签"],
    kind: "tags",
    requiredOnCreate: false,
  },
];

/** 小区导入/导出列（规范名 = 表头）。 */
export const COMMUNITY_COLUMNS: readonly ColumnDefinition[] = [
  {
    key: "name",
    header: "name",
    aliases: ["小区名称", "名称", "小区"],
    kind: "text",
    requiredOnCreate: true,
  },
  {
    key: "plate_name",
    header: "plate_name",
    aliases: ["所属板块", "板块", "板块名称"],
    kind: "text",
    requiredOnCreate: true,
  },
  {
    key: "district_name",
    header: "district_name",
    aliases: ["行政区", "区县"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "is_benchmark",
    header: "is_benchmark",
    aliases: ["是否标杆", "标杆"],
    kind: "boolean",
    requiredOnCreate: false,
  },
  {
    key: "lng",
    header: "lng",
    aliases: ["经度", "longitude"],
    kind: "number",
    requiredOnCreate: false,
  },
  {
    key: "lat",
    header: "lat",
    aliases: ["纬度", "latitude"],
    kind: "number",
    requiredOnCreate: false,
  },
  {
    key: "coord_system",
    header: "coord_system",
    aliases: ["坐标系"],
    kind: "coordSystem",
    requiredOnCreate: false,
  },
  {
    key: "avg_price_sqm",
    header: "avg_price_sqm",
    aliases: ["均价", "挂牌均价"],
    kind: "integer",
    requiredOnCreate: true,
  },
  {
    key: "built_year",
    header: "built_year",
    aliases: ["建成年份", "年份"],
    kind: "integer",
    requiredOnCreate: false,
  },
  {
    key: "building_type",
    header: "building_type",
    aliases: ["建筑类型"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "property_type",
    header: "property_type",
    aliases: ["产权类型", "产权"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "community_stars",
    header: "community_stars",
    aliases: ["社区品质星级"],
    kind: "star",
    requiredOnCreate: false,
  },
  {
    key: "community_rationale",
    header: "community_rationale",
    aliases: ["社区品质依据"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "plot_ratio",
    header: "plot_ratio",
    aliases: ["容积率"],
    kind: "number",
    requiredOnCreate: false,
  },
  {
    key: "parking_ratio",
    header: "parking_ratio",
    aliases: ["车位比"],
    kind: "number",
    requiredOnCreate: false,
  },
  {
    key: "property_fee",
    header: "property_fee",
    aliases: ["物业费"],
    kind: "number",
    requiredOnCreate: false,
  },
  {
    key: "heating_type",
    header: "heating_type",
    aliases: ["供暖方式", "采暖方式"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "school_zone_name",
    header: "school_zone_name",
    aliases: ["学区片区"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "school_combo_rating",
    header: "school_combo_rating",
    aliases: ["小升初组合星级"],
    kind: "star",
    requiredOnCreate: false,
  },
  {
    key: "school_risk_tags",
    header: "school_risk_tags",
    aliases: ["学区风险标签"],
    kind: "tags",
    requiredOnCreate: false,
  },
  {
    key: "school_schools_summary",
    header: "school_schools_summary",
    aliases: ["代表学校"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "school_policy_notes",
    header: "school_policy_notes",
    aliases: ["学区政策备注"],
    kind: "text",
    requiredOnCreate: false,
  },
  {
    key: "pitfall_tags",
    header: "pitfall_tags",
    aliases: ["避坑标签", "硬伤标签"],
    kind: "tags",
    requiredOnCreate: false,
  },
];

/** 表头规范化：去 BOM、trim、连续空白压成单个空格、ASCII 转小写。 */
export function normalizeHeader(rawHeader: string): string {
  return rawHeader
    .replace(/﻿/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function buildHeaderLookup(
  columns: readonly ColumnDefinition[],
): Map<string, ColumnDefinition> {
  const lookup = new Map<string, ColumnDefinition>();
  for (const column of columns) {
    lookup.set(normalizeHeader(column.key), column);
    for (const alias of column.aliases) {
      lookup.set(normalizeHeader(alias), column);
    }
  }
  return lookup;
}

const HEADER_LOOKUPS: Record<ImportEntity, Map<string, ColumnDefinition>> = {
  plates: buildHeaderLookup(PLATE_COLUMNS),
  communities: buildHeaderLookup(COMMUNITY_COLUMNS),
};

/** 返回实体的稳定列定义。 */
export function getColumns(entity: ImportEntity): readonly ColumnDefinition[] {
  return entity === "communities" ? COMMUNITY_COLUMNS : PLATE_COLUMNS;
}

/** 规范名或别名匹配（大小写不敏感、去 BOM/首尾空白）；未知表头返回 undefined。 */
export function resolveHeader(
  entity: ImportEntity,
  rawHeader: string,
): ColumnDefinition | undefined {
  return HEADER_LOOKUPS[entity].get(normalizeHeader(rawHeader));
}

/** 列值规范化错误：field 为规范列名。 */
export class ColumnNormalizationError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = "ColumnNormalizationError";
    this.field = field;
  }
}

/** 规范化后的单元格值。 */
export type ColumnValue = string | number | boolean | string[] | undefined;

const NONE_TAG_TOKENS = new Set(["none", "无硬伤", "no_pitfall"]);

/**
 * 标签列语义：空白 → undefined（保留原值）；NONE/无硬伤/none/no_pitfall → []
 * （显式清空）；否则按 | ; ； 、 分隔去重去空。
 */
export function normalizeTags(
  raw: string | null | undefined,
): string[] | undefined {
  if (raw == null) return undefined;
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  if (NONE_TAG_TOKENS.has(trimmed.toLowerCase())) return [];

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of trimmed.split(/[|;；、]/)) {
    const token = part.trim();
    if (token === "" || seen.has(token)) continue;
    seen.add(token);
    tokens.push(token);
  }
  return tokens;
}

function isBlankValue(
  raw: string | number | boolean | null | undefined,
): raw is null | undefined {
  return raw == null || (typeof raw === "string" && raw.trim() === "");
}

function toNumericText(raw: string | number | boolean): string {
  return String(raw).replace(/[,，\s]/g, "");
}

function parseInteger(column: ColumnDefinition, raw: string | number | boolean): number {
  const text = toNumericText(raw);
  const value = Number(text);
  if (text === "" || !Number.isFinite(value) || !Number.isInteger(value)) {
    throw new ColumnNormalizationError(column.key, "必须为整数");
  }
  return value;
}

function parseNumber(column: ColumnDefinition, raw: string | number | boolean): number {
  const text = toNumericText(raw);
  const value = Number(text);
  if (text === "" || !Number.isFinite(value)) {
    throw new ColumnNormalizationError(column.key, "必须为数字");
  }
  return value;
}

const BOOLEAN_VALUES = new Map<string, boolean>([
  ["true", true],
  ["1", true],
  ["是", true],
  ["yes", true],
  ["false", false],
  ["0", false],
  ["否", false],
  ["no", false],
]);

const COORD_SYSTEMS = new Set(["gcj02", "wgs84", "bd09"]);

/** 空白/纯空白 → undefined；按 kind 解析，非法抛 ColumnNormalizationError（中文）。 */
export function normalizeCellValue(
  column: ColumnDefinition,
  raw: string | number | boolean | null | undefined,
): ColumnValue {
  if (isBlankValue(raw)) return undefined;

  switch (column.kind) {
    case "text": {
      const text = String(raw).trim();
      return text === "" ? undefined : text;
    }
    case "integer":
      return parseInteger(column, raw);
    case "number":
      return parseNumber(column, raw);
    case "star": {
      const value = parseInteger(column, raw);
      if (value < 1 || value > 5) {
        throw new ColumnNormalizationError(
          column.key,
          "星级必须为 1–5 的整数",
        );
      }
      return value;
    }
    case "boolean": {
      const text = String(raw).trim().toLowerCase();
      const value = BOOLEAN_VALUES.get(text);
      if (value === undefined) {
        throw new ColumnNormalizationError(
          column.key,
          "必须为是/否（true/false）",
        );
      }
      return value;
    }
    case "coordSystem": {
      const text = String(raw).trim().toLowerCase();
      if (!COORD_SYSTEMS.has(text)) {
        throw new ColumnNormalizationError(
          column.key,
          "坐标系仅支持 gcj02 / wgs84 / bd09",
        );
      }
      return text;
    }
    case "tags":
      return normalizeTags(typeof raw === "string" ? raw : String(raw));
  }
}
