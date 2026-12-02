"use client";

import type { JSX } from "react";
import { ClipboardPaste } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** 004 能力预告卡片：仅说明，不含任何解析输入或上传控件。 */
export function PasteParserPlaceholder(): JSX.Element {
  return (
    <Card className="border-dashed bg-muted/20">
      <CardHeader className="pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ClipboardPaste className="size-4 shrink-0 text-muted-foreground" />
          <CardTitle className="min-w-0 text-sm">004 粘贴文本解析（预告）</CardTitle>
          <Badge variant="outline">即将上线</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
        <p className="break-words">
          本地正则兜底解析，可选 OpenAI 兼容 LLM 增强提取，无 Key 也可使用。
        </p>
        <p className="break-words">
          解析结果先以结构化 Diff 预览展示，人工确认后再写入本地数据库。
        </p>
        <p className="break-words text-foreground/70">
          本切片仅预告，不包含解析控件。
        </p>
      </CardContent>
    </Card>
  );
}
