"use client";

import { useState } from "react";
import type { JSX } from "react";
import { KeyRound, Loader2, RefreshCw, Sparkles } from "lucide-react";
import type { EnrichmentRunOptions } from "./use-data-center";
import type {
  EnrichmentRunResult,
  EnrichmentScope,
  GeoStatusResponse,
  GeoTargetStatus,
} from "@/client/types";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { GeoTargetList } from "./geo-target-list";

export interface GeoEnrichmentPanelProps {
  status: GeoStatusResponse | null;
  targets: GeoTargetStatus[];
  enriching: boolean;
  result: EnrichmentRunResult | null;
  onRun: (options: EnrichmentRunOptions) => Promise<unknown> | void;
  onManualEdit: (target: GeoTargetStatus) => void;
}

const SCOPE_OPTIONS: Array<{ value: EnrichmentScope; label: string }> = [
  { value: "missing_or_fallback", label: "缺失/待升级" },
  { value: "all", label: "全部目标" },
  { value: "plate", label: "指定板块" },
];

/** 地理数据补全面板：范围/选项、运行触发、结果摘要与逐目标来源。 */
export function GeoEnrichmentPanel({
  status,
  targets,
  enriching,
  result,
  onRun,
  onManualEdit,
}: GeoEnrichmentPanelProps): JSX.Element {
  const [scope, setScope] =
    useState<EnrichmentScope>("missing_or_fallback");
  const [selectedPlateId, setSelectedPlateId] = useState("");
  const [forceRefresh, setForceRefresh] = useState(false);
  const [overwriteManual, setOverwriteManual] = useState(false);

  const fallbackMode = status?.mode === "fallback";
  const amapMode = status?.mode === "amap";
  const plateOptions = targets.filter(
    (target) => target.targetType === "plate",
  );
  const effectivePlateId =
    selectedPlateId &&
    plateOptions.some((plate) => plate.targetId === selectedPlateId)
      ? selectedPlateId
      : (plateOptions[0]?.targetId ?? "");
  const missingPlate = scope === "plate" && effectivePlateId === "";

  function startRun(fallbackOnly: boolean) {
    if (scope === "plate" && effectivePlateId === "") return;
    void Promise.resolve(
      onRun({
        scope,
        ...(scope === "plate" ? { plateId: effectivePlateId } : {}),
        forceRefresh,
        overwriteManual,
        fallbackOnly,
      }),
    ).catch(() => undefined);
  }

  const summaryStats = result
    ? [
        { label: "请求目标", value: result.requested },
        { label: "高德补全", value: result.enriched },
        { label: "缓存跳过", value: result.skippedCache },
        { label: "手工跳过", value: result.skippedManual },
        { label: "本地估算", value: result.fallbackGenerated },
        { label: "失败", value: result.failed },
      ]
    : [];

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex min-w-0 items-center gap-1.5 text-sm">
            <RefreshCw className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate">地理数据补全</span>
          </CardTitle>
          <Badge
            variant={fallbackMode ? "warning" : amapMode ? "success" : "muted"}
            className="shrink-0"
          >
            {fallbackMode
              ? "无 Key 降级模式"
              : amapMode
                ? "高德增强模式"
                : "状态读取中"}
          </Badge>
        </div>
        <CardDescription>
          批量生成通勤、地铁与 POI 数据；已有手工校准默认保留。
        </CardDescription>
      </CardHeader>

      <CardContent className="min-w-0 space-y-3">
        {fallbackMode ? (
          <Alert variant="warning">
            <KeyRound />
            <AlertTitle>无 Key 降级模式</AlertTitle>
            <AlertDescription>
              未配置高德 Web 服务 Key，在线补全不可用。可生成本地估算基线，
              全程不发起外网请求。
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <div className="min-w-0 space-y-2">
            <div className="min-w-0 space-y-1">
              <Label htmlFor="geo-enrichment-scope">补全范围</Label>
              <select
                id="geo-enrichment-scope"
                value={scope}
                onChange={(event) =>
                  setScope(event.target.value as EnrichmentScope)
                }
                className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {SCOPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {scope === "plate" ? (
              <div className="min-w-0 space-y-1">
                <Label htmlFor="geo-enrichment-plate">选择板块</Label>
                <select
                  id="geo-enrichment-plate"
                  value={effectivePlateId}
                  onChange={(event) => setSelectedPlateId(event.target.value)}
                  disabled={plateOptions.length === 0}
                  className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {plateOptions.length === 0 ? (
                    <option value="">暂无可选板块</option>
                  ) : (
                    plateOptions.map((plate) => (
                      <option key={plate.targetId} value={plate.targetId}>
                        {plate.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col justify-end gap-2 sm:pt-5">
            <label className="flex cursor-pointer items-center gap-2 text-xs leading-none text-foreground">
              <input
                type="checkbox"
                checked={forceRefresh}
                onChange={(event) => setForceRefresh(event.target.checked)}
                className="size-4 shrink-0 cursor-pointer rounded border-input accent-primary"
              />
              <span className="min-w-0">强制刷新高德缓存</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs leading-none text-foreground">
              <input
                type="checkbox"
                checked={overwriteManual}
                onChange={(event) => setOverwriteManual(event.target.checked)}
                className="size-4 shrink-0 cursor-pointer rounded border-input accent-primary"
              />
              <span className="min-w-0">覆盖手工校准</span>
            </label>
          </div>
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => startRun(false)}
              disabled={enriching || fallbackMode || missingPlate}
              className="min-h-9"
            >
              {enriching ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RefreshCw />
              )}
              开始补全
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => startRun(true)}
              disabled={enriching || missingPlate}
              className="min-h-9"
            >
              {enriching ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Sparkles />
              )}
              生成本地估算
            </Button>
            {enriching ? (
              <span
                className="text-[11px] leading-relaxed text-muted-foreground"
                role="status"
              >
                {scope === "plate"
                  ? "运行中…（单板块约 10–20 秒）"
                  : "运行中…（约 3–4 分钟）"}
              </span>
            ) : null}
          </div>
          {fallbackMode ? (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              无 Key 时“开始补全”不可用，请使用“生成本地估算”。
            </p>
          ) : null}
        </div>

        {result ? (
          <section
            aria-label="补全结果汇总"
            className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-2.5"
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
              <h4 className="text-xs font-semibold">补全结果</h4>
              <span className="text-[10px] text-muted-foreground">
                本次运行汇总
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {summaryStats.map((stat) => (
                <div
                  key={stat.label}
                  className="min-w-0 rounded-md bg-background px-1.5 py-1 text-center"
                  aria-label={`${stat.label}：${stat.value}`}
                >
                  <div className="truncate text-[10px] text-muted-foreground">
                    {stat.label}
                  </div>
                  <div className="text-sm font-semibold tabular-nums">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
            {result.globalError ? (
              <Alert variant="destructive">
                <AlertTitle>全局错误</AlertTitle>
                <AlertDescription className="break-words">
                  {result.globalError}
                </AlertDescription>
              </Alert>
            ) : null}
          </section>
        ) : null}

        <GeoTargetList targets={targets} onManualEdit={onManualEdit} />
      </CardContent>
    </Card>
  );
}
