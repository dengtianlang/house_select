import type { EvaluationResult, PlateEvaluation } from "../../src/lib/scoring/types";
import { makePlate } from "./plates";

export function makeEvaluation(
  overrides: Partial<EvaluationResult> = {},
): EvaluationResult {
  const base: EvaluationResult = {
    targetType: "community",
    targetId: "community-a",
    targetName: "测试小区 A",
    plateId: "plate-test",
    plateName: "测试板块",
    districtId: "district-chaoyang",
    passedHardFilters: true,
    rejectionReasons: [],
    skippedChecks: [],
    hardFilterChecks: {
      budget: { status: "pass", detail: "" },
      district: { status: "pass", detail: "" },
      schoolRisk: { status: "skipped", detail: "" },
      commute: { status: "pass", detail: "" },
      tags: { status: "skipped", detail: "" },
      builtYear: { status: "skipped", detail: "" },
    },
    totalScore: 80,
    confidence: 1,
    lowConfidenceWarning: false,
    dimensions: [],
    missingMetrics: [],
    finance: {
      avgPriceSqm: 75000,
      buyableAreaSqm: 80,
      areaRatio: 1,
      targetPriceWan: 600,
      downPaymentWan: 180,
      loanWan: 420,
      monthlyPaymentYuan: 18856.54,
      monthlyRatio: 0.63,
    },
    isFallbackFromPlateCenter: false,
    fallbackNote: null,
    schoolCardInheritedFromPlate: false,
    dataCoverage: { validMetrics: 12, totalMetrics: 12 },
    weightsUsed: {
      potential: 20,
      school: 10,
      quality: 15,
      amenities: 35,
      finance: 20,
    },
  };
  return { ...base, ...overrides };
}

export function makePlateEvaluation(
  options: {
    plate?: Partial<PlateEvaluation["plate"]>;
    representative?: Partial<EvaluationResult>;
    communities?: EvaluationResult[];
    isFallbackFromPlateCenter?: boolean;
  } = {},
): PlateEvaluation {
  const plate = makePlate();
  const representative = makeEvaluation({
    targetId: "community-test",
    targetName: "测试小区",
    ...options.representative,
  });
  const communities = options.communities ?? [];
  const passedBenchmarkCount = communities.filter(
    (community) => community.passedHardFilters,
  ).length;
  return {
    plate: {
      id: plate.id,
      name: plate.name,
      districtId: plate.districtId,
      avgPriceSqm: plate.avgPriceSqm,
      center: { lng: plate.centerLng, lat: plate.centerLat },
      ...options.plate,
    },
    representative,
    communities,
    passedBenchmarkCount,
    allBenchmarksRejected:
      communities.length > 0 && passedBenchmarkCount === 0,
    isFallbackFromPlateCenter: options.isFallbackFromPlateCenter ?? false,
  };
}
