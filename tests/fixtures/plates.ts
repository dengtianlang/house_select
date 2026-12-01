import type { PlateDTO } from "../../src/lib/scoring/types";
import { FIXTURE_NOW } from "./profile";

export function makePlate(overrides: Partial<PlateDTO> = {}): PlateDTO {
  const base: PlateDTO = {
    id: "plate-test",
    districtId: "district-chaoyang",
    name: "测试板块",
    centerLng: 116.47,
    centerLat: 39.996,
    coordSystem: "gcj02",
    avgPriceSqm: 95000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale: "测试产业吸附依据",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "测试流动性依据",
    },
    schoolCardDefault: {
      zoneName: "测试片区",
      comboRating: 4,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "测试代表校",
      policyNotes: "测试政策说明",
    },
    tags: [],
    createdAt: FIXTURE_NOW,
    updatedAt: FIXTURE_NOW,
  };
  return { ...base, ...overrides };
}

export function makePlateWithoutPotential(): PlateDTO {
  return makePlate({ potentialScores: {} });
}

export function makePlateWithoutSchoolCard(): PlateDTO {
  return makePlate({ schoolCardDefault: null });
}
