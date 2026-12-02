"use client";

import * as React from "react";
import type { JSX } from "react";
import { Loader2, Save } from "lucide-react";
import type {
  GeoTargetStatus,
  GeoWorkplaceSummary,
  ManualGeoPatch,
} from "@/client/types";
import { manualGeoPatchSchema } from "@/lib/validation/geo-enrichment";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ManualGeoDrawerProps {
  target: GeoTargetStatus | null;
  workplaces?: readonly GeoWorkplaceSummary[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (patch: ManualGeoPatch) => Promise<unknown> | void;
  saving?: boolean;
}

interface CommuteField {
  workplaceId: string;
  label?: string;
  minutes: string;
}

type PatchCommute = NonNullable<ManualGeoPatch["commuteResult"]>;
type PatchMetro = NonNullable<ManualGeoPatch["nearestMetro"]>;
type PatchPoi = NonNullable<ManualGeoPatch["poiSummary"]>;

const DEFAULT_COMMUTE: CommuteField = {
  workplaceId: "workplace-1",
  minutes: "",
};

const STAR_OPTIONS = [1, 2, 3, 4, 5] as const;

function emptyCommutes(): CommuteField[] {
  return [{ ...DEFAULT_COMMUTE }];
}

function commutesFromTarget(
  target: GeoTargetStatus,
  profileWorkplaces?: readonly GeoWorkplaceSummary[],
): CommuteField[] {
  const cachedWorkplaces = target.commuteResult?.workplaces ?? [];
  const minutesById = new Map(
    cachedWorkplaces.map((item) => [item.workplaceId, item.minutes]),
  );

  if (profileWorkplaces && profileWorkplaces.length > 0) {
    return profileWorkplaces.map((workplace) => {
      const existing = minutesById.get(workplace.id);
      return {
        workplaceId: workplace.id,
        label: workplace.name,
        minutes: existing !== undefined ? String(existing) : "",
      };
    });
  }

  if (cachedWorkplaces.length === 0) return emptyCommutes();
  return cachedWorkplaces.map((workplace) => ({
    workplaceId: workplace.workplaceId,
    minutes: String(workplace.minutes),
  }));
}

function messageFromError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }
  return fallback;
}

/**
 * 手工校准抽屉：编辑通勤、地铁与 POI 数据。
 * 仅写入 manual 缓存，不覆盖高德/种子数据；提交前用 Zod 校验并展示中文错误。
 */
export function ManualGeoDrawer({
  target,
  workplaces,
  open,
  onOpenChange,
  onSubmit,
  saving = false,
}: ManualGeoDrawerProps): JSX.Element {
  const [commutes, setCommutes] = React.useState<CommuteField[]>(emptyCommutes);
  const [stationName, setStationName] = React.useState("");
  const [distanceMeters, setDistanceMeters] = React.useState("");
  const [lines, setLines] = React.useState("");
  const [convenienceStars, setConvenienceStars] = React.useState("");
  const [commercial1km, setCommercial1km] = React.useState("");
  const [hospital3km, setHospital3km] = React.useState("");
  const [park1500m, setPark1500m] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [formErrors, setFormErrors] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!target || !open) return;
    setCommutes(commutesFromTarget(target, workplaces));
    setStationName(target.nearestMetro?.stationName ?? "");
    setDistanceMeters(
      target.nearestMetro ? String(target.nearestMetro.distanceMeters) : "",
    );
    setLines(
      target.nearestMetro?.lines === undefined
        ? ""
        : String(target.nearestMetro.lines),
    );
    setConvenienceStars(
      target.poiSummary ? String(target.poiSummary.convenienceStars) : "",
    );
    setCommercial1km(
      target.poiSummary?.counts
        ? String(target.poiSummary.counts.commercial1km)
        : "",
    );
    setHospital3km(
      target.poiSummary?.counts
        ? String(target.poiSummary.counts.hospital3km)
        : "",
    );
    setPark1500m(
      target.poiSummary?.counts
        ? String(target.poiSummary.counts.park1500m)
        : "",
    );
    setNotes(target.poiSummary?.notes ?? "");
    setFormErrors([]);
  }, [open, target, workplaces]);

  // target 为空时仅保留关闭状态的抽屉，不渲染任何表单内容。
  if (!target) {
    return (
      <Drawer open={false} onOpenChange={onOpenChange} shouldScaleBackground={false}>
        <DrawerContent className="w-full" />
      </Drawer>
    );
  }

  // 提前固定非空目标，供渲染与闭包内构建载荷使用。
  const activeTarget = target;
  const busy = saving || submitting;

  function updateCommute(index: number, minutes: string) {
    setCommutes((previous) =>
      previous.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, minutes } : field,
      ),
    );
  }

  function buildPatch(): { patch: ManualGeoPatch; errors: string[] } {
    const errors: string[] = [];

    // 通勤：只收录实际填写的分钟数；空字段视为未填写。
    const workplaces: PatchCommute["workplaces"] = [];
    commutes.forEach((field, index) => {
      const raw = field.minutes.trim();
      if (raw === "") return;
      const minutes = Number(raw);
      if (!Number.isFinite(minutes) || minutes < 0) {
        errors.push(`通勤 ${index + 1} 分钟必须是大于等于 0 的数字`);
        return;
      }
      if (field.workplaceId.trim() === "") {
        errors.push(`通勤 ${index + 1} 缺少 workplaceId`);
        return;
      }
      workplaces.push({ workplaceId: field.workplaceId.trim(), minutes });
    });

    const commuteResult: PatchCommute | undefined =
      workplaces.length > 0 ? { workplaces } : undefined;

    // 地铁：站名与距离必须成对出现；线路数可选但必须是正整数。
    const station = stationName.trim();
    const distanceRaw = distanceMeters.trim();
    const linesRaw = lines.trim();
    let nearestMetro: PatchMetro | undefined;

    if (station === "" && distanceRaw === "") {
      if (linesRaw !== "") {
        errors.push("填写地铁线路数时必须同时填写地铁站名与距离");
      }
    } else if (station === "" || distanceRaw === "") {
      errors.push(
        station === ""
          ? "填写距地铁距离（米）时需同时填写地铁站名"
          : "填写地铁站名时需同时填写距地铁距离（米）",
      );
    } else {
      const distance = Number(distanceRaw);
      if (!Number.isFinite(distance) || distance < 0) {
        errors.push("距地铁距离（米）必须是大于等于 0 的数字");
      } else {
        let lineCount: number | undefined;
        if (linesRaw !== "") {
          const parsedLines = Number(linesRaw);
          if (!Number.isInteger(parsedLines) || parsedLines < 1) {
            errors.push("地铁线路数必须是大于等于 1 的整数");
          } else {
            lineCount = parsedLines;
          }
        }
        if (linesRaw === "" || lineCount !== undefined) {
          nearestMetro = {
            stationName: station,
            distanceMeters: distance,
            ...(lineCount === undefined ? {} : { lines: lineCount }),
          };
        }
      }
    }

    // POI：星级未选时不写入 POI；计数与备注需依附星级。
    const starsRaw = convenienceStars.trim();
    const countRaws = {
      commercial1km: commercial1km.trim(),
      hospital3km: hospital3km.trim(),
      park1500m: park1500m.trim(),
    };
    const noteText = notes.trim();
    const anyCount = Object.values(countRaws).some((value) => value !== "");
    let poiSummary: PatchPoi | undefined;

    if (starsRaw === "") {
      if (anyCount || noteText !== "") {
        errors.push("填写周边配套数据或备注时必须选择商业便利星级");
      }
    } else {
      const stars = Number(starsRaw);
      if (!STAR_OPTIONS.includes(stars as (typeof STAR_OPTIONS)[number])) {
        errors.push("商业便利星级必须是 1–5 的整数");
      } else {
        const filledCounts = Object.values(countRaws).filter(
          (value) => value !== "",
        ).length;
        let counts: PatchPoi["counts"] | undefined;

        if (filledCounts > 0) {
          if (filledCounts < 3) {
            errors.push("周边商业数、三甲医院数、公园数需同时填写");
          } else {
            const parsedCommercial = Number(countRaws.commercial1km);
            const parsedHospital = Number(countRaws.hospital3km);
            const parsedPark = Number(countRaws.park1500m);
            if (
              !Number.isInteger(parsedCommercial) ||
              parsedCommercial < 0
            ) {
              errors.push("周边商业数（1km）必须是大于等于 0 的整数");
            }
            if (!Number.isInteger(parsedHospital) || parsedHospital < 0) {
              errors.push("三甲医院数（3km）必须是大于等于 0 的整数");
            }
            if (!Number.isInteger(parsedPark) || parsedPark < 0) {
              errors.push("公园数（1.5km）必须是大于等于 0 的整数");
            }
            if (errors.length === 0) {
              counts = {
                commercial1km: parsedCommercial,
                hospital3km: parsedHospital,
                park1500m: parsedPark,
              };
            }
          }
        }

        poiSummary = {
          convenienceStars: stars as PatchPoi["convenienceStars"],
          ...(noteText === "" ? {} : { notes: noteText }),
          ...(counts === undefined ? {} : { counts }),
        };
      }
    }

    const patch: ManualGeoPatch = {
      targetType: activeTarget.targetType,
      targetId: activeTarget.targetId,
      ...(commuteResult === undefined ? {} : { commuteResult }),
      ...(nearestMetro === undefined ? {} : { nearestMetro }),
      ...(poiSummary === undefined ? {} : { poiSummary }),
    };

    return { patch, errors };
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (busy) return;

    const { patch, errors } = buildPatch();
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    const parsed = manualGeoPatchSchema.safeParse(patch);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => issue.message);
      setFormErrors(
        issues.length > 0 ? issues : ["手工校准数据未通过校验，请检查填写内容"],
      );
      return;
    }

    setFormErrors([]);
    setSubmitting(true);
    try {
      await onSubmit(patch);
      onOpenChange(false);
    } catch (caught) {
      setFormErrors([messageFromError(caught, "手工校准保存失败")]);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent className="w-full">
        <DrawerHeader>
          <DrawerTitle>手工校准 · {activeTarget.name}</DrawerTitle>
          <DrawerDescription>
            保存后仅写入 manual 缓存，不影响已存的高德/种子数据。
          </DrawerDescription>
        </DrawerHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-3">
            <section className="space-y-2">
              <h3 className="text-xs font-semibold">通勤</h3>
              {commutes.map((field, index) => (
                <div
                  key={`${field.workplaceId}-${index}`}
                  className="space-y-1"
                >
                  <Label htmlFor={`manual-geo-commute-${index}`}>
                    通勤 {index + 1} 分钟
                  </Label>
                  <Input
                    id={`manual-geo-commute-${index}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={field.minutes}
                    onChange={(event) =>
                      updateCommute(index, event.target.value)
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {field.label ? `${field.label} · ` : ""}workplaceId：
                    {field.workplaceId}
                  </p>
                </div>
              ))}
            </section>

            <section className="space-y-2 border-t pt-3">
              <h3 className="text-xs font-semibold">地铁</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="manual-geo-station">地铁站名</Label>
                  <Input
                    id="manual-geo-station"
                    value={stationName}
                    onChange={(event) => setStationName(event.target.value)}
                    placeholder="例如：西二旗"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="manual-geo-distance">距地铁距离（米）</Label>
                  <Input
                    id="manual-geo-distance"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step="any"
                    value={distanceMeters}
                    onChange={(event) =>
                      setDistanceMeters(event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="manual-geo-lines">地铁线路数</Label>
                  <Input
                    id="manual-geo-lines"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={lines}
                    onChange={(event) => setLines(event.target.value)}
                  />
                </div>
              </div>
            </section>

            <section className="space-y-2 border-t pt-3">
              <h3 className="text-xs font-semibold">周边配套</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="manual-geo-stars">商业便利星级</Label>
                  <Select
                    value={convenienceStars}
                    onValueChange={setConvenienceStars}
                  >
                    <SelectTrigger id="manual-geo-stars">
                      <SelectValue placeholder="未选择" />
                    </SelectTrigger>
                    <SelectContent>
                      {STAR_OPTIONS.map((star) => (
                        <SelectItem key={star} value={String(star)}>
                          {star} 星
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="manual-geo-commercial">
                    周边商业数（1km）
                  </Label>
                  <Input
                    id="manual-geo-commercial"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={commercial1km}
                    onChange={(event) =>
                      setCommercial1km(event.target.value)
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="manual-geo-hospital">
                    三甲医院数（3km）
                  </Label>
                  <Input
                    id="manual-geo-hospital"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={hospital3km}
                    onChange={(event) => setHospital3km(event.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="manual-geo-park">公园数（1.5km）</Label>
                  <Input
                    id="manual-geo-park"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={park1500m}
                    onChange={(event) => setPark1500m(event.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="manual-geo-notes">备注</Label>
                  <Input
                    id="manual-geo-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="可补充数据来源或口径说明"
                  />
                </div>
              </div>
            </section>

            {formErrors.length > 0 ? (
              <Alert variant="destructive">
                <AlertDescription>
                  <div className="space-y-1">
                    {formErrors.map((message, index) => (
                      <p key={`${message}-${index}`}>{message}</p>
                    ))}
                  </div>
                </AlertDescription>
              </Alert>
            ) : null}
          </div>

          <DrawerFooter className="flex flex-row justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              取消
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              保存手工校准
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
