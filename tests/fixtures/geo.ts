import type { GeoCachePayload } from "../../src/lib/scoring/types";

export function makeGeo(
  overrides: Partial<GeoCachePayload> = {},
): GeoCachePayload {
  const base: GeoCachePayload = {
    source: "fallback",
    commuteResult: {
      workplaces: [
        { workplaceId: "wp-wangjing", minutes: 15 },
        { workplaceId: "wp-guomao", minutes: 45 },
      ],
    },
    nearestMetro: {
      stationName: "测试地铁站",
      distanceMeters: 400,
      lines: 2,
    },
    poiSummary: { convenienceStars: 4 },
  };
  return { ...base, ...overrides };
}

export function makeEmptyGeo(): GeoCachePayload {
  return {
    source: null,
    commuteResult: null,
    nearestMetro: null,
    poiSummary: null,
  };
}
