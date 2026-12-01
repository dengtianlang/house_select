"use client";

import type { EvaluationResult } from "@/lib/scoring/types";
import {
  formatConfidence,
  formatMetricRaw,
  formatScore,
  formatSource,
  isLowConfidence,
} from "@/client/format";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";

export function ExplainTree({ evaluation }: { evaluation: EvaluationResult }) {
  return (
    <Accordion type="multiple" defaultValue={evaluation.dimensions.map((dimension) => dimension.key)}>
      {evaluation.dimensions.map((dimension) => (
        <AccordionItem key={dimension.key} value={dimension.key}>
          <AccordionTrigger>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{dimension.label}</span>
              <Badge variant="outline">
                {formatScore(dimension.score)} 分 · 权重 {dimension.weight}%
              </Badge>
              <Badge variant={isLowConfidence(dimension.confidence) ? "warning" : "muted"}>
                覆盖 {formatConfidence(dimension.confidence)} ·{" "}
                {dimension.validMetricCount}/{dimension.totalMetricCount}
              </Badge>
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2">
            {dimension.metrics.map((metric) => {
              const rawText = formatMetricRaw(metric.key, metric.rawValue);
              const showRationale =
                Boolean(metric.rationale) &&
                !rawText.includes(metric.rationale as string);

              return (
                <div key={metric.key} className="rounded-lg border bg-background p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium">{metric.label}</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={metric.score === null ? "warning" : "success"}>
                        {metric.score === null ? "待补全" : `${formatScore(metric.score)} 分`}
                      </Badge>
                      <Badge variant="outline">
                        维度内 {Math.round(metric.weightShareWithinDimension * 100)}%
                      </Badge>
                      <Badge variant="muted">{formatSource(metric.source)}</Badge>
                      {metric.inheritedFrom === "plate" ? (
                        <Badge variant="warning">继承板块学区</Badge>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1 break-words text-[11px] leading-relaxed text-muted-foreground">
                    {rawText}
                  </p>
                  {showRationale ? (
                    <p className="mt-1 break-words text-[11px] leading-relaxed">
                      依据：{metric.rationale}
                    </p>
                  ) : null}
                  {metric.missingReason ? (
                    <p className="mt-1 text-[10px] text-destructive">
                      缺失原因：{metric.missingReason}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
