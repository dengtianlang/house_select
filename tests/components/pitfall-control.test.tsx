import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PitfallControl } from "@/components/plate/pitfall-control";

describe("PitfallControl 三态", () => {
  it("未采集 -> 确认无硬伤 -> 选择标签", () => {
    const onChange = vi.fn();
    render(<PitfallControl value={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /确认无硬伤/ }));
    expect(onChange).toHaveBeenLastCalledWith([]);

    fireEvent.click(screen.getByRole("button", { name: /选择标签/ }));
    expect(onChange).toHaveBeenLastCalledWith(["无电梯"]);
  });

  it("已选标签可切换移除", () => {
    const onChange = vi.fn();
    render(<PitfallControl value={["无电梯", "临高架"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "无电梯" }));
    expect(onChange).toHaveBeenLastCalledWith(["临高架"]);
  });

  it("确认无硬伤模式不再显示标签 chips", () => {
    render(<PitfallControl value={[]} onChange={vi.fn()} />);
    expect(
      screen.queryByRole("button", { name: "无电梯" }),
    ).not.toBeInTheDocument();
  });
});
