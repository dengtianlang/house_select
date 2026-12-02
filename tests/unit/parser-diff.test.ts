import { describe, expect, it } from "vitest";
import { buildDiffFields } from "@/lib/parser";
import type {
  DiffFieldItem,
  ExistingCommunitySnapshot,
  ParsedCommunityFields,
} from "@/lib/parser/types";

function snapshot(
  overrides: Partial<ExistingCommunitySnapshot> = {},
): ExistingCommunitySnapshot {
  return {
    id: "community-existing",
    plateId: "plate-wangjing",
    name: "融科橄榄城",
    dataSource: "manual",
    avgPriceSqm: 95000,
    builtYear: null,
    buildingType: null,
    propertyType: null,
    qualityScores: null,
    schoolCard: null,
    pitfallTags: null,
    ...overrides,
  };
}

function byField(items: DiffFieldItem[], field: string): DiffFieldItem {
  const item = items.find((candidate) => candidate.field === field);
  if (item === undefined) throw new Error(`missing diff field: ${field}`);
  return item;
}

describe("US2 字段级 Diff 与默认勾选安全策略", () => {
  it("新建小区：所有已抽取字段为 add 且默认勾选", () => {
    const parsed: ParsedCommunityFields = {
      name: "新小区",
      avgPriceSqm: 80000,
      builtYear: 2012,
      buildingType: "板楼",
      qualityScores: { propertyFee: 3 },
      pitfallTags: ["临主干道"],
    };
    const items = buildDiffFields(parsed, null);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.status).toBe("add");
      expect(item.defaultChecked).toBe(true);
      expect(item.protectedByManual).toBe(false);
    }
    expect(byField(items, "avgPriceSqm").group).toBe("basic");
    expect(byField(items, "qualityScores.propertyFee").group).toBe("quality");
    expect(byField(items, "pitfallTags").group).toBe("pitfall");
  });

  it("既有空值 add 勾选；不同非空值 overwrite 默认取消；manual 记录带人工保护", () => {
    const parsed: ParsedCommunityFields = {
      avgPriceSqm: 88000,
      builtYear: 2010,
    };
    const items = buildDiffFields(parsed, snapshot({ builtYear: null }));
    const price = byField(items, "avgPriceSqm");
    expect(price.status).toBe("overwrite");
    expect(price.defaultChecked).toBe(false);
    expect(price.protectedByManual).toBe(true);
    expect(price.reason).toContain("人工核定保护");

    const year = byField(items, "builtYear");
    expect(year.status).toBe("add");
    expect(year.defaultChecked).toBe(true);
    expect(year.protectedByManual).toBe(false);
  });

  it("等值字段标记 unchanged 且不默认勾选；非 manual 覆盖不带人工保护", () => {
    const parsed: ParsedCommunityFields = { avgPriceSqm: 95000, builtYear: 2008 };
    const same = buildDiffFields(
      parsed,
      snapshot({ builtYear: 2008, dataSource: "seed" }),
    );
    expect(byField(same, "avgPriceSqm").status).toBe("unchanged");
    expect(byField(same, "avgPriceSqm").defaultChecked).toBe(false);
    expect(byField(same, "builtYear").status).toBe("unchanged");

    const overwrite = buildDiffFields(
      { builtYear: 2010 },
      snapshot({ builtYear: 2008, dataSource: "import" }),
    );
    expect(byField(overwrite, "builtYear").status).toBe("overwrite");
    expect(byField(overwrite, "builtYear").defaultChecked).toBe(false);
    expect(byField(overwrite, "builtYear").protectedByManual).toBe(false);
  });

  it("避坑标签：既有非空时提议并集并默认勾选，保留旧标签", () => {
    const items = buildDiffFields(
      { pitfallTags: ["临主干道", "无电梯"] },
      snapshot({ pitfallTags: ["无电梯"] }),
    );
    const tags = byField(items, "pitfallTags");
    expect(tags.status).toBe("add");
    expect(tags.defaultChecked).toBe(true);
    expect(tags.newValue).toEqual(["无电梯", "临主干道"]);
  });

  it("避坑标签显式空数组：视为已确认无硬伤，overwrite 且默认取消勾选", () => {
    const items = buildDiffFields(
      { pitfallTags: ["临高架"] },
      snapshot({ pitfallTags: [] }),
    );
    const tags = byField(items, "pitfallTags");
    expect(tags.status).toBe("overwrite");
    expect(tags.oldValue).toEqual([]);
    expect(tags.newValue).toEqual(["临高架"]);
    expect(tags.defaultChecked).toBe(false);
    expect(tags.protectedByManual).toBe(true);
    expect(tags.reason).toContain("已确认无硬伤");
  });

  it("学区风险标签：非空旧值取并集，新增标签默认勾选", () => {
    const items = buildDiffFields(
      { schoolCard: { riskTags: ["稳健多校派位", "六年一学位已占用"] } },
      snapshot({ schoolCard: { riskTags: ["稳健多校派位"] } }),
    );
    const risk = byField(items, "schoolCard.riskTags");
    expect(risk.group).toBe("school");
    expect(risk.status).toBe("add");
    expect(risk.defaultChecked).toBe(true);
    expect(risk.newValue).toEqual(["稳健多校派位", "六年一学位已占用"]);
  });

  it("学区/品质复合字段按叶子比较，不冲掉未涉及的星级与依据", () => {
    const items = buildDiffFields(
      { qualityScores: { plotRatio: 2.4 }, schoolCard: { zoneName: "望京片区" } },
      snapshot({
        qualityScores: { communityStars: 4, communityRationale: "既有依据" },
        schoolCard: { comboRating: 4, zoneName: "其他片区" },
      }),
    );
    const ratio = byField(items, "qualityScores.plotRatio");
    expect(ratio.status).toBe("add");
    const zone = byField(items, "schoolCard.zoneName");
    expect(zone.status).toBe("overwrite");
    expect(zone.defaultChecked).toBe(false);
    expect(zone.newValue).toBe("望京片区");
    // Diff 仅包含叶子字段，不含主观星级。
    expect(items.some((item) => item.field.includes("communityStars"))).toBe(false);
    expect(items.some((item) => item.field.includes("comboRating"))).toBe(false);
  });

  it("地铁缓存：既有实测/人工数据时默认不覆盖并降低勾选；无缓存时 add 勾选", () => {
    const parsed: ParsedCommunityFields = {
      nearestMetro: { stationName: "望京南站", distanceMeters: 650, lines: 1 },
    };
    const protectedItem = byField(
      buildDiffFields(parsed, snapshot(), {
        nearestMetro: { stationName: "望京站", distanceMeters: 520, lines: 2 },
        source: "amap",
      }),
      "nearestMetro",
    );
    expect(protectedItem.status).toBe("overwrite");
    expect(protectedItem.defaultChecked).toBe(false);
    expect(protectedItem.reason).toContain("实测/人工");

    const manualItem = byField(
      buildDiffFields(parsed, snapshot(), {
        nearestMetro: { stationName: "望京站", distanceMeters: 520, lines: 2 },
        source: "manual",
      }),
      "nearestMetro",
    );
    expect(manualItem.protectedByManual).toBe(true);

    const addItem = byField(
      buildDiffFields(parsed, null, null),
      "nearestMetro",
    );
    expect(addItem.status).toBe("add");
    expect(addItem.defaultChecked).toBe(true);
  });
});
