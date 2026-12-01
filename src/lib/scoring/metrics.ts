import {
  DIMENSION_KEYS,
  METRIC_DEFINITIONS,
  METRO_SCORES,
  MINOR_PITFALL_DEDUCTION,
  MINOR_PITFALL_TAGS,
  PITFALL_SCORE_FLOOR,
  PREFERRED_YEAR_BUCKETS,
  SCHOOL_RISK_SCORES,
  SCHOOL_RISK_TAGS,
  TOTAL_METRIC_COUNT,
  VETO_PITFALL_DEDUCTION,
  VETO_TAGS,
} from "./constants";
import { computeFinance, scoreBuyableArea, scoreMonthlyPayment } from "./finance";
import { clampScore, starsToScore } from "./normalize";
import { resolveSchoolCard } from "./school-card";
import type {
  EvaluationContext,
  MetricKey,
  MetricResult,
  StarRating,
} from "./types";

const METRIC_COUNTS_BY_DIMENSION = Object.fromEntries(
  DIMENSION_KEYS.map((dimension) => [
    dimension,
    METRIC_DEFINITIONS.filter((definition) => definition.dimension === dimension)
      .length,
  ]),
) as Record<(typeof DIMENSION_KEYS)[number], number>;

function definition(key: MetricKey) {
  const found = METRIC_DEFINITIONS.find((item) => item.key === key);
  if (!found) {
    throw new Error(`Unknown metric key: ${key}`);
  }
  return found;
}

interface MetricInput {
  score: number | null;
  rawValue: unknown;
  rationale?: string | null;
  source?: MetricResult["source"];
  missingReason?: string | null;
  inheritedFrom?: "plate" | null;
}

function metric(key: MetricKey, input: MetricInput): MetricResult {
  const def = definition(key);
  return {
    key,
    label: def.label,
    dimension: def.dimension,
    rawValue: input.rawValue,
    score: input.score === null ? null : clampScore(input.score),
    weightShareWithinDimension:
      1 / METRIC_COUNTS_BY_DIMENSION[def.dimension],
    rationale: input.rationale ?? null,
    source: input.source ?? "manual",
    missingReason: input.score === null ? (input.missingReason ?? "缺失") : null,
    inheritedFrom: input.inheritedFrom ?? null,
  };
}

function commuteScore(minutes: number, maxMinutes: number): number {
  if (minutes <= 0.5 * maxMinutes) {
    return 100;
  }
  if (minutes <= maxMinutes) {
    return 100 - (40 * (minutes - 0.5 * maxMinutes)) / (0.5 * maxMinutes);
  }
  return 20;
}

function metroScore(distanceMeters: number, lines?: number): number {
  let base: number;
  if (distanceMeters <= 500) {
    base = METRO_SCORES.within500;
  } else if (distanceMeters <= 800) {
    base = METRO_SCORES.within800;
  } else if (distanceMeters <= 1200) {
    base = METRO_SCORES.within1200;
  } else {
    base = METRO_SCORES.beyond;
  }
  if (lines !== undefined && lines >= 2) {
    base += METRO_SCORES.interchangeBonus;
  }
  return clampScore(base);
}

function buildingAgeScore(
  builtYear: number,
  preferredMinYear: number,
  buildingType: string | null,
  propertyType: string | null,
): number {
  let base: number;
  if (builtYear >= preferredMinYear) {
    base = PREFERRED_YEAR_BUCKETS.top;
  } else if (builtYear >= preferredMinYear - 10) {
    base = PREFERRED_YEAR_BUCKETS.recent;
  } else if (builtYear >= 2000) {
    base = PREFERRED_YEAR_BUCKETS.middle;
  } else {
    base = PREFERRED_YEAR_BUCKETS.old;
  }

  let modifier = 0;
  if (buildingType?.includes("板楼")) modifier += 10;
  if (buildingType?.includes("塔楼")) modifier -= 5;
  if (propertyType?.includes("商品房")) modifier += 5;
  if (
    propertyType !== null &&
    (propertyType.includes("公房") ||
      propertyType.includes("回迁") ||
      propertyType.includes("经济适用"))
  ) {
    modifier -= 5;
  }

  return clampScore(base + modifier);
}

function schoolPolicyScore(riskTags: readonly string[]): number | null {
  let base: number | null = null;
  if (riskTags.includes(SCHOOL_RISK_TAGS.highRisk)) {
    base = SCHOOL_RISK_SCORES.highRisk;
  } else if (riskTags.includes(SCHOOL_RISK_TAGS.stableMulti)) {
    base = SCHOOL_RISK_SCORES.stableMulti;
  } else if (
    riskTags.includes(SCHOOL_RISK_TAGS.singleSchool) ||
    riskTags.includes(SCHOOL_RISK_TAGS.nineYear)
  ) {
    base = SCHOOL_RISK_SCORES.singleSchool;
  }

  if (base === null) {
    return null;
  }
  if (riskTags.includes(SCHOOL_RISK_TAGS.occupied)) {
    base -= SCHOOL_RISK_SCORES.occupiedPenalty;
  }
  return clampScore(base);
}

function matchedPitfallTags(
  tags: readonly string[],
  allowed: readonly string[],
): string[] {
  return [...new Set(tags.filter((tag) => allowed.includes(tag)))];
}

function pitfallScore(tags: readonly string[]): number {
  const minorTags = matchedPitfallTags(tags, MINOR_PITFALL_TAGS);
  // 用户未将其勾选为一票否决时，重度硬伤也不能拿满分，只是扣得更重。
  const vetoTags = matchedPitfallTags(tags, VETO_TAGS);
  const deduction =
    MINOR_PITFALL_DEDUCTION * minorTags.length +
    VETO_PITFALL_DEDUCTION * vetoTags.length;
  return clampScore(Math.max(PITFALL_SCORE_FLOOR, 100 - deduction));
}

export function computeMetricResults(context: EvaluationContext): MetricResult[] {
  const { profile, plate, community, geo } = context;
  const schoolCard = resolveSchoolCard(community, plate);
  const avgPriceSqm = community?.avgPriceSqm ?? plate.avgPriceSqm;
  const finance = computeFinance(profile, avgPriceSqm);
  const geoSource =
    geo.source === "amap" || geo.source === "fallback" || geo.source === "manual"
      ? geo.source
      : "manual";

  const results: MetricResult[] = [];

  // 1. 区域潜力：产业吸附与轨道规划兑现
  const industryStars = plate.potentialScores.industryTransitStars as
    | StarRating
    | undefined;
  results.push(
    metric("potential.industry_transit", {
      score: industryStars === undefined ? null : starsToScore(industryStars),
      rawValue: {
        stars: industryStars ?? null,
        rationale: plate.potentialScores.industryTransitRationale ?? null,
      },
      rationale: plate.potentialScores.industryTransitRationale ?? null,
      source: "manual",
      missingReason:
        industryStars === undefined ? "板块未填写产业吸附星级" : null,
    }),
  );

  // 2. 区域潜力：二手流动性与新房分流压力
  const liquidityStars = plate.potentialScores.liquiditySupplyStars as
    | StarRating
    | undefined;
  results.push(
    metric("potential.liquidity_supply", {
      score: liquidityStars === undefined ? null : starsToScore(liquidityStars),
      rawValue: {
        stars: liquidityStars ?? null,
        rationale: plate.potentialScores.liquiditySupplyRationale ?? null,
      },
      rationale: plate.potentialScores.liquiditySupplyRationale ?? null,
      source: "manual",
      missingReason:
        liquidityStars === undefined ? "板块未填写流动性星级" : null,
    }),
  );

  // 3. 学区：小升初组合质量
  results.push(
    metric("school.combo_quality", {
      score:
        schoolCard.comboRating === null
          ? null
          : starsToScore(schoolCard.comboRating),
      rawValue: {
        comboRating: schoolCard.comboRating,
        zoneName: schoolCard.zoneName,
      },
      rationale: schoolCard.schoolsSummary,
      source: "manual",
      inheritedFrom: schoolCard.inheritedFromPlate ? "plate" : null,
      missingReason:
        schoolCard.comboRating === null ? "小区与板块均未填写小升初组合星级" : null,
    }),
  );

  // 4. 学区：政策确定性与锁学位风险
  const policyScore =
    schoolCard.riskTags === null ? null : schoolPolicyScore(schoolCard.riskTags);
  results.push(
    metric("school.policy_certainty", {
      score: policyScore,
      rawValue: {
        riskTags: schoolCard.riskTags,
        policyNotes: schoolCard.policyNotes,
      },
      rationale: schoolCard.policyNotes,
      source: "manual",
      inheritedFrom: schoolCard.inheritedFromPlate ? "plate" : null,
      missingReason:
        schoolCard.riskTags === null
          ? "小区与板块均未填写学区风险标签"
          : policyScore === null
            ? "学区风险标签中无已知确定性标签"
            : null,
    }),
  );

  // 5. 居住质量：房龄与建筑/产权形态
  const builtYear = community?.builtYear ?? null;
  results.push(
    metric("quality.building_age", {
      score:
        builtYear === null
          ? null
          : buildingAgeScore(
              builtYear,
              profile.preferredMinYear,
              community?.buildingType ?? null,
              community?.propertyType ?? null,
            ),
      rawValue: {
        builtYear,
        preferredMinYear: profile.preferredMinYear,
        buildingType: community?.buildingType ?? null,
        propertyType: community?.propertyType ?? null,
      },
      source: "computed",
      missingReason: builtYear === null ? "小区未填写建成年份" : null,
    }),
  );

  // 6. 居住质量：社区品质与物业印象
  const communityStars = community?.qualityScores?.communityStars as
    | StarRating
    | undefined;
  results.push(
    metric("quality.community_quality", {
      score:
        communityStars === undefined ? null : starsToScore(communityStars),
      rawValue: {
        stars: communityStars ?? null,
        rationale: community?.qualityScores?.communityRationale ?? null,
      },
      rationale: community?.qualityScores?.communityRationale ?? null,
      source: "manual",
      missingReason:
        communityStars === undefined ? "小区未填写社区品质星级" : null,
    }),
  );

  // 7. 居住质量：实地避坑硬伤扣分
  const pitfallTags = community?.pitfallTags ?? null;
  const minorTags =
    pitfallTags === null
      ? []
      : matchedPitfallTags(pitfallTags, MINOR_PITFALL_TAGS);
  const vetoTags =
    pitfallTags === null
      ? []
      : matchedPitfallTags(pitfallTags, VETO_TAGS);
  results.push(
    metric("quality.pitfall_hardship", {
      score: pitfallTags === null ? null : pitfallScore(pitfallTags),
      rawValue: {
        pitfallTags,
        minorTags,
        vetoTags,
        deduction:
          MINOR_PITFALL_DEDUCTION * minorTags.length +
          VETO_PITFALL_DEDUCTION * vetoTags.length,
      },
      source: "manual",
      missingReason: pitfallTags === null ? "小区避坑标签未采集" : null,
    }),
  );

  // 8. 周边配套：早高峰通勤
  const maxCommuteMinutes = profile.hardFilters.maxCommuteMinutes;
  const commuteResult = geo.commuteResult;
  let commuteMissingReason: string | null = null;
  let commuteMetricScore: number | null = null;
  let commuteRawValue: unknown = {
    maxCommuteMinutes,
    workplaces: [],
  };

  if (profile.workplaces.length === 0) {
    commuteMissingReason = "未配置工作地";
  } else if (maxCommuteMinutes === null || maxCommuteMinutes <= 0) {
    commuteMissingReason = "未配置最大通勤上限";
  } else if (commuteResult === null) {
    commuteMissingReason = "无通勤缓存数据";
  } else {
    const commuteById = new Map(
      commuteResult.workplaces.map((entry) => [
        entry.workplaceId,
        entry.minutes,
      ]),
    );
    const available = profile.workplaces
      .filter((workplace) => commuteById.has(workplace.id))
      .map((workplace) => ({
        id: workplace.id,
        name: workplace.name,
        minutes: commuteById.get(workplace.id) as number,
        weight: workplace.weight,
      }));

    if (available.length === 0) {
      commuteMissingReason = "缓存中无当前工作地耗时";
    } else {
      const weightSum = available.reduce(
        (total, workplace) => total + workplace.weight,
        0,
      );
      const normalized = available.map((workplace) => ({
        ...workplace,
        effectiveWeight:
          weightSum > 0 ? workplace.weight / weightSum : 1 / available.length,
        score: commuteScore(workplace.minutes, maxCommuteMinutes),
      }));
      commuteMetricScore = normalized.reduce(
        (total, workplace) =>
          total + workplace.score * workplace.effectiveWeight,
        0,
      );
      commuteRawValue = {
        maxCommuteMinutes,
        workplaces: normalized.map(({ effectiveWeight, ...rest }) => ({
          ...rest,
          weight: effectiveWeight,
        })),
      };
    }
  }

  results.push(
    metric("amenities.commute", {
      score: commuteMetricScore,
      rawValue: commuteRawValue,
      source: geoSource,
      missingReason: commuteMissingReason,
    }),
  );

  // 9. 周边配套：最近地铁站步行距离
  const metro = geo.nearestMetro;
  results.push(
    metric("amenities.metro_distance", {
      score:
        metro === null
          ? null
          : metroScore(metro.distanceMeters, metro.lines),
      rawValue: metro,
      source: geoSource,
      missingReason: metro === null ? "无最近地铁站缓存数据" : null,
    }),
  );

  // 10. 周边配套：商业/三甲医疗/公园综合便利
  const poi = geo.poiSummary;
  results.push(
    metric("amenities.poi_convenience", {
      score: poi === null ? null : starsToScore(poi.convenienceStars),
      rawValue: poi,
      source: geoSource,
      missingReason: poi === null ? "无 POI 便利度数据" : null,
    }),
  );

  // 11. 交易与财务匹配：预算可买面积匹配度
  results.push(
    metric("finance.buyable_area_fit", {
      score: scoreBuyableArea(finance.areaRatio),
      rawValue: {
        buyableAreaSqm: finance.buyableAreaSqm,
        areaRatio: finance.areaRatio,
        budgetMaxWan: profile.budgetMaxWan,
        targetAreaSqm: profile.targetAreaSqm,
        avgPriceSqm: finance.avgPriceSqm,
      },
      source: "computed",
    }),
  );

  // 12. 交易与财务匹配：估算月供承受度
  results.push(
    metric("finance.monthly_payment_fit", {
      score: scoreMonthlyPayment(finance.monthlyRatio),
      rawValue: {
        targetPriceWan: finance.targetPriceWan,
        downPaymentWan: finance.downPaymentWan,
        loanWan: finance.loanWan,
        monthlyPaymentYuan: finance.monthlyPaymentYuan,
        monthlyRatio: finance.monthlyRatio,
        maxMonthlyPay: profile.maxMonthlyPay,
      },
      source: "computed",
    }),
  );

  if (results.length !== TOTAL_METRIC_COUNT) {
    throw new Error(
      `Expected ${TOTAL_METRIC_COUNT} metrics, received ${results.length}`,
    );
  }

  return results;
}
