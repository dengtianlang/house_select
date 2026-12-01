"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2, X } from "lucide-react";
import { api, ApiClientError } from "@/client/api";
import {
  MIN_COMPARE,
  parseCompareTargets,
  readCompareDraft,
  removeCompareTarget,
  serializeCompareTargets,
  targetKey,
  writeCompareDraft,
} from "@/client/compare-store";
import type { CompareTarget } from "@/client/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RadarChart } from "./radar-chart";
import { ScatterChart } from "./scatter-chart";
import { MetricsMatrix } from "./metrics-matrix";
import { CompareEmpty } from "./compare-empty";
import { useCompareData } from "./use-compare-data";

function compareUrl(targets: readonly CompareTarget[]): string {
  return targets.length > 0
    ? `/compare?targets=${encodeURIComponent(serializeCompareTargets(targets))}`
    : "/compare";
}

export function ComparePage({ initialRaw }: { initialRaw: string }) {
  const router = useRouter();
  const initial = React.useMemo(() => parseCompareTargets(initialRaw), [initialRaw]);
  const [targets, setTargets] = React.useState<CompareTarget[]>(initial.targets);
  const [notice, setNotice] = React.useState<string | null>(
    initial.invalid.length > 0
      ? `已忽略 ${initial.invalid.length} 个无效对比目标`
      : initial.truncated
        ? "对比栏最多 4 个标的，已截断"
        : null,
  );
  const [filling, setFilling] = React.useState(false);
  const [fillError, setFillError] = React.useState<string | null>(null);
  const [draftLoaded, setDraftLoaded] = React.useState(initial.targets.length > 0);

  React.useEffect(() => {
    if (draftLoaded) return;
    const draft = readCompareDraft();
    if (draft.length > 0) setTargets(draft);
    setDraftLoaded(true);
  }, [draftLoaded]);

  const { items, failed, loading, error } = useCompareData(targets);

  const labels = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of items) map[item.key] = item.label;
    return map;
  }, [items]);

  function replaceTargets(next: CompareTarget[]) {
    setTargets(next);
    writeCompareDraft(next);
    router.replace(compareUrl(next), { scroll: false });
  }

  function handleRemove(key: string) {
    const next = removeCompareTarget(targets, key);
    replaceTargets(next);
  }

  async function handleFillPopular() {
    setFilling(true);
    setFillError(null);
    try {
      const data = await api.getEvaluations({ includeRejected: true });
      const passing = data.plates.filter(
        (plate) => plate.representative.passedHardFilters,
      );
      const candidates = (passing.length >= MIN_COMPARE ? passing : data.plates).slice(
        0,
        4,
      );
      const next = candidates.map((plate) => ({
        type: "plate" as const,
        id: plate.plate.id,
      }));
      replaceTargets(next);
    } catch (caught) {
      setFillError(
        caught instanceof ApiClientError ? caught.message : "填充热门板块失败",
      );
    } finally {
      setFilling(false);
    }
  }

  const showEmpty =
    !loading && (targets.length < MIN_COMPARE || items.length < MIN_COMPARE);
  const emptyMessage =
    targets.length === 0
      ? "尚未选择任何对比标的。"
      : failed.length > 0
        ? `有效的标的只有 ${items.length} 个，至少需要 ${MIN_COMPARE} 个。`
        : undefined;

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 px-3 pb-24 pt-4 lg:px-6 lg:pb-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">横向对比工作台</h1>
          <p className="text-xs text-muted-foreground">
            2–4 个板块或标杆小区混排；图表与 12 项指标直接来自 001 评估服务。
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/">
            <ArrowLeft className="size-4" />
            返回看板
          </Link>
        </Button>
      </div>

      {notice ? (
        <Alert variant="warning">
          <AlertTitle>对比清单提示</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {fillError ? (
        <Alert variant="destructive">
          <AlertTitle>填充失败</AlertTitle>
          <AlertDescription>{fillError}</AlertDescription>
        </Alert>
      ) : null}

      {failed.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>部分标的加载失败</AlertTitle>
          <AlertDescription>
            {failed.map((failure) => labels[failure.key] ?? failure.key).join("、")}：
            可能已被删除或 ID 无效，可移出后重新选择。
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>对比数据加载失败</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {targets.map((target) => {
          const key = targetKey(target);
          return (
            <span
              key={key}
              className="inline-flex items-center gap-1 rounded-full border bg-secondary px-2.5 py-1 text-[11px]"
            >
              {items.find((item) => item.key === key)?.label ?? key}
              <button
                type="button"
                onClick={() => handleRemove(key)}
                aria-label={`移出对比：${labels[key] ?? key}`}
                className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-2">
            <Skeleton className="h-[360px] w-full" />
            <Skeleton className="h-[360px] w-full" />
          </div>
          <Skeleton className="h-[420px] w-full" />
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            正在加载对比标的…
          </p>
        </div>
      ) : showEmpty ? (
        <CompareEmpty
          message={emptyMessage}
          filling={filling}
          onFillPopular={() => void handleFillPopular()}
        />
      ) : (
        <>
          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>五维能力雷达</CardTitle>
              </CardHeader>
              <CardContent>
                <RadarChart items={items} />
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>参考均价 vs 综合得分</CardTitle>
              </CardHeader>
              <CardContent>
                <ScatterChart items={items} />
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>12 项核心指标与财务/硬门槛矩阵</CardTitle>
            </CardHeader>
            <CardContent>
              <MetricsMatrix items={items} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
