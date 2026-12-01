import type { CommunityDTO } from "../../src/lib/scoring/types";
import { FIXTURE_NOW } from "./profile";

export function makeCommunity(
  overrides: Partial<CommunityDTO> = {},
): CommunityDTO {
  const base: CommunityDTO = {
    id: "community-test",
    plateId: "plate-test",
    name: "测试小区",
    isBenchmark: true,
    lng: 116.472,
    lat: 39.998,
    coordSystem: "gcj02",
    avgPriceSqm: 75000,
    builtYear: 2010,
    buildingType: "板楼",
    propertyType: "商品房",
    qualityScores: {
      communityStars: 4,
      communityRationale: "测试社区品质依据",
    },
    schoolCard: {
      zoneName: "测试片区",
      comboRating: 4,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "测试代表校",
      policyNotes: "测试政策说明",
    },
    pitfallTags: [],
    dataSource: "manual",
    createdAt: FIXTURE_NOW,
    updatedAt: FIXTURE_NOW,
  };
  return { ...base, ...overrides };
}

export function makeMinimalCommunity(
  overrides: Partial<CommunityDTO> = {},
): CommunityDTO {
  return makeCommunity({
    id: "community-minimal",
    name: "极简小区",
    avgPriceSqm: 75000,
    builtYear: null,
    buildingType: null,
    propertyType: null,
    qualityScores: null,
    schoolCard: null,
    pitfallTags: null,
    lng: null,
    lat: null,
    ...overrides,
  });
}
