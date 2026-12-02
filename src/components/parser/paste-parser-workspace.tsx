"use client";

import * as React from "react";
import { ClipboardPaste, Sparkles, Wand2 } from "lucide-react";
import { useMediaQuery } from "@/client/use-media-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ParseDiffPreview } from "./parse-diff-preview";
import { ParserStatusBadge } from "./parser-status-badge";
import { SAMPLE_TEXTS } from "./sample-texts";
import {
  usePasteParser,
  type PasteParserOptions,
} from "./use-paste-parser";

export interface PasteParserWorkspaceProps {
  defaultPlateId?: string;
  defaultPlateName?: string;
  /** `inline`：外层已是 Dialog/Vaul 容器，Diff 直接内联滚动。 */
  diffMode?: "responsive" | "inline";
  onCommitted?: PasteParserOptions["onCommitted"];
}

export function PasteParserWorkspace({
  defaultPlateId,
  defaultPlateName,
  diffMode = "responsive",
  onCommitted,
}: PasteParserWorkspaceProps) {
  const data = usePasteParser({ defaultPlateId, onCommitted });
  const isDesktop = useMediaQuery("(min-width:1024px)");
  const inlineDiff = diffMode === "inline" || isDesktop;

  const diffContent = data.preview ? (
    <ParseDiffPreview
      preview={data.preview}
      selected={data.selected}
      edits={data.edits}
      committing={data.committing}
      commitError={data.commitError}
      commitNotice={data.commitNotice}
      manualAvgPriceInput={data.manualAvgPriceInput}
      selectedCount={data.selectedCount}
      fieldValue={data.fieldValue}
      onToggleField={data.toggleField}
      onEditField={data.editField}
      onManualAvgPriceChange={data.setManualAvgPriceInput}
      onCommit={() => void data.commit()}
    />
  ) : null;

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ClipboardPaste className="size-4 shrink-0 text-primary" />
          <CardTitle className="min-w-0 text-sm">粘贴文本解析</CardTitle>
          <ParserStatusBadge status={data.status} loading={data.statusLoading} />
          {data.preview?.degradedFromLlm ? (
            <Badge variant="warning">已降级</Badge>
          ) : null}
        </div>
        <p className="break-words text-[11px] leading-relaxed text-muted-foreground">
          本地正则零 Key 可用；配置 OpenAI 兼容大模型后可主动勾选 AI 深度提取。
          解析结果必须先经结构化 Diff 预览与人工确认，才会写入数据库。
        </p>
      </CardHeader>

      <CardContent className="min-w-0 space-y-3">
        {data.statusError ? (
          <Alert variant="destructive">
            <AlertTitle>解析能力检测失败</AlertTitle>
            <AlertDescription className="break-words">
              {data.statusError}
            </AlertDescription>
          </Alert>
        ) : null}

        {data.preview?.degradedFromLlm ? (
          <Alert variant="warning">
            <Sparkles />
            <AlertTitle>AI 深度提取已自动降级</AlertTitle>
            <AlertDescription className="break-words">
              {data.preview.degradeReason ??
                "上游大模型不可用，已使用本地正则结果，原文与预览流程未中断。"}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="min-w-0 space-y-1">
          <Label htmlFor="parser-raw-text">粘贴房产文本</Label>
          <textarea
            id="parser-raw-text"
            value={data.rawText}
            maxLength={10_000}
            onChange={(event) => data.setRawText(event.target.value)}
            rows={6}
            placeholder="粘贴链家/贝壳小区简介、中介微信房源或学区分析段落…"
            className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
            <span>单次最多 10,000 字符</span>
            <span className="tabular-nums">{data.rawText.length}/10000</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap gap-2">
          {SAMPLE_TEXTS.map((sample) => (
            <Button
              key={sample.key}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => data.setRawText(sample.text)}
            >
              填入北京示例：{sample.label}
            </Button>
          ))}
        </div>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="parser-plate">目标板块</Label>
            <select
              id="parser-plate"
              value={data.plateId}
              onChange={(event) => data.setPlateId(event.target.value)}
              className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">
                自动匹配板块
                {data.preview?.resolvedPlate
                  ? `（已匹配：${data.preview.resolvedPlate.name}）`
                  : ""}
              </option>
              {defaultPlateId &&
              defaultPlateName &&
              !data.plates.some((plate) => plate.id === defaultPlateId) ? (
                <option value={defaultPlateId}>{defaultPlateName}</option>
              ) : null}
              {data.plates.map((plate) => (
                <option key={plate.id} value={plate.id}>
                  {plate.name}
                </option>
              ))}
            </select>
            {data.effectivePlateId ? (
              <p className="break-words text-[11px] text-muted-foreground">
                将写入板块：{data.preview?.resolvedPlate?.name ?? data.effectivePlateId}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                新建小区必须选择目标板块。
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <Label htmlFor="parser-name">小区名称（可修正）</Label>
            <Input
              id="parser-name"
              value={data.nameInput}
              placeholder={data.preview?.parsed.name ?? "可留空，采用解析名称"}
              onChange={(event) => data.setNameInput(event.target.value)}
              className="min-w-0"
            />
            <p className="break-words text-[11px] text-muted-foreground">
              将写入名称：{data.effectiveName || "待补充"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-start gap-2 rounded-lg border bg-muted/20 p-3">
          <Checkbox
            id="parser-use-llm"
            aria-label="使用 AI 深度提取"
            checked={data.useLlm}
            disabled={data.llmDisabled}
            onCheckedChange={(state) => data.setUseLlm(state === true)}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <Label htmlFor="parser-use-llm" className="text-xs font-medium">
              使用 AI 深度提取
            </Label>
            <p className="break-words text-[11px] text-muted-foreground">
              {data.llmDisabled
                ? "未检测到 LLM_BASE_URL / LLM_API_KEY，可在 .env.local 配置后重启本地服务；当前默认离线正则模式。"
                : "仅在主动勾选时调用大模型；失败会自动降级为本地正则结果。"}
            </p>
          </div>
        </div>

        {data.missingRequired.length > 0 ? (
          <Alert variant="warning">
            <AlertTitle>新建小区必填项缺失</AlertTitle>
            <AlertDescription className="break-words">
              {data.missingRequired.join("、")}；可在上方输入框或 Diff 面板中补全后再提交。
            </AlertDescription>
          </Alert>
        ) : null}

        {data.previewError ? (
          <Alert variant="destructive">
            <AlertTitle>解析预览失败</AlertTitle>
            <AlertDescription className="break-words">
              {data.previewError}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={() => void data.parse()}
            disabled={data.parsing || data.rawText.trim().length === 0}
          >
            <Wand2 className="size-4" />
            {data.parsing ? "解析中…" : "解析预览"}
          </Button>
          {data.preview ? (
            <Button type="button" variant="outline" onClick={data.reset}>
              清空重填
            </Button>
          ) : null}
          {data.preview && !inlineDiff ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => data.setDiffOpen(true)}
            >
              查看解析结果（{data.preview.diffFields.length} 项）
            </Button>
          ) : null}
        </div>

        {inlineDiff && diffContent ? (
          <div className="min-w-0 border-t pt-3">{diffContent}</div>
        ) : null}
      </CardContent>

      {!inlineDiff && data.preview ? (
        <Drawer
          open={data.diffOpen}
          onOpenChange={data.setDiffOpen}
          shouldScaleBackground={false}
        >
          <DrawerContent className="max-h-[94dvh]">
            <DrawerHeader className="pb-1">
              <div className="flex min-w-0 items-center justify-between gap-2 pr-2">
                <DrawerTitle className="text-sm">解析结果确认</DrawerTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => data.setDiffOpen(false)}
                >
                  关闭
                </Button>
              </div>
              <DrawerDescription className="break-words">
                勾选要写入的字段并微调数值；人工核定字段默认不覆盖。
              </DrawerDescription>
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              {diffContent}
            </div>
          </DrawerContent>
        </Drawer>
      ) : null}
    </Card>
  );
}
