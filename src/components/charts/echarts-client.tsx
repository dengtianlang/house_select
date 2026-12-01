"use client";

import * as React from "react";
import * as echarts from "echarts/core";
import { RadarChart, ScatterChart } from "echarts/charts";
import {
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  TitleComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";
import { cn } from "@/client/utils";

echarts.use([
  RadarChart,
  ScatterChart,
  CanvasRenderer,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  GraphicComponent,
  MarkLineComponent,
  TitleComponent,
]);

export interface EChartsClientProps {
  option: EChartsCoreOption;
  className?: string;
  height?: number | string;
  ariaLabel?: string;
}

export function EChartsClient({
  option,
  className,
  height = 320,
  ariaLabel,
}: EChartsClientProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const chartRef = React.useRef<echarts.ECharts | null>(null);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = echarts.init(container, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    chart.setOption(option);

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
    // init once; option updates handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      style={{ height }}
      role="img"
      aria-label={ariaLabel ?? "图表"}
    />
  );
}
