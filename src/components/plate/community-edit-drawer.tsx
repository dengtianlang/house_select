"use client";

import * as React from "react";
import { Loader2, Save } from "lucide-react";
import { api, ApiClientError } from "@/client/api";
import { useMediaQuery } from "@/client/use-media-query";
import type {
  CommunityDTO,
  SchoolCard,
  StarRating,
} from "@/lib/scoring/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { PitfallControl } from "./pitfall-control";

export interface CommunityEditDrawerProps {
  community: CommunityDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void | Promise<void>;
}

function asStar(value: string): StarRating | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) return null;
  return parsed as StarRating;
}

function splitTags(value: string): string[] {
  return value
    .split(/[,，、]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function CommunityEditDrawer({
  community,
  open,
  onOpenChange,
  onUpdated,
}: CommunityEditDrawerProps) {
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const [name, setName] = React.useState("");
  const [avgPrice, setAvgPrice] = React.useState("");
  const [builtYear, setBuiltYear] = React.useState("");
  const [buildingType, setBuildingType] = React.useState("");
  const [propertyType, setPropertyType] = React.useState("");
  const [zoneName, setZoneName] = React.useState("");
  const [comboRating, setComboRating] = React.useState("");
  const [riskTags, setRiskTags] = React.useState("");
  const [schoolsSummary, setSchoolsSummary] = React.useState("");
  const [policyNotes, setPolicyNotes] = React.useState("");
  const [communityStars, setCommunityStars] = React.useState("");
  const [qualityRationale, setQualityRationale] = React.useState("");
  const [pitfallTags, setPitfallTags] = React.useState<string[] | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !community) return;
    setName(community.name);
    setAvgPrice(String(community.avgPriceSqm));
    setBuiltYear(community.builtYear === null ? "" : String(community.builtYear));
    setBuildingType(community.buildingType ?? "");
    setPropertyType(community.propertyType ?? "");
    setZoneName(community.schoolCard?.zoneName ?? "");
    setComboRating(
      community.schoolCard?.comboRating === undefined
        ? ""
        : String(community.schoolCard.comboRating),
    );
    setRiskTags((community.schoolCard?.riskTags ?? []).join("、"));
    setSchoolsSummary(community.schoolCard?.schoolsSummary ?? "");
    setPolicyNotes(community.schoolCard?.policyNotes ?? "");
    setCommunityStars(
      community.qualityScores?.communityStars === undefined
        ? ""
        : String(community.qualityScores.communityStars),
    );
    setQualityRationale(community.qualityScores?.communityRationale ?? "");
    setPitfallTags(community.pitfallTags);
    setError(null);
  }, [open, community]);

  if (!community) return null;

  async function submit() {
    if (!community) return;
    const trimmedName = name.trim();
    const price = Number(avgPrice);
    if (!trimmedName) {
      setError("请填写小区名称");
      return;
    }
    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(price)) {
      setError("参考均价必须是正整数（元/㎡）");
      return;
    }
    const stars = asStar(communityStars);
    if (communityStars.trim() && stars === null) {
      setError("社区品质星级必须是 1–5 的整数");
      return;
    }
    if (stars !== null && !qualityRationale.trim()) {
      setError("填写社区品质星级时必须填写一句话依据（rationale）");
      return;
    }
    const combo = asStar(comboRating);
    if (comboRating.trim() && combo === null) {
      setError("小升初组合星级必须是 1–5 的整数");
      return;
    }
    const year =
      builtYear.trim() === "" ? null : Number(builtYear);
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2100)) {
      setError("建成年份必须在 1900–2100 之间");
      return;
    }

    const riskTagList = splitTags(riskTags);
    const schoolCard: SchoolCard | null =
      zoneName.trim() ||
      combo !== null ||
      riskTagList.length > 0 ||
      schoolsSummary.trim() ||
      policyNotes.trim()
        ? {
            ...(zoneName.trim() ? { zoneName: zoneName.trim() } : {}),
            ...(combo !== null ? { comboRating: combo } : {}),
            ...(riskTagList.length > 0 ? { riskTags: riskTagList } : {}),
            ...(schoolsSummary.trim()
              ? { schoolsSummary: schoolsSummary.trim() }
              : {}),
            ...(policyNotes.trim() ? { policyNotes: policyNotes.trim() } : {}),
          }
        : null;

    const qualityScores =
      stars === null
        ? null
        : {
            communityStars: stars,
            communityRationale: qualityRationale.trim(),
          };

    setSaving(true);
    setError(null);
    try {
      await api.updateCommunity(community.id, {
        name: trimmedName,
        avgPriceSqm: price,
        builtYear: year,
        buildingType: buildingType.trim() || null,
        propertyType: propertyType.trim() || null,
        schoolCard,
        qualityScores,
        pitfallTags,
      });
      onOpenChange(false);
      await onUpdated();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "保存小区失败");
    } finally {
      setSaving(false);
    }
  }

  const form = (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="text-xs font-semibold">基础信息</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="edit-community-name">小区名称</Label>
            <Input
              id="edit-community-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-community-price">参考均价（元/㎡）</Label>
            <Input
              id="edit-community-price"
              type="number"
              min={1}
              step={1}
              value={avgPrice}
              onChange={(event) => setAvgPrice(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-community-year">建成年份</Label>
            <Input
              id="edit-community-year"
              type="number"
              min={1900}
              max={2100}
              value={builtYear}
              onChange={(event) => setBuiltYear(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-community-building">建筑形态</Label>
            <Input
              id="edit-community-building"
              value={buildingType}
              onChange={(event) => setBuildingType(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-community-property">产权形态</Label>
            <Input
              id="edit-community-property"
              value={propertyType}
              onChange={(event) => setPropertyType(event.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t pt-3">
        <h3 className="text-xs font-semibold">轻量学区卡片</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="edit-community-zone">学区片区名</Label>
            <Input
              id="edit-community-zone"
              value={zoneName}
              onChange={(event) => setZoneName(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-community-combo">小升初组合星级（1–5）</Label>
            <Input
              id="edit-community-combo"
              type="number"
              min={1}
              max={5}
              value={comboRating}
              onChange={(event) => setComboRating(event.target.value)}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="edit-community-risk">风险标签（逗号/顿号分隔）</Label>
            <Input
              id="edit-community-risk"
              value={riskTags}
              onChange={(event) => setRiskTags(event.target.value)}
              placeholder="稳健多校派位、六年一学位"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="edit-community-schools">代表校备忘</Label>
            <Input
              id="edit-community-schools"
              value={schoolsSummary}
              onChange={(event) => setSchoolsSummary(event.target.value)}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="edit-community-policy">政策说明</Label>
            <Input
              id="edit-community-policy"
              value={policyNotes}
              onChange={(event) => setPolicyNotes(event.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t pt-3">
        <h3 className="text-xs font-semibold">社区品质（主观）</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="edit-community-stars">社区品质星级（1–5）</Label>
            <Input
              id="edit-community-stars"
              type="number"
              min={1}
              max={5}
              value={communityStars}
              onChange={(event) => setCommunityStars(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-community-rationale">一句话依据 *</Label>
            <Input
              id="edit-community-rationale"
              value={qualityRationale}
              onChange={(event) => setQualityRationale(event.target.value)}
              placeholder="填写星级时必须填写"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t pt-3">
        <PitfallControl value={pitfallTags} onChange={setPitfallTags} />
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );

  const footer = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => onOpenChange(false)}
        disabled={saving}
      >
        取消
      </Button>
      <Button type="button" onClick={() => void submit()} disabled={saving}>
        {saving ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Save className="size-4" />
        )}
        保存小区
      </Button>
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
        <DrawerContent className="max-h-[94dvh]">
          <DrawerHeader>
            <DrawerTitle>编辑 {community.name}</DrawerTitle>
            <DrawerDescription>
              修改后立即重算评分与 Confidence；主观星级必须填写依据。
            </DrawerDescription>
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{form}</div>
          <DrawerFooter className="flex flex-row justify-end">{footer}</DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>编辑 {community.name}</DialogTitle>
          <DialogDescription>
            修改后立即重算评分与 Confidence；主观星级必须填写依据。
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[65dvh] overflow-y-auto pr-1">{form}</div>
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
