import type { EvaluationResult, PlateDTO, PlateEvaluation } from "./types";

function compareEvaluations(a: EvaluationResult, b: EvaluationResult): number {
  if (a.passedHardFilters !== b.passedHardFilters) {
    return a.passedHardFilters ? -1 : 1;
  }
  if (a.totalScore === null && b.totalScore === null) {
    return a.targetId.localeCompare(b.targetId);
  }
  if (a.totalScore === null) return 1;
  if (b.totalScore === null) return -1;
  if (b.totalScore !== a.totalScore) {
    return b.totalScore - a.totalScore;
  }
  return a.targetId.localeCompare(b.targetId);
}

/**
 * 板块排序：先保证通过硬门槛的板块在前，再按代表分降序。
 * 绝不出现“全员淘汰但高分”的板块压过合格板块。
 */
export function comparePlateEvaluations(
  a: PlateEvaluation,
  b: PlateEvaluation,
): number {
  const aPassed = a.representative.passedHardFilters;
  const bPassed = b.representative.passedHardFilters;
  if (aPassed !== bPassed) {
    return aPassed ? -1 : 1;
  }
  const aScore = a.representative.totalScore;
  const bScore = b.representative.totalScore;
  if (aScore === null && bScore === null) {
    return a.plate.id.localeCompare(b.plate.id);
  }
  if (aScore === null) return 1;
  if (bScore === null) return -1;
  if (bScore !== aScore) {
    return bScore - aScore;
  }
  return a.plate.id.localeCompare(b.plate.id);
}

export function aggregatePlate(
  plate: PlateDTO,
  evaluations: EvaluationResult[],
  fallbackEvaluation: EvaluationResult | null,
): PlateEvaluation {
  if (evaluations.length === 0) {
    if (fallbackEvaluation === null) {
      throw new Error(`Plate ${plate.id} has no benchmarks and no fallback evaluation`);
    }
    return {
      plate: {
        id: plate.id,
        name: plate.name,
        districtId: plate.districtId,
        avgPriceSqm: plate.avgPriceSqm,
        center: { lng: plate.centerLng, lat: plate.centerLat },
      },
      representative: fallbackEvaluation,
      communities: [],
      passedBenchmarkCount: 0,
      allBenchmarksRejected: false,
      isFallbackFromPlateCenter: true,
    };
  }

  const sorted = [...evaluations].sort(compareEvaluations);
  const passed = evaluations.filter((evaluation) => evaluation.passedHardFilters);
  const allBenchmarksRejected = passed.length === 0;
  const representative =
    (allBenchmarksRejected
      ? sorted[0]
      : [...passed].sort(compareEvaluations)[0]) ?? sorted[0];

  return {
    plate: {
      id: plate.id,
      name: plate.name,
      districtId: plate.districtId,
      avgPriceSqm: plate.avgPriceSqm,
      center: { lng: plate.centerLng, lat: plate.centerLat },
    },
    representative,
    communities: sorted,
    passedBenchmarkCount: passed.length,
    allBenchmarksRejected,
    isFallbackFromPlateCenter: false,
  };
}
