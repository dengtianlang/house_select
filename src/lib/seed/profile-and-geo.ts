import { PRESET_WEIGHTS } from "../scoring/constants";
import { createWorkplaceHash } from "../scoring/workplace-hash";
import type {
  CommuteResult,
  NearestMetro,
  PoiSummary,
  StarRating,
  UserProfileDTO,
  Workplace,
} from "../scoring/types";
import { SEED_COMMUNITIES } from "./communities";
import { SEED_PLATES } from "./plates";

export const SEED_FETCHED_AT = Date.UTC(2026, 11, 1, 0, 0, 0);

export type DefaultProfileSeed = Omit<
  UserProfileDTO,
  "createdAt" | "updatedAt"
>;

export const DEFAULT_PROFILE_SEED: DefaultProfileSeed = {
  id: "default",
  name: "默认画像（望京/CBD 双职工）",
  budgetMinWan: 500,
  budgetMaxWan: 800,
  targetAreaSqm: 70,
  downPaymentRatio: 0.3,
  downPaymentWan: null,
  loanYears: 30,
  interestRate: 3.5,
  maxMonthlyPay: 30000,
  preferredMinYear: 2010,
  workplaces: [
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
  ],
  weights: PRESET_WEIGHTS.commuter.weights,
  hardFilters: {
    maxCommuteMinutes: 75,
    allowedDistricts: [],
    minBuiltYear: null,
    excludedTags: [],
    excludedSchoolRiskTags: [],
  },
};

export const DEFAULT_WORKPLACE_HASH = createWorkplaceHash(
  DEFAULT_PROFILE_SEED.workplaces,
);

interface PlateGeoBaseline {
  wangjingMinutes: number;
  guomaoMinutes: number;
  stationName: string;
  metroDistanceMeters: number;
  metroLines: number;
  poiStars: StarRating;
}

export const PLATE_GEO_BASELINES: Record<string, PlateGeoBaseline> = {
  "plate-wangjing": {
    wangjingMinutes: 15,
    guomaoMinutes: 45,
    stationName: "望京站",
    metroDistanceMeters: 520,
    metroLines: 2,
    poiStars: 4,
  },
  "plate-jiuxianqiao": {
    wangjingMinutes: 20,
    guomaoMinutes: 35,
    stationName: "将台站",
    metroDistanceMeters: 640,
    metroLines: 1,
    poiStars: 4,
  },
  "plate-taiyangong": {
    wangjingMinutes: 25,
    guomaoMinutes: 40,
    stationName: "太阳宫站",
    metroDistanceMeters: 430,
    metroLines: 2,
    poiStars: 4,
  },
  "plate-chaoqing": {
    wangjingMinutes: 35,
    guomaoMinutes: 30,
    stationName: "青年路站",
    metroDistanceMeters: 560,
    metroLines: 1,
    poiStars: 4,
  },
  "plate-beiyuan": {
    wangjingMinutes: 40,
    guomaoMinutes: 50,
    stationName: "北苑站",
    metroDistanceMeters: 700,
    metroLines: 1,
    poiStars: 3,
  },
  "plate-changying": {
    wangjingMinutes: 55,
    guomaoMinutes: 45,
    stationName: "常营站",
    metroDistanceMeters: 650,
    metroLines: 1,
    poiStars: 3,
  },
  "plate-shuangjing": {
    wangjingMinutes: 45,
    guomaoMinutes: 20,
    stationName: "双井站",
    metroDistanceMeters: 380,
    metroLines: 2,
    poiStars: 4,
  },
  "plate-yayuncun": {
    wangjingMinutes: 35,
    guomaoMinutes: 40,
    stationName: "安贞门站",
    metroDistanceMeters: 480,
    metroLines: 2,
    poiStars: 4,
  },
  "plate-hepingli": {
    wangjingMinutes: 45,
    guomaoMinutes: 35,
    stationName: "和平里北街站",
    metroDistanceMeters: 460,
    metroLines: 1,
    poiStars: 5,
  },
  "plate-chongwenmen": {
    wangjingMinutes: 50,
    guomaoMinutes: 30,
    stationName: "崇文门站",
    metroDistanceMeters: 350,
    metroLines: 2,
    poiStars: 4,
  },
  "plate-guangqumen": {
    wangjingMinutes: 50,
    guomaoMinutes: 30,
    stationName: "广渠门内站",
    metroDistanceMeters: 420,
    metroLines: 1,
    poiStars: 4,
  },
  "plate-dongzhimen": {
    wangjingMinutes: 40,
    guomaoMinutes: 30,
    stationName: "东直门站",
    metroDistanceMeters: 320,
    metroLines: 2,
    poiStars: 5,
  },
  "plate-yunhe": {
    wangjingMinutes: 70,
    guomaoMinutes: 65,
    stationName: "北关站",
    metroDistanceMeters: 600,
    metroLines: 1,
    poiStars: 4,
  },
  "plate-wuzixueyuan": {
    wangjingMinutes: 75,
    guomaoMinutes: 65,
    stationName: "物资学院路站",
    metroDistanceMeters: 720,
    metroLines: 1,
    poiStars: 3,
  },
  "plate-liyuan": {
    wangjingMinutes: 80,
    guomaoMinutes: 70,
    stationName: "梨园站",
    metroDistanceMeters: 680,
    metroLines: 1,
    poiStars: 3,
  },
  "plate-qinghe": {
    wangjingMinutes: 45,
    guomaoMinutes: 55,
    stationName: "上地站",
    metroDistanceMeters: 540,
    metroLines: 1,
    poiStars: 4,
  },
  "plate-lize": {
    wangjingMinutes: 55,
    guomaoMinutes: 45,
    stationName: "丽泽商务区站",
    metroDistanceMeters: 500,
    metroLines: 2,
    poiStars: 3,
  },
  "plate-yizhuang": {
    wangjingMinutes: 70,
    guomaoMinutes: 55,
    stationName: "荣京东街站",
    metroDistanceMeters: 620,
    metroLines: 1,
    poiStars: 3,
  },
};

export interface GeoSeedRow {
  id: string;
  targetType: "plate" | "community";
  targetId: string;
  workplaceHash: string;
  source: "fallback";
  commuteResult: CommuteResult;
  nearestMetro: NearestMetro;
  poiSummary: PoiSummary;
  fetchedAt: number;
}

function fallbackCommute(
  baseline: PlateGeoBaseline,
  tier: 1 | 2 | 3,
): CommuteResult {
  const offset = tier === 1 ? 0 : tier === 2 ? 3 : 6;
  return {
    workplaces: [
      {
        workplaceId: "wp-wangjing",
        minutes: baseline.wangjingMinutes + offset,
      },
      {
        workplaceId: "wp-guomao",
        minutes: baseline.guomaoMinutes + offset,
      },
    ],
  };
}

function communityPoiStars(
  baseline: PlateGeoBaseline,
  tier: 1 | 2 | 3,
): StarRating {
  if (tier === 1) {
    return Math.max(2, baseline.poiStars - 1) as StarRating;
  }
  return baseline.poiStars;
}

export function buildSeedGeoRows(): GeoSeedRow[] {
  const rows: GeoSeedRow[] = [];

  for (const plate of SEED_PLATES) {
    const baseline = PLATE_GEO_BASELINES[plate.id];
    if (!baseline) {
      throw new Error(`Missing geo baseline for ${plate.id}`);
    }
    rows.push({
      id: `geo-${DEFAULT_WORKPLACE_HASH}-plate-${plate.id}`,
      targetType: "plate",
      targetId: plate.id,
      workplaceHash: DEFAULT_WORKPLACE_HASH,
      source: "fallback",
      commuteResult: fallbackCommute(baseline, 1),
      nearestMetro: {
        stationName: baseline.stationName,
        distanceMeters: baseline.metroDistanceMeters,
        lines: baseline.metroLines,
      },
      poiSummary: { convenienceStars: baseline.poiStars },
      fetchedAt: SEED_FETCHED_AT,
    });
  }

  const metroDistanceByTier: Record<1 | 2 | 3, number> = {
    1: 1250,
    2: 720,
    3: 420,
  };

  for (const community of SEED_COMMUNITIES) {
    const baseline = PLATE_GEO_BASELINES[community.plateId];
    if (!baseline) {
      throw new Error(`Missing geo baseline for ${community.plateId}`);
    }
    rows.push({
      id: `geo-${DEFAULT_WORKPLACE_HASH}-community-${community.id}`,
      targetType: "community",
      targetId: community.id,
      workplaceHash: DEFAULT_WORKPLACE_HASH,
      source: "fallback",
      commuteResult: fallbackCommute(baseline, community.tier),
      nearestMetro: {
        stationName: baseline.stationName,
        distanceMeters: metroDistanceByTier[community.tier],
        lines: community.tier === 3 ? 2 : 1,
      },
      poiSummary: {
        convenienceStars: communityPoiStars(baseline, community.tier),
      },
      fetchedAt: SEED_FETCHED_AT,
    });
  }

  return rows;
}

export function getDefaultWorkplaces(): Workplace[] {
  return DEFAULT_PROFILE_SEED.workplaces;
}
