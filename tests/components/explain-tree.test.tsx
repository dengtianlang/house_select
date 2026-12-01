import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExplainTree } from "@/components/plate/explain-tree";
import type { EvaluationResult } from "@/lib/scoring/types";

function makeEvaluation(): EvaluationResult {
  return {
    targetType: "plate",
    targetId: "plate-test",
    targetName: "测试板块",
    plateId: "plate-test",
    plateName: "测试板块",
    districtId: "district-chaoyang",
    passedHardFilters: true,
    rejectionReasons: [],
    skippedChecks: [],
    hardFilterChecks: {
      budget: { status: "pass", detail: "ok" },
      district: { status: "pass", detail: "ok" },
      schoolRisk: { status: "skipped", detail: "skip" },
      commute: { status: "skipped", detail: "skip" },
      tags: { status: "skipped", detail: "skip" },
      builtYear: { status: "skipped", detail: "skip" },
    },
    totalScore: 80,
    confidence: 0.5,
    lowConfidenceWarning: true,
    dimensions: [
      {
        key: "potential",
        label: "区域潜力",
        weight: 20,
        score: 80,
        confidence: 1,
        validMetricCount: 2,
        totalMetricCount: 2,
        metrics: [
          {
            key: "potential.industry_transit",
            label: "产业吸附与轨道规划兑现",
            dimension: "potential",
            rawValue: {
              stars: 4,
              rationale: "靠近望京产业圈与多条地铁",
            },
            score: 80,
            weightShareWithinDimension: 0.5,
            rationale: "靠近望京产业圈与多条地铁",
            source: "manual",
            missingReason: null,
            inheritedFrom: null,
          },
          {
            key: "school.combo_quality",
            label: "小升初组合质量",
            dimension: "school",
            rawValue: { comboRating: 4, zoneName: "测试片区" },
            score: 80,
            weightShareWithinDimension: 0.5,
            rationale: "派位初中整体均衡",
            source: "manual",
            missingReason: null,
            inheritedFrom: null,
          },
        ],
      },
    ],
    missingMetrics: [],
    finance: {
      avgPriceSqm: 80000,
      buyableAreaSqm: 80,
      areaRatio: 1,
      targetPriceWan: 600,
      downPaymentWan: 180,
      loanWan: 420,
      monthlyPaymentYuan: 18000,
      monthlyRatio: 0.8,
    },
    isFallbackFromPlateCenter: false,
    fallbackNote: null,
    schoolCardInheritedFromPlate: false,
    dataCoverage: { validMetrics: 2, totalMetrics: 12 },
    weightsUsed: {
      potential: 20,
      school: 10,
      quality: 15,
      amenities: 35,
      finance: 20,
    },
  };
}

describe("ExplainTree 主观依据去重", () => {
  it("rawText 已包含 rationale 时不重复显示依据行，未包含时正常显示", () => {
    render(<ExplainTree evaluation={makeEvaluation()} />);
    expect(screen.getAllByText(/靠近望京产业圈与多条地铁/)).toHaveLength(1);
    expect(screen.getByText("依据：派位初中整体均衡")).toBeInTheDocument();
  });
});
