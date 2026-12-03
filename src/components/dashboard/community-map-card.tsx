"use client";

import Link from "next/link";
import { Plus, X } from "lucide-react";
import {
  formatArea,
  formatConfidence,
  formatDistance,
  formatMonthly,
  formatPricePerSqm,
  formatScore,
  formatSource,
  isLowConfidence,
} from "@/client/format";
import type {
  EvaluationResult,
  MetricKey,
  MetricResult,
} from "@/lib/scoring/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface CommunityMapCardProps {
  community: EvaluationResult;
  compared: boolean;
  maxCompareReached: boolean;
  onToggleCompare: () => void;
  onClose: () => void;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function commuteSummary(metric: MetricResult | undefined): string {
  if (!metric || metric.score === null) {
    return metric?.missingReason ?? "未采集";
  }
  const raw = asRecord(metric.rawValue);
  const workplaces = Array.isArray(raw.workplaces)
    ? (raw.workplaces as Array<Record<string, unknown>>)
    : [];
  if (workplaces.length === 0) {
    return metric.missingReason ?? "未采集";
  }
  const detail = workplaces
    .map(
      (workplace) =>
        `${String(workplace.name ?? "—")} ${String(workplace.minutes ?? "—")}分钟`,
    )
    .join(" / ");
  return `${detail}（${formatSource(metric.source)}）`;
}

function metroSummary(metric: MetricResult | undefined): string {
  if (!metric || metric.score === null) {
    return metric?.missingReason ?? "未采集";
  }
  const raw = asRecord(metric.rawValue);
  if (
    raw.stationName === null ||
    raw.stationName === undefined ||
    raw.distanceMeters === null ||
    raw.distanceMeters === undefined
  ) {
    return metric.missingReason ?? "未采集";
  }
  return `${String(raw.stationName)} ${formatDistance(
    Number(raw.distanceMeters),
  )}（${formatSource(metric.source)}）`;
}

function comboSummary(
  community: EvaluationResult,
  metric: MetricResult | undefined,
): string {
  const inherited =
    community.schoolCardInheritedFromPlate ||
    metric?.inheritedFrom === "plate";
  const suffix = inherited ? "（继承板块）" : "";
  if (!metric || metric.score === null) {
    return `${metric?.missingReason ?? "未采集"}${suffix}`;
  }
  const raw = asRecord(metric.rawValue);
  if (raw.comboRating === null || raw.comboRating === undefined) {
    return `${metric.missingReason ?? "未采集"}${suffix}`;
  }
  const zoneName =
    raw.zoneName === null || raw.zoneName === undefined
      ? ""
      : String(raw.zoneName);
  return `${zoneName ? `${zoneName} · ` : ""}${String(raw.comboRating)} 星${suffix}`;
}

function policySummary(
  community: EvaluationResult,
  metric: MetricResult | undefined,
): string {
  const inherited =
    community.schoolCardInheritedFromPlate ||
    metric?.inheritedFrom === "plate";
  const suffix = inherited ? "（继承板块）" : "";
  if (!metric) {
    return `未采集${suffix}`;
  }
  const raw = asRecord(metric.rawValue);
  const riskTags = Array.isArray(raw.riskTags)
    ? raw.riskTags.filter((tag): tag is string => typeof tag === "string")
    : null;
  if (riskTags === null || riskTags.length === 0) {
    return `未采集${suffix}`;
  }
  return `${riskTags.join("、")}${suffix}`;
}

function pitfallSummary(metric: MetricResult | undefined): string {
  if (!metric) {
    return "未采集";
  }
  const raw = asRecord(metric.rawValue);
  const pitfallTags = raw.pitfallTags;
  if (pitfallTags === null || pitfallTags === undefined) {
    return "未采集";
  }
  if (!Array.isArray(pitfallTags)) {
    return "未采集";
  }
  const tags = pitfallTags.filter(
    (tag): tag is string => typeof tag === "string",
  );
  return tags.length === 0 ? "确认无硬伤" : tags.join("、");
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-start gap-1.5 text-[11px] leading-relaxed">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words">{value}</span>
    </div>
  );
}

export function CommunityMapCard({
  community,
  compared,
  maxCompareReached,
  onToggleCompare,
  onClose,
}: CommunityMapCardProps) {
  const lowConfidence =
    isLowConfidence(community.confidence) ||
    community.lowConfidenceWarning;
  const metrics = community.dimensions.flatMap((dimension) => dimension.metrics);
  const metricByKey = new Map<MetricKey, MetricResult>(
    metrics.map((metric) => [metric.key, metric]),
  );
  const metric = (key: MetricKey): MetricResult | undefined =>
    metricByKey.get(key);

  return (
    <div className="absolute inset-x-3 top-14 z-30 max-h-[calc(100dvh-11rem)] min-w-0 overflow-y-auto overscroll-contain rounded-xl border bg-background/95 p-2.5 break-words shadow-lg backdrop-blur lg:inset-x-auto lg:right-16 lg:top-3 lg:max-h-[calc(100%-5.5rem)] lg:w-80">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="min-w-0 break-words text-sm font-semibold leading-tight">
            {community.targetName}
          </div>
          <div className="mt-0.5 break-words text-[11px] text-muted-foreground">
            {community.plateName}
          </div>
        </div>
        <div className="flex shrink-0 items-start gap-1">
          <span className="text-lg font-semibold leading-none tabular-nums">
            {formatScore(community.totalScore)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mr-1 -mt-1 size-8"
            aria-label="关闭小区卡片"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Badge
          variant={community.passedHardFilters ? "success" : "destructive"}
        >
          {community.passedHardFilters ? "通过" : "已淘汰"}
        </Badge>
        <Badge variant={lowConfidence ? "warning" : "muted"}>
          覆盖 {formatConfidence(community.confidence)}
        </Badge>
        {lowConfidence ? <Badge variant="warning">低置信度</Badge> : null}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5 min-w-0">
        <div className="min-w-0 rounded-md bg-muted/40 px-1.5 py-1.5 text-center">
          <div className="text-[10px] text-muted-foreground">小区均价</div>
          <div className="break-words text-xs font-medium">
            {formatPricePerSqm(community.finance.avgPriceSqm)}
          </div>
        </div>
        <div className="min-w-0 rounded-md bg-muted/40 px-1.5 py-1.5 text-center">
          <div className="text-[10px] text-muted-foreground">预算可买面积</div>
          <div className="break-words text-xs font-medium">
            {formatArea(community.finance.buyableAreaSqm)}
          </div>
        </div>
        <div className="min-w-0 rounded-md bg-muted/40 px-1.5 py-1.5 text-center">
          <div className="text-[10px] text-muted-foreground">估算月供</div>
          <div className="break-words text-xs font-medium">
            {formatMonthly(community.finance.monthlyPaymentYuan)}
          </div>
        </div>
      </div>

      {!community.passedHardFilters ? (
        <div className="mt-2 rounded-md border border-destructive/30 bg-destructive/5 p-2">
          <div className="text-xs font-semibold text-destructive">已淘汰</div>
          <ul className="mt-1 space-y-0.5 text-[11px] leading-relaxed text-destructive">
            {community.rejectionReasons.map((reason, index) => (
              <li key={`${reason}-${index}`} className="break-words">
                · {reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div
        className="mt-2 space-y-1 border-t pt-2"
        data-testid="community-map-summary"
      >
        <SummaryRow
          label="通勤"
          value={commuteSummary(metric("amenities.commute"))}
        />
        <SummaryRow
          label="最近地铁"
          value={metroSummary(metric("amenities.metro_distance"))}
        />
        <SummaryRow
          label="学区组合"
          value={comboSummary(community, metric("school.combo_quality"))}
        />
        <SummaryRow
          label="学区政策"
          value={policySummary(community, metric("school.policy_certainty"))}
        />
        <SummaryRow
          label="避坑硬伤"
          value={pitfallSummary(metric("quality.pitfall_hardship"))}
        />
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={compared ? "secondary" : "default"}
          className="min-h-9 flex-1 text-[11px]"
          disabled={!compared && maxCompareReached}
          onClick={onToggleCompare}
        >
          {compared ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
          {compared ? "移出对比" : "加入对比"}
        </Button>
        <Button asChild variant="outline" size="sm" className="min-h-9 text-[11px]">
          <Link href={`/plates/${community.plateId}`}>板块详情</Link>
        </Button>
      </div>
    </div>
  );
}
