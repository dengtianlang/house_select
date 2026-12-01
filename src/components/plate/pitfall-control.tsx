"use client";

import type { StarRating } from "@/lib/scoring/types";
import { MINOR_PITFALL_TAGS, VETO_TAGS } from "@/lib/scoring/constants";
import { Label } from "@/components/ui/label";
import { ToggleChip } from "@/components/profile/form-fields";

type Mode = "unknown" | "none" | "tags";

export interface PitfallControlProps {
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}

const OPTIONS: Array<{ value: Mode; label: string; hint: string }> = [
  { value: "unknown", label: "未采集", hint: "null：缺失，计入待补全" },
  { value: "none", label: "确认无硬伤", hint: "[]：有效数据，避坑指标满分" },
  { value: "tags", label: "选择标签", hint: "按重度/微瑕扣分" },
];

export function PitfallControl({ value, onChange }: PitfallControlProps) {
  const mode: Mode =
    value === null ? "unknown" : value.length === 0 ? "none" : "tags";
  const tags = value ?? [];

  function switchMode(next: Mode) {
    if (next === "unknown") onChange(null);
    else if (next === "none") onChange([]);
    else onChange(tags.length > 0 ? tags : [VETO_TAGS[0]]);
  }

  function toggleTag(tag: string) {
    const next = tags.includes(tag)
      ? tags.filter((item) => item !== tag)
      : [...tags, tag];
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <Label>实地避坑标签</Label>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => switchMode(option.value)}
            aria-pressed={mode === option.value}
            className={`min-h-11 rounded-lg border p-2 text-left text-[11px] transition-colors ${
              mode === option.value
                ? "border-primary bg-primary/5"
                : "bg-background hover:border-primary/40"
            }`}
          >
            <span className="block font-medium">{option.label}</span>
            <span className="mt-0.5 block text-[10px] text-muted-foreground">
              {option.hint}
            </span>
          </button>
        ))}
      </div>
      {mode === "tags" ? (
        <div className="flex flex-wrap gap-1.5">
          {[...VETO_TAGS, ...MINOR_PITFALL_TAGS].map((tag) => (
            <ToggleChip
              key={tag}
              active={tags.includes(tag)}
              onClick={() => toggleTag(tag)}
            >
              {tag}
            </ToggleChip>
          ))}
        </div>
      ) : null}
    </div>
  );
}
