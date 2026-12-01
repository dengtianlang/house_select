"use client";

import Link from "next/link";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface CompareEmptyProps {
  message?: string;
  filling: boolean;
  onFillPopular: () => void;
}

export function CompareEmpty({
  message,
  filling,
  onFillPopular,
}: CompareEmptyProps) {
  return (
    <Card className="mx-auto max-w-xl">
      <CardHeader>
        <CardTitle>请选择 2–4 个候选标的</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>
          {message ??
            "当前对比清单不足 2 个有效标的。请返回看板勾选板块或标杆小区，或一键填充当前榜单前几个板块。"}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/">
              <ArrowLeft className="size-4" />
              返回看板选筹
            </Link>
          </Button>
          <Button type="button" size="sm" onClick={onFillPopular} disabled={filling}>
            {filling ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            一键填充热门板块
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
