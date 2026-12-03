import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  window.localStorage.clear();
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/components/dashboard/use-dashboard-data", async () => {
  const { makeProfile } = await import("../fixtures/profile");
  const { makeEvaluation, makePlateEvaluation } = await import(
    "../fixtures/evaluations"
  );

  const passedCommunity = makeEvaluation({
    targetId: "community-wangjing-1",
    targetName: "融科橄榄城",
    plateId: "plate-wangjing",
    plateName: "望京",
    totalScore: 82.4,
    confidence: 0.95,
  });
  const passedPlate = makePlateEvaluation({
    plate: {
      id: "plate-wangjing",
      name: "望京",
      districtId: "district-chaoyang",
      avgPriceSqm: 95000,
    },
    representative: {
      targetId: passedCommunity.targetId,
      targetName: passedCommunity.targetName,
      totalScore: 82.4,
      passedHardFilters: true,
    },
    communities: [passedCommunity],
  });

  const rejectedCommunity = makeEvaluation({
    targetId: "community-liyuan-1",
    targetName: "京贸国际城",
    plateId: "plate-liyuan",
    plateName: "梨园",
    totalScore: 48,
    passedHardFilters: false,
    rejectionReasons: ["超出预算购买力上限"],
  });
  const rejectedPlate = makePlateEvaluation({
    plate: {
      id: "plate-liyuan",
      name: "梨园",
      districtId: "district-tongzhou",
      avgPriceSqm: 45000,
    },
    representative: {
      targetId: rejectedCommunity.targetId,
      targetName: rejectedCommunity.targetName,
      totalScore: 48,
      passedHardFilters: false,
      rejectionReasons: ["超出预算购买力上限"],
    },
    communities: [rejectedCommunity],
  });

  const profile = makeProfile();
  const data = {
    profile,
    weightsUsed: profile.weights,
    plates: [passedPlate, rejectedPlate],
    generatedAt: "2026-12-03T00:00:00.000Z",
    districts: [
      { id: "district-chaoyang", name: "朝阳" },
      { id: "district-tongzhou", name: "通州" },
    ],
    districtsById: {
      "district-chaoyang": "朝阳",
      "district-tongzhou": "通州",
    },
    mapPoints: [
      {
        kind: "plate",
        id: "plate-wangjing",
        plateId: "plate-wangjing",
        name: "望京",
        lng: 116.47,
        lat: 39.996,
        avgPriceSqm: 95000,
        score: 82.4,
        confidence: 0.95,
        passedHardFilters: true,
        isFallbackFromPlateCenter: false,
      },
      {
        kind: "community",
        id: "community-wangjing-1",
        plateId: "plate-wangjing",
        name: "融科橄榄城",
        lng: 116.48,
        lat: 39.99,
        avgPriceSqm: 90000,
        score: 82.4,
        confidence: 0.95,
        passedHardFilters: true,
        isFallbackFromPlateCenter: false,
      },
      {
        kind: "plate",
        id: "plate-liyuan",
        plateId: "plate-liyuan",
        name: "梨园",
        lng: 116.66,
        lat: 39.87,
        avgPriceSqm: 45000,
        score: 48,
        confidence: 0.9,
        passedHardFilters: false,
        isFallbackFromPlateCenter: false,
      },
      {
        kind: "community",
        id: "community-liyuan-1",
        plateId: "plate-liyuan",
        name: "京贸国际城",
        lng: 116.67,
        lat: 39.88,
        avgPriceSqm: 44000,
        score: 48,
        confidence: 0.9,
        passedHardFilters: false,
        isFallbackFromPlateCenter: false,
      },
    ],
  };

  return {
    useDashboardData: () => ({
      data,
      loading: false,
      previewLoading: false,
      saving: false,
      error: null,
      setupHint: null,
      weights: profile.weights,
      weightsUsed: profile.weights,
      preset: undefined,
      setWeight: () => {},
      applyPreset: () => {},
      saveWeights: async () => {},
      refresh: async () => {},
    }),
  };
});

vi.mock("@/components/map/map-panel", async () => {
  const React = await import("react");
  return {
    MapPanel: (props: {
      markers: Array<{ id: string; name: string; kind: string }>;
      selectedId: string | null;
      onSelect: (marker: unknown) => void;
    }) =>
      React.createElement(
        "div",
        {
          "data-testid": "map-panel",
          "data-selected-id": props.selectedId ?? "",
        },
        React.createElement(
          "button",
          { type: "button", onClick: () => props.onSelect(null) },
          "map-blank",
        ),
        props.markers.map((marker) =>
          React.createElement(
            "button",
            {
              key: marker.id,
              type: "button",
              onClick: () => props.onSelect(marker),
            },
            `marker:${marker.id}`,
          ),
        ),
      ),
  };
});

vi.mock("@/components/dashboard/mobile-drawer", () => ({
  MobileDrawer: (props: { children: ReactNode }) => props.children,
}));

vi.mock("@/components/dashboard/filter-panel", async () => {
  const React = await import("react");
  return {
    FilterPanel: (props: {
      onDistrictChange: (value: string) => void;
      onKeywordChange: (value: string) => void;
      onViewModeChange: (value: string) => void;
    }) =>
      React.createElement(
        "div",
        null,
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => props.onDistrictChange("district-tongzhou"),
          },
          "filter-district-tongzhou",
        ),
        React.createElement("input", {
          "aria-label": "filter-keyword",
          onChange: (event: { target: { value: string } }) =>
            props.onKeywordChange(event.target.value),
        }),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => props.onViewModeChange("pass"),
          },
          "filter-pass",
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => props.onViewModeChange("all"),
          },
          "filter-all",
        ),
      ),
  };
});

async function importDashboard() {
  const module = await import("@/components/dashboard/dashboard-page");
  return module.DashboardPage;
}

function openCard(): HTMLElement {
  const summary = screen.getByTestId("community-map-summary");
  const card = summary.parentElement;
  if (!(card instanceof HTMLElement)) {
    throw new Error("未找到悬浮卡容器");
  }
  return card;
}

function selectedRow(): HTMLElement | null {
  return document.querySelector('[data-community-selected="true"]');
}

async function selectPlateAndCommunity(
  plateMarkerId: string,
  communityMarkerId: string,
) {
  fireEvent.click(screen.getByRole("button", { name: `marker:${plateMarkerId}` }));
  const communityButton = await screen.findByRole("button", {
    name: `marker:${communityMarkerId}`,
  });
  fireEvent.click(communityButton);
}

describe("DashboardPage 地图小区双向联动", () => {
  it("地图小区点击打开悬浮卡、左侧行高亮，点空白后两者关闭", async () => {
    const DashboardPage = await importDashboard();
    render(<DashboardPage />);

    await selectPlateAndCommunity(
      "plate:plate-wangjing",
      "community:community-wangjing-1",
    );

    expect(screen.getByRole("button", { name: "关闭小区卡片" })).toBeInTheDocument();
    expect(selectedRow()?.textContent).toContain("融科橄榄城");
    expect(screen.getByTestId("map-panel")).toHaveAttribute(
      "data-selected-id",
      "community:community-wangjing-1",
    );

    fireEvent.click(screen.getByRole("button", { name: "map-blank" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "关闭小区卡片" }),
      ).not.toBeInTheDocument(),
    );
    expect(selectedRow()).toBeNull();
    expect(screen.getByTestId("map-panel")).toHaveAttribute(
      "data-selected-id",
      "",
    );
  });

  it("点击左侧小区行打开对应悬浮卡并高亮地图点位", async () => {
    const DashboardPage = await importDashboard();
    render(<DashboardPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "marker:plate:plate-wangjing" }),
    );
    fireEvent.click(await screen.findByText("融科橄榄城"));

    expect(screen.getByRole("button", { name: "关闭小区卡片" })).toBeInTheDocument();
    expect(selectedRow()?.textContent).toContain("融科橄榄城");
    expect(screen.getByTestId("map-panel")).toHaveAttribute(
      "data-selected-id",
      "community:community-wangjing-1",
    );
  });

  it("悬浮卡加入对比后与底部对比栏同步，卡片与列表按钮状态一致", async () => {
    const DashboardPage = await importDashboard();
    render(<DashboardPage />);

    await selectPlateAndCommunity(
      "plate:plate-wangjing",
      "community:community-wangjing-1",
    );

    fireEvent.click(
      within(openCard()).getByRole("button", { name: "加入对比" }),
    );

    expect(screen.getByText("对比 1/4")).toBeInTheDocument();
    expect(
      within(openCard()).getByRole("button", { name: "移出对比" }),
    ).toBeInTheDocument();
    expect(
      within(selectedRow() as HTMLElement).getByRole("button", {
        name: "移出对比",
      }),
    ).toBeInTheDocument();
  });

  it("关键词筛选隐藏所属板块时自动关闭悬浮卡", async () => {
    const DashboardPage = await importDashboard();
    render(<DashboardPage />);

    await selectPlateAndCommunity(
      "plate:plate-wangjing",
      "community:community-wangjing-1",
    );

    fireEvent.change(screen.getByLabelText("filter-keyword"), {
      target: { value: "不存在的板块" },
    });

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "关闭小区卡片" }),
      ).not.toBeInTheDocument(),
    );
    expect(selectedRow()).toBeNull();
  });

  it("行政区筛选隐藏所属板块时自动关闭悬浮卡", async () => {
    const DashboardPage = await importDashboard();
    render(<DashboardPage />);

    await selectPlateAndCommunity(
      "plate:plate-wangjing",
      "community:community-wangjing-1",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "filter-district-tongzhou" }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "关闭小区卡片" }),
      ).not.toBeInTheDocument(),
    );
    expect(selectedRow()).toBeNull();
  });

  it("切换硬门槛视图隐藏被淘汰板块时自动关闭悬浮卡", async () => {
    const DashboardPage = await importDashboard();
    render(<DashboardPage />);

    fireEvent.click(screen.getByRole("button", { name: "filter-all" }));
    await selectPlateAndCommunity(
      "plate:plate-liyuan",
      "community:community-liyuan-1",
    );
    expect(screen.getByRole("button", { name: "关闭小区卡片" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "filter-pass" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "关闭小区卡片" }),
      ).not.toBeInTheDocument(),
    );
    expect(selectedRow()).toBeNull();
  });
});
