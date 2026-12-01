"use client";

import { Pencil } from "lucide-react";
import type { CommunityDTO } from "@/lib/scoring/types";
import type { PlateEvaluation } from "@/lib/scoring/types";
import {
  formatArea,
  formatConfidence,
  formatMonthly,
  formatPricePerSqm,
  formatScore,
  isLowConfidence,
} from "@/client/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

function sourceLabel(source: CommunityDTO["dataSource"]): string {
  if (source === "seed") return "种子";
  if (source === "manual") return "人工";
  return "导入";
}

export interface CommunityListProps {
  evaluation: PlateEvaluation;
  communities: CommunityDTO[];
  onEdit: (community: CommunityDTO) => void;
}

export function CommunityList({
  evaluation,
  communities,
  onEdit,
}: CommunityListProps) {
  if (evaluation.communities.length === 0) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          该板块暂无标杆小区，当前评分使用板块中心点与参考均价估算。
          可通过“极简新增标杆小区”补充。
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {evaluation.communities.map((communityEvaluation) => {
        const community = communities.find(
          (item) => item.id === communityEvaluation.targetId,
        );
        const low = isLowConfidence(communityEvaluation.confidence);
        return (
          <Card key={communityEvaluation.targetId}>
            <CardContent className="space-y-2 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-medium">
                      {communityEvaluation.targetName}
                    </span>
                    {community ? (
                      <Badge variant="muted">{sourceLabel(community.dataSource)}</Badge>
                    ) : null}
                    {community?.isBenchmark ? (
                      <Badge variant="outline">标杆</Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatPricePerSqm(communityEvaluation.finance.avgPriceSqm)} · 可买{" "}
                    {formatArea(communityEvaluation.finance.buyableAreaSqm)} · 月供{" "}
                    {formatMonthly(communityEvaluation.finance.monthlyPaymentYuan)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold tabular-nums">
                    {formatScore(communityEvaluation.totalScore)}
                  </span>
                  <Badge
                    variant={
                      communityEvaluation.passedHardFilters ? "success" : "destructive"
                    }
                  >
                    {communityEvaluation.passedHardFilters ? "通过" : "淘汰"}
                  </Badge>
                  <Badge variant={low ? "warning" : "muted"}>
                    覆盖 {formatConfidence(communityEvaluation.confidence)}
                  </Badge>
                </div>
              </div>

              {!communityEvaluation.passedHardFilters &&
              communityEvaluation.rejectionReasons.length > 0 ? (
                <ul className="rounded-md border border-destructive/20 bg-destructive/5 p-2 text-[10px] text-destructive">
                  {communityEvaluation.rejectionReasons.map((reason) => (
                    <li key={reason} className="break-words">
                      · {reason}
                    </li>
                  ))}
                </ul>
              ) : null}

              {community ? (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onEdit(community)}
                  >
                    <Pencil className="size-3.5" />
                    编辑小区
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
