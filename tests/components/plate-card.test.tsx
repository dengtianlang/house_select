import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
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
});
