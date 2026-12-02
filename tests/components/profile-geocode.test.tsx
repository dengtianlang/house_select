import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/client/api";
import type { Workplace } from "@/lib/scoring/types";
import { GeocodePicker } from "@/components/profile/geocode-picker";
import { WorkplaceEditor } from "@/components/profile/workplace-editor";

const WORKPLACES: Workplace[] = [
  {
    id: "wp-a",
    name: "自定义工作地",
    lng: 116.46,
    lat: 39.91,
    mode: "transit",
    weight: 1,
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("工作地地理编码候选", () => {
  it("搜索后展示候选并回填名称与 GCJ-02 坐标", async () => {
    vi.spyOn(api, "geocode").mockResolvedValue({
      mode: "amap",
      warning: null,
      results: [
        {
          name: "望京 SOHO",
          address: "朝阳区望京街",
          lng: 116.47,
          lat: 39.996,
        },
      ],
    });

    const onSelect = vi.fn();
    render(<GeocodePicker onSelect={onSelect} idPrefix="test" />);

    fireEvent.change(screen.getByLabelText("地址关键词（地理编码定位）"), {
      target: { value: "望京" },
    });
    fireEvent.click(screen.getByRole("button", { name: /搜索/ }));

    await waitFor(() =>
      expect(screen.getByText("望京 SOHO")).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: /望京 SOHO/ }));

    expect(onSelect).toHaveBeenCalledWith({
      name: "望京 SOHO",
      address: "朝阳区望京街",
      lng: 116.47,
      lat: 39.996,
    });
  });

  it("无 Key 降级提示可见且不覆盖现有工作地输入", async () => {
    vi.spyOn(api, "geocode").mockResolvedValue({
      mode: "fallback",
      results: [],
      warning: "未配置高德 Web 服务 Key，已保留商圈快选",
    });

    const onChange = vi.fn();
    render(<WorkplaceEditor workplaces={WORKPLACES} onChange={onChange} />);

    const nameInput = screen.getByLabelText("名称");
    expect(nameInput).toHaveValue("自定义工作地");

    const keywordInput = screen.getAllByLabelText(
      "地址关键词（地理编码定位）",
    )[0];
    fireEvent.change(keywordInput, { target: { value: "望京" } });
    fireEvent.click(screen.getAllByRole("button", { name: /搜索/ })[0]);

    await waitFor(() =>
      expect(
        screen.getByText("未配置高德 Web 服务 Key，已保留商圈快选"),
      ).toBeInTheDocument(),
    );

    // 无结果时现有名称与坐标输入保持不变，也没有触发 onChange 覆盖。
    expect(screen.getByLabelText("名称")).toHaveValue("自定义工作地");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("不足 2 个字符不发起请求并给出提示", () => {
    const geocode = vi.spyOn(api, "geocode");
    render(<GeocodePicker onSelect={vi.fn()} idPrefix="short" />);

    fireEvent.change(screen.getByLabelText("地址关键词（地理编码定位）"), {
      target: { value: "望" },
    });
    fireEvent.click(screen.getByRole("button", { name: /搜索/ }));

    expect(screen.getByRole("alert")).toHaveTextContent("至少 2 个字符");
    expect(geocode).not.toHaveBeenCalled();
  });
});
