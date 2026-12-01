import { z } from "zod";
import {
  coordSystemSchema,
  idSchema,
  latSchema,
  lngSchema,
  nonEmptyStringSchema,
  positiveIntSchema,
  refineCoordinatePair,
  starRatingSchema,
} from "./common";
import { schoolCardSchema } from "./plate";

export const qualityScoresSchema = z
  .object({
    communityStars: starRatingSchema.optional(),
    communityRationale: z.string().trim().min(1).optional(),
    plotRatio: z.number().finite().nonnegative().optional(),
    parkingRatio: z.number().finite().nonnegative().optional(),
    propertyFee: z.number().finite().nonnegative().optional(),
    heatingType: z.string().trim().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.communityStars !== undefined &&
      !value.communityRationale?.trim()
    ) {
      ctx.addIssue({
        code: "custom",
        message: "填写社区品质星级时必须提供 rationale 依据",
        path: ["communityRationale"],
      });
    }
  });

export const pitfallTagsSchema = z
  .array(z.string().trim().min(1))
  .nullable();

const optionalFields = {
  isBenchmark: z.boolean().optional(),
  lng: lngSchema.nullable().optional(),
  lat: latSchema.nullable().optional(),
  coordSystem: coordSystemSchema.optional(),
  builtYear: z.number().int().min(1900).max(2100).nullable().optional(),
  buildingType: nonEmptyStringSchema.max(50).nullable().optional(),
  propertyType: nonEmptyStringSchema.max(50).nullable().optional(),
  qualityScores: qualityScoresSchema.nullable().optional(),
  schoolCard: schoolCardSchema.nullable().optional(),
  pitfallTags: pitfallTagsSchema.optional(),
};

export const communityCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    plateId: idSchema,
    avgPriceSqm: positiveIntSchema,
    ...optionalFields,
  })
  .superRefine(refineCoordinatePair);

export const communityUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  plateId: idSchema.optional(),
  avgPriceSqm: positiveIntSchema.optional(),
  ...optionalFields,
});

export type CommunityCreateInput = z.infer<typeof communityCreateSchema>;
export type CommunityUpdateInput = z.infer<typeof communityUpdateSchema>;
export type SchoolCardInput = z.infer<typeof schoolCardSchema>;
export type QualityScoresInput = z.infer<typeof qualityScoresSchema>;
