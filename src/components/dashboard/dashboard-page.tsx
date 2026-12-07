"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, RefreshCw, SlidersHorizontal } from "lucide-react";
import {
  MAX_COMPARE,
  readCompareDraft,
  removeCompareTarget,
  serializeCompareTargets,
  targetKey,
  upsertCompareTarget,
  writeCompareDraft,
} from "@/client/compare-store";
import { formatArea, formatWan } from "@/client/format";
import { filterPlateEvaluations } from "@/client/dashboard-filters";
import {
  communityIdFromMarker,
  findCommunityEvaluation,
  resolveSelectedMarkerId,
  shouldClearCommunitySelection,
} from "@/client/dashboard-selection";
import { useMediaQuery } from "@/client/use-media-query";
import type {
  CompareTarget,
  MapLine,
  MapMarker,
  ViewMode,
} from "@/client/types";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FilterPanel } from "./filter-panel";
import { PlateCard } from "./plate-card";
import { WeightsPanel } from "./weights-panel";
import { CompareTray } from "./compare-tray";
import { MobileDrawer } from "./mobile-drawer";
import { CommunityMapCard } from "./community-map-card";
import { useDashboardData } from "./use-dashboard-data";
import { MapPanel, type MapCenterRequest } from "@/components/map/map-panel";

function LoadingState() {
  return (
    <div className="grid min-h-[80dvh] place-items-center p-6">
      <div className="space-y-3 text-center">
        <Loader2 className="mx-auto size-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">正在加载本地评估结果…</p>
      </div>
    </div>
  );
}

function EmptyPassState({ onShowAll }: { onShowAll: () => void }) {
  return (
    <Alert variant="warning">
      <AlertTriangle />
      <AlertTitle>当前筛选下没有通过硬门槛的板块</AlertTitle>
      <AlertDescription className="space-y-2">
        <p>可以显示淘汰项查看具体原因，或前往画像页放宽预算/通勤门槛。</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={onShowAll}>
            显示淘汰项
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/profile">前往调整画像</Link>
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

export function DashboardPage() {
  const router = useRouter();
  const {
    data,
    loading,
    previewLoading,
    saving,
    error,
    setupHint,
    weights,
    weightsUsed,
    preset,
    setWeight,
    applyPreset,
    saveWeights,
    refresh,
  } = useDashboardData();

  const [districtId, setDistrictId] = React.useState("all");
  const [keyword, setKeyword] = React.useState("");
  const [viewMode, setViewMode] = React.useState<ViewMode>("pass");
  const [selectedPlateId, setSelectedPlateId] = React.useState<string | null>(null);
  const [selectedCommunityId, setSelectedCommunityId] = React.useState<
    string | null
  >(null);
  const [centerRequest, setCenterRequest] =
    React.useState<MapCenterRequest | null>(null);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [compareTargets, setCompareTargets] = React.useState<CompareTarget[]>([]);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [mobileSnapPoint, setMobileSnapPoint] = React.useState<
    number | string | null
  >(0.3);
  const isMobile = useMediaQuery("(max-width: 1023px)");

  React.useEffect(() => {
    setCompareTargets(readCompareDraft());
  }, []);

  const filteredPlates = React.useMemo(() => {
    if (!data) return [];
    return filterPlateEvaluations(data.plates, {
      districtId,
      keyword,
      viewMode,
    });
  }, [data, districtId, keyword, viewMode]);

  const compareLabels = React.useMemo(() => {
    const labels: Record<string, string> = {};
    for (const plate of data?.plates ?? []) {
      labels[`plate:${plate.plate.id}`] = plate.plate.name;
      for (const community of plate.communities) {
        if (community.targetType === "community") {
          labels[`community:${community.targetId}`] = community.targetName;
        }
      }
    }
    return labels;
  }, [data]);

  const visiblePlateIds = React.useMemo(
    () => new Set(filteredPlates.map((plate) => plate.plate.id)),
    [filteredPlates],
  );

  const selectedCommunity = React.useMemo(
    () => findCommunityEvaluation(data?.plates ?? [], selectedCommunityId),
    [data, selectedCommunityId],
  );

  // 选中小区消失或其板块被筛选隐藏时，自动收起悬浮卡与选中态。
  React.useEffect(() => {
    if (selectedCommunityId === null) return;
    if (shouldClearCommunitySelection(selectedCommunity, visiblePlateIds)) {
      setSelectedCommunityId(null);
    }
  }, [selectedCommunityId, selectedCommunity, visiblePlateIds]);

  const markers = React.useMemo<MapMarker[]>(() => {
    if (!data) return [];
    const points = data.mapPoints.filter((point) => {
      if (point.kind === "plate") return visiblePlateIds.has(point.id);
      if (point.kind === "community") {
        return selectedPlateId !== null && point.plateId === selectedPlateId;
      }
      return false;
    });

    const mapMarkers: MapMarker[] = points.map((point) => ({
      kind: point.kind,
      id: `${point.kind}:${point.id}`,
      plateId: point.plateId,
      name: point.name,
      lng: point.lng,
      lat: point.lat,
      score: point.score,
      avgPriceSqm: point.avgPriceSqm,
      passedHardFilters: point.passedHardFilters,
      isFallback: point.isFallbackFromPlateCenter,
    }));

    for (const workplace of data.profile.workplaces) {
      mapMarkers.push({
        kind: "workplace",
        id: `workplace:${workplace.id}`,
        name: workplace.name,
        lng: workplace.lng,
        lat: workplace.lat,
      });
    }
    return mapMarkers;
  }, [data, selectedPlateId, visiblePlateIds]);

  const lines = React.useMemo<MapLine[]>(() => {
    if (!data || !selectedPlateId) return [];
    const platePoint = data.mapPoints.find(
      (point) => point.kind === "plate" && point.id === selectedPlateId,
    );
    if (!platePoint) return [];
    return data.mapPoints
      .filter(
        (point) =>
          point.kind === "community" && point.plateId === selectedPlateId,
      )
      .map((point) => ({
        from: { lng: platePoint.lng, lat: platePoint.lat },
        to: { lng: point.lng, lat: point.lat },
      }));
  }, [data, selectedPlateId]);

  const selectedMarkerId = resolveSelectedMarkerId(
    selectedCommunityId,
    selectedPlateId,
  );

  function handleToggleExpanded(plateId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(plateId)) next.delete(plateId);
      else next.add(plateId);
      return next;
    });
  }

  function handleSelectPlate(plateId: string) {
    setSelectedPlateId(plateId);
    setSelectedCommunityId(null);
    setExpanded((current) => {
      const next = new Set(current);
      next.add(plateId);
      return next;
    });
  }

  function handleLocatePlate(plateId: string) {
    handleSelectPlate(plateId);
    setCenterRequest((current) => ({
      id: `plate:${plateId}`,
      seq: (current?.seq ?? 0) + 1,
    }));
  }

  function handleSelectCommunity(plateId: string, communityId: string) {
    setSelectedPlateId(plateId);
    setSelectedCommunityId(communityId);
    setExpanded((current) => {
      const next = new Set(current);
      next.add(plateId);
      return next;
    });
    // 移动端选中小区后回落抽屉，避免悬浮卡被 92% 抽屉遮挡。
    if (isMobile) setMobileSnapPoint(0.3);
  }

  function handleMapSelect(marker: MapMarker | null) {
    if (!marker) {
      setSelectedPlateId(null);
      setSelectedCommunityId(null);
      return;
    }
    if (marker.kind === "plate") {
      handleSelectPlate(marker.plateId ?? marker.id.replace("plate:", ""));
      return;
    }
    if (marker.kind === "community") {
      const communityId = communityIdFromMarker(marker.id);
      if (communityId === null || !marker.plateId) return;
      handleSelectCommunity(marker.plateId, communityId);
      return;
    }
    if (marker.plateId) {
      handleSelectPlate(marker.plateId);
    }
  }

  function handleToggleCompare(target: CompareTarget) {
    const key = targetKey(target);
    if (compareTargets.some((item) => targetKey(item) === key)) {
      const next = removeCompareTarget(compareTargets, key);
      setCompareTargets(next);
      writeCompareDraft(next);
      return;
    }
    const result = upsertCompareTarget(compareTargets, target);
    if (result.limited) {
      setNotice(`对比栏最多 ${MAX_COMPARE} 个标的，请先移出再添加。`);
      return;
    }
    setNotice(null);
    setCompareTargets(result.targets);
    writeCompareDraft(result.targets);
  }

  function handleCompare() {
    if (compareTargets.length < 2) return;
    writeCompareDraft(compareTargets);
    router.push(
      `/compare?targets=${encodeURIComponent(serializeCompareTargets(compareTargets))}`,
    );
  }

  if (loading && !data) return <LoadingState />;

  if (!data && (setupHint || error)) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-6 pb-24 lg:pb-8">
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>{setupHint ? "本地数据库未就绪" : "看板加载失败"}</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{setupHint ?? error?.message}</p>
            {setupHint ? (
              <pre className="overflow-x-auto rounded-md bg-background/70 p-2 text-[11px]">
                npm run db:migrate
                {"\n"}
                npm run db:seed
              </pre>
            ) : null}
            <Button type="button" size="sm" onClick={() => void refresh()}>
              <RefreshCw className="size-4" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
        {error ? (
          <p className="text-center text-xs text-muted-foreground">
            错误码：{error.code}
          </p>
        ) : null}
      </div>
    );
  }

  if (!data) return <LoadingState />;

  const controls = (
    <>
      {notice ? (
        <Alert variant="warning" className="mb-3">
          <AlertTitle>对比栏已满</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive" className="mb-3">
          <AlertTitle>试算或保存失败</AlertTitle>
          <AlertDescription className="space-y-1">
            <p>{error.message}</p>
            <p className="text-[10px]">错误码：{error.code}</p>
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="rounded-lg border bg-muted/30 p-2 text-[11px] leading-relaxed text-muted-foreground">
        预算 {formatWan(data.profile.budgetMaxWan)} · 目标{" "}
        {formatArea(data.profile.targetAreaSqm)} · 通勤上限{" "}
        {data.profile.hardFilters.maxCommuteMinutes ?? "未设置"} 分钟 · 工作地{" "}
        {data.profile.workplaces.map((workplace) => workplace.name).join(" / ") || "无"}
      </div>
      <FilterPanel
        districts={data.districts}
        districtId={districtId}
        keyword={keyword}
        viewMode={viewMode}
        onDistrictChange={setDistrictId}
        onKeywordChange={setKeyword}
        onViewModeChange={setViewMode}
      />
      <WeightsPanel
        weights={weights}
        weightsUsed={weightsUsed}
        preset={preset}
        previewLoading={previewLoading}
        saving={saving}
        onPresetChange={applyPreset}
        onWeightChange={setWeight}
        onSave={() => void saveWeights()}
      />
    </>
  );

  const list = (
    <div className="space-y-2.5" aria-label="板块排行榜">
      {filteredPlates.length === 0 ? (
        <EmptyPassState onShowAll={() => setViewMode("all")} />
      ) : (
        filteredPlates.map((plateEvaluation) => (
          <PlateCard
            key={plateEvaluation.plate.id}
            plateEvaluation={plateEvaluation}
            districtName={data.districtsById[plateEvaluation.plate.districtId]}
            expanded={expanded.has(plateEvaluation.plate.id)}
            selected={selectedPlateId === plateEvaluation.plate.id}
            compareTargets={compareTargets}
            maxCompareReached={compareTargets.length >= MAX_COMPARE}
            onToggleExpanded={() => handleToggleExpanded(plateEvaluation.plate.id)}
            onSelect={() => handleSelectPlate(plateEvaluation.plate.id)}
            onLocate={() => handleLocatePlate(plateEvaluation.plate.id)}
            onToggleCompare={handleToggleCompare}
            selectedCommunityId={selectedCommunityId}
            onSelectCommunity={(communityId) =>
              handleSelectCommunity(plateEvaluation.plate.id, communityId)
            }
          />
        ))
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1600px]">
      <div className="lg:grid lg:grid-cols-[420px_minmax(0,1fr)]">
        <aside className="hidden min-h-0 border-r lg:flex lg:h-[calc(100dvh-4rem)] lg:flex-col lg:overflow-y-auto">
          <div className="space-y-4 p-4 pb-28">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-primary" />
              <h1 className="text-sm font-semibold">板块看板</h1>
              <span className="ml-auto text-[10px] text-muted-foreground">
                {filteredPlates.length} / {data.plates.length}
              </span>
            </div>
            {controls}
            {list}
          </div>
        </aside>

        <section className="relative h-[100dvh] min-h-[520px] lg:h-[calc(100dvh-4rem)]">
          <MapPanel
            markers={markers}
            lines={lines}
            selectedId={selectedMarkerId}
            centerRequest={centerRequest}
            onSelect={handleMapSelect}
          />
          {selectedCommunity ? (
            <CommunityMapCard
              community={selectedCommunity}
              compared={compareTargets.some(
                (target) =>
                  target.type === "community" &&
                  target.id === selectedCommunity.targetId,
              )}
              maxCompareReached={compareTargets.length >= MAX_COMPARE}
              onToggleCompare={() =>
                handleToggleCompare({
                  type: "community",
                  id: selectedCommunity.targetId,
                })
              }
              onClose={() => setSelectedCommunityId(null)}
            />
          ) : null}
          {isMobile ? (
            <div className="lg:hidden">
              <MobileDrawer
                snapPoint={mobileSnapPoint}
                onSnapPointChange={setMobileSnapPoint}
                headerExtra={
                  <CompareTray
                    variant="inline"
                    targets={compareTargets}
                    labels={compareLabels}
                    onRemove={(key) => {
                      const next = removeCompareTarget(compareTargets, key);
                      setCompareTargets(next);
                      writeCompareDraft(next);
                    }}
                    onClear={() => {
                      setCompareTargets([]);
                      writeCompareDraft([]);
                    }}
                    onCompare={handleCompare}
                  />
                }
              >
                <div className="space-y-4 pb-8">
                  {controls}
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold">板块排行榜</h2>
                    <span className="ml-auto text-[10px] text-muted-foreground">
                      {filteredPlates.length} / {data.plates.length}
                    </span>
                  </div>
                  {list}
                </div>
              </MobileDrawer>
            </div>
          ) : null}

          <CompareTray
            variant="fixed"
            targets={compareTargets}
            labels={compareLabels}
            onRemove={(key) => {
              const next = removeCompareTarget(compareTargets, key);
              setCompareTargets(next);
              writeCompareDraft(next);
            }}
            onClear={() => {
              setCompareTargets([]);
              writeCompareDraft([]);
            }}
            onCompare={handleCompare}
          />
        </section>
      </div>
    </div>
  );
}
