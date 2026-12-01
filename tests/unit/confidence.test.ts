import { describe, expect, it } from "vitest";
import { aggregateMetrics } from "@/lib/scoring/aggregate";
import { computeMetricResults } from "@/lib/scoring/metrics";
import { makeMinimalCommunity } from "../fixtures/communities";
import { makeContext } from "../fixtures/context";
import { makeEmptyGeo } from "../fixtures/geo";
import {
  makePlate,
  makePlateWithoutPotential,
  makePlateWithoutSchoolCard,
} from "../fixtures/plates";
import { makeProfile } from "../fixtures/profile";

const weights = makeProfile().weights;

describe("缺失剔除与 Confidence", () => {
  it("完整数据 Confidence = 1", () => {
    const result = aggregateMetrics(
      computeMetricResults(makeContext()),
      weights,
    );
    expect(result.confidence).toBe(1);
    expect(result.lowConfidenceWarning).toBe(false);
    expect(result.missingMetrics).toHaveLength(0);
    expect(result.validMetrics).toBe(12);
  });

  it("极简小区 + 空缓存：缺失不记 0，Confidence 反映覆盖", () => {
    const result = aggregateMetrics(
      computeMetricResults(
        makeContext({
          community: makeMinimalCommunity(),
          geo: makeEmptyGeo(),
        }),
      ),
      weights,
    );

    // potential 2/2 + school 2/2(继承板块) + quality 0/3 + amenities 0/3 + finance 2/2
    expect(result.confidence).toBe(0.5);
    expect(result.lowConfidenceWarning).toBe(true);
    expect(result.missingMetrics).toHaveLength(6);

    const quality = result.dimensions.find((item) => item.key === "quality");
    expect(quality?.score).toBeNull();
    expect(quality?.confidence).toBe(0);
    expect(quality?.validMetricCount).toBe(0);
  });

  it("板块默认学区也缺失时覆盖率进一步下降", () => {
    const result = aggregateMetrics(
      computeMetricResults(
        makeContext({
          plate: makePlateWithoutSchoolCard(),
          community: makeMinimalCommunity(),
          geo: makeEmptyGeo(),
        }),
      ),
      weights,
    );
    expect(result.confidence).toBe(0.4);
    expect(result.lowConfidenceWarning).toBe(true);
    expect(result.missingMetrics).toHaveLength(8);
  });

  it("单个维度部分缺项时按有效指标求均值并降低维度覆盖率", () => {
    const result = aggregateMetrics(
      computeMetricResults(
        makeContext({
          plate: makePlateWithoutPotential(),
        }),
      ),
      weights,
    );
    const potential = result.dimensions.find(
      (dimension) => dimension.key === "potential",
    );
    expect(potential?.score).toBeNull();
    expect(potential?.confidence).toBe(0);
    expect(result.totalScore).not.toBeNull();
  });

  it("一维缺一半指标时维度覆盖率 = 0.5", () => {
    const plate = makePlate({
      potentialScores: {
        industryTransitStars: 4,
        industryTransitRationale: "依据",
      },
    });
    const result = aggregateMetrics(
      computeMetricResults(makeContext({ plate })),
      weights,
    );
    const potential = result.dimensions.find(
      (dimension) => dimension.key === "potential",
    );
    expect(potential?.score).toBe(80);
    expect(potential?.confidence).toBe(0.5);
    expect(potential?.validMetricCount).toBe(1);
    expect(potential?.totalMetricCount).toBe(2);
  });

  it("全部分析维度无有效数据时总分为 null、Confidence 为 0", () => {
    const result = aggregateMetrics([], weights);
    expect(result.totalScore).toBeNull();
    expect(result.confidence).toBe(0);
    expect(result.lowConfidenceWarning).toBe(true);
    for (const dimension of result.dimensions) {
      expect(dimension.score).toBeNull();
      expect(dimension.confidence).toBe(0);
    }
  });

  it("总分只在有有效指标的维度上重新归一化权重", () => {
    const result = aggregateMetrics(
      computeMetricResults(
        makeContext({
          plate: makePlateWithoutSchoolCard(),
          community: makeMinimalCommunity(),
          geo: makeEmptyGeo(),
        }),
      ),
      weights,
    );

    const potential = result.dimensions.find((item) => item.key === "potential");
    const finance = result.dimensions.find((item) => item.key === "finance");
    expect(result.totalScore).not.toBeNull();
    expect(result.totalScore).toBeCloseTo(
      ((potential?.score ?? 0) * 20 + (finance?.score ?? 0) * 20) / 40,
      1,
    );
  });
});
