import { describe, expect, it } from "vitest";
import {
  aggregatePlate,
  comparePlateEvaluations,
} from "@/lib/scoring/plate-aggregation";
import type { PlateEvaluation } from "@/lib/scoring/types";
import { makeEvaluation } from "../fixtures/evaluations";
import { makePlate } from "../fixtures/plates";

function makePlateEvaluation(
  id: string,
  passed: boolean,
  score: number | null,
): PlateEvaluation {
  return {
    plate: {
      id,
      name: id,
      districtId: "district-chaoyang",
      avgPriceSqm: 80000,
      center: { lng: 116.47, lat: 39.996 },
    },
    representative: makeEvaluation({
      targetId: id,
      passedHardFilters: passed,
      totalScore: score,
    }),
    communities: [],
    passedBenchmarkCount: passed ? 1 : 0,
    allBenchmarksRejected: !passed,
    isFallbackFromPlateCenter: false,
  };
}

describe("板块 + 标杆小区聚合", () => {
  const plate = makePlate();

  it("无标杆小区时使用板块中心点降级评估", () => {
    const fallback = makeEvaluation({
      targetType: "plate",
      targetId: plate.id,
      targetName: plate.name,
      isFallbackFromPlateCenter: true,
      fallbackNote: "板块暂无标杆小区，使用板块中心点与参考均价估算",
      passedHardFilters: true,
    });
    const result = aggregatePlate(plate, [], fallback);

    expect(result.isFallbackFromPlateCenter).toBe(true);
    expect(result.representative).toBe(fallback);
    expect(result.communities).toHaveLength(0);
    expect(result.passedBenchmarkCount).toBe(0);
    expect(result.allBenchmarksRejected).toBe(false);
  });

  it("通过集最高分作为板块代表", () => {
    const low = makeEvaluation({ targetId: "community-low", totalScore: 70 });
    const high = makeEvaluation({ targetId: "community-high", totalScore: 90 });
    const mid = makeEvaluation({ targetId: "community-mid", totalScore: 80 });
    const result = aggregatePlate(plate, [low, high, mid], null);

    expect(result.isFallbackFromPlateCenter).toBe(false);
    expect(result.representative.targetId).toBe("community-high");
    expect(result.passedBenchmarkCount).toBe(3);
    expect(result.allBenchmarksRejected).toBe(false);
    expect(result.communities[0].targetId).toBe("community-high");
  });

  it("全部被硬门槛淘汰时取综合最佳并标记 allBenchmarksRejected", () => {
    const bestRejected = makeEvaluation({
      targetId: "community-best-rejected",
      totalScore: 88,
      passedHardFilters: false,
      rejectionReasons: ["超出预算购买力上限"],
    });
    const worse = makeEvaluation({
      targetId: "community-worse",
      totalScore: 70,
      passedHardFilters: false,
    });
    const result = aggregatePlate(plate, [worse, bestRejected], null);

    expect(result.allBenchmarksRejected).toBe(true);
    expect(result.passedBenchmarkCount).toBe(0);
    expect(result.representative.targetId).toBe("community-best-rejected");
    expect(result.representative.rejectionReasons).toEqual([
      "超出预算购买力上限",
    ]);
  });

  it("总分为 null 的小区排在最后，不伪造 0 分", () => {
    const nullScore = makeEvaluation({
      targetId: "community-null",
      totalScore: null,
    });
    const scored = makeEvaluation({
      targetId: "community-scored",
      totalScore: 60,
    });
    const result = aggregatePlate(plate, [nullScore, scored], null);

    expect(result.representative.targetId).toBe("community-scored");
    expect(result.communities.at(-1)?.targetId).toBe("community-null");
  });

  it("同分时按 id 字典序保证确定性", () => {
    const a = makeEvaluation({ targetId: "community-a", totalScore: 80 });
    const b = makeEvaluation({ targetId: "community-b", totalScore: 80 });
    const result = aggregatePlate(plate, [b, a], null);
    expect(result.representative.targetId).toBe("community-a");
  });

  it("板块排序：合格板块永远排在全员淘汰板块之前（即使淘汰板块分更高）", () => {
    const passedLow = makePlateEvaluation("plate-passed-low", true, 84);
    const rejectedHigh = makePlateEvaluation("plate-rejected-high", false, 88);
    const passedHigh = makePlateEvaluation("plate-passed-high", true, 90);

    const sorted = [rejectedHigh, passedLow, passedHigh].sort(
      comparePlateEvaluations,
    );

    expect(sorted.map((item) => item.plate.id)).toEqual([
      "plate-passed-high",
      "plate-passed-low",
      "plate-rejected-high",
    ]);
  });

  it("板块排序：同为合格时按总分降序，null 分置底", () => {
    const nullScore = makePlateEvaluation("plate-null", true, null);
    const high = makePlateEvaluation("plate-high", true, 90);
    const mid = makePlateEvaluation("plate-mid", true, 80);
    const sorted = [nullScore, mid, high].sort(comparePlateEvaluations);
    expect(sorted.map((item) => item.plate.id)).toEqual([
      "plate-high",
      "plate-mid",
      "plate-null",
    ]);
  });
});
