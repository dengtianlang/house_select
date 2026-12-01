import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BudgetSection } from "@/components/profile/budget-section";
import { WeightsEditor } from "@/components/profile/weights-editor";
import { validateProfile } from "@/client/profile-validation";
import { makeProfile } from "../fixtures/profile";

describe("画像表单与校验", () => {
  it("预算上下限/坐标/权重为 0 被本地校验拦截", () => {
    expect(
      validateProfile(makeProfile({ budgetMinWan: 900, budgetMaxWan: 800 })),
    ).toContain("下限");
    expect(
      validateProfile(
        makeProfile({
          workplaces: [
            {
              id: "wp",
              name: "越界",
              lng: 120,
              lat: 39.9,
              mode: "transit",
              weight: 1,
            },
          ],
        }),
      ),
    ).toContain("经度");
    expect(
      validateProfile(
        makeProfile({
          weights: {
            potential: 0,
            school: 0,
            quality: 0,
            amenities: 0,
            finance: 0,
          },
        }),
      ),
    ).toContain("权重");
    expect(validateProfile(makeProfile())).toBeNull();
  });

  it("预算输入变更回传字段", () => {
    const onChange = vi.fn();
    render(<BudgetSection profile={makeProfile()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("总价上限"), {
      target: { value: "900" },
    });
    expect(onChange).toHaveBeenCalledWith({ budgetMaxWan: 900 });
  });

  it("权重预设点击回传标准化权重", () => {
    const onChange = vi.fn();
    render(<WeightsEditor weights={makeProfile().weights} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "学区兼顾自住" }));
    expect(onChange).toHaveBeenCalledWith({
      potential: 15,
      school: 35,
      quality: 20,
      amenities: 20,
      finance: 10,
    });
  });
});
