"use client";

import * as React from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { MapLine, MapMarker } from "@/client/types";
import { cn } from "@/client/utils";
import { Button } from "@/components/ui/button";

const VIEW = {
  minLng: 115.8,
  maxLng: 117.2,
  minLat: 39.45,
  maxLat: 40.2,
  width: 1000,
  height: 760,
};

function project(lng: number, lat: number): { x: number; y: number } {
  const x =
    ((lng - VIEW.minLng) / (VIEW.maxLng - VIEW.minLng)) * VIEW.width;
  const y =
    ((VIEW.maxLat - lat) / (VIEW.maxLat - VIEW.minLat)) * VIEW.height;
  return { x, y };
}

function markerColor(marker: MapMarker): string {
  if (marker.kind === "workplace") return "#b91c1c";
  if (marker.kind === "community") {
    return marker.passedHardFilters === false ? "#9ca3af" : "#047857";
  }
  if (marker.passedHardFilters === false) return "#b45309";
  return "#1d4ed8";
}

/** 指针位移超过该阈值（CSS px）视为平移拖拽，随后的 click 不清空选中。 */
const DRAG_CLICK_THRESHOLD = 4;

export interface FallbackMapProps {
  markers: MapMarker[];
  lines: MapLine[];
  selectedId: string | null;
  onSelect: (marker: MapMarker | null) => void;
  className?: string;
}

export function FallbackMap({
  markers,
  lines,
  selectedId,
  onSelect,
  className,
}: FallbackMapProps) {
  const [scale, setScale] = React.useState(1);
  const [offset, setOffset] = React.useState({ x: 0, y: 0 });
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const dragRef = React.useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const suppressClickRef = React.useRef(false);
  const suppressTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  function clearPendingSuppression() {
    if (suppressTimerRef.current !== null) {
      clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  }

  React.useEffect(() => {
    return () => {
      clearPendingSuppression();
    };
  }, []);

  const gridLines = React.useMemo(() => {
    const vertical: number[] = [];
    const horizontal: number[] = [];
    for (let index = 1; index < 10; index += 1) {
      vertical.push((VIEW.width / 10) * index);
      horizontal.push((VIEW.height / 10) * index);
    }
    return { vertical, horizontal };
  }, []);

  const projectedMarkers = React.useMemo(
    () =>
      markers.map((marker) => ({
        marker,
        ...project(marker.lng, marker.lat),
      })),
    [markers],
  );

  const projectedLines = React.useMemo(
    () =>
      lines.map((line) => ({
        from: project(line.from.lng, line.from.lat),
        to: project(line.to.lng, line.to.lat),
      })),
    [lines],
  );

  function pointerDown(event: React.PointerEvent<SVGSVGElement>) {
    // 在 marker 上按下时不能把指针捕获到 SVG，否则 pointerup/click 会被
    // 重定向到背景画布，marker 的点击选中将永远不会触发。
    const target = event.target as Element | null;
    if (target?.closest?.('[role="button"]')) return;

    // jsdom 等环境可能没有 pointer capture API，需防御性调用。
    try {
      if (typeof event.currentTarget.setPointerCapture === "function") {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    } catch {
      // 忽略不支持指针捕获的环境。
    }
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  }

  function pointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!dragRef.current) return;
    const rect = svgRef.current?.getBoundingClientRect();
    const unit = rect && rect.width > 0 ? VIEW.width / rect.width : 1;
    const dx = (event.clientX - dragRef.current.startX) * unit;
    const dy = (event.clientY - dragRef.current.startY) * unit;
    setOffset({
      x: Math.max(-VIEW.width, Math.min(VIEW.width, dragRef.current.originX + dx)),
      y: Math.max(-VIEW.height, Math.min(VIEW.height, dragRef.current.originY + dy)),
    });
  }

  function pointerUp(event: React.PointerEvent<SVGSVGElement>) {
    try {
      if (
        typeof event.currentTarget.hasPointerCapture === "function" &&
        event.currentTarget.hasPointerCapture(event.pointerId) &&
        typeof event.currentTarget.releasePointerCapture === "function"
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // 忽略不支持指针捕获的环境。
    }

    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;

    const distance = Math.hypot(
      event.clientX - drag.startX,
      event.clientY - drag.startY,
    );
    if (distance > DRAG_CLICK_THRESHOLD) {
      // 拖拽结束后的 click 不应被当作空白区点击而清空选中。
      suppressClickRef.current = true;
      clearPendingSuppression();
      suppressTimerRef.current = setTimeout(() => {
        suppressClickRef.current = false;
        suppressTimerRef.current = null;
      }, 0);
    }
  }

  function handleBackgroundClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      clearPendingSuppression();
      return;
    }
    onSelect(null);
  }

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-muted/20", className)}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        className="h-full w-full touch-none select-none"
        role="application"
        aria-label="北京板块 GCJ-02 坐标画布"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onClick={handleBackgroundClick}
      >
        <rect width={VIEW.width} height={VIEW.height} fill="#f8fafc" />
        <g
          transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}
          style={{ transformOrigin: "0 0" }}
        >
          <g stroke="#e2e8f0" strokeWidth={1}>
            {gridLines.vertical.map((x) => (
              <line key={`v-${x}`} x1={x} y1={0} x2={x} y2={VIEW.height} />
            ))}
            {gridLines.horizontal.map((y) => (
              <line key={`h-${y}`} x1={0} y1={y} x2={VIEW.width} y2={y} />
            ))}
          </g>

          <g stroke="#0f766e" strokeWidth={2} strokeDasharray="6 6" opacity={0.45}>
            {projectedLines.map((line, index) => (
              <line
                key={`line-${index}`}
                x1={line.from.x}
                y1={line.from.y}
                x2={line.to.x}
                y2={line.to.y}
              />
            ))}
          </g>

          {projectedMarkers.map(({ marker, x, y }) => {
            const selected = selectedId === marker.id;
            const color = markerColor(marker);
            const radius =
              marker.kind === "plate" ? 9 : marker.kind === "workplace" ? 8 : 5;
            return (
              <g
                key={marker.id}
                transform={`translate(${x} ${y})`}
                role="button"
                tabIndex={0}
                data-selected={selected ? "true" : "false"}
                aria-label={`${marker.name}${
                  marker.score !== null && marker.score !== undefined
                    ? `，综合分 ${marker.score.toFixed(1)}`
                    : ""
                }`}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(marker);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(marker);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {selected ? (
                  <circle r={radius + 5} fill="none" stroke={color} strokeWidth={3} />
                ) : null}
                <title>
                  {marker.name}
                  {marker.score !== null && marker.score !== undefined
                    ? ` · ${marker.score.toFixed(1)} 分`
                    : ""}
                </title>
                {marker.kind === "workplace" ? (
                  <rect
                    x={-radius}
                    y={-radius}
                    width={radius * 2}
                    height={radius * 2}
                    transform="rotate(45)"
                    fill={color}
                  />
                ) : (
                  <circle r={radius} fill={color} />
                )}
                {marker.kind === "workplace" || selected ? (
                  <text
                    x={radius + 6}
                    y={4}
                    fontSize={12}
                    fill="#0f172a"
                    className="pointer-events-none"
                  >
                    {marker.name}
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>

      {markers.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="rounded-lg border bg-background/90 px-3 py-2 text-xs text-muted-foreground shadow-sm">
            当前筛选下暂无地图标的
          </p>
        </div>
      ) : null}

      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="size-9 bg-background/95"
          onClick={() => setScale((value) => Math.min(4, value + 0.25))}
          aria-label="放大地图"
        >
          <Plus className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="size-9 bg-background/95"
          onClick={() => setScale((value) => Math.max(1, value - 0.25))}
          aria-label="缩小地图"
        >
          <Minus className="size-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="size-9 bg-background/95"
          onClick={() => {
            setScale(1);
            setOffset({ x: 0, y: 0 });
          }}
          aria-label="重置地图视图"
        >
          <RotateCcw className="size-4" />
        </Button>
      </div>
    </div>
  );
}
