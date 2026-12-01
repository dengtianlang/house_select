"use client";

import { Loader2, Save } from "lucide-react";
import {
  DIMENSION_KEYS,
  DIMENSION_LABELS,
  PRESET_WEIGHTS,
} from "@/lib/scoring/constants";
import type {
  DimensionKey,
  DimensionWeights,
  PresetKey,
} from "@/lib/scoring/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

export interface WeightsPanelProps {
  weights: DimensionWeights;
  weightsUsed: DimensionWeights;
  preset: PresetKey | undefined;
  previewLoading: boolean;
  saving: boolean;
  onPresetChange: (preset: PresetKey) => void;
  onWeightChange: (key: DimensionKey, value: number) => void;
  onSave: () => void;
}

const PRESET_KEYS = Object.keys(PRESET_WEIGHTS) as PresetKey[];

export function WeightsPanel({
  weights,
  weightsUsed,
  preset,
  previewLoading,
  saving,
  onPresetChange,
  onWeightChange,
  onSave,
}: WeightsPanelProps) {
  const rawSum = DIMENSION_KEYS.reduce((sum, key) => sum + weights[key], 0);

  return (
    <section className="space-y-3" aria-label="评分权重">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">评分权重</h2>
          <p className="text-[11px] text-muted-foreground">
            原始和 {rawSum.toFixed(0)}，保存后自动归一化到 100
          </p>
        </div>
        {previewLoading ? (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            试算中
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {PRESET_KEYS.map((key) => {
          const active = preset === key;
          return (
            <Button
              key={key}
              type="button"
              variant={active ? "default" : "outline"}
              size="sm"
              className="h-auto min-h-9 justify-start px-2 py-1 text-[11px]"
              onClick={() => onPresetChange(key)}
            >
              {PRESET_WEIGHTS[key].label}
            </Button>
          );
        })}
      </div>

      <div className="space-y-2.5">
        {DIMENSION_KEYS.map((key) => {
          const normalizedPercent = weightsUsed[key];
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`weight-${key}`} className="text-[11px]">
                  {DIMENSION_LABELS[key]}
                </Label>
                <span className="tabular-nums text-[11px] text-muted-foreground">
                  {weights[key]} → {normalizedPercent.toFixed(1)}%
                </span>
              </div>
              <Slider
                id={`weight-${key}`}
                min={0}
                max={100}
                step={1}
                value={[weights[key]]}
                onValueChange={(values) => onWeightChange(key, values[0] ?? 0)}
                aria-label={`${DIMENSION_LABELS[key]}权重`}
              />
            </div>
          );
        })}
      </div>

      <Button
        type="button"
        size="sm"
        className="w-full"
        onClick={onSave}
        disabled={saving || previewLoading}
      >
        {saving ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Save className="size-4" />
        )}
        保存至画像
      </Button>
    </section>
  );
}
