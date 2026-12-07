import * as React from "react";
import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapLine, MapMarker } from "@/client/types";

const mocks = vi.hoisted(() => {
  const setCenter = vi.fn();
  const setFitView = vi.fn();
  const add = vi.fn();
  const remove = vi.fn();
  const destroy = vi.fn();
  const mapOn = vi.fn();

  interface FakeMarkerInstance {
    options: Record<string, any>;
    setzIndex: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
  }

  const createdMarkers: FakeMarkerInstance[] = [];

  class FakeMap {
    on = mapOn;
    add = add;
    remove = remove;
    setCenter = setCenter;
    setFitView = setFitView;
    destroy = destroy;
  }

  class FakeMarker {
    options: Record<string, any>;
    setzIndex = vi.fn();
    on = vi.fn();

    constructor(options: Record<string, any>) {
      this.options = options;
      createdMarkers.push(this);
    }
  }

  class FakePolyline {
    options: Record<string, any>;
    constructor(options: Record<string, any>) {
      this.options = options;
    }
  }

  class FakePixel {
    x: number;
    y: number;
    constructor(x: number, y: number) {
      this.x = x;
      this.y = y;
    }
  }

  const fakeAmap = {
    Map: FakeMap,
    Marker: FakeMarker,
    Polyline: FakePolyline,
    Pixel: FakePixel,
  };

  return {
    setCenter,
    setFitView,
    add,
    remove,
    destroy,
    mapOn,
    createdMarkers,
    fakeAmap,
    loadAmap: vi.fn(async () => fakeAmap),
    readMapEnvironment: vi.fn(() => ({
      key: "test-amap-key",
      securityCode: "test-sec",
      serviceHost: undefined,
    })),
    resolveMapCapability: vi.fn(() => ({
      mode: "amap" as const,
      reason: "configured" as const,
      hasKey: true,
      hasSecurityCode: true,
      hasServiceHost: false,
    })),
  };
});

vi.mock("@/client/map-capability", () => ({
  readMapEnvironment: mocks.readMapEnvironment,
  resolveMapCapability: mocks.resolveMapCapability,
}));

vi.mock("@/client/amap-loader", () => ({
  loadAmap: mocks.loadAmap,
}));

import { AmapView } from "@/components/map/amap-view";

const emptyLines: MapLine[] = [];
const noopSelect = vi.fn();
const noopFallback = vi.fn();

const sampleMarkers: MapMarker[] = [
  {
    kind: "plate",
    id: "plate:p1",
    plateId: "p1",
    name: "望京",
    lng: 116.47,
    lat: 39.996,
    score: 88,
    passedHardFilters: true,
  },
  {
    kind: "plate",
    id: "plate:p2",
    plateId: "p2",
    name: "酒仙桥",
    lng: 116.49,
    lat: 39.97,
    score: 81,
    passedHardFilters: true,
  },
  {
    kind: "community",
    id: "community:c1",
    plateId: "p1",
    name: "融科橄榄城",
    lng: 116.475,
    lat: 39.998,
    score: 84,
    passedHardFilters: true,
  },
  {
    kind: "community",
    id: "community:c2",
    plateId: "p1",
    name: "保利中央公园",
    lng: 116.482,
    lat: 40.002,
    score: 80,
    passedHardFilters: true,
  },
];

describe("AmapView 选中定位与原地高亮", () => {
  beforeEach(() => {
    mocks.setCenter.mockClear();
    mocks.setFitView.mockClear();
    mocks.add.mockClear();
    mocks.remove.mockClear();
    mocks.destroy.mockClear();
    mocks.mapOn.mockClear();
    mocks.loadAmap.mockClear();
    mocks.createdMarkers.length = 0;
  });

  it("切换 selectedId（含板块、小区、关闭与清空）仅原地高亮，绝不平移地图或重建覆盖物", async () => {
    const onReady = vi.fn();
    const { rerender } = render(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId={null}
        centerRequest={null}
        onSelect={noopSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );

    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(mocks.createdMarkers).toHaveLength(sampleMarkers.length);
    expect(mocks.setCenter).not.toHaveBeenCalled();

    const sequence: Array<string | null> = [
      "plate:p1",
      "community:c1",
      "community:c2",
      "plate:p1",
      null,
      "plate:p2",
    ];

    for (const id of sequence) {
      rerender(
        <AmapView
          markers={sampleMarkers}
          lines={emptyLines}
          selectedId={id}
          centerRequest={null}
          onSelect={noopSelect}
          onFallback={noopFallback}
          onReady={onReady}
        />,
      );
    }

    expect(mocks.setCenter).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.createdMarkers[1].setzIndex).toHaveBeenLastCalledWith(200);
    expect(mocks.createdMarkers[1].options.content.style.boxShadow).toContain(
      "rgba(5, 150, 105, 0.85)",
    );

    // 确认选中小区时使用 260 zIndex
    rerender(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId="community:c1"
        centerRequest={null}
        onSelect={noopSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );
    expect(mocks.setCenter).not.toHaveBeenCalled();
    expect(mocks.createdMarkers[2].setzIndex).toHaveBeenLastCalledWith(260);
    expect(mocks.createdMarkers[1].setzIndex).toHaveBeenLastCalledWith(120);
  });

  it("仅在显式触发 centerRequest（如点击定位按钮）时调用 map.setCenter", async () => {
    const onReady = vi.fn();
    const { rerender } = render(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId={null}
        centerRequest={null}
        onSelect={noopSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );

    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(mocks.setCenter).not.toHaveBeenCalled();

    rerender(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId="plate:p1"
        centerRequest={{ id: "plate:p1", seq: 1 }}
        onSelect={noopSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );
    expect(mocks.setCenter).toHaveBeenCalledTimes(1);
    expect(mocks.setCenter).toHaveBeenLastCalledWith([116.47, 39.996]);

    // 同一板块再次点击定位（seq 递增）仍可重新居中
    rerender(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId="plate:p1"
        centerRequest={{ id: "plate:p1", seq: 2 }}
        onSelect={noopSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );
    expect(mocks.setCenter).toHaveBeenCalledTimes(2);
    expect(mocks.setCenter).toHaveBeenLastCalledWith([116.47, 39.996]);

    // 切换到板块 p2 的定位请求
    rerender(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId="plate:p2"
        centerRequest={{ id: "plate:p2", seq: 3 }}
        onSelect={noopSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );
    expect(mocks.setCenter).toHaveBeenCalledTimes(3);
    expect(mocks.setCenter).toHaveBeenLastCalledWith([116.49, 39.97]);
  });

  it("点击标记不调用 originEvent.stopPropagation（防止拖放卡死），同时窗口抑制随后的底图 click", async () => {
    const onReady = vi.fn();
    const onSelect = vi.fn();
    render(
      <AmapView
        markers={sampleMarkers}
        lines={emptyLines}
        selectedId={null}
        centerRequest={null}
        onSelect={onSelect}
        onFallback={noopFallback}
        onReady={onReady}
      />,
    );

    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));

    const markerClickCalls = mocks.createdMarkers[2].on.mock.calls.filter(
      (call) => call[0] === "click",
    );
    const mapClickCalls = mocks.mapOn.mock.calls.filter(
      (call) => call[0] === "click",
    );
    expect(markerClickCalls).toHaveLength(1);
    expect(mapClickCalls).toHaveLength(1);

    const markerClickHandler = markerClickCalls[0][1] as (event?: unknown) => void;
    const mapClickHandler = mapClickCalls[0][1] as () => void;

    // 1. 先验证无抑制窗口时，点击底图空白处触发 onSelect(null)
    mapClickHandler();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenLastCalledWith(null);

    // 2. 点击标记时绝不调用 originEvent.stopPropagation，且随后的底图 click 被窗口抑制
    const stopPropagation = vi.fn();
    markerClickHandler({ originEvent: { stopPropagation } });
    expect(stopPropagation).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith(sampleMarkers[2]);

    mapClickHandler();
    expect(onSelect).toHaveBeenCalledTimes(2);

    // 3. 抑制窗口消耗完毕后，再次点击底图空白恢复清空选中
    mapClickHandler();
    expect(onSelect).toHaveBeenCalledTimes(3);
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });
});
