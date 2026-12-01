import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MetricsMatrix } from "@/components/compare/metrics-matrix";
import type { CompareItem } from "@/client/types";
import { DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/constants";
import { makeEvaluation } from "../fixtures/evaluations";

function makeItem(key: string, label: string, totalScore: number | null): CompareItem {
  const evaluation = makeEvaluation({
    totalScore,
    dimensions: DIMENSION_KEYS.map((dimensionKey) => ({
      key: dimensionKey,
      label: DIMENSION_LABELS[dimensionKey],
      weight: 20,
      score: totalScore,
      confidence: totalScore === null ? 0 : 1,
      validMetricCount: totalScore === null ? 0 : 2,
      totalMetricCount: 2,
      metrics: [],
    })),
  });
  return {
    key,
    type: "plate",
    id: key,
    label,
    sublabel: "测试",
    evaluation,
    community: null,
    avgPriceSqm: evaluation.finance.avgPriceSqm,
    score: totalScore,
    confidence: evaluation.confidence,
  };
}

describe("MetricsMatrix", () => {
  it("渲染汇总、5 维、12 项、财务与首列指标", () => {
    render(
      <MetricsMatrix
        items={[makeItem("plate:a", "板块 A", 88), makeItem("plate:b", "板块 B", 70)]}
      />,
    );

    expect(screen.getByText("指标")).toBeInTheDocument();
    expect(screen.getByText("综合分")).toBeInTheDocument();
    expect(screen.getByText("房龄与建筑/产权形态")).toBeInTheDocument();
    expect(screen.getByText("月供承受比")).toBeInTheDocument();
    expect(screen.getAllByText("待补全").length).toBeGreaterThan(0);
    expect(screen.getByText(/首列“指标”吸顶/)).toBeInTheDocument();
  });
});
