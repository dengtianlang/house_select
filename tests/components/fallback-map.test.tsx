import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MapBadge } from "@/components/map/map-badge";
import { MapPanel } from "@/components/map/map-panel";
import type { MapMarker } from "@/client/types";

const markers: MapMarker[] = [
  {
    kind: "plate",
    id: "plate:plate-wangjing",
    plateId: "plate-wangjing",
    name: "望京",
    lng: 116.47,
    lat: 39.996,
    score: 88,
    passedHardFilters: true,
  },
  {
    kind: "workplace",
    id: "workplace:wp-wangjing",
    name: "望京工作地",
    lng: 116.47,
    lat: 39.996,
  },
];

const communityMarker: MapMarker = {
  kind: "community",
  id: "community:community-wangjing-garden",
  plateId: "plate-wangjing",
  name: "望京花园",
  lng: 116.48,
  lat: 39.998,
  score: 76,
  passedHardFilters: true,
};

function renderFallbackPanel(
  selectedId: string | null,
  onSelect: (marker: MapMarker | null) => void,
) {
  delete process.env.NEXT_PUBLIC_AMAP_KEY;
  delete process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE;
  return render(
    <MapPanel
      markers={[communityMarker]}
      lines={[]}
      selectedId={selectedId}
      onSelect={onSelect}
    />,
  );
}

describe("MapPanel 无 Key 降级", () => {
  it("显示免 Key 徽章并渲染可点击 marker", () => {
    delete process.env.NEXT_PUBLIC_AMAP_KEY;
    delete process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE;
    const onSelect = vi.fn();
    render(
      <MapPanel
        markers={markers}
        lines={[]}
        selectedId={null}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByText(/免 Key 降级视图/)).toBeInTheDocument();
    const markerButton = screen.getByRole("button", { name: /望京，综合分 88/ });
    fireEvent.click(markerButton);
    expect(onSelect).toHaveBeenCalledWith(markers[0]);
  });

  it("无 marker 时显示空态文案", () => {
    render(
      <MapPanel markers={[]} lines={[]} selectedId={null} onSelect={vi.fn()} />,
    );
    expect(screen.getByText("当前筛选下暂无地图标的")).toBeInTheDocument();
  });

  it("高德模式下 MapBadge 使用高对比深色文字避免白底白字", () => {
    render(<MapBadge capability={{ mode: "amap", reason: "configured" }} />);
    const badge = screen.getByText("高德增强视图");
    expect(badge.className).toContain("text-emerald-700");
    expect(badge.className).not.toContain("bg-success");
  });

  it("点击 community marker 返回对应对象，选中时 data-selected 为 true", () => {
    const onSelect = vi.fn();
    renderFallbackPanel(communityMarker.id, onSelect);

    const markerButton = screen.getByRole("button", { name: /望京花园/ });
    expect(markerButton).toHaveAttribute("data-selected", "true");

    fireEvent.click(markerButton);
    expect(onSelect).toHaveBeenCalledWith(communityMarker);
    expect(onSelect.mock.calls.at(-1)?.[0]).toBe(communityMarker);
  });

  it("点击 SVG 空白区域会清空选中", () => {
    const onSelect = vi.fn();
    renderFallbackPanel(communityMarker.id, onSelect);

    fireEvent.click(screen.getByRole("application"));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("拖拽位移超过阈值后，随后的 click 不会清空选中", () => {
    const onSelect = vi.fn();
    renderFallbackPanel(communityMarker.id, onSelect);

    const canvas = screen.getByRole("application");
    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 120, clientY: 125, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 120, clientY: 125, pointerId: 1 });
    fireEvent.click(canvas);

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("轻微位移小于阈值仍视为点击并清空选中", () => {
    const onSelect = vi.fn();
    renderFallbackPanel(communityMarker.id, onSelect);

    const canvas = screen.getByRole("application");
    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 101, clientY: 101, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 101, clientY: 101, pointerId: 1 });
    fireEvent.click(canvas);

    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
