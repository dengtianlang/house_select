import { z } from "zod";
import { dimensionWeightsSchema } from "./profile";

export const presetSchema = z.enum([
  "commuter",
  "school",
  "improvement",
  "asset",
]);

const booleanishQuery = z
  .union([z.boolean(), z.enum(["true", "false"]), z.enum(["1", "0"])])
  .transform((value) =>
    typeof value === "boolean" ? value : value === "true" || value === "1",
  );

export const profileIdSchema = z.string().trim().min(1).optional();

export const evaluationQuerySchema = z.object({
  preset: presetSchema.optional(),
  includeRejected: booleanishQuery.optional(),
  profileId: profileIdSchema,
});

export const evaluationBodySchema = z.object({
  profileId: profileIdSchema,
  preset: presetSchema.optional(),
  weights: dimensionWeightsSchema.optional(),
  includeRejected: z.boolean().optional(),
});

export type EvaluationQueryInput = z.infer<typeof evaluationQuerySchema>;
export type EvaluationBodyInput = z.infer<typeof evaluationBodySchema>;
