import { z } from "zod";
import { WRITABLE_FIELD_KEYS } from "../parser/types";
import { idSchema } from "./common";

export const parserModeSchema = z.enum(["regex", "llm"]);

export const previewRequestSchema = z.object({
  rawText: z.string().trim().min(1, "文本不能为空").max(10_000, "文本长度不能超过 10000 字符"),
  mode: parserModeSchema.optional(),
  plateIdHint: z.string().trim().max(100).optional(),
  nameOverride: z.string().trim().max(100).optional(),
});

const qualityFieldsSchema = z
  .object({
    plotRatio: z.number().finite().nonnegative().optional(),
    parkingRatio: z.number().finite().nonnegative().optional(),
    propertyFee: z.number().finite().nonnegative().optional(),
    heatingType: z.string().trim().min(1).max(50).optional(),
  })
  .strip();

const schoolFieldsSchema = z
  .object({
    zoneName: z.string().trim().min(1).max(100).optional(),
    riskTags: z.array(z.string().trim().min(1).max(50)).optional(),
    schoolsSummary: z.string().trim().min(1).max(300).optional(),
    policyNotes: z.string().trim().min(1).max(300).optional(),
  })
  .strip();

const nearestMetroSchema = z
  .object({
    stationName: z.string().trim().min(1).max(50),
    distanceMeters: z.number().finite().nonnegative().max(50_000),
    lines: z.number().int().positive().max(10).optional(),
  })
  .strip();

/** commit 的 `fields` 名义复用 ParsedCommunityFields，但仅保留可写叶子并丢弃 identity/星级。 */
export const commitFieldsSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    plateNameHint: z.string().trim().min(1).max(100).optional(),
    plateIdHint: z.string().trim().min(1).max(100).optional(),
    avgPriceSqm: z.number().int().positive().optional(),
    builtYear: z.number().int().min(1900).max(2100).optional(),
    buildingType: z.string().trim().min(1).max(50).optional(),
    propertyType: z.string().trim().min(1).max(50).optional(),
    qualityScores: qualityFieldsSchema.optional(),
    schoolCard: schoolFieldsSchema.optional(),
    pitfallTags: z.array(z.string().trim().min(1).max(50)).optional(),
    nearestMetro: nearestMetroSchema.optional(),
  })
  .strip()
  .transform((value) => {
    // identity 字段与任何星级均由服务端剥除，不参与写入。
    const { name: _name, plateNameHint: _plate, plateIdHint: _plateId, ...leaves } =
      value;
    return leaves;
  });

export const selectedFieldsSchema = z.enum(WRITABLE_FIELD_KEYS);

export const commitRequestSchema = z
  .object({
    targetMode: z.enum(["create", "update"]),
    targetCommunityId: idSchema.optional(),
    plateId: idSchema,
    name: z.string().trim().min(1).max(100),
    fields: commitFieldsSchema,
    selectedFields: z.array(selectedFieldsSchema),
  })
  .superRefine((value, ctx) => {
    if (value.targetMode === "update" && value.targetCommunityId === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "更新小区时必须提供 targetCommunityId",
        path: ["targetCommunityId"],
      });
    }
    if (value.targetMode === "create") {
      if (value.fields.avgPriceSqm === undefined) {
        ctx.addIssue({
          code: "custom",
          message: "新建小区必须提供小区均价（avgPriceSqm）",
          path: ["fields", "avgPriceSqm"],
        });
      }
      if (!value.selectedFields.includes("avgPriceSqm")) {
        ctx.addIssue({
          code: "custom",
          message: "新建小区的小区均价必须包含在 selectedFields 中",
          path: ["selectedFields"],
        });
      }
    }
  });

export type PreviewRequestInput = z.infer<typeof previewRequestSchema>;
export type CommitRequestInput = z.infer<typeof commitRequestSchema>;
export type CommitFieldValuesInput = z.infer<typeof commitFieldsSchema>;
