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
});
