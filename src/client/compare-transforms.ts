import {
  DIMENSION_KEYS,
  DIMENSION_LABELS,
  METRIC_DEFINITIONS,
} from "@/lib/scoring/constants";
import type { DimensionKey, MetricKey } from "@/lib/scoring/types";
import {
  formatArea,
  formatConfidence,
  formatMetricRaw,
  formatMonthly,
  formatMonthlyRatio,
  formatPricePerSqm,
  formatScore,
} from "./format";
import type { CompareItem } from "./types";

export interface RadarSeriesData {
  key: string;
  name: string;
  values: number[];
  missing: boolean[];
}

export interface ScatterPoint {
  key: string;
  label: string;
  x: number;
  y: number;
}

export interface ScatterData {
  points: ScatterPoint[];
  xMedian: number | null;
  yMedian: number | null;
  excluded: CompareItem[];
}

export type MatrixRowKind =
  | "summary"
  | "dimension"
  | "metric"
  | "finance";

export interface MatrixCellData {
  display: string;
  score: number | null;
  missing?: string | null;
  tone?: "success" | "destructive" | "muted";
}

export interface MatrixRow {
  key: string;
  label: string;
  kind: MatrixRowKind;
  cells: MatrixCellData[];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function buildRadarData(items: readonly CompareItem[]): RadarSeriesData[] {
  return items.map((item) => {
    const values: number[] = [];
    const missing: boolean[] = [];
    for (const key of DIMENSION_KEYS) {
      const dimension = item.evaluation.dimensions.find(
        (entry) => entry.key === key,
      );
      const score = dimension?.score ?? null;
      missing.push(score === null);
      values.push(score ?? 0);
    }
    return {
      key: item.key,
      name: item.label,
      values,
      missing,
    };
  });
}

export function buildScatterData(items: readonly CompareItem[]): ScatterData {
  const plotted = items.filter(
    (item): item is CompareItem & { score: number } => item.score !== null,
  );
  const points = plotted.map((item) => ({
    key: item.key,
    label: item.label,
    x: item.avgPriceSqm,
    y: item.score,
  }));
  return {
    points,
    xMedian: median(points.map((point) => point.x)),
    yMedian: median(points.map((point) => point.y)),
    excluded: items.filter((item) => item.score === null),
  };
}

export function quadrantLabel(
  point: ScatterPoint,
  xMedian: number | null,
  yMedian: number | null,
): string {
  if (xMedian === null || yMedian === null) return "待定";
  const right = point.x >= xMedian;
  const top = point.y >= yMedian;
  if (top && !right) return "相对低均价·高得分";
  if (top && right) return "高均价·高得分";
  if (!top && !right) return "低均价·低得分";
  return "高均价·低得分";
}

export function buildMatrixRows(items: readonly CompareItem[]): MatrixRow[] {
  const rows: MatrixRow[] = [];

  rows.push({
    key: "total",
    label: "综合分",
    kind: "summary",
    cells: items.map((item) => ({
      display: formatScore(item.score),
      score: item.score,
    })),
  });
  rows.push({
    key: "confidence",
    label: "数据覆盖率",
    kind: "summary",
    cells: items.map((item) => ({
      display: formatConfidence(item.confidence),
      score: null,
      tone: item.confidence < 0.7 ? "destructive" : undefined,
    })),
  });
  rows.push({
    key: "hardFilter",
    label: "硬门槛",
    kind: "summary",
    cells: items.map((item) => ({
      display: item.evaluation.passedHardFilters ? "通过" : "淘汰",
      score: null,
      tone: item.evaluation.passedHardFilters ? "success" : "destructive",
    })),
  });
  rows.push({
    key: "rejection",
    label: "淘汰原因",
    kind: "summary",
    cells: items.map((item) => ({
      display:
        item.evaluation.rejectionReasons.length > 0
          ? item.evaluation.rejectionReasons.join("；")
          : "—",
      score: null,
      tone: item.evaluation.rejectionReasons.length > 0 ? "destructive" : "muted",
    })),
  });

  for (const dimension of DIMENSION_KEYS) {
    rows.push({
      key: `dimension:${dimension}`,
      label: DIMENSION_LABELS[dimension],
      kind: "dimension",
      cells: items.map((item) => {
        const entry = item.evaluation.dimensions.find(
          (dimensionResult) => dimensionResult.key === dimension,
        );
        return {
          display: entry
            ? `${formatScore(entry.score)} · 覆盖 ${formatConfidence(entry.confidence)}`
            : "待补全",
          score: entry?.score ?? null,
          missing: entry?.score === null ? "该维度无有效指标" : null,
        };
      }),
    });
  }

  for (const definition of METRIC_DEFINITIONS) {
    rows.push({
      key: `metric:${definition.key}`,
      label: definition.label,
      kind: "metric",
      cells: items.map((item) => {
        const metric = item.evaluation.dimensions
          .flatMap((dimension) => dimension.metrics)
          .find((entry) => entry.key === definition.key);
        if (!metric) {
          return {
            display: "待补全",
            score: null,
            missing: "指标结果缺失",
          };
        }
        return {
          display: `${formatMetricRaw(definition.key, metric.rawValue)}${
            metric.score === null ? " · 待补全" : ` · ${formatScore(metric.score)}`
          }`,
          score: metric.score,
          missing: metric.missingReason,
        };
      }),
    });
  }

  rows.push({
    key: "finance:price",
    label: "参考均价",
    kind: "finance",
    cells: items.map((item) => ({
      display: formatPricePerSqm(item.avgPriceSqm),
      score: null,
    })),
  });
  rows.push({
    key: "finance:area",
    label: "预算可买面积",
    kind: "finance",
    cells: items.map((item) => ({
      display: formatArea(item.evaluation.finance.buyableAreaSqm),
      score: null,
    })),
  });
  rows.push({
    key: "finance:monthly",
    label: "估算月供",
    kind: "finance",
    cells: items.map((item) => ({
      display: formatMonthly(item.evaluation.finance.monthlyPaymentYuan),
      score: null,
    })),
  });
  rows.push({
    key: "finance:ratio",
    label: "月供承受比",
    kind: "finance",
    cells: items.map((item) => ({
      display: formatMonthlyRatio(item.evaluation.finance.monthlyRatio),
      score: null,
    })),
  });

  return rows;
}

export function isBestCell(row: MatrixRow, index: number): boolean {
  const scores = row.cells
    .map((cell) => cell.score)
    .filter((score): score is number => score !== null);
  if (scores.length === 0) return false;
  const max = Math.max(...scores);
  return max > 0 && row.cells[index]?.score === max;
}

export const DIMENSION_ORDER: readonly DimensionKey[] = DIMENSION_KEYS;
export const METRIC_ORDER: readonly MetricKey[] = METRIC_DEFINITIONS.map(
  (definition) => definition.key,
);
