import { DIMENSION_KEYS, PRESET_WEIGHTS } from "./constants";
import type {
  DimensionWeights,
  PresetKey,
  UserProfileDTO,
  Workplace,
} from "./types";

function copyWeights(weights: DimensionWeights): DimensionWeights {
  return {
    potential: weights.potential,
    school: weights.school,
    quality: weights.quality,
    amenities: weights.amenities,
    finance: weights.finance,
  };
}

export function normalizeWeights(weights: DimensionWeights): DimensionWeights {
  const raw = copyWeights(weights);
  const sum = DIMENSION_KEYS.reduce((total, key) => total + raw[key], 0);
  if (!Number.isFinite(sum) || sum <= 0) {
    throw new Error("5 个维度权重不能全部为 0");
  }

  const normalized = {} as DimensionWeights;
  for (const key of DIMENSION_KEYS) {
    normalized[key] = Math.round((raw[key] / sum) * 10_000) / 100;
  }

  const roundedSum = DIMENSION_KEYS.reduce(
    (total, key) => total + normalized[key],
    0,
  );
  const correction = Math.round((100 - roundedSum) * 100) / 100;
  if (correction !== 0) {
    const targetKey = DIMENSION_KEYS.reduce((largest, key) =>
      normalized[key] > normalized[largest] ? key : largest,
    );
    normalized[targetKey] = Math.round((normalized[targetKey] + correction) * 100) / 100;
  }

  return normalized;
}

export function normalizeWorkplaces(workplaces: readonly Workplace[]): Workplace[] {
  if (workplaces.length === 0) {
    return [];
  }
  if (workplaces.length === 1) {
    return [{ ...workplaces[0], weight: 1 }];
  }

  const sum = workplaces.reduce((total, workplace) => total + workplace.weight, 0);
  if (!Number.isFinite(sum) || sum <= 0) {
    return workplaces.map((workplace) => ({ ...workplace, weight: 0.5 }));
  }
  return workplaces.map((workplace) => ({
    ...workplace,
    weight: Math.round((workplace.weight / sum) * 100_000) / 100_000,
  }));
}

export interface WeightOverrides {
  preset?: PresetKey;
  weights?: DimensionWeights;
}

export function resolveWeights(
  profile: Pick<UserProfileDTO, "weights">,
  overrides: WeightOverrides = {},
): DimensionWeights {
  if (overrides.weights) {
    return normalizeWeights(overrides.weights);
  }
  if (overrides.preset) {
    return normalizeWeights(PRESET_WEIGHTS[overrides.preset].weights);
  }
  return normalizeWeights(profile.weights);
}
