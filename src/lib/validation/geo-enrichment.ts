import { z } from "zod";
import { idSchema, nonEmptyStringSchema } from "./common";
import { commuteResultSchema, nearestMetroSchema, poiSummarySchema } from "./geo";

export const geoStatusQuerySchema = z.object({
  includeTargets: z.enum(["0", "1"]).optional(),
});

export const enrichmentRequestSchema = z.object({
  scope: z.enum(["all", "missing_or_fallback", "plate"]).optional(),
  plateId: nonEmptyStringSchema.optional(),
  forceRefresh: z.boolean().optional(),
  overwriteManual: z.boolean().optional(),
  mode: z.enum(["auto", "fallback_only"]).optional(),
}).superRefine((value, ctx) => {
  if (value.scope === "plate" && !value.plateId) {
    ctx.addIssue({ code: "custom", message: "scope=plate 时必须提供 plateId", path: ["plateId"] });
  }
});

export const manualGeoPatchSchema = z.object({
  targetType: z.enum(["plate", "community"]),
  targetId: idSchema,
  commuteResult: commuteResultSchema.optional(),
  nearestMetro: nearestMetroSchema.optional(),
  poiSummary: poiSummarySchema.optional(),
}).superRefine((value, ctx) => {
  if (value.commuteResult === undefined && value.nearestMetro === undefined && value.poiSummary === undefined) {
    ctx.addIssue({ code: "custom", message: "至少需要提供一个可编辑字段（通勤/地铁/POI）", path: ["targetType"] });
  }
});

export const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2, "请输入至少 2 个字符").max(80, "搜索关键词过长"),
});

export type EnrichmentRequestInput = z.infer<typeof enrichmentRequestSchema>;
export type ManualGeoPatchInput = z.infer<typeof manualGeoPatchSchema>;
export type GeocodeQueryInput = z.infer<typeof geocodeQuerySchema>;
