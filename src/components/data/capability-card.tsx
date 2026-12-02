"use client";

import type { JSX } from "react";
import { Clock3, KeyRound, Loader2, Database } from "lucide-react";
import type { GeoStatusResponse } from "@/client/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export interface CapabilityCardProps {
  status: GeoStatusResponse | null;
  loading?: boolean;
}

/** 地理数据能力概览：运行模式、覆盖率、工作地缓存键与最后补全时间。 */
export function CapabilityCard({
  status,
  loading,
}: CapabilityCardProps): JSX.Element {
  if (loading || !status) {
    return (
      <Card aria-busy="true" aria-label="服务能力加载中">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">服务能力</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-5 w-24 rounded-full" />
            <span className="text-[11px] text-muted-foreground">加载中…</span>
          </div>
          <Skeleton className="h-4 w-32" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const { counts } = status;
  const covered = counts.amap + counts.fallback + counts.manual;
  const isAmap = status.mode === "amap";

  const breakdown = [
    { label: "高德", value: counts.amap },
    { label: "本地估算", value: counts.fallback },
    { label: "手工", value: counts.manual },
    { label: "缺失", value: counts.missing },
  ];

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <Database className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate">服务能力</span>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant={isAmap ? "success" : "warning"}>
              <KeyRound className="mr-1 size-3" />
              {isAmap ? "高德增强" : "无 Key 降级模式"}
            </Badge>
            {status.inProgress ? (
              <Badge variant="secondary">
                <Loader2 className="mr-1 size-3 animate-spin" />
                运行中
              </Badge>
            ) : null}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-2.5 pt-0">
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-2 gap-y-1">
          <div className="min-w-0">
            <div className="text-[11px] text-muted-foreground">缓存覆盖率</div>
            <div className="text-lg font-semibold leading-none tabular-nums">
              {covered}/{counts.total}
            </div>
          </div>
          <p className="min-w-0 text-[11px] leading-relaxed text-muted-foreground">
            {isAmap
              ? "已配置高德 Web 服务 Key，在线增强可用。"
              : "本地估算兜底可用，配置 Key 后自动增强。"}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          {breakdown.map((item) => (
            <div
              key={item.label}
              className="min-w-0 rounded-md bg-muted/40 px-1 py-1.5"
            >
              <div className="truncate text-[10px] text-muted-foreground">
                {item.label}
              </div>
              <div className="text-xs font-medium tabular-nums">{item.value}</div>
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
            <KeyRound className="size-3 shrink-0" />
            <span className="shrink-0">工作地缓存键</span>
            <code
              className="min-w-0 break-all rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground"
              title={status.workplaceHash}
            >
              {status.workplaceHash
                ? `${status.workplaceHash.slice(0, 12)}…`
                : "未设置"}
            </code>
          </div>
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
            <Clock3 className="size-3 shrink-0" />
            <span>最后更新：</span>
            <span className="min-w-0 break-words text-foreground">
              {status.lastFetchedAt
                ? new Date(status.lastFetchedAt).toLocaleString("zh-CN")
                : "尚未补全"}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
