"use client";

import { ChevronDown, ChevronUp, MapPin, Plus, X } from "lucide-react";
import type { CompareTarget } from "@/client/types";
import {
  formatArea,
  formatConfidence,
  formatMonthly,
  formatPricePerSqm,
  formatScore,
  isLowConfidence,
} from "@/client/format";
import { targetKey } from "@/client/compare-store";
import type { PlateEvaluation } from "@/lib/scoring/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface PlateCardProps {
  plateEvaluation: PlateEvaluation;
  districtName?: string;
  expanded: boolean;
  selected: boolean;
  compareTargets: CompareTarget[];
  maxCompareReached: boolean;
  onToggleExpanded: () => void;
  onSelect: () => void;
  onLocate?: () => void;
  onToggleCompare: (target: CompareTarget) => void;
  selectedCommunityId?: string | null;
  onSelectCommunity?: (communityId: string) => void;
}

export function PlateCard({
  plateEvaluation,
  districtName,
  expanded,
  selected,
  compareTargets,
  maxCompareReached,
  onToggleExpanded,
  onSelect,
  onLocate,
  onToggleCompare,
  selectedCommunityId,
  onSelectCommunity,
}: PlateCardProps) {
  const representative = plateEvaluation.representative;
  const plateTarget: CompareTarget = { type: "plate", id: plateEvaluation.plate.id };
  const plateKey = targetKey(plateTarget);
  const plateCompared = compareTargets.some(
    (target) => targetKey(target) === plateKey,
  );
  const lowConfidence = isLowConfidence(representative.confidence);

  return (
    <Card
      className={`overflow-hidden transition-shadow ${
        selected ? "ring-2 ring-primary/60" : ""
      }`}
    >
      <CardHeader className="cursor-pointer pb-2" onClick={onSelect}>
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="truncate text-sm">
              {plateEvaluation.plate.name}
            </CardTitle>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {districtName ?? plateEvaluation.plate.districtId}
              {representative.targetType === "community"
                ? ` · 代表：${representative.targetName}`
                : " · 板块中心点估算"}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-lg font-semibold leading-none tabular-nums">
              {formatScore(representative.totalScore)}
            </span>
            <Badge variant={lowConfidence ? "warning" : "muted"}>
              覆盖 {formatConfidence(representative.confidence)}
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 pt-1">
          <Badge variant={representative.passedHardFilters ? "success" : "destructive"}>
            {representative.passedHardFilters ? "通过硬门槛" : "已淘汰"}
          </Badge>
          {plateEvaluation.isFallbackFromPlateCenter ? (
            <Badge variant="warning">板块中心点估算</Badge>
          ) : null}
          {lowConfidence ? <Badge variant="warning">低置信度</Badge> : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-2 pt-0">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-md bg-muted/40 px-1 py-1.5">
            <div className="text-[10px] text-muted-foreground">参考均价</div>
            <div className="text-xs font-medium">
              {formatPricePerSqm(plateEvaluation.plate.avgPriceSqm)}
            </div>
          </div>
          <div className="rounded-md bg-muted/40 px-1 py-1.5">
            <div className="text-[10px] text-muted-foreground">可买面积</div>
            <div className="text-xs font-medium">
              {formatArea(representative.finance.buyableAreaSqm)}
            </div>
          </div>
          <div className="rounded-md bg-muted/40 px-1 py-1.5">
            <div className="text-[10px] text-muted-foreground">估算月供</div>
            <div className="text-xs font-medium">
              {formatMonthly(representative.finance.monthlyPaymentYuan)}
            </div>
          </div>
        </div>

        {!representative.passedHardFilters &&
        representative.rejectionReasons.length > 0 ? (
          <ul className="space-y-0.5 rounded-md border border-destructive/20 bg-destructive/5 p-2 text-[11px] leading-relaxed text-destructive">
            {representative.rejectionReasons.map((reason) => (
              <li key={reason} className="break-words">
                · {reason}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={plateCompared ? "secondary" : "default"}
            className="min-h-9 flex-1 text-[11px]"
            onClick={(event) => {
              event.stopPropagation();
              onToggleCompare(plateTarget);
            }}
            disabled={!plateCompared && maxCompareReached}
          >
            {plateCompared ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
            {plateCompared ? "移出对比" : "加入对比"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-9 text-[11px]"
            onClick={(event) => {
              event.stopPropagation();
              (onLocate ?? onSelect)();
            }}
          >
            <MapPin className="size-3.5" />
            定位
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="min-h-9 px-2"
            onClick={(event) => {
              event.stopPropagation();
              onToggleExpanded();
            }}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            <span className="sr-only">{expanded ? "收起标杆小区" : "展开标杆小区"}</span>
          </Button>
        </div>

        {expanded ? (
          <div className="space-y-1.5 border-t pt-2">
            {plateEvaluation.communities.length === 0 ? (
              <p className="rounded-md bg-warning/10 p-2 text-[11px] text-warning-foreground">
                {representative.fallbackNote ??
                  "该板块暂无标杆小区，当前使用板块中心点估算。"}
              </p>
            ) : (
              plateEvaluation.communities.map((community) => {
                const target: CompareTarget = {
                  type: "community",
                  id: community.targetId,
                };
                const compared = compareTargets.some(
                  (item) => targetKey(item) === targetKey(target),
                );
                const communitySelected =
                  selectedCommunityId === community.targetId;
                return (
                  <div
                    key={community.targetId}
                    data-community-selected={communitySelected ? "true" : "false"}
                    className={`rounded-md border bg-background p-2 ${
                      communitySelected
                        ? "ring-2 ring-emerald-600/70 border-emerald-600"
                        : ""
                    } ${onSelectCommunity ? "cursor-pointer" : ""}`}
                    onClick={
                      onSelectCommunity
                        ? () => onSelectCommunity(community.targetId)
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium">
                          {community.targetName}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatPricePerSqm(community.finance.avgPriceSqm)} · 可买{" "}
                          {formatArea(community.finance.buyableAreaSqm)} · 月供{" "}
                          {formatMonthly(community.finance.monthlyPaymentYuan)}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-xs font-semibold tabular-nums">
                          {formatScore(community.totalScore)}
                        </span>
                        <Badge
                          variant={
                            community.passedHardFilters ? "success" : "destructive"
                          }
                        >
                          {community.passedHardFilters ? "通过" : "淘汰"}
                        </Badge>
                        <Badge
                          variant={
                            isLowConfidence(community.confidence)
                              ? "warning"
                              : "muted"
                          }
                        >
                          {formatConfidence(community.confidence)}
                        </Badge>
                      </div>
                    </div>
                    {!community.passedHardFilters &&
                    community.rejectionReasons.length > 0 ? (
                      <p className="mt-1 break-words text-[10px] text-destructive">
                        {community.rejectionReasons.join("；")}
                      </p>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant={compared ? "secondary" : "outline"}
                      className="mt-1.5 h-7 w-full text-[10px]"
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleCompare(target);
                      }}
                      disabled={!compared && maxCompareReached}
                    >
                      {compared ? "移出对比" : "加入对比"}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
