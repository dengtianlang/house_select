import { z } from "zod";
import { nonEmptyStringSchema, starRatingSchema } from "./common";

export const geoSourceSchema = z.enum(["amap", "fallback", "manual"]);

export const commuteResultSchema = z.object({
  workplaces: z.array(
    z.object({
      workplaceId: nonEmptyStringSchema,
      minutes: z.number().finite().nonnegative(),
    }),
  ),
});

export const nearestMetroSchema = z.object({
  stationName: nonEmptyStringSchema,
  distanceMeters: z.number().finite().nonnegative(),
  lines: z.number().int().min(1).optional(),
});

export const poiSummarySchema = z.object({
  convenienceStars: starRatingSchema,
  notes: z.string().trim().min(1).optional(),
  counts: z.object({
    commercial1km: z.number().int().nonnegative(),
    hospital3km: z.number().int().nonnegative(),
    park1500m: z.number().int().nonnegative(),
  }).optional(),
});

export const geoCachePayloadSchema = z.object({
  source: geoSourceSchema.nullable(),
  commuteResult: commuteResultSchema.nullable(),
  nearestMetro: nearestMetroSchema.nullable(),
  poiSummary: poiSummarySchema.nullable(),
});
