import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlateCard } from "@/components/dashboard/plate-card";
import { makeEvaluation, makePlateEvaluation } from "../fixtures/evaluations";

describe("PlateCard", () => {
  const plateEvaluation = makePlateEvaluation({
    isFallbackFromPlateCenter: true,
    representative: {
      targetId: "community-a",
      targetName: "标杆甲",
      totalScore: null,
      confidence: 0.5,
      lowConfidenceWarning: true,
      isFallbackFromPlateCenter: true,
    },
    communities: [
      makeEvaluation({
        targetId: "community-a",
        targetName: "标杆甲",
        totalScore: 60,
      }),
    ],
  });

  function renderCard(overrides: Partial<React.ComponentProps<typeof PlateCard>> = {}) {
    const props: React.ComponentProps<typeof PlateCard> = {
      plateEvaluation,
      districtName: "朝阳",
      expanded: false,
      selected: false,
      compareTargets: [],
      maxCompareReached: false,
      onToggleExpanded: vi.fn(),
      onSelect: vi.fn(),
      onToggleCompare: vi.fn(),
      ...overrides,
    };
    render(<PlateCard {...props} />);
    return props;
  }

  it("null 总分显示待补全，低置信度与降级徽章可见", () => {
    renderCard();
    expect(screen.getByText("待补全")).toBeInTheDocument();
    expect(screen.getByText("覆盖 50%")).toBeInTheDocument();
    expect(screen.getAllByText("板块中心点估算").length).toBeGreaterThan(0);
    expect(screen.getByText("低置信度")).toBeInTheDocument();
  });

  it("展开显示标杆小区，加入对比传递板块目标", () => {
    const props = renderCard();
    fireEvent.click(screen.getAllByRole("button", { name: "加入对比" })[0]);
    expect(props.onToggleCompare).toHaveBeenCalledWith({
      type: "plate",
      id: "plate-test",
    });

    fireEvent.click(
      screen.getByRole("button", { name: /展开标杆小区/ }),
    );
    expect(props.onToggleExpanded).toHaveBeenCalled();
  });

  function getCommunityRow(name: string): HTMLElement {
    const row = screen.getByText(name).closest("[data-community-selected]");
    if (!(row instanceof HTMLElement)) {
      throw new Error(`未找到小区行：${name}`);
    }
    return row;
  }

  it("点击小区行主体调用 onSelectCommunity 并传递 targetId", () => {
    const onSelectCommunity = vi.fn();
    renderCard({ expanded: true, onSelectCommunity });
    fireEvent.click(screen.getByText("标杆甲"));
    expect(onSelectCommunity).toHaveBeenCalledWith("community-a");
  });

  it("点击行内加入对比按钮只触发对比，不触发行选择", () => {
    const onSelectCommunity = vi.fn();
    const onToggleCompare = vi.fn();
    renderCard({ expanded: true, onSelectCommunity, onToggleCompare });
    const row = getCommunityRow("标杆甲");
    fireEvent.click(within(row).getByRole("button", { name: "加入对比" }));
    expect(onToggleCompare).toHaveBeenCalledWith({
      type: "community",
      id: "community-a",
    });
    expect(onSelectCommunity).not.toHaveBeenCalled();
  });

  it("selectedCommunityId 匹配时标记对应行选中", () => {
    renderCard({ expanded: true, selectedCommunityId: "community-a" });
    expect(getCommunityRow("标杆甲")).toHaveAttribute(
      "data-community-selected",
      "true",
    );
  });

  it("未提供新 props 时点击行不做任何事且无选中标记", () => {
    const props = renderCard({ expanded: true });
    fireEvent.click(screen.getByText("标杆甲"));
    expect(props.onToggleCompare).not.toHaveBeenCalled();
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(
      document.querySelector('[data-community-selected="true"]'),
    ).toBeNull();
    expect(getCommunityRow("标杆甲")).toHaveAttribute(
      "data-community-selected",
      "false",
    );
  });

  it("淘汰原因不被静默丢弃", () => {
    const rejected = makePlateEvaluation({
      representative: {
        passedHardFilters: false,
        rejectionReasons: ["超出预算购买力上限"],
      },
      communities: [
        makeEvaluation({
          targetId: "community-b",
          targetName: "标杆乙",
          passedHardFilters: false,
          rejectionReasons: ["通勤超时：国贸 68 分钟 > 上限 55 分钟"],
        }),
      ],
    });
    renderCard({ plateEvaluation: rejected });
    expect(screen.getByText("已淘汰")).toBeInTheDocument();
    expect(screen.getByText(/超出预算购买力上限/)).toBeInTheDocument();
  });

  it("提供 onLocate 时，点击定位按钮调用 onLocate 而非仅触发 onSelect", () => {
    const onSelect = vi.fn();
    const onLocate = vi.fn();
    renderCard({ onSelect, onLocate });
    fireEvent.click(screen.getByRole("button", { name: "定位" }));
    expect(onLocate).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
