"use client";

import { Plus, Trash2 } from "lucide-react";
import { BEIJING_WORKPLACES } from "@/client/beijing-workplaces";
import { latSchema, lngSchema } from "@/lib/validation/common";
import type { Workplace, WorkplaceMode } from "@/lib/scoring/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GeocodePicker } from "./geocode-picker";

export interface WorkplaceEditorProps {
  workplaces: Workplace[];
  onChange: (workplaces: Workplace[]) => void;
}

function addWorkplace(workplaces: Workplace[]): Workplace[] {
  if (workplaces.length >= 2) return workplaces;
  return [
    ...workplaces,
    {
      id: `wp-manual-${Date.now()}-${workplaces.length}`,
      name: workplaces.length === 0 ? "工作地" : "第二工作地",
      lng: 116.46,
      lat: 39.91,
      mode: "transit",
      weight: workplaces.length === 0 ? 1 : 0.5,
    },
  ];
}

export function WorkplaceEditor({ workplaces, onChange }: WorkplaceEditorProps) {
  function update(index: number, patch: Partial<Workplace>) {
    onChange(
      workplaces.map((workplace, current) =>
        current === index ? { ...workplace, ...patch } : workplace,
      ),
    );
  }

  function remove(index: number) {
    onChange(workplaces.filter((_, current) => current !== index));
  }

  return (
    <div className="space-y-3">
      {workplaces.map((workplace, index) => {
        const lngValid = lngSchema.safeParse(workplace.lng).success;
        const latValid = latSchema.safeParse(workplace.lat).success;
        return (
          <div key={workplace.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">工作地 {index + 1}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[10px]"
                onClick={() => remove(index)}
              >
                <Trash2 className="size-3" />
                删除
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`workplace-name-${index}`}>名称</Label>
                <Input
                  id={`workplace-name-${index}`}
                  value={workplace.name}
                  onChange={(event) => update(index, { name: event.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>出行方式</Label>
                <Select
                  value={workplace.mode}
                  onValueChange={(value) =>
                    update(index, { mode: value as WorkplaceMode })
                  }
                >
                  <SelectTrigger aria-label={`工作地 ${index + 1} 出行方式`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transit">公共交通</SelectItem>
                    <SelectItem value="driving">驾车</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`workplace-lng-${index}`}>经度（GCJ-02）</Label>
                <Input
                  id={`workplace-lng-${index}`}
                  type="number"
                  step={0.0001}
                  value={workplace.lng}
                  onChange={(event) =>
                    update(index, { lng: Number(event.target.value) })
                  }
                  aria-invalid={!lngValid}
                />
                {!lngValid ? (
                  <p className="text-[10px] text-destructive">经度超出北京合理范围</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor={`workplace-lat-${index}`}>纬度（GCJ-02）</Label>
                <Input
                  id={`workplace-lat-${index}`}
                  type="number"
                  step={0.0001}
                  value={workplace.lat}
                  onChange={(event) =>
                    update(index, { lat: Number(event.target.value) })
                  }
                  aria-invalid={!latValid}
                />
                {!latValid ? (
                  <p className="text-[10px] text-destructive">纬度超出北京合理范围</p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor={`workplace-weight-${index}`}>双人权重</Label>
                <Input
                  id={`workplace-weight-${index}`}
                  type="number"
                  min={0}
                  step={0.1}
                  value={workplaces.length === 1 ? 1 : workplace.weight}
                  disabled={workplaces.length === 1}
                  onChange={(event) =>
                    update(index, { weight: Number(event.target.value) })
                  }
                />
                {workplaces.length === 1 ? (
                  <p className="text-[10px] text-muted-foreground">
                    单工作地自动归一化为 1
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>北京商圈快选</Label>
                <Select
                  value=""
                  onValueChange={(value) => {
                    const pick = BEIJING_WORKPLACES.find(
                      (item) => item.id === value,
                    );
                    if (pick) {
                      update(index, {
                        name: pick.name,
                        lng: pick.lng,
                        lat: pick.lat,
                      });
                    }
                  }}
                >
                  <SelectTrigger aria-label={`工作地 ${index + 1} 商圈快选`}>
                    <SelectValue placeholder="选择常用商圈" />
                  </SelectTrigger>
                  <SelectContent>
                    {BEIJING_WORKPLACES.map((pick) => (
                      <SelectItem key={pick.id} value={pick.id}>
                        {pick.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <GeocodePicker
              idPrefix={`workplace-${index}`}
              onSelect={(result) =>
                update(index, {
                  name: result.name,
                  lng: result.lng,
                  lat: result.lat,
                })
              }
            />
          </div>
        );
      })}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => onChange(addWorkplace(workplaces))}
        disabled={workplaces.length >= 2}
      >
        <Plus className="size-4" />
        添加第二个工作地
      </Button>
    </div>
  );
}
