import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommunityMapCard } from "@/components/dashboard/community-map-card";
import type {
  DimensionKey,
  DimensionResult,
  EvaluationResult,
  MetricKey,
  MetricResult,
} from "@/lib/scoring/types";
import { makeEvaluation } from "../fixtures/evaluations";

function makeMetric(
  key: MetricKey,
  overrides: Partial<MetricResult> = {},
): MetricResult {
  const dimension = key.split(".")[0] as DimensionKey;
  return {
    key,
    label: key,
    dimension,
    rawValue: null,
    score: 80,
    weightShareWithinDimension: 0.2,
    rationale: null,
    source: "amap",
    missingReason: null,
    inheritedFrom: null,
    ...overrides,
  };
}

function makeDimensions(metrics: MetricResult[]): DimensionResult[] {
  const groups = new Map<DimensionKey, MetricResult[]>();
  for (const metric of metrics) {
    groups.set(metric.dimension, [
      ...(groups.get(metric.dimension) ?? []),
      metric,
    ]);
  }
  return Array.from(groups.entries()).map(([key, groupMetrics]) => ({
    key,
    label: key,
    weight: 20,
    score: 80,
    confidence: 1,
    validMetricCount: groupMetrics.filter((metric) => metric.score !== null)
      .length,
    totalMetricCount: groupMetrics.length,
    metrics: groupMetrics,
  }));
}

function renderCard(
  community: EvaluationResult = makeEvaluation(),
  overrides: Partial<React.ComponentProps<typeof CommunityMapCard>> = {},
) {
  const props: React.ComponentProps<typeof CommunityMapCard> = {
    community,
    compared: false,
    maxCompareReached: false,
    onToggleCompare: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<CommunityMapCard {...props} />);
  return props;
}

function summary() {
  return within(screen.getByTestId("community-map-summary"));
}

describe("CommunityMapCard", () => {
  it("renders the three formatted financial KPI values", () => {
    renderCard();
    expect(screen.getByText("7.5万/㎡")).toBeInTheDocument();
    expect(screen.getByText("80.0㎡")).toBeInTheDocument();
    expect(screen.getByText("18,857元/月")).toBeInTheDocument();
  });

  it("shows the pass badge and a one-decimal score", () => {
    renderCard(makeEvaluation({ totalScore: 92.5 }));
    expect(screen.getByText("通过")).toBeInTheDocument();
    expect(screen.getByText("92.5")).toBeInTheDocument();
  });

  it("shows coverage percentage and a low-confidence warning badge", () => {
    renderCard(makeEvaluation({ confidence: 0.5, lowConfidenceWarning: false }));
    expect(screen.getByText("覆盖 50%")).toBeInTheDocument();
    expect(screen.getByText("低置信度")).toBeInTheDocument();
  });

  it("shows the low-confidence warning from the flag even at high coverage", () => {
    renderCard(makeEvaluation({ confidence: 0.95, lowConfidenceWarning: true }));
    expect(screen.getByText("覆盖 95%")).toBeInTheDocument();
    expect(screen.getByText("低置信度")).toBeInTheDocument();
  });

  it("renders missing metrics as 未采集 without fake zero values", () => {
    renderCard();
    const summaryRegion = summary();
    expect(summaryRegion.getAllByText("未采集")).toHaveLength(5);
    expect(summaryRegion.queryByText(/0㎡/)).not.toBeInTheDocument();
    expect(summaryRegion.queryByText(/0元\/月/)).not.toBeInTheDocument();
  });

  it("shows every rejection reason for a rejected community", () => {
    renderCard(
      makeEvaluation({
        passedHardFilters: false,
        rejectionReasons: [
          "超出预算购买力上限",
          "通勤超时：国贸 68 分钟 > 上限 55 分钟",
        ],
      }),
    );
    expect(screen.getAllByText("已淘汰").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/超出预算购买力上限/)).toBeInTheDocument();
    expect(screen.getByText(/通勤超时/)).toBeInTheDocument();
  });

  it("renders commute, metro, school, and pitfall raw values with sources", () => {
    renderCard(
      makeEvaluation({
        dimensions: makeDimensions([
          makeMetric("amenities.commute", {
            source: "amap",
            rawValue: {
              workplaces: [
                { name: "国贸", minutes: 25 },
                { name: "望京", minutes: 40 },
              ],
            },
          }),
          makeMetric("amenities.metro_distance", {
            source: "amap",
            rawValue: { stationName: "大望路站", distanceMeters: 620, lines: 2 },
          }),
          makeMetric("school.combo_quality", {
            rawValue: { zoneName: "朝阳外国语片区", comboRating: 4 },
            inheritedFrom: "plate",
          }),
          makeMetric("school.policy_certainty", {
            rawValue: { riskTags: ["多校划片", "学位占用"] },
            inheritedFrom: "plate",
          }),
          makeMetric("quality.pitfall_hardship", {
            rawValue: { pitfallTags: ["临街噪音", "物业差"] },
          }),
        ]),
      }),
    );
    const summaryRegion = summary();
    expect(
      summaryRegion.getByText(/国贸 25分钟 \/ 望京 40分钟（高德实测）/),
    ).toBeInTheDocument();
    expect(summaryRegion.getByText("大望路站 620m（高德实测）")).toBeInTheDocument();
    expect(
      summaryRegion.getByText("朝阳外国语片区 · 4 星（继承板块）"),
    ).toBeInTheDocument();
    expect(
      summaryRegion.getByText("多校划片、学位占用（继承板块）"),
    ).toBeInTheDocument();
    expect(summaryRegion.getByText("临街噪音、物业差")).toBeInTheDocument();
  });

  it("renders 确认无硬伤 for an explicitly empty pitfall list", () => {
    renderCard(
      makeEvaluation({
        dimensions: makeDimensions([
          makeMetric("quality.pitfall_hardship", {
            rawValue: { pitfallTags: [] },
          }),
        ]),
      }),
    );
    expect(summary().getByText("确认无硬伤")).toBeInTheDocument();
  });

  it("renders 未采集 when pitfall tags are null", () => {
    renderCard(
      makeEvaluation({
        dimensions: makeDimensions([
          makeMetric("quality.pitfall_hardship", {
            score: null,
            rawValue: { pitfallTags: null },
          }),
        ]),
      }),
    );
    expect(summary().getAllByText("未采集")).toHaveLength(5);
  });

  it("shows 移出对比 when the community is compared", () => {
    renderCard(makeEvaluation(), { compared: true });
    expect(screen.getByRole("button", { name: "移出对比" })).toBeEnabled();
  });

  it("disables 加入对比 when the compare limit is reached", () => {
    renderCard(makeEvaluation(), {
      compared: false,
      maxCompareReached: true,
    });
    expect(screen.getByRole("button", { name: "加入对比" })).toBeDisabled();
  });

  it("clicking the compare button calls onToggleCompare", () => {
    const props = renderCard(makeEvaluation(), {
      compared: false,
      maxCompareReached: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "加入对比" }));
    expect(props.onToggleCompare).toHaveBeenCalledTimes(1);
  });

  it("links to the community plate detail page", () => {
    renderCard();
    expect(screen.getByRole("link", { name: "板块详情" })).toHaveAttribute(
      "href",
      "/plates/plate-test",
    );
  });

  it("clicking the close button calls onClose", () => {
    const props = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "关闭小区卡片" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
