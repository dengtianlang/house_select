"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { CommunityDTO } from "@/lib/scoring/types";
import {
  formatArea,
  formatConfidence,
  formatMonthly,
  formatPricePerSqm,
  formatScore,
  isLowConfidence,
} from "@/client/format";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ParserEntryDialog } from "@/components/parser/parser-entry-dialog";
import { CommunityCreateDialog } from "./community-create-dialog";
import { CommunityEditDrawer } from "./community-edit-drawer";
import { CommunityList } from "./community-list";
import { ExplainTree } from "./explain-tree";
import { usePlateDetail } from "./use-plate-detail";

export function PlateDetailPage({ plateId }: { plateId: string }) {
  const { data, loading, error, refresh } = usePlateDetail(plateId);
  const [addOpen, setAddOpen] = React.useState(false);
  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CommunityDTO | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  async function handleMutated(message: string) {
    setNotice(message);
    await refresh();
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-3 p-4 pb-24 lg:pb-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-[420px] w-full" />
      </div>
    );
  }

  if (error?.code === "NOT_FOUND" || (!data && !loading)) {
    return (
      <div className="mx-auto max-w-xl p-4 pb-24 lg:pb-8">
        <Card>
          <CardHeader>
            <CardTitle>未找到该板块</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>板块 ID“{plateId}”不存在或已被删除。</p>
            <Button asChild size="sm" variant="outline">
              <Link href="/">
                <ArrowLeft className="size-4" />
                返回看板
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl p-4 pb-24 lg:pb-8">
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>板块详情加载失败</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error?.message ?? "未知错误"}</p>
            <Button type="button" size="sm" onClick={() => void refresh()}>
              <RefreshCw className="size-4" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const representative = data.evaluation.representative;
  const lowConfidence = isLowConfidence(representative.confidence);

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 pb-24 pt-4 lg:px-6 lg:pb-8">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold">{data.evaluation.plate.name}</h1>
            {data.districtName ? (
              <Badge variant="muted">{data.districtName}</Badge>
            ) : null}
            {data.evaluation.isFallbackFromPlateCenter ? (
              <Badge variant="warning">板块中心点估算</Badge>
            ) : null}
            {lowConfidence ? <Badge variant="warning">低置信度</Badge> : null}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            代表小区：{representative.targetName} · 数据覆盖{" "}
            {formatConfidence(representative.confidence)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/">
              <ArrowLeft className="size-4" />
              返回看板
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPasteOpen(true)}
          >
            <ClipboardPaste className="size-4" />
            粘贴文本快速导入
          </Button>
          <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" />
            极简新增标杆
          </Button>
        </div>
      </div>

      {notice ? (
        <Alert variant="success">
          <CheckCircle2 />
          <AlertTitle>已更新</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {representative.isFallbackFromPlateCenter ? (
        <Alert variant="warning">
          <AlertTitle>当前使用板块中心点估算</AlertTitle>
          <AlertDescription>
            该板块尚无标杆小区，通勤/地铁/价格按板块中心点与参考均价降级计算；
            新增标杆小区后会切换为小区级评估。
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-muted-foreground">综合分</div>
            <div className="text-xl font-semibold tabular-nums">
              {formatScore(representative.totalScore)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">参考均价</div>
            <div className="text-base font-medium">
              {formatPricePerSqm(data.evaluation.plate.avgPriceSqm)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">预算可买面积</div>
            <div className="text-base font-medium">
              {formatArea(representative.finance.buyableAreaSqm)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">估算月供</div>
            <div className="text-base font-medium">
              {formatMonthly(representative.finance.monthlyPaymentYuan)}
            </div>
          </div>
        </CardContent>
      </Card>

      {representative.rejectionReasons.length > 0 ? (
        <Alert variant="destructive">
          <AlertTitle>硬门槛淘汰原因</AlertTitle>
          <AlertDescription>{representative.rejectionReasons.join("；")}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>5 维 × 12 项可解释拆解</CardTitle>
        </CardHeader>
        <CardContent>
          <ExplainTree evaluation={representative} />
        </CardContent>
      </Card>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">标杆小区</h2>
          <span className="text-[11px] text-muted-foreground">
            {data.evaluation.communities.length} 个参与板块聚合
          </span>
        </div>
        <CommunityList
          evaluation={data.evaluation}
          communities={data.communities}
          onEdit={(community) => setEditing(community)}
        />
      </div>

      <CommunityCreateDialog
        open={addOpen}
        plateId={plateId}
        plateName={data.evaluation.plate.name}
        onOpenChange={setAddOpen}
        onCreated={() => handleMutated("已新增标杆小区，评分与覆盖率已刷新。")}
      />

      <CommunityEditDrawer
        community={editing}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onUpdated={() => handleMutated("小区信息已更新，评分与覆盖率已刷新。")}
      />

      <ParserEntryDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        plateId={plateId}
        plateName={data.evaluation.plate.name}
        onCommitted={(message) => void handleMutated(message)}
      />
    </div>
  );
}
