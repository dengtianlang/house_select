"use client";

import { AlertTriangle, CheckCircle2, Database, ShieldAlert } from "lucide-react";
import type {
  DiffFieldItem,
  ParsePreviewResponse,
} from "@/client/types";
import type { NearestMetro } from "@/lib/scoring/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const GROUP_LABELS: Record<DiffFieldItem["group"], string> = {
  basic: "基础与价格",
  quality: "建筑与品质",
  school: "学区线索",
  pitfall: "避坑标签",
  geo: "地铁补充",
};

const GROUP_ORDER: Array<DiffFieldItem["group"]> = [
  "basic",
  "quality",
  "school",
  "pitfall",
  "geo",
];

const NUMERIC_FIELDS = new Set([
  "avgPriceSqm",
  "builtYear",
  "qualityScores.plotRatio",
  "qualityScores.parkingRatio",
  "qualityScores.propertyFee",
]);

const LONG_TEXT_FIELDS = new Set([
  "schoolCard.schoolsSummary",
  "schoolCard.policyNotes",
]);

function statusBadge(item: DiffFieldItem) {
  if (item.status === "add") return <Badge variant="success">新增</Badge>;
  if (item.status === "overwrite") return <Badge variant="warning">覆盖</Badge>;
  return <Badge variant="muted">无变化</Badge>;
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return "未设置";
  if (Array.isArray(value)) return value.length === 0 ? "[]" : value.join("、");
  if (typeof value === "object") {
    const metro = value as NearestMetro;
    if (typeof metro.stationName === "string") {
      return `${metro.stationName} · 步行 ${metro.distanceMeters} 米${
        metro.lines ? ` · ${metro.lines} 条线路` : ""
      }`;
    }
    return JSON.stringify(value);
  }
  return String(value);
}

function parseArray(text: string): string[] {
  return text
    .split(/[,，、;；\s]+/)
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

export interface ParseDiffPreviewProps {
  preview: ParsePreviewResponse;
  selected: Record<string, boolean>;
  edits: Record<string, unknown>;
  committing: boolean;
  commitError: string | null;
  commitNotice: string | null;
  manualAvgPriceInput?: string;
  selectedCount?: number;
  fieldValue: (field: string) => unknown;
  onToggleField: (field: string, checked: boolean) => void;
  onEditField: (field: string, value: unknown) => void;
  onManualAvgPriceChange?: (value: string) => void;
  onCommit: () => void;
}

function EditableValue({
  item,
  value,
  onEdit,
}: {
  item: DiffFieldItem;
  value: unknown;
  onEdit: (value: unknown) => void;
}) {
  if (item.field === "nearestMetro") {
    const metro: NearestMetro =
      value !== null && typeof value === "object"
        ? (value as NearestMetro)
        : { stationName: "", distanceMeters: 0 };
    return (
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <Label htmlFor={`parser-metro-station-${item.field}`} className="text-[11px]">
            地铁站名
          </Label>
          <Input
            id={`parser-metro-station-${item.field}`}
            value={metro.stationName}
            onChange={(event) =>
              onEdit({ ...metro, stationName: event.target.value })
            }
            className="min-w-0"
          />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor={`parser-metro-distance-${item.field}`} className="text-[11px]">
            步行距离（米）
          </Label>
          <Input
            id={`parser-metro-distance-${item.field}`}
            type="number"
            inputMode="numeric"
            value={
              typeof metro.distanceMeters === "number" &&
              Number.isFinite(metro.distanceMeters)
                ? metro.distanceMeters
                : ""
            }
            onChange={(event) => {
              const raw = event.target.value;
              onEdit({
                ...metro,
                distanceMeters: raw === "" ? Number.NaN : Number(raw),
              });
            }}
            className="min-w-0"
          />
        </div>
      </div>
    );
  }

  if (Array.isArray(value)) {
    return (
      <Input
        aria-label={`编辑${item.label}`}
        value={value.join("，")}
        onChange={(event) => onEdit(parseArray(event.target.value))}
        className="min-w-0"
      />
    );
  }

  if (NUMERIC_FIELDS.has(item.field) || typeof value === "number") {
    return (
      <Input
        aria-label={`编辑${item.label}`}
        type="number"
        inputMode="numeric"
        value={typeof value === "number" && Number.isFinite(value) ? value : ""}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw === "") {
            onEdit("");
            return;
          }
          onEdit(item.field === "builtYear" ? Number.parseInt(raw, 10) : Number(raw));
        }}
        className="min-w-0"
      />
    );
  }

  if (LONG_TEXT_FIELDS.has(item.field)) {
    return (
      <textarea
        aria-label={`编辑${item.label}`}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onEdit(event.target.value)}
        rows={2}
        className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    );
  }

  return (
    <Input
      aria-label={`编辑${item.label}`}
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onEdit(event.target.value)}
      className="min-w-0"
    />
  );
}

export function ParseDiffPreview({
  preview,
  selected,
  edits: _edits,
  committing,
  commitError,
  commitNotice,
  manualAvgPriceInput = "",
  selectedCount,
  fieldValue,
  onToggleField,
  onEditField,
  onManualAvgPriceChange,
  onCommit,
}: ParseDiffPreviewProps) {
  const hasListingHints =
    preview.listingHints.totalPriceWan !== undefined ||
    preview.listingHints.areaSqm !== undefined ||
    preview.listingHints.layout !== undefined ||
    (preview.listingHints.tradeTags?.length ?? 0) > 0;
  const needsManualAvgPrice =
    preview.targetMode === "create" &&
    !preview.diffFields.some((item) => item.field === "avgPriceSqm");
  const effectiveSelectedCount =
    selectedCount ??
    preview.diffFields.filter((item) => selected[item.field] === true).length +
      (needsManualAvgPrice &&
      /^\d+$/.test(manualAvgPriceInput.trim()) &&
      Number(manualAvgPriceInput.trim()) > 0
        ? 1
        : 0);

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
        {preview.targetMode === "create" ? (
          <>
            <Badge variant="success">新建小区</Badge>
            <span className="min-w-0 break-words font-medium">
              将新增至板块：{preview.resolvedPlate?.name ?? "待选择板块"}
            </span>
          </>
        ) : (
          <>
            <Badge variant="outline">更新已有小区</Badge>
            <span className="min-w-0 break-words font-medium">
              命中：{preview.matchedCommunity?.name ?? "既有小区"}
            </span>
            {preview.matchedCommunity?.dataSource === "manual" ? (
              <Badge variant="destructive">人工核定记录</Badge>
            ) : null}
          </>
        )}
      </div>

      {needsManualAvgPrice ? (
        <div className="min-w-0 space-y-1.5 rounded-lg border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-800 dark:bg-amber-950/20">
          <Label htmlFor="parser-manual-avg-price" className="text-xs font-medium">
            小区均价（元/㎡，新建必填）
          </Label>
          <Input
            id="parser-manual-avg-price"
            type="number"
            inputMode="numeric"
            min={1}
            value={manualAvgPriceInput}
            placeholder="例如：85000"
            onChange={(event) => onManualAvgPriceChange?.(event.target.value)}
            className="min-w-0"
          />
          <p className="break-words text-[11px] text-muted-foreground">
            文本中未提取出小区均价；新建标杆小区需补充参考均价（元/㎡）才能写入。
          </p>
        </div>
      ) : null}
      {preview.warnings.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>解析提示</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-1 pl-4 break-words">
              {preview.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {hasListingHints ? (
        <div className="min-w-0 rounded-lg border border-dashed p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            <span className="text-xs font-medium">房源参考摘要</span>
            <Badge variant="muted">仅预览，不写入 listings</Badge>
          </div>
          <div className="mt-2 grid gap-2 text-[11px] sm:grid-cols-2">
            {preview.listingHints.totalPriceWan !== undefined ? (
              <div className="break-words">
                挂牌总价：{preview.listingHints.totalPriceWan} 万
              </div>
            ) : null}
            {preview.listingHints.areaSqm !== undefined ? (
              <div className="break-words">
                建筑面积：{preview.listingHints.areaSqm} ㎡
              </div>
            ) : null}
            {preview.listingHints.layout !== undefined ? (
              <div className="break-words">户型：{preview.listingHints.layout}</div>
            ) : null}
            {(preview.listingHints.tradeTags?.length ?? 0) > 0 ? (
              <div className="break-words">
                交易标签：{preview.listingHints.tradeTags?.join("、")}
              </div>
            ) : null}
          </div>
          {preview.listingHints.derivedAvgPriceFormula !== undefined ? (
            <p className="mt-2 break-words rounded-md bg-muted/40 px-2 py-1 text-[11px]">
              由挂牌总价 ÷ 面积反推：{preview.listingHints.derivedAvgPriceFormula}
              ，建议核对。
            </p>
          ) : null}
        </div>
      ) : null}

      {GROUP_ORDER.map((group) => {
        const items = preview.diffFields.filter((item) => item.group === group);
        if (items.length === 0) return null;
        return (
          <div key={group} className="min-w-0 space-y-2">
            <h3 className="text-xs font-semibold">{GROUP_LABELS[group]}</h3>
            {items.map((item) => {
              const checked = selected[item.field] === true;
              const value = fieldValue(item.field);
              const editable = item.status !== "unchanged" && checked;
              return (
                <div
                  key={item.field}
                  className="min-w-0 rounded-lg border bg-background p-3"
                >
                  <div className="flex min-w-0 flex-wrap items-start gap-2">
                    <Checkbox
                      id={`parser-field-${item.field}`}
                      aria-label={`写入${item.label}`}
                      checked={checked}
                      disabled={item.status === "unchanged"}
                      onCheckedChange={(state) =>
                        onToggleField(item.field, state === true)
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <Label
                          htmlFor={`parser-field-${item.field}`}
                          className="break-words text-xs font-medium"
                        >
                          {item.label}
                        </Label>
                        {statusBadge(item)}
                        {item.protectedByManual ? (
                          <Badge variant="destructive" className="gap-1">
                            <ShieldAlert className="size-3" />
                            人工核定保护
                          </Badge>
                        ) : null}
                      </div>
                      {item.reason ? (
                        <p className="break-words text-[11px] text-muted-foreground">
                          {item.reason}
                        </p>
                      ) : null}
                      {preview.evidence[item.field] ? (
                        <p className="break-words text-[11px] text-muted-foreground">
                          原文依据：{preview.evidence[item.field]}
                        </p>
                      ) : null}
                      <div className="grid gap-1 text-[11px] sm:grid-cols-2">
                        <div className="min-w-0 break-words rounded bg-muted/40 px-2 py-1">
                          旧值：{displayValue(item.oldValue)}
                        </div>
                        <div className="min-w-0 break-words rounded bg-muted/40 px-2 py-1">
                          新值：{displayValue(item.newValue)}
                        </div>
                      </div>
                      {editable ? (
                        <div className="pt-1">
                          <EditableValue
                            item={item}
                            value={value}
                            onEdit={(next) => onEditField(item.field, next)}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      {preview.diffFields.length === 0 && !needsManualAvgPrice ? (
        <p className="text-xs text-muted-foreground">
          当前没有可写入的字段差异；可修改文本后重新解析。
        </p>
      ) : null}

      {preview.targetMode === "update" &&
      preview.diffFields.length > 0 &&
      effectiveSelectedCount === 0 ? (
        <p className="text-xs text-muted-foreground">
          请至少勾选 1 个要写入的字段后再确认写入。
        </p>
      ) : null}

      {commitError ? (
        <Alert variant="destructive">
          <AlertTitle>写入未完成</AlertTitle>
          <AlertDescription className="break-words">{commitError}</AlertDescription>
        </Alert>
      ) : null}

      {commitNotice ? (
        <Alert variant="success">
          <CheckCircle2 />
          <AlertTitle>写入完成</AlertTitle>
          <AlertDescription className="break-words">{commitNotice}</AlertDescription>
        </Alert>
      ) : null}

      <Button
        type="button"
        onClick={onCommit}
        disabled={committing || effectiveSelectedCount === 0}
        className="w-full sm:w-auto"
      >
        {committing ? "写入中…" : "确认写入"}
      </Button>
    </div>
  );
}
