"use client";

import * as React from "react";
import { loadAmap, type AmapNamespace } from "@/client/amap-loader";
import type { MapLine, MapMarker, MapFallbackReason } from "@/client/types";
import { readMapEnvironment, resolveMapCapability } from "@/client/map-capability";

export interface MapCenterRequest {
  id: string;
  seq: number;
}

export interface AmapViewProps {
  markers: MapMarker[];
  lines: MapLine[];
  selectedId: string | null;
  centerRequest?: MapCenterRequest | null;
  onSelect: (marker: MapMarker | null) => void;
  onFallback: (reason: MapFallbackReason) => void;
  onReady?: () => void;
}

function markerStyle(marker: MapMarker): { background: string; border: string } {
  if (marker.kind === "workplace") {
    return { background: "#b91c1c", border: "#7f1d1d" };
  }
  if (marker.kind === "community") {
    return marker.passedHardFilters === false
      ? { background: "#9ca3af", border: "#6b7280" }
      : { background: "#047857", border: "#065f46" };
  }
  return marker.passedHardFilters === false
    ? { background: "#b45309", border: "#92400e" }
    : { background: "#1d4ed8", border: "#1e3a8a" };
}

const BASE_MARKER_SHADOW = "0 1px 3px rgba(0,0,0,.2)";
const SELECTED_MARKER_SHADOW =
  "0 0 0 3px rgba(255,255,255,0.95), 0 0 0 6px rgba(5,150,105,0.85), 0 1px 3px rgba(0,0,0,.2)";
const SELECTED_MARKER_Z_INDEX = 200;
// 绿色标杆小区始终高于板块/工作地标签（含选中板块），确保展开后可点击。
const COMMUNITY_BASE_Z_INDEX = 210;
const SELECTED_COMMUNITY_Z_INDEX = 260;

interface MarkerCacheEntry {
  amapMarker: any;
  marker: MapMarker;
  element: HTMLDivElement;
  baseShadow: string;
  baseZIndex: number;
}

function applyMarkerHighlight(
  cache: Map<string, MarkerCacheEntry>,
  targetId: string | null,
): void {
  for (const [id, entry] of cache) {
    if (id === targetId) {
      entry.element.style.boxShadow = SELECTED_MARKER_SHADOW;
      if (typeof entry.amapMarker.setzIndex === "function") {
        entry.amapMarker.setzIndex(
          entry.marker.kind === "community"
            ? SELECTED_COMMUNITY_Z_INDEX
            : SELECTED_MARKER_Z_INDEX,
        );
      }
    } else {
      entry.element.style.boxShadow = entry.baseShadow;
      if (typeof entry.amapMarker.setzIndex === "function") {
        entry.amapMarker.setzIndex(entry.baseZIndex);
      }
    }
  }
}

export function AmapView({
  markers,
  lines,
  selectedId,
  centerRequest,
  onSelect,
  onFallback,
  onReady,
}: AmapViewProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<any>(null);
  const amapRef = React.useRef<AmapNamespace | null>(null);
  const overlaysRef = React.useRef<any[]>([]);
  const markerCacheRef = React.useRef<Map<string, MarkerCacheEntry>>(new Map());
  const suppressMapClickUntilRef = React.useRef(0);
  const fittedRef = React.useRef(false);
  const [ready, setReady] = React.useState(false);

  const onSelectRef = React.useRef(onSelect);
  const onFallbackRef = React.useRef(onFallback);
  const onReadyRef = React.useRef(onReady);
  onSelectRef.current = onSelect;
  onFallbackRef.current = onFallback;
  onReadyRef.current = onReady;

  const selectedIdRef = React.useRef(selectedId);
  selectedIdRef.current = selectedId;

  React.useEffect(() => {
    const env = readMapEnvironment();
    const capability = resolveMapCapability(env);
    if (capability.mode !== "amap" || !env.key) {
      onFallbackRef.current(
        capability.reason === "configured" ? "missing-security" : capability.reason,
      );
      return;
    }

    let cancelled = false;
    loadAmap(
      env.key,
      {
        securityCode: env.securityCode,
        serviceHost: env.serviceHost,
      },
      8000,
    )
      .then((AMap) => {
        if (cancelled || !containerRef.current) return;
        amapRef.current = AMap;
        const map = new AMap.Map(containerRef.current, {
          zoom: 11,
          center: [116.46, 39.95],
          viewMode: "2D",
          mapStyle: "amap://styles/normal",
        });
        mapRef.current = map;
        map.on("click", () => {
          if (Date.now() < suppressMapClickUntilRef.current) {
            suppressMapClickUntilRef.current = 0;
            return;
          }
          onSelectRef.current(null);
        });
        setReady(true);
        onReadyRef.current?.();
      })
      .catch((error: Error) => {
        if (cancelled) return;
        onFallbackRef.current(
          error.message.includes("timed out") ? "timeout" : "load-failed",
        );
      });

    return () => {
      cancelled = true;
      markerCacheRef.current.clear();
      if (mapRef.current) {
        mapRef.current.destroy();
        mapRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!ready || !mapRef.current || !amapRef.current) return;
    const AMap = amapRef.current;
    const map = mapRef.current;

    try {
      markerCacheRef.current.clear();
      if (overlaysRef.current.length > 0) {
        map.remove(overlaysRef.current);
      }
      const overlays: any[] = [];

      for (const marker of markers) {
        const style = markerStyle(marker);
        const element = document.createElement("div");
        const label =
          marker.kind === "workplace"
            ? `★ ${marker.name}`
            : marker.score !== undefined && marker.score !== null
              ? `${marker.name} ${marker.score.toFixed(1)}`
              : marker.name;
        element.textContent = label;
        element.style.cssText = [
          "padding:2px 6px",
          "border-radius:9999px",
          "font-size:11px",
          "line-height:16px",
          "color:#fff",
          "white-space:nowrap",
          `background:${style.background}`,
          `border:1px solid ${style.border}`,
          `box-shadow:${BASE_MARKER_SHADOW}`,
          "cursor:pointer",
        ].join(";");

        const baseZIndex =
          marker.kind === "plate"
            ? 120
            : marker.kind === "workplace"
              ? 130
              : COMMUNITY_BASE_Z_INDEX;
        const amapMarker = new AMap.Marker({
          position: [marker.lng, marker.lat],
          content: element,
          title: label,
          offset:
            marker.kind === "workplace"
              ? new AMap.Pixel(-18, -32)
              : new AMap.Pixel(-8, -8),
          zIndex: baseZIndex,
        });
        amapMarker.on("click", () => {
          // 严禁调用 event.originEvent.stopPropagation()：高德 2.0 在 mouseup/pointerup 阶段
          // 派发 Marker click，阻断冒泡会吞掉底图 drag-end 监听导致地图卡在跟随拖拽态；
          // 改用时间窗口抑制紧随其后的 map.on("click") 清空选中即可。
          suppressMapClickUntilRef.current = Date.now() + 350;
          onSelectRef.current(marker);
        });
        overlays.push(amapMarker);
        markerCacheRef.current.set(marker.id, {
          amapMarker,
          marker,
          element,
          baseShadow: BASE_MARKER_SHADOW,
          baseZIndex,
        });
      }

      for (const line of lines) {
        overlays.push(
          new AMap.Polyline({
            path: [
              [line.from.lng, line.from.lat],
              [line.to.lng, line.to.lat],
            ],
            strokeColor: "#0f766e",
            strokeWeight: 2,
            strokeOpacity: 0.55,
            strokeStyle: "dashed",
          }),
        );
      }

      if (overlays.length > 0) {
        map.add(overlays);
        if (!fittedRef.current) {
          map.setFitView(overlays, false, [80, 80, 80, 80]);
          fittedRef.current = true;
        }
      }
      overlaysRef.current = overlays;
      applyMarkerHighlight(markerCacheRef.current, selectedIdRef.current);
    } catch {
      onFallbackRef.current("load-failed");
    }
  }, [markers, lines, ready]);

  React.useEffect(() => {
    if (!ready || !mapRef.current) return;
    applyMarkerHighlight(markerCacheRef.current, selectedId);
  }, [selectedId, ready]);

  React.useEffect(() => {
    if (!ready || !mapRef.current || !centerRequest) return;
    const target = markerCacheRef.current.get(centerRequest.id);
    if (target) {
      mapRef.current.setCenter([target.marker.lng, target.marker.lat]);
    }
  }, [centerRequest, ready]);

  return <div ref={containerRef} className="h-full w-full" />;
}
