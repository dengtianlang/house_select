import { z } from "zod";
import { COORD_BOUNDS } from "../scoring/constants";

export const lngSchema = z
  .number()
  .finite()
  .min(COORD_BOUNDS.lngMin)
  .max(COORD_BOUNDS.lngMax);

export const latSchema = z
  .number()
  .finite()
  .min(COORD_BOUNDS.latMin)
  .max(COORD_BOUNDS.latMax);

export const coordSystemSchema = z.literal("gcj02");

export const starRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const positiveIntSchema = z.number().int().positive();

export const nonEmptyStringSchema = z.string().trim().min(1);

export const idSchema = z.string().trim().min(1);

export function refineCoordinatePair(
  value: { lng?: number | null; lat?: number | null },
  ctx: z.RefinementCtx,
): void {
  const hasLng = value.lng !== undefined && value.lng !== null;
  const hasLat = value.lat !== undefined && value.lat !== null;
  if (hasLng !== hasLat) {
    ctx.addIssue({
      code: "custom",
      message: "lng 与 lat 必须同时填写或同时留空",
      path: hasLng ? ["lat"] : ["lng"],
    });
  }
}
