import { getDb, type HouseDb } from "../../lib/db/client";
import type { UserProfileDTO } from "../../lib/scoring/types";
import { DEFAULT_PROFILE_ID } from "../../lib/scoring/constants";
import {
  normalizeWeights,
  normalizeWorkplaces,
} from "../../lib/scoring/weights";
import {
  profilePatchSchema,
  userProfileSchema,
  type ProfilePatchInput,
} from "../../lib/validation/profile";
import { AppError } from "../errors";
import { parseInput } from "../parse";
import {
  findProfileRow,
  toUserProfileDTO,
  updateProfileRow,
} from "../repositories/profile-repository";

export function getProfile(
  id: string = DEFAULT_PROFILE_ID,
  db: HouseDb = getDb(),
): UserProfileDTO {
  const row = findProfileRow(db, id);
  if (row === undefined) {
    throw new AppError("NOT_FOUND", `画像不存在：${id}`);
  }
  return toUserProfileDTO(row);
}

export function updateProfile(
  patch: ProfilePatchInput,
  db: HouseDb = getDb(),
  id: string = DEFAULT_PROFILE_ID,
): UserProfileDTO {
  const parsedPatch = parseInput(profilePatchSchema, patch);
  const row = findProfileRow(db, id);
  if (row === undefined) {
    throw new AppError("NOT_FOUND", `画像不存在：${id}`);
  }

  const existing = toUserProfileDTO(row);
  const merged = {
    ...existing,
    ...parsedPatch,
    hardFilters: {
      ...existing.hardFilters,
      ...(parsedPatch.hardFilters ?? {}),
    },
    workplaces: parsedPatch.workplaces ?? existing.workplaces,
    weights: parsedPatch.weights ?? existing.weights,
  };

  const validated = parseInput(userProfileSchema, merged);
  const normalizedWorkplaces = normalizeWorkplaces(validated.workplaces);
  const normalizedWeights = normalizeWeights(validated.weights);

  const updated = updateProfileRow(db, id, {
    name: validated.name,
    budgetMinWan: validated.budgetMinWan,
    budgetMaxWan: validated.budgetMaxWan,
    targetAreaSqm: validated.targetAreaSqm,
    downPaymentRatio: validated.downPaymentRatio,
    downPaymentWan: validated.downPaymentWan,
    loanYears: validated.loanYears,
    interestRate: validated.interestRate,
    maxMonthlyPay: validated.maxMonthlyPay,
    preferredMinYear: validated.preferredMinYear,
    workplaces: normalizedWorkplaces,
    weights: normalizedWeights,
    hardFilters: validated.hardFilters,
  });

  if (updated === undefined) {
    throw new AppError("NOT_FOUND", `画像不存在：${id}`);
  }
  return toUserProfileDTO(updated);
}
