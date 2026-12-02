"use client";

import { Bot, WifiOff } from "lucide-react";
import type { ParserStatusResponse } from "@/client/types";
import { Badge } from "@/components/ui/badge";

export function ParserStatusBadge({
  status,
  loading,
}: {
  status: ParserStatusResponse | null;
  loading?: boolean;
}) {
  if (loading) {
    return <Badge variant="muted">检测解析能力…</Badge>;
  }
  if (status?.llmConfigured) {
    return (
      <Badge variant="success" className="gap-1">
        <Bot className="size-3" />
        AI 深度提取可用
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <WifiOff className="size-3" />
      离线正则模式
    </Badge>
  );
}
