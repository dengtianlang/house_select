import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/client/api";
import type { GeoStatusResponse, GeoTargetStatus } from "@/client/types";
import { DataCenterPage } from "@/components/data/data-center-page";

const TARGET_PLATE: GeoTargetStatus = {
  targetType: "plate",
  targetId: "plate-wangjing",
  name: "望京",
  source: "fallback",
  coordinateSource: "plate_center",
  commuteResult: {
    workplaces: [{ workplaceId: "wp-wangjing", minutes: 30 }],
  },
  nearestMetro: null,
  poiSummary: null,
  fetchedAt: 1760000000000,
};

const TARGET_COMMUNITY: GeoTargetStatus = {
  targetType: "community",
  targetId: "comm-no-coord",
  name: "无坐标测试小区",
  source: "fallback",
  coordinateSource: "plate_center",
  commuteResult: {
    workplaces: [{ workplaceId: "wp-wangjing", minutes: 32 }],
  },
  nearestMetro: null,
  poiSummary: null,
  fetchedAt: 1760000000000,
};

const STATUS: GeoStatusResponse = {
  mode: "fallback",
  hasWebServiceKey: false,
  workplaceHash: "hash-abcdef1234567890",
  counts: { total: 69, amap: 0, fallback: 69, manual: 0, missing: 0 },
  inProgress: false,
  lastFetchedAt: 1760000000000,
  workplaces: [{ id: "wp-wangjing", name: "望京", mode: "transit" }],
  targets: [TARGET_PLATE, TARGET_COMMUNITY],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("数据中心页面", () => {
  it("展示无 Key 能力卡、补全入口、导入预览入口、导出区与粘贴解析工作台", async () => {
    vi.spyOn(api, "getGeoStatus").mockResolvedValue(STATUS);

    render(<DataCenterPage />);

    await waitFor(() =>
      expect(screen.getAllByText("无 Key 降级模式").length).toBeGreaterThan(0),
    );

    expect(screen.getByText("69/69")).toBeInTheDocument();
    expect(screen.getByText("hash-abcdef1…")).toBeInTheDocument();

    // 地理补全：无 Key 时保留本地估算入口，增强按钮禁用。
    const estimateButton = screen.getByRole("button", {
      name: /生成本地估算/,
    });
    expect(estimateButton).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /开始补全/ }),
    ).toBeDisabled();

    // 逐目标来源；板块自身不显示坐标回退，仅无坐标小区显示。
    expect(screen.getByText("望京")).toBeInTheDocument();
    expect(screen.getByText("无坐标测试小区")).toBeInTheDocument();
    expect(screen.getAllByText("本地估算").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/板块中心点（坐标回退）/)).toHaveLength(1);

    // 切换为“指定板块”并选择板块触发本地估算。
    const enrichSpy = vi.spyOn(api, "enrichGeo").mockResolvedValue({
      requested: 4,
      enriched: 0,
      skippedCache: 0,
      skippedManual: 0,
      fallbackGenerated: 4,
      failed: 0,
      items: [],
    });
    fireEvent.change(screen.getByLabelText("补全范围"), {
      target: { value: "plate" },
    });
    expect(screen.getByLabelText("选择板块")).toHaveValue("plate-wangjing");
    fireEvent.click(estimateButton);
    await waitFor(() =>
      expect(enrichSpy).toHaveBeenCalledWith({
        scope: "plate",
        plateId: "plate-wangjing",
        forceRefresh: false,
        overwriteManual: false,
        mode: "fallback_only",
      }),
    );

    // 导入区（Radix Tabs 由 mouseDown 激活）。
    fireEvent.mouseDown(screen.getByRole("tab", { name: /导入/ }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /下载导入模板/ }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByLabelText(/上传 CSV\/XLSX 文件/)).toBeInTheDocument();
    expect(screen.getByText(/5MB/)).toBeInTheDocument();

    // 导出区。
    fireEvent.mouseDown(screen.getByRole("tab", { name: /导出/ }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /导出 JSON/ }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: /导出 SQLite 备份/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /导出板块 CSV/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /导出小区 CSV/ }),
    ).toBeInTheDocument();

    // 004 粘贴解析工作台（无 Key 时离线正则模式，AI 开关禁用）。
    vi.spyOn(api, "getParserStatus").mockResolvedValue({
      llmConfigured: false,
      defaultMode: "regex",
      model: null,
      baseUrlHost: null,
    });
    vi.spyOn(api, "getPlates").mockResolvedValue({
      plates: [],
      districts: [],
      districtNames: {},
    });
    fireEvent.mouseDown(screen.getByRole("tab", { name: /粘贴解析/ }));
    await waitFor(() =>
      expect(screen.getByLabelText("粘贴房产文本")).toBeInTheDocument(),
    );
    expect(screen.getAllByText("离线正则模式").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("checkbox", { name: "使用 AI 深度提取" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /填入北京示例：贝壳小区详情/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText("004 粘贴文本解析（预告）")).not.toBeInTheDocument();
  });
});
