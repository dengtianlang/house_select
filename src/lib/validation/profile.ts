import { z } from "zod";
import {
  idSchema,
  latSchema,
  lngSchema,
  nonEmptyStringSchema,
} from "./common";

export const workplaceSchema = z.object({
  id: idSchema,
  name: nonEmptyStringSchema,
  lng: lngSchema,
  lat: latSchema,
  mode: z.enum(["transit", "driving"]),
  weight: z.number().finite().nonnegative(),
});

export const dimensionWeightsSchema = z
  .object({
    potential: z.number().finite().nonnegative(),
    school: z.number().finite().nonnegative(),
    quality: z.number().finite().nonnegative(),
    amenities: z.number().finite().nonnegative(),
    finance: z.number().finite().nonnegative(),
  })
  .superRefine((value, ctx) => {
    const sum =
      value.potential +
      value.school +
      value.quality +
      value.amenities +
      value.finance;
    if (sum <= 0) {
      ctx.addIssue({
        code: "custom",
        message: "5 个维度权重不能全部为 0",
      });
    }
  });

export const hardFiltersSchema = z.object({
  maxCommuteMinutes: z.number().finite().positive().nullable().default(null),
  allowedDistricts: z.array(z.string().trim().min(1)).default([]),
  minBuiltYear: z.number().int().min(1900).max(2100).nullable().default(null),
  excludedTags: z.array(z.string().trim().min(1)).default([]),
  excludedSchoolRiskTags: z.array(z.string().trim().min(1)).default([]),
});

const userProfileBaseSchema = z.object({
  id: idSchema.default("default"),
  name: nonEmptyStringSchema,
  budgetMinWan: z.number().int().nonnegative().nullable().default(null),
  budgetMaxWan: z.number().int().positive(),
  targetAreaSqm: z.number().finite().positive(),
  downPaymentRatio: z.number().finite().min(0).max(1).default(0.3),
  downPaymentWan: z.number().finite().nonnegative().nullable().default(null),
  loanYears: z.number().int().positive().default(30),
  interestRate: z.number().finite().min(0).max(20).default(3.5),
  maxMonthlyPay: z.number().finite().positive(),
  preferredMinYear: z.number().int().min(1900).max(2100).default(2010),
  workplaces: z.array(workplaceSchema).max(2).default([]),
  weights: dimensionWeightsSchema,
  hardFilters: hardFiltersSchema,
});

function refineBudget(
  value: { budgetMinWan?: number | null; budgetMaxWan?: number | null },
  ctx: z.RefinementCtx,
): void {
  if (
    value.budgetMinWan !== undefined &&
    value.budgetMinWan !== null &&
    value.budgetMaxWan !== undefined &&
    value.budgetMaxWan !== null &&
    value.budgetMinWan > value.budgetMaxWan
  ) {
    ctx.addIssue({
      code: "custom",
      message: "预算下限不能大于预算上限",
      path: ["budgetMinWan"],
    });
  }
}

export const userProfileSchema = userProfileBaseSchema.superRefine(refineBudget);

export const profilePatchSchema = z
  .object({
    name: nonEmptyStringSchema.optional(),
    budgetMinWan: z.number().int().nonnegative().nullable().optional(),
    budgetMaxWan: z.number().int().positive().optional(),
    targetAreaSqm: z.number().finite().positive().optional(),
    downPaymentRatio: z.number().finite().min(0).max(1).optional(),
    downPaymentWan: z.number().finite().nonnegative().nullable().optional(),
    loanYears: z.number().int().positive().optional(),
    interestRate: z.number().finite().min(0).max(20).optional(),
    maxMonthlyPay: z.number().finite().positive().optional(),
    preferredMinYear: z.number().int().min(1900).max(2100).optional(),
    workplaces: z.array(workplaceSchema).max(2).optional(),
    weights: dimensionWeightsSchema.optional(),
    hardFilters: hardFiltersSchema.partial().optional(),
  })
  .superRefine(refineBudget);

export type UserProfileInput = z.infer<typeof userProfileSchema>;
export type ProfilePatchInput = z.infer<typeof profilePatchSchema>;
export type WorkplaceInput = z.infer<typeof workplaceSchema>;
export type DimensionWeightsInput = z.infer<typeof dimensionWeightsSchema>;
export type HardFiltersInput = z.infer<typeof hardFiltersSchema>;
