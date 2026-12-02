import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GeoTargetStatus } from "@/client/types";
import { ManualGeoDrawer } from "@/components/data/manual-geo-drawer";

const TARGET: GeoTargetStatus = {
  targetType: "plate",
  targetId: "plate-wangjing",
  name: "望京",
  source: "fallback",
  coordinateSource: "plate_center",
  commuteResult: {
    workplaces: [
      { workplaceId: "wp-wangjing", minutes: 30 },
      { workplaceId: "wp-guomao", minutes: 45 },
    ],
  },
  nearestMetro: null,
  poiSummary: null,
  fetchedAt: 1760000000000,
};

function renderDrawer(
  overrides: Partial<React.ComponentProps<typeof ManualGeoDrawer>> = {},
) {
  const onSubmit = vi.fn();
  const onOpenChange = vi.fn();
  const props: React.ComponentProps<typeof ManualGeoDrawer> = {
    target: TARGET,
    open: true,
    onOpenChange,
    onSubmit,
    saving: false,
    ...overrides,
  };
  render(<ManualGeoDrawer {...props} />);
  return { onSubmit, onOpenChange, props };
}

describe("手工校准抽屉", () => {
  it("展示通勤/地铁/POI 字段并回填现有值", () => {
    renderDrawer();

    expect(screen.getByText("手工校准 · 望京")).toBeInTheDocument();
    expect(screen.getByLabelText("通勤 1 分钟")).toHaveValue(30);
    expect(screen.getByLabelText("通勤 2 分钟")).toHaveValue(45);
    expect(screen.getByText(/workplaceId：wp-wangjing/)).toBeInTheDocument();
    expect(screen.getByLabelText("地铁站名")).toBeInTheDocument();
    expect(screen.getByLabelText("距地铁距离（米）")).toBeInTheDocument();
    expect(screen.getByLabelText("商业便利星级")).toBeInTheDocument();
    expect(screen.getByLabelText("周边商业数（1km）")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /保存手工校准/ }),
    ).toBeInTheDocument();
  });

  it("提交通勤与地铁时载荷只包含填写的编辑字段", async () => {
    const { onSubmit } = renderDrawer();

    fireEvent.change(screen.getByLabelText("通勤 1 分钟"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByLabelText("地铁站名"), {
      target: { value: "望京站" },
    });
    fireEvent.change(screen.getByLabelText("距地铁距离（米）"), {
      target: { value: "500" },
    });

    fireEvent.click(screen.getByRole("button", { name: /保存手工校准/ }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      targetType: "plate",
      targetId: "plate-wangjing",
      commuteResult: {
        workplaces: [
          { workplaceId: "wp-wangjing", minutes: 20 },
          { workplaceId: "wp-guomao", minutes: 45 },
        ],
      },
      nearestMetro: { stationName: "望京站", distanceMeters: 500 },
    });
  });

  it("清空全部字段时 Zod 拦截并提示至少一个可编辑字段", () => {
    const { onSubmit } = renderDrawer();

    fireEvent.change(screen.getByLabelText("通勤 1 分钟"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("通勤 2 分钟"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: /保存手工校准/ }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "至少需要提供一个可编辑字段",
    );
  });

  it("目标无通勤缓存时按画像工作地渲染真实 workplaceId 与名称", () => {
    const emptyCommuteTarget: GeoTargetStatus = {
      ...TARGET,
      targetType: "community",
      targetId: "comm-new",
      name: "新导入小区",
      source: null,
      commuteResult: null,
    };

    const { onSubmit } = renderDrawer({
      target: emptyCommuteTarget,
      workplaces: [
        { id: "wp-wangjing", name: "望京", mode: "transit" },
        { id: "wp-guomao", name: "国贸", mode: "driving" },
      ],
    });

    expect(screen.getByText(/望京 · workplaceId：wp-wangjing/)).toBeInTheDocument();
    expect(screen.getByText(/国贸 · workplaceId：wp-guomao/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("通勤 1 分钟"), {
      target: { value: "25" },
    });
    fireEvent.change(screen.getByLabelText("通勤 2 分钟"), {
      target: { value: "40" },
    });
    fireEvent.click(screen.getByRole("button", { name: /保存手工校准/ }));

    expect(onSubmit).toHaveBeenCalledWith({
      targetType: "community",
      targetId: "comm-new",
      commuteResult: {
        workplaces: [
          { workplaceId: "wp-wangjing", minutes: 25 },
          { workplaceId: "wp-guomao", minutes: 40 },
        ],
      },
    });
  });

  it("目标为空时不渲染表单", () => {
    render(<ManualGeoDrawer target={null} open={false} onOpenChange={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.queryByLabelText("通勤 1 分钟")).toBeNull();
  });
});
