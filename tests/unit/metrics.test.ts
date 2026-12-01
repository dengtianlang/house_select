import { describe, expect, it } from "vitest";
import { computeMetricResults } from "@/lib/scoring/metrics";
import type { MetricKey, MetricResult } from "@/lib/scoring/types";
import { makeCommunity, makeMinimalCommunity } from "../fixtures/communities";
import { makeContext } from "../fixtures/context";
import { makeEmptyGeo, makeGeo } from "../fixtures/geo";
import { makePlate, makePlateWithoutSchoolCard } from "../fixtures/plates";
import {
  makeProfile,
  makeSingleWorkplaceProfile,
} from "../fixtures/profile";

function byKey(metrics: MetricResult[], key: MetricKey): MetricResult {
  const found = metrics.find((metric) => metric.key === key);
  if (!found) throw new Error(`Metric not found: ${key}`);
  return found;
}

describe("12 项指标映射", () => {
  it("星级 1/3/5 映射到 20/60/100", () => {
    for (const [stars, expected] of [
      [1, 20],
      [3, 60],
      [5, 100],
    ] as const) {
      const context = makeContext({
        plate: makePlate({
          potentialScores: {
            industryTransitStars: stars,
            industryTransitRationale: "依据",
          },
        }),
      });
      expect(
        byKey(computeMetricResults(context), "potential.industry_transit").score,
      ).toBe(expected);
    }
  });

  it("房龄桶与建筑/产权修正", () => {
    const profile = makeProfile({ preferredMinYear: 2015 });
    const noModifiers = (builtYear: number) =>
      makeCommunity({ builtYear, buildingType: null, propertyType: null });

    for (const [year, expected] of [
      [2015, 95],
      [2005, 75],
      [2000, 55],
      [1990, 45],
    ] as const) {
      const metrics = computeMetricResults(
        makeContext({ profile, community: noModifiers(year) }),
      );
      expect(byKey(metrics, "quality.building_age").score).toBe(expected);
    }

    const towerPublic = computeMetricResults(
      makeContext({
        profile,
        community: makeCommunity({
          builtYear: 2015,
          buildingType: "塔楼",
          propertyType: "公房",
        }),
      }),
    );
    expect(byKey(towerPublic, "quality.building_age").score).toBe(85);

    const boardCommercial = computeMetricResults(
      makeContext({
        profile,
        community: makeCommunity({
          builtYear: 2015,
          buildingType: "板楼",
          propertyType: "商品房",
        }),
      }),
    );
    expect(byKey(boardCommercial, "quality.building_age").score).toBe(100);
  });

  it("避坑标签：null 缺失、[] 满分、微瑕扣分、否决标签不扣分", () => {
    const nullTags = computeMetricResults(
      makeContext({ community: makeCommunity({ pitfallTags: null }) }),
    );
    expect(byKey(nullTags, "quality.pitfall_hardship").score).toBeNull();

    const emptyTags = computeMetricResults(
      makeContext({ community: makeCommunity({ pitfallTags: [] }) }),
    );
    expect(byKey(emptyTags, "quality.pitfall_hardship").score).toBe(100);

    const minorPlusVeto = computeMetricResults(
      makeContext({
        community: makeCommunity({
          pitfallTags: ["临主干道", "车位紧张", "无电梯"],
        }),
      }),
    );
    // 2 项微瑕 × 15 + 1 项重度硬伤 × 20 = 50
    expect(byKey(minorPlusVeto, "quality.pitfall_hardship").score).toBe(50);

    const vetoOnly = computeMetricResults(
      makeContext({
        community: makeCommunity({ pitfallTags: ["临高架", "无电梯"] }),
      }),
    );
    // 未勾选为一票否决的重度硬伤也必须扣分：100 - 2 × 20 = 60
    expect(byKey(vetoOnly, "quality.pitfall_hardship").score).toBe(60);

    const floor = computeMetricResults(
      makeContext({
        community: makeCommunity({
          pitfallTags: [
            "临主干道",
            "无明显人车分流",
            "自采暖成本高",
            "车位紧张",
            "物业口碑差",
            "噪音明显",
            "临高架",
            "无电梯",
          ],
        }),
      }),
    );
    expect(byKey(floor, "quality.pitfall_hardship").score).toBe(20);
  });

  it("学区政策确定性采用最保守已知标签并支持占用降档", () => {
    const cases: Array<[string[], number | null]> = [
      [["单校确定"], 95],
      [["九年一贯"], 95],
      [["稳健多校派位"], 75],
      [["高滑档风险"], 40],
      [["稳健多校派位", "六年一学位已占用"], 60],
      [[], null],
      [["未知标签"], null],
    ];

    for (const [riskTags, expected] of cases) {
      const metrics = computeMetricResults(
        makeContext({
          community: makeCommunity({
            schoolCard: { zoneName: "测试", riskTags },
          }),
        }),
      );
      expect(byKey(metrics, "school.policy_certainty").score).toBe(expected);
    }
  });

  it("学区卡片缺失字段独立继承板块默认卡片", () => {
    const metrics = computeMetricResults(
      makeContext({
        community: makeCommunity({ schoolCard: null }),
        plate: makePlate({
          schoolCardDefault: {
            comboRating: 4,
            riskTags: ["稳健多校派位"],
            schoolsSummary: "板块默认校",
          },
        }),
      }),
    );
    expect(byKey(metrics, "school.combo_quality").score).toBe(80);
    expect(byKey(metrics, "school.policy_certainty").score).toBe(75);
    expect(byKey(metrics, "school.combo_quality").inheritedFrom).toBe("plate");

    const noCard = computeMetricResults(
      makeContext({
        community: makeCommunity({ schoolCard: null }),
        plate: makePlateWithoutSchoolCard(),
      }),
    );
    expect(byKey(noCard, "school.combo_quality").score).toBeNull();
    expect(byKey(noCard, "school.policy_certainty").score).toBeNull();
  });

  it("通勤分段：0.5T / T / 超过 T", () => {
    const profile = makeSingleWorkplaceProfile({
      hardFilters: { maxCommuteMinutes: 60 },
    });

    for (const [minutes, expected] of [
      [30, 100],
      [45, 80],
      [60, 60],
      [61, 20],
    ] as const) {
      const metrics = computeMetricResults(
        makeContext({
          profile,
          geo: makeGeo({
            commuteResult: {
              workplaces: [{ workplaceId: "wp-wangjing", minutes }],
            },
          }),
        }),
      );
      expect(byKey(metrics, "amenities.commute").score).toBeCloseTo(
        expected,
        5,
      );
    }
  });

  it("双工作地按权重加权，缺少数据的工作地被剔除", () => {
    const profile = makeProfile({
      hardFilters: { maxCommuteMinutes: 55 },
    });
    const weighted = computeMetricResults(
      makeContext({
        profile,
        geo: makeGeo({
          commuteResult: {
            workplaces: [
              { workplaceId: "wp-wangjing", minutes: 35 },
              { workplaceId: "wp-guomao", minutes: 68 },
            ],
          },
        }),
      }),
    );
    const expectedOne = 100 - (40 * 7.5) / 27.5;
    expect(byKey(weighted, "amenities.commute").score).toBeCloseTo(
      (expectedOne + 20) / 2,
      1,
    );

    const partial = computeMetricResults(
      makeContext({
        profile,
        geo: makeGeo({
          commuteResult: {
            workplaces: [{ workplaceId: "wp-wangjing", minutes: 35 }],
          },
        }),
      }),
    );
    expect(byKey(partial, "amenities.commute").score).toBeCloseTo(
      expectedOne,
      1,
    );
  });

  it("无工作地 / 无通勤阈值 / 无缓存时通勤指标缺失", () => {
    const noWorkplace = computeMetricResults(
      makeContext({ profile: makeProfile({ workplaces: [] }) }),
    );
    expect(byKey(noWorkplace, "amenities.commute").score).toBeNull();

    const noThreshold = computeMetricResults(
      makeContext({
        profile: makeProfile({ hardFilters: { maxCommuteMinutes: null } }),
      }),
    );
    expect(byKey(noThreshold, "amenities.commute").score).toBeNull();

    const noCache = computeMetricResults(
      makeContext({ geo: makeEmptyGeo() }),
    );
    expect(byKey(noCache, "amenities.commute").score).toBeNull();
  });

  it("地铁距离边界与换乘加分", () => {
    for (const [distance, lines, expected] of [
      [500, 1, 100],
      [501, 1, 80],
      [800, 1, 80],
      [801, 1, 55],
      [1200, 1, 55],
      [1201, 1, 25],
      [800, 2, 88],
      [1201, 2, 33],
    ] as const) {
      const metrics = computeMetricResults(
        makeContext({
          geo: makeGeo({
            nearestMetro: { stationName: "站", distanceMeters: distance, lines },
          }),
        }),
      );
      expect(byKey(metrics, "amenities.metro_distance").score).toBe(expected);
    }
  });

  it("POI 星级映射", () => {
    for (const [stars, expected] of [
      [1, 20],
      [3, 60],
      [5, 100],
    ] as const) {
      const metrics = computeMetricResults(
        makeContext({
          geo: makeGeo({ poiSummary: { convenienceStars: stars } }),
        }),
      );
      expect(byKey(metrics, "amenities.poi_convenience").score).toBe(expected);
    }
  });

  it("极简小区与空缓存的缺失指标全部返回 null 而非 0", () => {
    const metrics = computeMetricResults(
      makeContext({
        plate: makePlateWithoutSchoolCard(),
        community: makeMinimalCommunity(),
        geo: makeEmptyGeo(),
      }),
    );

    const missingKeys: MetricKey[] = [
      "school.combo_quality",
      "school.policy_certainty",
      "quality.building_age",
      "quality.community_quality",
      "quality.pitfall_hardship",
      "amenities.commute",
      "amenities.metro_distance",
      "amenities.poi_convenience",
    ];
    for (const key of missingKeys) {
      expect(byKey(metrics, key).score).toBeNull();
      expect(byKey(metrics, key).missingReason).not.toBeNull();
    }
    expect(byKey(metrics, "finance.buyable_area_fit").score).not.toBeNull();
    expect(byKey(metrics, "finance.monthly_payment_fit").score).not.toBeNull();
  });
});
