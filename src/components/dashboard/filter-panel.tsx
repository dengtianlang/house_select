"use client";

import { Search } from "lucide-react";
import type { DistrictSummary, ViewMode } from "@/client/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface FilterPanelProps {
  districts: DistrictSummary[];
  districtId: string;
  keyword: string;
  viewMode: ViewMode;
  onDistrictChange: (value: string) => void;
  onKeywordChange: (value: string) => void;
  onViewModeChange: (value: ViewMode) => void;
}

export function FilterPanel({
  districts,
  districtId,
  keyword,
  viewMode,
  onDistrictChange,
  onKeywordChange,
  onViewModeChange,
}: FilterPanelProps) {
  return (
    <section className="space-y-3" aria-label="看板筛选">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label htmlFor="district-filter">行政区</Label>
          <Select value={districtId} onValueChange={onDistrictChange}>
            <SelectTrigger id="district-filter" aria-label="按行政区筛选">
              <SelectValue placeholder="全部行政区" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部行政区</SelectItem>
              {districts.map((district) => (
                <SelectItem key={district.id} value={district.id}>
                  {district.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>硬门槛视图</Label>
          <Tabs
            value={viewMode}
            onValueChange={(value) => onViewModeChange(value as ViewMode)}
          >
            <TabsList className="grid h-10 w-full grid-cols-2">
              <TabsTrigger value="pass">仅看通过</TabsTrigger>
              <TabsTrigger value="all">显示淘汰</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="keyword-filter">搜索板块 / 标杆小区</Label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="keyword-filter"
            value={keyword}
            onChange={(event) => onKeywordChange(event.target.value)}
            placeholder="如 望京、运河核心区、融科橄榄城"
            className="pl-9"
          />
        </div>
      </div>
    </section>
  );
}
