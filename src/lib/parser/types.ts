import type {
  CommunityDataSource,
  GeoSource,
  NearestMetro,
  QualityScores,
  SchoolCard,
} from "../scoring/types";

/**
 * 004 粘贴解析：纯共享类型。本文件不得依赖数据库、服务端模块或环境变量。
 */

/** 解析器只产出客观字段，不含任何主观星级（`communityStars` / `comboRating`）。 */
export interface ParsedCommunityFields {
  name?: string;
  plateNameHint?: string;
  plateIdHint?: string;
  avgPriceSqm?: number;
  builtYear?: number;
  buildingType?: string;
  propertyType?: string;
  qualityScores?: {
    plotRatio?: number;
    parkingRatio?: number;
    propertyFee?: number;
    heatingType?: string;
  };
  schoolCard?: {
    zoneName?: string;
    riskTags?: string[];
    schoolsSummary?: string;
    policyNotes?: string;
  };
  pitfallTags?: string[];
  nearestMetro?: NearestMetro;
}

/** 房源级信息仅用于预览摘要与均价反推，绝不写入 `listings`。 */
export interface ListingHints {
  totalPriceWan?: number;
  areaSqm?: number;
  layout?: string;
  tradeTags?: string[];
  derivedAvgPriceFormula?: string;
}

/** 字段 → 原文片段（用于预览定位）。 */
export type ParseEvidence = Record<string, string>;

export type DiffFieldGroup =
  | "basic"
  | "quality"
  | "school"
  | "pitfall"
  | "geo";

export type DiffFieldStatus = "add" | "overwrite" | "unchanged";

/** commit 的 `selectedFields` 白名单：字段名即可写叶子路径。 */
export const WRITABLE_FIELD_KEYS = [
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
] as const;

export type WritableFieldKey = (typeof WRITABLE_FIELD_KEYS)[number];

export interface DiffFieldItem {
  field: string;
  label: string;
  group: DiffFieldGroup;
  status: DiffFieldStatus;
  oldValue: unknown;
  newValue: unknown;
  defaultChecked: boolean;
  protectedByManual: boolean;
  reason?: string;
}

/** Diff 引擎输入：与 Drizzle Row 解耦的纯快照。 */
export interface ExistingCommunitySnapshot {
  id: string;
  plateId: string;
  name: string;
  dataSource: CommunityDataSource;
  avgPriceSqm: number;
  builtYear: number | null;
  buildingType: string | null;
  propertyType: string | null;
  qualityScores: QualityScores | null;
  schoolCard: SchoolCard | null;
  pitfallTags: string[] | null;
}

/** 当前 workplace_hash 下的地铁缓存快照（只读判断保护状态）。 */
export interface MetroCacheSnapshot {
  nearestMetro: NearestMetro | null;
  source: GeoSource | null;
}

export interface ParsePreviewResponse {
  engineUsed: "regex" | "llm";
  degradedFromLlm: boolean;
  degradeReason: string | null;
  resolvedPlate: { id: string; name: string; districtId: string } | null;
  matchedCommunity: {
    id: string;
    name: string;
    dataSource: string;
  } | null;
  targetMode: "create" | "update";
  parsed: ParsedCommunityFields;
  listingHints: ListingHints;
  evidence: ParseEvidence;
  diffFields: DiffFieldItem[];
  warnings: string[];
}

export type CommitFieldValues = ParsedCommunityFields;

export interface ParseCommitRequest {
  targetMode: "create" | "update";
  targetCommunityId?: string;
  plateId: string;
  name: string;
  fields: CommitFieldValues;
  selectedFields: WritableFieldKey[];
}

export interface ParseCommitResponse {
  communityId: string;
  targetMode: "create" | "update";
  appliedFields: string[];
  skippedFields: string[];
  metroCacheUpdated: boolean;
}

export interface ParserStatusResponse {
  llmConfigured: boolean;
  defaultMode: "regex";
  model: string | null;
  baseUrlHost: string | null;
}

/** 正则解析器返回值（可被 LLM 结果增强）。 */
export interface ParseRegexResult {
  parsed: ParsedCommunityFields;
  listingHints: ListingHints;
  evidence: ParseEvidence;
  warnings: string[];
}

export interface ParsedLlmExtraction extends ParsedCommunityFields {
  listingHints?: ListingHints;
}
