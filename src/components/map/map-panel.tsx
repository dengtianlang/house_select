"use client";

import * as React from "react";
import type {
  MapCapability,
  MapFallbackReason,
  MapLine,
  MapMarker,
} from "@/client/types";
import {
  fallbackCapability,
  readMapEnvironment,
  resolveMapCapability,
} from "@/client/map-capability";
import { cn } from "@/client/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { AmapView, type MapCenterRequest } from "./amap-view";
import { FallbackMap } from "./fallback-map";
import { MapBadge } from "./map-badge";

export type { MapCenterRequest };

export interface MapPanelProps {
  markers: MapMarker[];
  lines: MapLine[];
  selectedId: string | null;
  centerRequest?: MapCenterRequest | null;
  onSelect: (marker: MapMarker | null) => void;
  className?: string;
}

export function MapPanel({
  markers,
  lines,
  selectedId,
  centerRequest,
  onSelect,
  className,
}: MapPanelProps) {
  const [capability, setCapability] = React.useState<MapCapability>(() =>
    resolveMapCapability(readMapEnvironment()),
  );
  const [amapReady, setAmapReady] = React.useState(false);

  const handleFallback = React.useCallback((reason: MapFallbackReason) => {
    setCapability(fallbackCapability(reason));
    setAmapReady(false);
  }, []);

  const map =
    capability.mode === "amap" ? (
      <>
        {!amapReady ? (
          <div className="absolute inset-0 z-10 grid place-items-center bg-muted/30">
            <div className="w-40 space-y-2 text-center">
              <Skeleton className="h-24 w-full" />
              <p className="text-[11px] text-muted-foreground">正在加载高德地图…</p>
            </div>
          </div>
        ) : null}
        <AmapView
          markers={markers}
          lines={lines}
          selectedId={selectedId}
          centerRequest={centerRequest}
          onSelect={onSelect}
          onFallback={handleFallback}
          onReady={() => setAmapReady(true)}
        />
      </>
    ) : (
      <FallbackMap
        markers={markers}
        lines={lines}
        selectedId={selectedId}
        onSelect={onSelect}
      />
    );

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      {map}
      <MapBadge capability={capability} />
      <div className="absolute bottom-16 left-3 z-20 hidden items-center gap-2 rounded-lg border bg-background/90 px-2 py-1 text-[10px] text-muted-foreground shadow-sm lg:flex">
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full bg-blue-700" /> 板块
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full bg-emerald-700" /> 标杆小区
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2 rotate-45 bg-red-700" /> 工作地
        </span>
      </div>
    </div>
  );
}
