import { z } from "zod";
import {
  getColumns,
} from "../io/columns";
import type { ImportEntity, ImportRowError } from "../io/contracts";
import {
  nonEmptyStringSchema,
  positiveIntSchema,
  refineCoordinatePair,
  starRatingSchema,
} from "./common";

/** 导入实体：板块 / 小区。 */
export const importEntitySchema = z.enum(["plates", "communities"]);

/** 模板文件格式。 */
export const templateFormatSchema = z.enum(["csv", "xlsx"]);

/** multipart 文本布尔："true"/"1" → true；"false"/"0" → false；其余报错。 */
export const formBooleanSchema = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

/** 导入表单元信息（multipart 文本字段）。 */
export const importFormMetaSchema = z.object({
  entity: importEntitySchema,
  dryRun: formBooleanSchema,
  format: templateFormatSchema.optional(),
});

/** 导入行允许的坐标系统输入；落库前统一转换为 GCJ-02。 */
export const COORD_SYSTEM_INPUTS = ["gcj02", "wgs84", "bd09"] as const;

export const coordSystemInputSchema = z.enum(COORD_SYSTEM_INPUTS);

export type CoordSystemInput = (typeof COORD_SYSTEM_INPUTS)[number];
export type StarRating = z.infer<typeof starRatingSchema>;

const tagListSchema = z.array(z.string().trim().min(1));

function refineStarsNeedRationale(
  value: {
    stars: StarRating | undefined;
    rationale: string | undefined;
    starsField: string;
    rationaleField: string;
    message: string;
  },
  ctx: z.RefinementCtx,
): void {
  if (value.stars !== undefined && !value.rationale?.trim()) {
    ctx.addIssue({
      code: "custom",
      message: value.message,
      path: [value.rationaleField],
    });
  }
}

/** 板块坐标必须成对：本地板块列为 center_lng / center_lat。 */
function refinePlateCoordinatePair(
  value: { center_lng?: number; center_lat?: number },
  ctx: z.RefinementCtx,
): void {
  const hasLng = value.center_lng !== undefined;
  const hasLat = value.center_lat !== undefined;
  if (hasLng !== hasLat) {
    ctx.addIssue({
      code: "custom",
      message: "中心经度与中心纬度必须同时填写或同时留空",
      path: hasLng ? ["center_lat"] : ["center_lng"],
    });
  }
}

/** 板块导入行：规范列为 columns.ts 的 key（snake_case）。 */
export interface PlateImportRow {
  name: string;
  district_name: string;
  center_lng: number;
  center_lat: number;
  coord_system?: CoordSystemInput;
  avg_price_sqm: number;
  industry_transit_stars?: StarRating;
  industry_transit_rationale?: string;
  liquidity_supply_stars?: StarRating;
  liquidity_supply_rationale?: string;
  school_zone_name?: string;
  school_combo_rating?: StarRating;
  school_risk_tags?: string[];
  school_schools_summary?: string;
  school_policy_notes?: string;
  tags?: string[];
}

/** 小区导入行：规范列为 columns.ts 的 key（snake_case）。 */
export interface CommunityImportRow {
  name: string;
  plate_name: string;
  district_name?: string;
  is_benchmark?: boolean;
  lng?: number;
  lat?: number;
  coord_system?: CoordSystemInput;
  avg_price_sqm: number;
  built_year?: number;
  building_type?: string;
  property_type?: string;
  community_stars?: StarRating;
  community_rationale?: string;
  plot_ratio?: number;
  parking_ratio?: number;
  property_fee?: number;
  heating_type?: string;
  school_zone_name?: string;
  school_combo_rating?: StarRating;
  school_risk_tags?: string[];
  school_schools_summary?: string;
  school_policy_notes?: string;
  pitfall_tags?: string[];
}

const plateImportRowBaseSchema = z
  .object({
    name: nonEmptyStringSchema,
    district_name: nonEmptyStringSchema,
    center_lng: z.number().finite(),
    center_lat: z.number().finite(),
    coord_system: coordSystemInputSchema.optional(),
    avg_price_sqm: positiveIntSchema,
    industry_transit_stars: starRatingSchema.optional(),
    industry_transit_rationale: nonEmptyStringSchema.optional(),
    liquidity_supply_stars: starRatingSchema.optional(),
    liquidity_supply_rationale: nonEmptyStringSchema.optional(),
    school_zone_name: nonEmptyStringSchema.optional(),
    school_combo_rating: starRatingSchema.optional(),
    school_risk_tags: tagListSchema.optional(),
    school_schools_summary: nonEmptyStringSchema.optional(),
    school_policy_notes: nonEmptyStringSchema.optional(),
    tags: tagListSchema.optional(),
  })
  .superRefine((value, ctx) => {
    refinePlateCoordinatePair(value, ctx);
    refineStarsNeedRationale(
      {
        stars: value.industry_transit_stars,
        rationale: value.industry_transit_rationale,
        starsField: "industry_transit_stars",
        rationaleField: "industry_transit_rationale",
        message: "填写产业轨道星级时必须填写产业依据",
      },
      ctx,
    );
    refineStarsNeedRationale(
      {
        stars: value.liquidity_supply_stars,
        rationale: value.liquidity_supply_rationale,
        starsField: "liquidity_supply_stars",
        rationaleField: "liquidity_supply_rationale",
        message: "填写流动性星级时必须填写流动性依据",
      },
      ctx,
    );
  });

export const plateImportRowSchema: z.ZodType<PlateImportRow> =
  plateImportRowBaseSchema;

const communityImportRowBaseSchema = z
  .object({
    name: nonEmptyStringSchema,
    plate_name: nonEmptyStringSchema,
    district_name: nonEmptyStringSchema.optional(),
    is_benchmark: z.boolean().optional(),
    lng: z.number().finite().optional(),
    lat: z.number().finite().optional(),
    coord_system: coordSystemInputSchema.optional(),
    avg_price_sqm: positiveIntSchema,
    built_year: z.number().int().min(1900).max(2100).optional(),
    building_type: nonEmptyStringSchema.optional(),
    property_type: nonEmptyStringSchema.optional(),
    community_stars: starRatingSchema.optional(),
    community_rationale: nonEmptyStringSchema.optional(),
    plot_ratio: z.number().finite().nonnegative().optional(),
    parking_ratio: z.number().finite().nonnegative().optional(),
    property_fee: z.number().finite().nonnegative().optional(),
    heating_type: nonEmptyStringSchema.optional(),
    school_zone_name: nonEmptyStringSchema.optional(),
    school_combo_rating: starRatingSchema.optional(),
    school_risk_tags: tagListSchema.optional(),
    school_schools_summary: nonEmptyStringSchema.optional(),
    school_policy_notes: nonEmptyStringSchema.optional(),
    pitfall_tags: tagListSchema.optional(),
  })
  .superRefine((value, ctx) => {
    refineCoordinatePair(value, ctx);
    refineStarsNeedRationale(
      {
        stars: value.community_stars,
        rationale: value.community_rationale,
        starsField: "community_stars",
        rationaleField: "community_rationale",
        message: "填写社区品质星级时必须填写社区品质依据",
      },
      ctx,
    );
  });

export const communityImportRowSchema: z.ZodType<CommunityImportRow> =
  communityImportRowBaseSchema;

/** 选择实体对应行 schema。 */
export function importRowSchemaFor(
  entity: ImportEntity,
): z.ZodType<PlateImportRow | CommunityImportRow> {
  return entity === "communities"
    ? communityImportRowSchema
    : plateImportRowSchema;
}

function isMissingCreateValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (typeof value === "number") return !Number.isFinite(value);
  return false;
}

/** 依据 columns.ts 的 requiredOnCreate 返回缺失必填字段（用于“新建行”判定）。 */
export function missingCreateFields(
  entity: ImportEntity,
  row: Record<string, unknown>,
): string[] {
  return getColumns(entity)
    .filter((column) => column.requiredOnCreate)
    .filter((column) => isMissingCreateValue(row[column.key]))
    .map((column) => column.key);
}

/** Zod 默认英文提示 → 中文；自定义（custom）提示原样保留。 */
function localizeIssueMessage(issue: z.ZodIssue): string {
  switch (issue.code) {
    case "too_small":
      return "数值或长度低于允许下限";
    case "too_big":
      return "数值或长度超过允许上限";
    case "invalid_type":
      return "字段类型不正确";
    case "invalid_value":
      return "字段取值不在允许范围内";
    case "invalid_format":
      return "字段格式不正确";
    case "invalid_union":
      return "字段取值不符合任一允许格式";
    default:
      return issue.message;
  }
}

/** ZodError → ImportRowError[]（field 取 path 首段，message 为中文提示），row 由调用方传入。 */
export function zodIssuesToRowErrors(
  error: z.ZodError,
  row: number,
): ImportRowError[] {
  return error.issues.map((issue) => {
    const first = issue.path[0];
    return {
      row,
      field: first === undefined ? "file" : String(first),
      message: localizeIssueMessage(issue),
    };
  });
}
