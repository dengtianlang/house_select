"use client";

import * as React from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { CompareItem } from "@/client/types";
import { buildRadarData } from "@/client/compare-transforms";
import { DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/constants";
import { EChartsClient } from "@/components/charts/echarts-client";

const COLORS = ["#1d4ed8", "#047857", "#b45309", "#7e22ce"];

export function RadarChart({ items }: { items: CompareItem[] }) {
  const series = React.useMemo(() => buildRadarData(items), [items]);

  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      color: COLORS,
      tooltip: {
        trigger: "item",
        formatter: (params: any) => {
          const entry = series[params.seriesIndex];
          if (!entry) return "";
          return [
            `<strong>${entry.name}</strong>`,
            ...entry.values.map(
              (value, index) =>
                `${DIMENSION_LABELS[DIMENSION_KEYS[index]]}: ${
                  entry.missing[index]
                    ? "缺失（不计 0 分）"
                    : value.toFixed(1)
                }`,
            ),
          ].join("<br/>");
        },
      },
      legend: {
        bottom: 0,
        type: "scroll",
        data: series.map((entry) => entry.name),
        textStyle: { fontSize: 11 },
      },
      radar: {
        indicator: DIMENSION_KEYS.map((key) => ({
          name: DIMENSION_LABELS[key],
          max: 100,
        })),
        radius: "62%",
        splitNumber: 4,
        axisName: { color: "#475569", fontSize: 11 },
        splitLine: { lineStyle: { color: "#e2e8f0" } },
        splitArea: {
          areaStyle: {
            color: ["rgba(248,250,252,0.4)", "rgba(241,245,249,0.4)"],
          },
        },
      },
      series: series.map((entry) => ({
        type: "radar",
        name: entry.name,
        data: [{ value: entry.values, name: entry.name }],
        symbol: "circle",
        symbolSize: 5,
        lineStyle: {
          width: 1.5,
          type: entry.missing.some(Boolean) ? "dashed" : "solid",
        },
        areaStyle: { opacity: 0.08 },
      })),
    }),
    [series],
  );

  return (
    <div className="space-y-1">
      <EChartsClient
        option={option}
        height={330}
        ariaLabel="候选标的五维能力雷达图"
      />
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        缺失维度在雷达图上以中心占位并显示虚线，tooltip 明确标注“缺失（不计 0 分）”。
      </p>
    </div>
  );
}
