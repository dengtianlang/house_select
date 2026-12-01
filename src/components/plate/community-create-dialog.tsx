"use client";

import * as React from "react";
import { Loader2, Plus } from "lucide-react";
import { api, ApiClientError } from "@/client/api";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface CommunityCreateDialogProps {
  open: boolean;
  plateId: string;
  plateName: string;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void | Promise<void>;
}

export function CommunityCreateDialog({
  open,
  plateId,
  plateName,
  onOpenChange,
  onCreated,
}: CommunityCreateDialogProps) {
  const [name, setName] = React.useState("");
  const [avgPrice, setAvgPrice] = React.useState("");
  const [builtYear, setBuiltYear] = React.useState("");
  const [buildingType, setBuildingType] = React.useState("");
  const [propertyType, setPropertyType] = React.useState("");
  const [advanced, setAdvanced] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setAvgPrice("");
    setBuiltYear("");
    setBuildingType("");
    setPropertyType("");
    setAdvanced(false);
    setError(null);
  }, [open]);

  async function submit() {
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
    setSaving(true);
    setError(null);
    try {
      await api.createCommunity({
        name: trimmedName,
        plateId,
        avgPriceSqm: price,
        ...(advanced
          ? {
              builtYear: builtYear ? Number(builtYear) : null,
              buildingType: buildingType.trim() || null,
              propertyType: propertyType.trim() || null,
            }
          : {}),
      });
      onOpenChange(false);
      await onCreated();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "新增小区失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>极简新增标杆小区</DialogTitle>
          <DialogDescription>
            所属板块：{plateName}。仅名称与均价必填，其余字段可稍后在编辑中补全；
            新增后 Confidence 会因缺失字段降低，但不会记 0 分。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="new-community-name">小区名称 *</Label>
            <Input
              id="new-community-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="如 融科橄榄城"
              maxLength={100}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-community-price">参考均价 *（元/㎡）</Label>
            <Input
              id="new-community-price"
              type="number"
              min={1}
              step={1}
              value={avgPrice}
              onChange={(event) => setAvgPrice(event.target.value)}
              placeholder="如 95000"
            />
          </div>

          <button
            type="button"
            className="text-[11px] text-primary underline-offset-2 hover:underline"
            onClick={() => setAdvanced((value) => !value)}
          >
            {advanced ? "收起高级字段" : "展开高级字段（建成年份/形态）"}
          </button>

          {advanced ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="new-community-year">建成年份</Label>
                <Input
                  id="new-community-year"
                  type="number"
                  min={1900}
                  max={2100}
                  value={builtYear}
                  onChange={(event) => setBuiltYear(event.target.value)}
                  placeholder="如 2010"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-community-building">建筑形态</Label>
                <Input
                  id="new-community-building"
                  value={buildingType}
                  onChange={(event) => setBuildingType(event.target.value)}
                  placeholder="板楼 / 塔楼"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-community-property">产权形态</Label>
                <Input
                  id="new-community-property"
                  value={propertyType}
                  onChange={(event) => setPropertyType(event.target.value)}
                  placeholder="商品房 / 公房"
                />
              </div>
            </div>
          ) : null}

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter>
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
              <Plus className="size-4" />
            )}
            新增小区
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
