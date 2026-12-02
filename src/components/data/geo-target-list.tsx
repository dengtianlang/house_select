"use client";

import type { JSX } from "react";
import { MapPin } from "lucide-react";
import type { GeoTargetStatus } from "@/client/types";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface GeoTargetListProps {
  targets: GeoTargetStatus[];
  onManualEdit: (target: GeoTargetStatus) => void;
}

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

const SOURCE_META: Record<
  NonNullable<GeoTargetStatus["source"]>,
  { label: string; variant: BadgeVariant }
> = {
  amap: { label: "高德", variant: "success" },
  fallback: { label: "本地估算", variant: "warning" },
  manual: { label: "手工", variant: "secondary" },
};

const MISSING_SOURCE_META: { label: string; variant: BadgeVariant } = {
  label: "未补全",
  variant: "muted",
};

const TYPE_META: Record<
  GeoTargetStatus["targetType"],
  { label: string; variant: BadgeVariant }
> = {
  plate: { label: "板块", variant: "secondary" },
  community: { label: "小区", variant: "outline" },
};

function sourceMeta(source: GeoTargetStatus["source"]): {
  label: string;
  variant: BadgeVariant;
} {
  if (source === null) return MISSING_SOURCE_META;
  return SOURCE_META[source];
}

/** 逐目标展示地理补全来源，并提供手工校准入口。 */
export function GeoTargetList({
  targets,
  onManualEdit,
}: GeoTargetListProps): JSX.Element {
  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex min-w-0 items-center gap-1.5 text-sm">
            <MapPin className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate">补全目标</span>
          </CardTitle>
          <Badge variant="muted" className="shrink-0">
            {targets.length} 个目标
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="min-w-0 p-0">
        <div className="min-w-0 max-w-full overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left text-xs">
            <caption className="sr-only">地理补全目标列表</caption>
            <thead className="border-y bg-muted/40 text-[11px] text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  名称
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  类型
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  数据来源
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {targets.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-6 text-center text-xs text-muted-foreground"
                  >
                    暂无可补全的目标
                  </td>
                </tr>
              ) : (
                targets.map((target) => {
                  const source = sourceMeta(target.source);
                  const type = TYPE_META[target.targetType];
                  return (
                    <tr
                      key={`${target.targetType}:${target.targetId}`}
                      className="align-top"
                    >
                      <td className="max-w-[16rem] px-3 py-2">
                        <div className="min-w-0 break-words font-medium">
                          {target.name}
                        </div>
                        <div className="break-all text-[10px] text-muted-foreground">
                          {target.targetId}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={type.variant}>{type.label}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={source.variant}>{source.label}</Badge>
                        {target.targetType === "community" &&
                        target.coordinateSource === "plate_center" ? (
                          <div
                            className="mt-1 flex min-w-0 items-start gap-1 rounded border border-warning/40 bg-warning/10 px-1.5 py-1 text-[10px] leading-relaxed text-warning-foreground"
                            title="该目标缺少自身坐标，暂以所属板块中心点估算通勤与距离。"
                          >
                            <MapPin className="mt-0.5 size-3 shrink-0" />
                            <span className="min-w-0">
                              板块中心点（坐标回退）
                            </span>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 whitespace-nowrap px-2 text-[11px]"
                          onClick={() => onManualEdit(target)}
                        >
                          手动校准
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
