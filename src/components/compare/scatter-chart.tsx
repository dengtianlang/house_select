"use client";

import * as React from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { CompareItem } from "@/client/types";
import { buildScatterData, quadrantLabel } from "@/client/compare-transforms";
import { formatMonthlyRatio, formatPricePerSqm } from "@/client/format";
import { EChartsClient } from "@/components/charts/echarts-client";

const COLORS = ["#1d4ed8", "#047857", "#b45309", "#7e22ce"];

export function ScatterChart({ items }: { items: CompareItem[] }) {
  const data = React.useMemo(() => buildScatterData(items), [items]);

  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      color: COLORS,
      grid: { left: 56, right: 24, top: 32, bottom: 46 },
      tooltip: {
        trigger: "item",
        formatter: (params: any) => {
          const value = params.value as [number, number];
          return [
            `<strong>${params.name}</strong>`,
            `参考均价 ${formatPricePerSqm(value[0])}`,
            `综合分 ${value[1].toFixed(1)}`,
          ].join("<br/>");
        },
      },
      xAxis: {
        type: "value",
        name: "参考均价（元/㎡）",
        nameTextStyle: { fontSize: 11 },
        axisLabel: {
          fontSize: 10,
          formatter: (value: number) => `${(value / 10_000).toFixed(1)}万`,
        },
        splitLine: { lineStyle: { color: "#e2e8f0" } },
      },
      yAxis: {
        type: "value",
        name: "综合得分",
        min: 0,
        max: 100,
        nameTextStyle: { fontSize: 11 },
        axisLabel: { fontSize: 10 },
        splitLine: { lineStyle: { color: "#e2e8f0" } },
      },
      series: [
        {
          type: "scatter",
          symbolSize: 18,
          data: data.points.map((point, index) => ({
            value: [point.x, point.y],
            name: point.label,
            itemStyle: { color: COLORS[index % COLORS.length] },
          })),
          label: {
            show: true,
            position: "right",
            fontSize: 10,
            formatter: (params: any) => params.name,
          },
          markLine: {
            silent: true,
            symbol: "none",
            label: { show: false },
            lineStyle: { type: "dashed", color: "#94a3b8" },
            data: [
              ...(data.xMedian !== null ? [{ xAxis: data.xMedian }] : []),
              ...(data.yMedian !== null ? [{ yAxis: data.yMedian }] : []),
            ],
          },
        },
      ],
    }),
    [data],
  );

  if (data.points.length === 0) {
    return (
      <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
        当前候选都没有综合分，暂无法绘制散点。请先在矩阵中查看“待补全”原因。
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <EChartsClient
        option={option}
        height={330}
        ariaLabel="候选标的参考均价与综合得分四象限散点图"
      />
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span>左上：相对低均价·高得分</span>
        <span>右上：高均价·高得分</span>
        <span>左下：低均价·低得分</span>
        <span>右下：高均价·低得分</span>
      </div>
      <p className="text-[10px] text-muted-foreground">
        象限阈值取当前候选集的中位均价/中位总分。
      </p>
      {data.excluded.length > 0 ? (
        <p className="text-[10px] text-warning-foreground">
          未入散点（综合分待补全）：{data.excluded.map((item) => item.label).join("、")}
        </p>
      ) : null}
      <ul className="flex flex-wrap gap-2 text-[10px] text-muted-foreground">
        {data.points.map((point) => (
          <li key={point.key}>
            {point.label}：{quadrantLabel(point, data.xMedian, data.yMedian)} · 月供承受比{" "}
            {formatMonthlyRatio(
              items.find((item) => item.key === point.key)?.evaluation.finance
                .monthlyRatio ?? 0,
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
