import {
  DIMENSION_KEYS,
  DIMENSION_LABELS,
  LOW_CONFIDENCE_THRESHOLD,
} from "./constants";
import { roundTo } from "./normalize";
import { normalizeWeights } from "./weights";
import type {
  DimensionKey,
  DimensionResult,
  DimensionWeights,
  MetricKey,
  MetricResult,
} from "./types";

export interface AggregateResult {
  dimensions: DimensionResult[];
  totalScore: number | null;
  confidence: number;
  lowConfidenceWarning: boolean;
  missingMetrics: Array<{ key: MetricKey; reason: string }>;
  validMetrics: number;
}

export function aggregateMetrics(
  metrics: MetricResult[],
  weights: DimensionWeights,
): AggregateResult {
  const normalizedWeights = normalizeWeights(weights);

  const dimensions: DimensionResult[] = DIMENSION_KEYS.map(
    (key: DimensionKey) => {
      const dimensionMetrics = metrics.filter(
        (metricResult) => metricResult.dimension === key,
      );
      const validMetrics = dimensionMetrics.filter(
        (metricResult) => metricResult.score !== null,
      );
      const score =
        validMetrics.length > 0
          ? roundTo(
              validMetrics.reduce(
                (total, metricResult) =>
                  total + (metricResult.score as number),
                0,
              ) / validMetrics.length,
              2,
            )
          : null;
      return {
        key,
        label: DIMENSION_LABELS[key],
        weight: normalizedWeights[key],
        score,
        confidence:
          dimensionMetrics.length > 0
            ? roundTo(validMetrics.length / dimensionMetrics.length, 4)
            : 0,
        validMetricCount: validMetrics.length,
        totalMetricCount: dimensionMetrics.length,
        metrics: dimensionMetrics,
      };
    },
  );

  const dimensionsWithScore = dimensions.filter(
    (dimension) => dimension.score !== null,
  );
  let totalScore: number | null = null;
  if (dimensionsWithScore.length > 0) {
    const weightSum = dimensionsWithScore.reduce(
      (total, dimension) => total + dimension.weight,
      0,
    );
    totalScore =
      weightSum > 0
        ? roundTo(
            dimensionsWithScore.reduce(
              (total, dimension) =>
                total + (dimension.score as number) * dimension.weight,
              0,
            ) / weightSum,
            2,
          )
        : null;
  }

  const allWeightSum = DIMENSION_KEYS.reduce(
    (total, key) => total + normalizedWeights[key],
    0,
  );
  const confidence =
    allWeightSum > 0
      ? roundTo(
          DIMENSION_KEYS.reduce(
            (total, key) =>
              total +
              (dimensions.find((dimension) => dimension.key === key)
                ?.confidence ?? 0) *
                normalizedWeights[key],
            0,
          ) / allWeightSum,
          4,
        )
      : 0;

  return {
    dimensions,
    totalScore,
    confidence,
    lowConfidenceWarning: confidence < LOW_CONFIDENCE_THRESHOLD,
    missingMetrics: metrics
      .filter((metricResult) => metricResult.score === null)
      .map((metricResult) => ({
        key: metricResult.key,
        reason: metricResult.missingReason ?? "缺失",
      })),
    validMetrics: metrics.filter((metricResult) => metricResult.score !== null)
      .length,
  };
}
