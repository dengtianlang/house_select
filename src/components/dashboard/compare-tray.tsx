"use client";

import { ArrowRight, Scale, X } from "lucide-react";
import type { CompareTarget } from "@/client/types";
import { MAX_COMPARE, targetKey } from "@/client/compare-store";
import { Button } from "@/components/ui/button";

export interface CompareTrayProps {
  targets: CompareTarget[];
  labels: Record<string, string>;
  variant: "fixed" | "inline";
  onRemove: (key: string) => void;
  onClear: () => void;
  onCompare: () => void;
}

export function CompareTray({
  targets,
  labels,
  variant,
  onRemove,
  onClear,
  onCompare,
}: CompareTrayProps) {
  const canCompare = targets.length >= 2;
  return (
    <div
      className={
        variant === "fixed"
          ? "fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 hidden rounded-xl border bg-background/95 p-2 shadow-lg backdrop-blur lg:inset-x-auto lg:bottom-4 lg:left-[452px] lg:right-6 lg:block"
          : "rounded-xl border bg-background/95 p-2"
      }
      aria-label="对比栏"
    >
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Scale className="size-3.5" />
            对比 {targets.length}/{MAX_COMPARE}
          </span>
          {targets.length === 0 ? (
            <span className="truncate text-[11px] text-muted-foreground">
              选择 2–4 个板块或标杆小区
            </span>
          ) : (
            targets.map((target) => {
              const key = targetKey(target);
              return (
                <span
                  key={key}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border bg-secondary px-2 py-0.5 text-[10px]"
                >
                  {labels[key] ?? key}
                  <button
                    type="button"
                    className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                    onClick={() => onRemove(key)}
                    aria-label={`移出对比：${labels[key] ?? key}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              );
            })
          )}
        </div>
        {targets.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 shrink-0 px-2 text-[10px]"
            onClick={onClear}
          >
            清空
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          className="h-8 shrink-0 text-[11px]"
          onClick={onCompare}
          disabled={!canCompare}
        >
          横向对比
          <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
