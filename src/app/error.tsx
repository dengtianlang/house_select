"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl p-6 pb-24 lg:pb-8">
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>页面出现异常</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>{error.message || "本地工作台发生未知错误。"}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={reset}>
              <RotateCcw className="size-4" />
              重试
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/">返回看板</Link>
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
}
