import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WeightsPanel } from "@/components/dashboard/weights-panel";

const weights = {
  potential: 20,
  school: 10,
  quality: 15,
  amenities: 35,
  finance: 20,
};

describe("WeightsPanel", () => {
  it("预设切换与保存回调", () => {
    const onPresetChange = vi.fn();
    const onSave = vi.fn();
    render(
      <WeightsPanel
        weights={weights}
        weightsUsed={weights}
        preset={undefined}
        previewLoading={false}
        saving={false}
        onPresetChange={onPresetChange}
        onWeightChange={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "学区兼顾自住" }));
    expect(onPresetChange).toHaveBeenCalledWith("school");

    fireEvent.click(screen.getByRole("button", { name: /保存至画像/ }));
    expect(onSave).toHaveBeenCalled();
    expect(screen.getByText(/原始和 100/)).toBeInTheDocument();
  });

  it("试算中禁用保存", () => {
    render(
      <WeightsPanel
        weights={weights}
        weightsUsed={weights}
        preset={undefined}
        previewLoading
        saving={false}
        onPresetChange={vi.fn()}
        onWeightChange={vi.fn()}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /保存至画像/ })).toBeDisabled();
    expect(screen.getByText("试算中")).toBeInTheDocument();
  });
});
