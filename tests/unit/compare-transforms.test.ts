import { describe, expect, it } from "vitest";
import {
  buildMatrixRows,
  buildRadarData,
  buildScatterData,
  isBestCell,
  quadrantLabel,
} from "@/client/compare-transforms";
import type { CompareItem } from "@/client/types";
import {
  DIMENSION_KEYS,
  DIMENSION_LABELS,
} from "@/lib/scoring/constants";
import type { DimensionResult } from "@/lib/scoring/types";
import { makeEvaluation } from "../fixtures/evaluations";

function dimensions(scores: Array<number | null>): DimensionResult[] {
  return DIMENSION_KEYS.map((key, index) => ({
    key,
    label: DIMENSION_LABELS[key],
    weight: 20,
    score: scores[index] ?? null,
    confidence: scores[index] === null ? 0 : 1,
    validMetricCount: scores[index] === null ? 0 : 2,
    totalMetricCount: 2,
    metrics: [],
  }));
}

function makeItem(
  key: string,
  label: string,
  overrides: {
    score: number | null;
    price: number;
    dimensionScores: Array<number | null>;
    passed?: boolean;
    reasons?: string[];
  },
): CompareItem {
  const evaluation = makeEvaluation({
    totalScore: overrides.score,
    confidence: 0.8,
    dimensions: dimensions(overrides.dimensionScores),
    passedHardFilters: overrides.passed ?? true,
    rejectionReasons: overrides.reasons ?? [],
    finance: {
      avgPriceSqm: overrides.price,
      buyableAreaSqm: 80,
      areaRatio: 1,
      targetPriceWan: 600,
      downPaymentWan: 180,
      loanWan: 420,
      monthlyPaymentYuan: 18859.88,
      monthlyRatio: 0.63,
    },
  });
  return {
    key,
    type: "plate",
    id: key,
    label,
    sublabel: "测试",
    evaluation,
    community: null,
    avgPriceSqm: overrides.price,
    score: overrides.score,
    confidence: 0.8,
  };
}

describe("对比图表/矩阵变换", () => {
  const items = [
    makeItem("plate:a", "板块 A", {
      score: 82,
      price: 80000,
      dimensionScores: [80, 70, null, 90, 85],
    }),
    makeItem("plate:b", "板块 B", {
      score: 90,
      price: 100000,
      dimensionScores: [90, 95, 80, 70, 88],
      reasons: [],
    }),
    makeItem("plate:c", "板块 C", {
      score: null,
      price: 60000,
      dimensionScores: [null, null, null, null, null],
      passed: false,
      reasons: ["超出预算购买力上限"],
    }),
  ];

  it("雷达缺失维度标记且以 0 占位", () => {
    const series = buildRadarData(items);
    expect(series[0].values[2]).toBe(0);
    expect(series[0].missing[2]).toBe(true);
    expect(series[1].missing).toEqual([false, false, false, false, false]);
  });

  it("散点排除无总分目标，中位阈值正确", () => {
    const scatter = buildScatterData(items);
    expect(scatter.points.map((point) => point.label)).toEqual([
      "板块 A",
      "板块 B",
    ]);
    expect(scatter.excluded.map((item) => item.label)).toEqual(["板块 C"]);
    expect(scatter.xMedian).toBe(90000);
    expect(scatter.yMedian).toBe(86);
  });

  it("四象限相对文案", () => {
    const scatter = buildScatterData(items);
    expect(
      quadrantLabel(scatter.points[0], scatter.xMedian, scatter.yMedian),
    ).toBe("低均价·低得分");
    expect(
      quadrantLabel(scatter.points[1], scatter.xMedian, scatter.yMedian),
    ).toBe("高均价·高得分");
  });

  it("矩阵覆盖汇总、5 维、12 项与 4 个财务行", () => {
    const rows = buildMatrixRows(items);
    expect(rows).toHaveLength(4 + 5 + 12 + 4);
    const total = rows.find((row) => row.key === "total");
    expect(total?.cells.map((cell) => cell.score)).toEqual([82, 90, null]);
    expect(isBestCell(total!, 1)).toBe(true);
    expect(isBestCell(total!, 0)).toBe(false);
    expect(
      rows.find((row) => row.key === "hardFilter")?.cells[2].display,
    ).toBe("淘汰");
    expect(
      rows.find((row) => row.key === "metric:quality.building_age")?.cells[2]
        .display,
    ).toContain("待补全");
  });
});
