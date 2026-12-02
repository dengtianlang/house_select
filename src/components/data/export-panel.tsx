"use client";

import type { JSX } from "react";
import type { ExportKind, ImportEntity } from "@/client/types";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface ExportPanelProps {
  downloading: string | null;
  onExport: (kind: ExportKind, entity?: ImportEntity) => Promise<unknown> | void;
}

interface ExportAction {
  kind: ExportKind;
  entity?: ImportEntity;
  label: string;
  busyLabel: string;
}

const EXPORT_ACTIONS: readonly ExportAction[] = [
  {
    kind: "json",
    label: "导出 JSON",
    busyLabel: "正在导出 JSON…",
  },
  {
    kind: "sqlite",
    label: "导出 SQLite 备份",
    busyLabel: "正在导出 SQLite 备份…",
  },
  {
    kind: "csv",
    entity: "plates",
    label: "导出板块 CSV",
    busyLabel: "正在导出板块 CSV…",
  },
  {
    kind: "csv",
    entity: "communities",
    label: "导出小区 CSV",
    busyLabel: "正在导出小区 CSV…",
  },
];

function exportKey(kind: ExportKind, entity?: ImportEntity): string {
  return `export:${kind}:${entity ?? ""}`;
}

export function ExportPanel(props: ExportPanelProps): JSX.Element {
  const { downloading, onExport } = props;
  const disabled = downloading !== null;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">全库备份与导出</CardTitle>
        <CardDescription>
          JSON 含 7 张表；SQLite 为 WAL 一致性快照；CSV 与导入模板同列，可直接回导。
        </CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">
          {EXPORT_ACTIONS.map((action) => {
            const active = downloading === exportKey(action.kind, action.entity);
            return (
              <Button
                key={`${action.kind}:${action.entity ?? ""}`}
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                disabled={disabled}
                onClick={() => {
                  void onExport(action.kind, action.entity);
                }}
              >
                <Download className="size-4" />
                {active ? action.busyLabel : action.label}
              </Button>
            );
          })}
        </div>
        <ul className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
          <li>JSON：包含 7 张核心表，适合归档与迁移。</li>
          <li>SQLite：WAL 一致性快照，可独立打开校验。</li>
          <li>CSV：与导入模板同列结构，修改后可原样回导。</li>
        </ul>
      </CardContent>
    </Card>
  );
}
