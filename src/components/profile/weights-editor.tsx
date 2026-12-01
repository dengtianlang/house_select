"use client";

import {
  DIMENSION_KEYS,
  DIMENSION_LABELS,
  PRESET_WEIGHTS,
} from "@/lib/scoring/constants";
import type { DimensionKey, DimensionWeights, PresetKey } from "@/lib/scoring/types";
import { normalizeWeights } from "@/lib/scoring/weights";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { ToggleChip } from "./form-fields";

const PRESET_KEYS = Object.keys(PRESET_WEIGHTS) as PresetKey[];

export interface WeightsEditorProps {
  weights: DimensionWeights;
  onChange: (weights: DimensionWeights) => void;
}

export function WeightsEditor({ weights, onChange }: WeightsEditorProps) {
  const rawSum = DIMENSION_KEYS.reduce((sum, key) => sum + weights[key], 0);
  let normalized: DimensionWeights | null = null;
  try {
    normalized = normalizeWeights(weights);
  } catch {
    normalized = null;
  }

  function applyPreset(preset: PresetKey) {
    onChange({ ...PRESET_WEIGHTS[preset].weights });
  }

  function update(key: DimensionKey, value: number) {
    onChange({ ...weights, [key]: value });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {PRESET_KEYS.map((key) => (
          <ToggleChip
            key={key}
            active={JSON.stringify(weights) === JSON.stringify(PRESET_WEIGHTS[key].weights)}
            onClick={() => applyPreset(key)}
          >
            {PRESET_WEIGHTS[key].label}
          </ToggleChip>
        ))}
      </div>
      <p className="text-[10px] text-muted-foreground">
        原始和 {rawSum.toFixed(0)}；保存时服务端按比例归一化到 100。
      </p>
      {DIMENSION_KEYS.map((key) => (
        <div key={key} className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <Label htmlFor={`profile-weight-${key}`}>{DIMENSION_LABELS[key]}</Label>
            <span className="tabular-nums text-muted-foreground">
              {weights[key]} → {(normalized?.[key] ?? 0).toFixed(1)}%
            </span>
          </div>
          <Slider
            id={`profile-weight-${key}`}
            min={0}
            max={100}
            step={1}
            value={[weights[key]]}
            onValueChange={(values) => update(key, values[0] ?? 0)}
            aria-label={`${DIMENSION_LABELS[key]}权重`}
          />
        </div>
      ))}
      {normalized === null ? (
        <p className="text-[10px] text-destructive">5 个维度权重不能全部为 0</p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          onChange({
            potential: 20,
            school: 20,
            quality: 20,
            amenities: 20,
            finance: 20,
          })
        }
      >
        平均分配
      </Button>
    </div>
  );
}
