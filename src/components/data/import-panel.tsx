"use client";

import * as React from "react";
import type { JSX } from "react";
import type {
  ImportEntity,
  ImportPreviewResult,
  TemplateFormat,
} from "@/client/types";
import type { ImportPreviewState } from "./use-data-center";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Download, Upload } from "lucide-react";
import { ImportPreview } from "./import-preview";

export interface ImportPanelProps {
  preview: ImportPreviewState | null;
  previewLoading: boolean;
  importing: boolean;
  downloading: string | null;
  onPreview: (entity: ImportEntity, file: File) => Promise<unknown> | void;
  onCommit: () => Promise<unknown> | void;
  onReset: () => void;
  onDownloadTemplate: (
    entity: ImportEntity,
    format: TemplateFormat,
  ) => Promise<unknown> | void;
}

/** 单文件上限，与导入接口校验保持一致。 */
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 2000;

const ENTITY_LABELS: Record<ImportEntity, string> = {
  plates: "板块（plates）",
  communities: "标杆小区（communities）",
};

const FORMAT_LABELS: Record<TemplateFormat, string> = {
  csv: "CSV（.csv）",
  xlsx: "XLSX（.xlsx）",
};

const selectClassName =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

function isSupportedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith(".csv") || name.endsWith(".xlsx");
}

export function ImportPanel(props: ImportPanelProps): JSX.Element {
  const {
    preview,
    previewLoading,
    importing,
    downloading,
    onPreview,
    onCommit,
    onReset,
    onDownloadTemplate,
  } = props;

  const [entity, setEntity] = React.useState<ImportEntity>("plates");
  const [format, setFormat] = React.useState<TemplateFormat>("csv");
  const [file, setFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);

  const previewResult: ImportPreviewResult | null = preview?.result ?? null;
  const hasPreview = previewResult !== null;
  const hasErrors = (previewResult?.errors.length ?? 0) > 0;
  const templateKey = `template:${entity}:${format}`;
  const templateDownloading = downloading === templateKey;
  const downloadDisabled = downloading !== null;

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setFileError(null);
    if (next === null) {
      setFile(null);
      return;
    }
    if (!isSupportedFile(next)) {
      setFile(null);
      setFileError("文件格式不支持，请上传 .csv 或 .xlsx 文件。");
      event.target.value = "";
      return;
    }
    if (next.size > MAX_IMPORT_FILE_BYTES) {
      setFile(null);
      setFileError("文件超过 5MB 上限，请拆分后再导入。");
      event.target.value = "";
      return;
    }
    setFile(next);
  }

  function handlePreview() {
    if (file === null) return;
    void onPreview(entity, file);
  }

  function handleCommit() {
    if (!hasPreview || hasErrors || importing) return;
    void onCommit();
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">CSV / Excel 批量导入</CardTitle>
        <CardDescription>
          先下载标准模板填写，上传后预检；确认无错误再执行幂等入库。
        </CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">
        <div className="grid min-w-0 gap-3 lg:grid-cols-2">
          {/* 上传区 */}
          <div className="min-w-0 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="import-entity">导入实体</Label>
                <select
                  id="import-entity"
                  className={selectClassName}
                  value={entity}
                  onChange={(event) =>
                    setEntity(event.target.value as ImportEntity)
                  }
                >
                  {(Object.keys(ENTITY_LABELS) as ImportEntity[]).map((key) => (
                    <option key={key} value={key}>
                      {ENTITY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="import-format">模板格式</Label>
                <select
                  id="import-format"
                  className={selectClassName}
                  value={format}
                  onChange={(event) =>
                    setFormat(event.target.value as TemplateFormat)
                  }
                >
                  {(Object.keys(FORMAT_LABELS) as TemplateFormat[]).map((key) => (
                    <option key={key} value={key}>
                      {FORMAT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              disabled={downloadDisabled}
              onClick={() => {
                void onDownloadTemplate(entity, format);
              }}
            >
              <Download className="size-4" />
              {templateDownloading ? "模板下载中…" : "下载导入模板"}
            </Button>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              单文件上限 5MB / {MAX_IMPORT_ROWS} 行；CSV 为 UTF-8 BOM 编码，可先导入现有数据导出文件再回导。
            </p>

            <div className="space-y-1.5 border-t pt-3">
              <Label htmlFor="import-file">上传 CSV/XLSX 文件</Label>
              <Input
                id="import-file"
                type="file"
                accept=".csv,.xlsx"
                onChange={handleFileChange}
              />
              {file ? (
                <p className="break-all text-[11px] text-muted-foreground">
                  已选择：{file.name}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  尚未选择文件
                </p>
              )}
            </div>

            {fileError ? (
              <Alert variant="destructive">
                <AlertDescription>{fileError}</AlertDescription>
              </Alert>
            ) : null}

            <Button
              type="button"
              className="w-full"
              disabled={file === null || previewLoading}
              onClick={handlePreview}
            >
              <Upload className="size-4" />
              {previewLoading ? "预检中…" : "预检"}
            </Button>
          </div>

          {/* 预览区 */}
          <div className="min-w-0">
            {preview !== null && previewResult !== null ? (
              <div className="min-w-0 space-y-3">
                <ImportPreview
                  preview={previewResult}
                  fileName={preview.file.name}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={!hasPreview || hasErrors || importing}
                    onClick={handleCommit}
                  >
                    {importing ? "入库中…" : "确认入库"}
                  </Button>
                  <Button type="button" variant="outline" onClick={onReset}>
                    清除预览
                  </Button>
                </div>
                {hasErrors ? (
                  <p className="text-[11px] text-destructive">
                    存在 {previewResult.errors.length} 条行级错误，修正后重新预检方可入库。
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="flex min-h-24 min-w-0 items-center justify-center rounded-lg border border-dashed p-4 text-center text-[11px] leading-relaxed text-muted-foreground">
                上传文件并点击“预检”后，此处显示新增 / 更新 / 未变统计与行级错误明细。
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
