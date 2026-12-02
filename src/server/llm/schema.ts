import { z } from "zod";
import type { ParsedCommunityFields } from "../../lib/parser/types";

/**
 * 上游 LLM JSON Schema：只接受客观字段，未知字段（含任何主观星级）由 `.strip()` 丢弃。
 */
export const llmExtractionSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    plateNameHint: z.string().trim().min(1).max(100).optional(),
    avgPriceSqm: z.number().int().positive().optional(),
    builtYear: z.number().int().min(1900).max(2100).optional(),
    buildingType: z.string().trim().min(1).max(50).optional(),
    propertyType: z.string().trim().min(1).max(50).optional(),
    qualityScores: z
      .object({
        plotRatio: z.number().finite().nonnegative().optional(),
        parkingRatio: z.number().finite().nonnegative().optional(),
        propertyFee: z.number().finite().nonnegative().optional(),
        heatingType: z.string().trim().min(1).max(50).optional(),
      })
      .strip()
      .optional(),
    schoolCard: z
      .object({
        zoneName: z.string().trim().min(1).max(100).optional(),
        riskTags: z.array(z.string().trim().min(1).max(50)).optional(),
        schoolsSummary: z.string().trim().min(1).max(300).optional(),
        policyNotes: z.string().trim().min(1).max(300).optional(),
      })
      .strip()
      .optional(),
    pitfallTags: z.array(z.string().trim().min(1).max(50)).optional(),
    nearestMetro: z
      .object({
        stationName: z.string().trim().min(1).max(50),
        distanceMeters: z.number().finite().nonnegative().max(50_000),
        lines: z.number().int().positive().max(10).optional(),
      })
      .strip()
      .optional(),
  })
  .strip();

export type LlmExtractionOutput = z.infer<typeof llmExtractionSchema>;

export function toParsedFields(output: LlmExtractionOutput): ParsedCommunityFields {
  // 显式重建对象，确保任何上游星级字段都不会混入。
  const parsed: ParsedCommunityFields = {};
  if (output.name !== undefined) parsed.name = output.name;
  if (output.plateNameHint !== undefined) parsed.plateNameHint = output.plateNameHint;
  if (output.avgPriceSqm !== undefined) parsed.avgPriceSqm = output.avgPriceSqm;
  if (output.builtYear !== undefined) parsed.builtYear = output.builtYear;
  if (output.buildingType !== undefined) parsed.buildingType = output.buildingType;
  if (output.propertyType !== undefined) parsed.propertyType = output.propertyType;
  if (output.qualityScores !== undefined) parsed.qualityScores = output.qualityScores;
  if (output.schoolCard !== undefined) parsed.schoolCard = output.schoolCard;
  if (output.pitfallTags !== undefined) parsed.pitfallTags = output.pitfallTags;
  if (output.nearestMetro !== undefined) parsed.nearestMetro = output.nearestMetro;
  return parsed;
}
