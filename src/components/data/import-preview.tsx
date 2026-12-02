"use client";

import type { JSX } from "react";
import type { ImportPreviewResult } from "@/client/types";
import { Badge } from "@/components/ui/badge";

export interface ImportPreviewProps {
  preview: ImportPreviewResult;
  fileName?: string;
}

export function ImportPreview(props: ImportPreviewProps): JSX.Element {
  const { preview, fileName } = props;
  const hasErrors = preview.errors.length > 0;

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-sm font-semibold">预检结果</h4>
        {fileName ? (
          <p
            className="min-w-0 max-w-full truncate text-[11px] text-muted-foreground"
            title={fileName}
          >
            文件：{fileName}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">总行数 {preview.totalRows}</Badge>
        <Badge variant="success">有效行 {preview.validRows}</Badge>
        <Badge variant="default">新增 {preview.createdCount}</Badge>
        <Badge variant="secondary">更新 {preview.updatedCount}</Badge>
        <Badge variant="muted">未变 {preview.unchangedCount}</Badge>
        <Badge variant="warning">坐标纠偏 {preview.coordConvertedCount}</Badge>
      </div>

      {hasErrors ? (
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-medium text-destructive">
            错误明细（{preview.errors.length} 条）
          </p>
          <div className="min-w-0 overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[560px] border-collapse text-[11px]">
              <thead>
                <tr className="bg-muted/40">
                  <th className="sticky left-0 z-20 w-[72px] border-b bg-muted/60 px-2 py-1.5 text-left font-medium">
                    行号
                  </th>
                  <th className="w-[128px] border-b px-2 py-1.5 text-left font-medium">
                    字段
                  </th>
                  <th className="border-b px-2 py-1.5 text-left font-medium">
                    错误信息
                  </th>
                </tr>
              </thead>
              <tbody>
                {preview.errors.map((error, index) => (
                  <tr
                    key={`${error.row}-${error.field}-${index}`}
                    className="border-b last:border-b-0"
                  >
                    <td className="sticky left-0 z-10 bg-background px-2 py-1.5 align-top tabular-nums">
                      {error.row}
                    </td>
                    <td className="break-all px-2 py-1.5 align-top">
                      {error.field}
                    </td>
                    <td className="break-words px-2 py-1.5 align-top">
                      {error.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-muted-foreground">
            移动端请在此表格容器内横向滑动查看，首列行号固定。
          </p>
        </div>
      ) : (
        <p className="text-xs font-medium text-success">预检通过，无错误</p>
      )}
    </div>
  );
}
