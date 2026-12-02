import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiClientError } from "@/client/api";
import type {
  ParseCommitResponse,
  ParsePreviewResponse,
} from "@/client/types";
import { PasteParserWorkspace } from "@/components/parser/paste-parser-workspace";

const STATUS = {
  llmConfigured: false,
  defaultMode: "regex" as const,
  model: null,
  baseUrlHost: null,
};

const PLATES = {
  plates: [
    {
      id: "plate-wangjing",
      name: "望京",
      districtId: "district-chaoyang",
      avgPriceSqm: 95000,
      center: { lng: 116.47, lat: 39.996 },
      benchmarkCount: 3,
    },
  ],
  districts: [{ id: "district-chaoyang", name: "朝阳" }],
  districtNames: { "district-chaoyang": "朝阳" },
};

const PREVIEW: ParsePreviewResponse = {
  engineUsed: "regex",
  degradedFromLlm: false,
  degradeReason: null,
  resolvedPlate: {
    id: "plate-wangjing",
    name: "望京",
    districtId: "district-chaoyang",
  },
  matchedCommunity: {
    id: "community-wangjing-02",
    name: "融科橄榄城",
    dataSource: "manual",
  },
  targetMode: "update",
  parsed: {
    name: "融科橄榄城",
    avgPriceSqm: 96000,
    builtYear: 2010,
    pitfallTags: ["临高架"],
  },
  listingHints: {
    totalPriceWan: 623,
    areaSqm: 89,
    layout: "2室1厅",
    tradeTags: ["满五唯一"],
    derivedAvgPriceFormula: "623万 ÷ 89㎡ ≈ 70,000元/㎡",
  },
  evidence: {},
  diffFields: [
    {
      field: "avgPriceSqm",
      label: "小区均价",
      group: "basic",
      status: "overwrite",
      oldValue: 95000,
      newValue: 96000,
      defaultChecked: false,
      protectedByManual: true,
      reason: "人工核定保护（默认不覆盖）",
    },
    {
      field: "builtYear",
      label: "建成年份",
      group: "basic",
      status: "add",
      oldValue: null,
      newValue: 2010,
      defaultChecked: true,
      protectedByManual: false,
    },
    {
      field: "pitfallTags",
      label: "避坑标签",
      group: "pitfall",
      status: "overwrite",
      oldValue: [],
      newValue: ["临高架"],
      defaultChecked: false,
      protectedByManual: true,
      reason: "已确认无硬伤，默认不破坏人工结论",
    },
  ],
  warnings: ["已按全库唯一同名小区预选所属板块，请确认"],
};

const COMMIT_RESULT: ParseCommitResponse = {
  communityId: "community-wangjing-02",
  targetMode: "update",
  appliedFields: ["builtYear"],
  skippedFields: [],
  metroCacheUpdated: false,
};

beforeEach(() => {
  vi.spyOn(api, "getParserStatus").mockResolvedValue(STATUS);
  vi.spyOn(api, "getPlates").mockResolvedValue(PLATES);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("US4 粘贴解析工作台", () => {
  it("无 Key 时显示离线正则模式，AI 开关禁用，示例按钮可填充文本", async () => {
    render(<PasteParserWorkspace />);

    await waitFor(() =>
      expect(screen.getAllByText("离线正则模式").length).toBeGreaterThan(0),
    );
    expect(
      screen.getByRole("checkbox", { name: "使用 AI 深度提取" }),
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole("button", { name: /填入北京示例：贝壳小区详情/ }),
    );
    expect(
      (screen.getByLabelText("粘贴房产文本") as HTMLTextAreaElement).value,
    ).toContain("望京西园三区");
    expect(screen.getByText(/10000/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /解析预览/ }),
    ).toBeEnabled();
  });

  it("解析后按默认策略勾选：add 勾选、manual overwrite 取消并展示保护理由", async () => {
    vi.spyOn(api, "previewParse").mockResolvedValue(PREVIEW);
    render(<PasteParserWorkspace />);

    fireEvent.click(
      screen.getByRole("button", { name: /填入北京示例：微信中介房源/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));

    await waitFor(() =>
      expect(screen.getByText("解析结果确认")).toBeInTheDocument(),
    );
    expect(screen.getByText("房源参考摘要")).toBeInTheDocument();
    expect(screen.getByText(/623万 ÷ 89㎡/)).toBeInTheDocument();

    expect(
      screen.getByRole("checkbox", { name: "写入建成年份" }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "写入小区均价" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "写入避坑标签" }),
    ).not.toBeChecked();
    expect(screen.getAllByText("人工核定保护").length).toBeGreaterThan(0);
    expect(screen.getByText(/已确认无硬伤/)).toBeInTheDocument();
  });

  it("修改小区名称后自动重跑预览并携带 nameOverride", async () => {
    const previewSpy = vi
      .spyOn(api, "previewParse")
      .mockResolvedValue(PREVIEW);
    render(<PasteParserWorkspace />);

    fireEvent.click(
      screen.getByRole("button", { name: /填入北京示例：微信中介房源/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));
    await waitFor(() => expect(previewSpy).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("小区名称（可修正）"), {
      target: { value: "融科橄榄城二期" },
    });

    await waitFor(
      () => expect(previewSpy).toHaveBeenCalledTimes(2),
      { timeout: 2000 },
    );
    expect(previewSpy.mock.calls[1]![0]).toMatchObject({
      nameOverride: "融科橄榄城二期",
      plateIdHint: "plate-wangjing",
    });
  });

  it("确认写入仅提交勾选字段，并展示成功反馈", async () => {
    vi.spyOn(api, "previewParse").mockResolvedValue(PREVIEW);
    const commitSpy = vi
      .spyOn(api, "commitParse")
      .mockResolvedValue(COMMIT_RESULT);
    const onCommitted = vi.fn();
    render(<PasteParserWorkspace onCommitted={onCommitted} />);

    fireEvent.click(
      screen.getByRole("button", { name: /填入北京示例：微信中介房源/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));
    await waitFor(() =>
      expect(screen.getByText("解析结果确认")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "确认写入" }));
    await waitFor(() => expect(commitSpy).toHaveBeenCalledTimes(1));

    expect(commitSpy.mock.calls[0]![0]).toMatchObject({
      targetMode: "update",
      targetCommunityId: "community-wangjing-02",
      plateId: "plate-wangjing",
      name: "融科橄榄城",
      selectedFields: ["builtYear"],
    });
    expect(screen.getByText("写入完成")).toBeInTheDocument();
    await waitFor(() => expect(onCommitted).toHaveBeenCalledTimes(1));
  });

  it("写入失败展示中文错误且不崩溃", async () => {
    vi.spyOn(api, "previewParse").mockResolvedValue(PREVIEW);
    vi.spyOn(api, "commitParse").mockRejectedValue(
      new ApiClientError(409, "DUPLICATE_COMMUNITY", "同一板块下已存在小区"),
    );
    render(<PasteParserWorkspace />);

    fireEvent.click(
      screen.getByRole("button", { name: /填入北京示例：微信中介房源/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));
    await waitFor(() =>
      expect(screen.getByText("解析结果确认")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "确认写入" }));
    await waitFor(() =>
      expect(screen.getByText("写入未完成")).toBeInTheDocument(),
    );
    expect(screen.getByText("同一板块下已存在小区")).toBeInTheDocument();
  });

  it("重跑预览命中已有 manual 小区时重置勾选，防止沿用新建态勾选", async () => {
    const createPreview: ParsePreviewResponse = {
      engineUsed: "regex",
      degradedFromLlm: false,
      degradeReason: null,
      resolvedPlate: PREVIEW.resolvedPlate,
      matchedCommunity: null,
      targetMode: "create",
      parsed: { name: "融科橄榄城一期", avgPriceSqm: 96000 },
      listingHints: {},
      evidence: { avgPriceSqm: "9.6万/㎡" },
      diffFields: [
        {
          field: "avgPriceSqm",
          label: "小区均价",
          group: "basic",
          status: "add",
          oldValue: null,
          newValue: 96000,
          defaultChecked: true,
          protectedByManual: false,
        },
      ],
      warnings: [],
    };
    const previewSpy = vi
      .spyOn(api, "previewParse")
      .mockResolvedValueOnce(createPreview)
      .mockResolvedValueOnce(PREVIEW);

    render(<PasteParserWorkspace />);
    fireEvent.change(screen.getByLabelText("粘贴房产文本"), {
      target: { value: "融科橄榄城一期 望京 9.6万/㎡" },
    });
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));

    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "写入小区均价" })).toBeChecked(),
    );

    fireEvent.change(screen.getByLabelText("小区名称（可修正）"), {
      target: { value: "融科橄榄城" },
    });

    await waitFor(() => expect(previewSpy).toHaveBeenCalledTimes(2), {
      timeout: 2000,
    });
    await waitFor(() =>
      expect(screen.getByText("更新已有小区")).toBeInTheDocument(),
    );
    expect(
      screen.getByRole("checkbox", { name: "写入小区均价" }),
    ).not.toBeChecked();
    expect(screen.getByText("人工核定记录")).toBeInTheDocument();
  });

  it("新建缺失均价时可在 Diff 面板补填并提交；展示原文依据与 0 勾选禁用", async () => {
    const missingPricePreview: ParsePreviewResponse = {
      engineUsed: "regex",
      degradedFromLlm: false,
      degradeReason: null,
      resolvedPlate: PREVIEW.resolvedPlate,
      matchedCommunity: null,
      targetMode: "create",
      parsed: { name: "新测小区", builtYear: 2018 },
      listingHints: {},
      evidence: { builtYear: "2018年建成" },
      diffFields: [
        {
          field: "builtYear",
          label: "建成年份",
          group: "basic",
          status: "add",
          oldValue: null,
          newValue: 2018,
          defaultChecked: true,
          protectedByManual: false,
        },
      ],
      warnings: [],
    };
    vi.spyOn(api, "previewParse").mockResolvedValue(missingPricePreview);
    const commitSpy = vi
      .spyOn(api, "commitParse")
      .mockResolvedValue({ ...COMMIT_RESULT, targetMode: "create" });

    render(<PasteParserWorkspace />);
    fireEvent.change(screen.getByLabelText("粘贴房产文本"), {
      target: { value: "新测小区 望京 2018年建成" },
    });
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));

    await waitFor(() =>
      expect(screen.getByLabelText("小区均价（元/㎡，新建必填）")).toBeInTheDocument(),
    );
    expect(screen.getByText("原文依据：2018年建成")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "确认写入" }));
    expect(commitSpy).not.toHaveBeenCalled();
    expect(screen.getByText(/请先补充必填项：小区均价/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("小区均价（元/㎡，新建必填）"), {
      target: { value: "88000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "确认写入" }));

    await waitFor(() => expect(commitSpy).toHaveBeenCalledTimes(1));
    expect(commitSpy.mock.calls[0]![0]).toMatchObject({
      targetMode: "create",
      name: "新测小区",
      fields: { avgPriceSqm: 88000, builtYear: 2018 },
      selectedFields: ["builtYear", "avgPriceSqm"],
    });
  });

  it("更新模式 0 勾选时禁用确认写入按钮", async () => {
    const overwriteOnly: ParsePreviewResponse = {
      ...PREVIEW,
      diffFields: [PREVIEW.diffFields[0]!],
    };
    vi.spyOn(api, "previewParse").mockResolvedValue(overwriteOnly);

    render(<PasteParserWorkspace />);
    fireEvent.click(
      screen.getByRole("button", { name: /填入北京示例：微信中介房源/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: /解析预览/ }));

    await waitFor(() =>
      expect(screen.getByText("请至少勾选 1 个要写入的字段后再确认写入。")).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "确认写入" })).toBeDisabled();
  });
});
