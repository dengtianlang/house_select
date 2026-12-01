import { z } from "zod";
import {
  coordSystemSchema,
  idSchema,
  latSchema,
  lngSchema,
  nonEmptyStringSchema,
  positiveIntSchema,
  starRatingSchema,
} from "./common";

export const schoolCardSchema = z.object({
  zoneName: z.string().trim().min(1).optional(),
  comboRating: starRatingSchema.optional(),
  riskTags: z.array(z.string().trim().min(1)).optional(),
  schoolsSummary: z.string().trim().min(1).optional(),
  policyNotes: z.string().trim().min(1).optional(),
});

function refineStarsNeedRationale(
  value: {
    industryTransitStars?: number;
    industryTransitRationale?: string;
    liquiditySupplyStars?: number;
    liquiditySupplyRationale?: string;
  },
  ctx: z.RefinementCtx,
): void {
  if (
    value.industryTransitStars !== undefined &&
    !value.industryTransitRationale?.trim()
  ) {
    ctx.addIssue({
      code: "custom",
      message: "填写产业轨道星级时必须提供 rationale 依据",
      path: ["industryTransitRationale"],
    });
  }
  if (
    value.liquiditySupplyStars !== undefined &&
    !value.liquiditySupplyRationale?.trim()
  ) {
    ctx.addIssue({
      code: "custom",
      message: "填写流动性星级时必须提供 rationale 依据",
      path: ["liquiditySupplyRationale"],
    });
  }
}

export const potentialScoresSchema = z
  .object({
    industryTransitStars: starRatingSchema.optional(),
    industryTransitRationale: z.string().trim().min(1).optional(),
    liquiditySupplyStars: starRatingSchema.optional(),
    liquiditySupplyRationale: z.string().trim().min(1).optional(),
  })
  .superRefine(refineStarsNeedRationale);

export const plateInputSchema = z.object({
  id: idSchema,
  name: nonEmptyStringSchema,
  districtId: idSchema,
  centerLng: lngSchema,
  centerLat: latSchema,
  coordSystem: coordSystemSchema.default("gcj02"),
  avgPriceSqm: positiveIntSchema,
  potentialScores: potentialScoresSchema,
  schoolCardDefault: schoolCardSchema.nullable().default(null),
  tags: z.array(z.string().trim().min(1)).default([]),
});
