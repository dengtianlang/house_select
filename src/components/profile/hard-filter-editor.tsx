"use client";

import type { DistrictSummary } from "@/client/types";
import type { HardFilters } from "@/lib/scoring/types";
import {
  MINOR_PITFALL_TAGS,
  SCHOOL_RISK_TAGS,
  VETO_TAGS,
} from "@/lib/scoring/constants";
import { NumberField, ToggleChip } from "./form-fields";

export interface HardFilterEditorProps {
  districts: DistrictSummary[];
  hardFilters: HardFilters;
  onChange: (patch: Partial<HardFilters>) => void;
}

function toggle(list: readonly string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export function HardFilterEditor({
  districts,
  hardFilters,
  onChange,
}: HardFilterEditorProps) {
  const tagOptions = [...VETO_TAGS, ...MINOR_PITFALL_TAGS];
  const schoolRiskOptions = Object.values(SCHOOL_RISK_TAGS);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <NumberField
          id="max-commute"
          label="最大单程通勤上限"
          value={hardFilters.maxCommuteMinutes}
          min={1}
          max={180}
          step={1}
          suffix="分钟"
          allowEmpty
          hint="留空则暂不执行通勤硬门槛"
          onChange={(value) => onChange({ maxCommuteMinutes: value })}
        />
        <NumberField
          id="min-built-year"
          label="房龄硬下限（建成年份）"
          value={hardFilters.minBuiltYear}
          min={1900}
          max={2100}
          step={1}
          allowEmpty
          hint="留空则不做房龄一票否决"
          onChange={(value) => onChange({ minBuiltYear: value })}
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium">行政区白名单</p>
        <p className="text-[10px] text-muted-foreground">
          不选择 = 不限行政区；选择后只保留这些行政区。
        </p>
        <div className="flex flex-wrap gap-1.5">
          {districts.map((district) => (
            <ToggleChip
              key={district.id}
              active={hardFilters.allowedDistricts.includes(district.id)}
              onClick={() =>
                onChange({
                  allowedDistricts: toggle(
                    hardFilters.allowedDistricts,
                    district.id,
                  ),
                })
              }
            >
              {district.name}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium">绝对排斥的居住硬伤</p>
        <p className="text-[10px] text-muted-foreground">
          命中即一票否决；未勾选的重度硬伤仍会在避坑指标中扣分。
        </p>
        <div className="flex flex-wrap gap-1.5">
          {tagOptions.map((tag) => (
            <ToggleChip
              key={tag}
              active={hardFilters.excludedTags.includes(tag)}
              onClick={() =>
                onChange({
                  excludedTags: toggle(hardFilters.excludedTags, tag),
                })
              }
            >
              {tag}
            </ToggleChip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium">绝对排斥的学区风险标签</p>
        <p className="text-[10px] text-muted-foreground">
          例如“高滑档风险”；命中即淘汰，学区卡片缺失时自动跳过。
        </p>
        <div className="flex flex-wrap gap-1.5">
          {schoolRiskOptions.map((tag) => (
            <ToggleChip
              key={tag}
              active={hardFilters.excludedSchoolRiskTags.includes(tag)}
              onClick={() =>
                onChange({
                  excludedSchoolRiskTags: toggle(
                    hardFilters.excludedSchoolRiskTags,
                    tag,
                  ),
                })
              }
            >
              {tag}
            </ToggleChip>
          ))}
        </div>
      </div>
    </div>
  );
}
