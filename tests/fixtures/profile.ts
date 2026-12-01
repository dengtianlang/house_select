import { PRESET_WEIGHTS } from "../../src/lib/scoring/constants";
import type {
  DimensionWeights,
  HardFilters,
  UserProfileDTO,
  Workplace,
} from "../../src/lib/scoring/types";

export const FIXTURE_NOW = Date.UTC(2026, 11, 1, 0, 0, 0);

const DEFAULT_WORKPLACES: Workplace[] = [
  {
    id: "wp-wangjing",
    name: "望京",
    lng: 116.47,
    lat: 39.996,
    mode: "transit",
    weight: 0.5,
  },
  {
    id: "wp-guomao",
    name: "国贸",
    lng: 116.461,
    lat: 39.909,
    mode: "transit",
    weight: 0.5,
  },
];

type ProfileOverrides = Partial<
  Omit<UserProfileDTO, "hardFilters" | "workplaces" | "weights">
> & {
  hardFilters?: Partial<HardFilters>;
  workplaces?: Workplace[];
  weights?: DimensionWeights;
};

export function makeProfile(overrides: ProfileOverrides = {}): UserProfileDTO {
  const base: UserProfileDTO = {
    id: "default",
    name: "测试画像",
    budgetMinWan: 500,
    budgetMaxWan: 800,
    targetAreaSqm: 70,
    downPaymentRatio: 0.3,
    downPaymentWan: null,
    loanYears: 30,
    interestRate: 3.5,
    maxMonthlyPay: 30000,
    preferredMinYear: 2010,
    workplaces: DEFAULT_WORKPLACES,
    weights: PRESET_WEIGHTS.commuter.weights,
    hardFilters: {
      maxCommuteMinutes: 75,
      allowedDistricts: [],
      minBuiltYear: null,
      excludedTags: [],
      excludedSchoolRiskTags: [],
    },
    createdAt: FIXTURE_NOW,
    updatedAt: FIXTURE_NOW,
  };

  return {
    ...base,
    ...overrides,
    hardFilters: {
      ...base.hardFilters,
      ...(overrides.hardFilters ?? {}),
    },
    workplaces: overrides.workplaces ?? base.workplaces,
    weights: overrides.weights ?? base.weights,
  };
}

export function makeProfileWithoutWorkplaces(): UserProfileDTO {
  return makeProfile({ workplaces: [] });
}

export function makeSingleWorkplaceProfile(
  overrides: ProfileOverrides = {},
): UserProfileDTO {
  return makeProfile({
    ...overrides,
    workplaces: [{ ...DEFAULT_WORKPLACES[0], weight: 0.7 }],
  });
}

export const WORKPLACES = DEFAULT_WORKPLACES;
