import { describe, expect, it } from "vitest";
import type { ColumnDefinition } from "@/lib/io/columns";
import {
  COMMUNITY_COLUMNS,
  ColumnNormalizationError,
  PLATE_COLUMNS,
  normalizeCellValue,
  normalizeTags,
  resolveHeader,
} from "@/lib/io/columns";
import {
  communityImportRowSchema,
  formBooleanSchema,
  importFormMetaSchema,
  missingCreateFields,
  plateImportRowSchema,
  zodIssuesToRowErrors,
} from "@/lib/validation/io";

type Entity = "plates" | "communities";

function column(entity: Entity, key: string): ColumnDefinition {
  const found = resolveHeader(entity, key);
  expect(found).toBeDefined();
  return found as ColumnDefinition;
}

function requiredKeys(columns: readonly ColumnDefinition[]): string[] {
  return columns
    .filter((item) => item.requiredOnCreate)
    .map((item) => item.key)
    .sort();
}

function expectColumnError(run: () => unknown, field: string): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ColumnNormalizationError);
  expect((caught as ColumnNormalizationError).field).toBe(field);
}

const PLATE_BASE = {
  name: "望京",
  district_name: "朝阳",
  center_lng: 116.4,
  center_lat: 39.9,
  avg_price_sqm: 96000,
};

const COMMUNITY_BASE = {
  name: "望京新城",
  plate_name: "望京",
  avg_price_sqm: 80000,
};

describe("列定义完整性", () => {
  it("板块列为 16 列、小区列为 23 列", () => {
    expect(PLATE_COLUMNS).toHaveLength(16);
    expect(COMMUNITY_COLUMNS).toHaveLength(23);
  });

  it("每个列的 key 与 header 一致且不重复", () => {
    for (const columns of [PLATE_COLUMNS, COMMUNITY_COLUMNS]) {
      const keys = columns.map((item) => item.key);
      expect(new Set(keys).size).toBe(columns.length);
      for (const item of columns) {
        expect(item.header).toBe(item.key);
      }
    }
  });

  it("板块 requiredOnCreate 精确为 5 个字段", () => {
    expect(requiredKeys(PLATE_COLUMNS)).toEqual(
      [
        "name",
        "district_name",
        "center_lng",
        "center_lat",
        "avg_price_sqm",
      ].sort(),
    );
  });

  it("小区 requiredOnCreate 精确为 3 个字段", () => {
    expect(requiredKeys(COMMUNITY_COLUMNS)).toEqual(
      ["name", "plate_name", "avg_price_sqm"].sort(),
    );
  });
});

describe("表头解析 resolveHeader", () => {
  it("小区中文表头 均价 解析为 avg_price_sqm", () => {
    expect(resolveHeader("communities", "均价")?.key).toBe("avg_price_sqm");
  });

  it("小区中文别名 所属板块 / 避坑标签 / 经度", () => {
    expect(resolveHeader("communities", "所属板块")?.key).toBe("plate_name");
    expect(resolveHeader("communities", "避坑标签")?.key).toBe("pitfall_tags");
    expect(resolveHeader("communities", "经度")?.key).toBe("lng");
  });

  it("去除表头 BOM", () => {
    expect(resolveHeader("communities", "﻿name")?.key).toBe("name");
  });

  it("规范名大小写不敏感", () => {
    expect(resolveHeader("communities", "AVG_PRICE_SQM")?.key).toBe(
      "avg_price_sqm",
    );
  });

  it("未知表头返回 undefined", () => {
    expect(resolveHeader("communities", "不存在的列")).toBeUndefined();
    expect(resolveHeader("plates", "unknown_header")).toBeUndefined();
  });
});

describe("normalizeCellValue", () => {
  it("空白与纯空白返回 undefined", () => {
    const nameColumn = column("communities", "name");
    expect(normalizeCellValue(nameColumn, null)).toBeUndefined();
    expect(normalizeCellValue(nameColumn, undefined)).toBeUndefined();
    expect(normalizeCellValue(nameColumn, "")).toBeUndefined();
    expect(normalizeCellValue(nameColumn, "   ")).toBeUndefined();
    expect(
      normalizeCellValue(column("communities", "avg_price_sqm"), "  "),
    ).toBeUndefined();
  });

  it("text 列去除首尾空白", () => {
    const nameColumn = column("communities", "name");
    expect(normalizeCellValue(nameColumn, "  望京新城  ")).toBe("望京新城");
  });

  it("integer 列接受千分位逗号", () => {
    const priceColumn = column("communities", "avg_price_sqm");
    expect(normalizeCellValue(priceColumn, "96,000")).toBe(96000);
    expect(normalizeCellValue(priceColumn, 96000)).toBe(96000);
  });

  it("star 列拒绝 0 / 6 / 2.5", () => {
    const starColumn = column("plates", "industry_transit_stars");
    expect(() => normalizeCellValue(starColumn, 0)).toThrow(
      ColumnNormalizationError,
    );
    expect(() => normalizeCellValue(starColumn, 6)).toThrow(
      ColumnNormalizationError,
    );
    expect(() => normalizeCellValue(starColumn, 2.5)).toThrow(
      ColumnNormalizationError,
    );
    expect(normalizeCellValue(starColumn, 5)).toBe(5);
  });

  it("boolean 列接受真/假写法并拒绝 maybe", () => {
    const flagColumn = column("communities", "is_benchmark");
    expect(normalizeCellValue(flagColumn, true)).toBe(true);
    expect(normalizeCellValue(flagColumn, "1")).toBe(true);
    expect(normalizeCellValue(flagColumn, "是")).toBe(true);
    expect(normalizeCellValue(flagColumn, "YES")).toBe(true);
    expect(normalizeCellValue(flagColumn, false)).toBe(false);
    expect(normalizeCellValue(flagColumn, "0")).toBe(false);
    expect(normalizeCellValue(flagColumn, "否")).toBe(false);
    expect(normalizeCellValue(flagColumn, "no")).toBe(false);
    expect(() => normalizeCellValue(flagColumn, "maybe")).toThrow(
      ColumnNormalizationError,
    );
  });

  it("coordSystem 列归一大小写并拒绝 cgcs2000", () => {
    const coordColumn = column("communities", "coord_system");
    expect(normalizeCellValue(coordColumn, "WGS84")).toBe("wgs84");
    expect(normalizeCellValue(coordColumn, " GCJ02 ")).toBe("gcj02");
    expect(() => normalizeCellValue(coordColumn, "cgcs2000")).toThrow(
      ColumnNormalizationError,
    );
  });
});

describe("normalizeTags", () => {
  it("空白与纯空白返回 undefined", () => {
    expect(normalizeTags(null)).toBeUndefined();
    expect(normalizeTags(undefined)).toBeUndefined();
    expect(normalizeTags("")).toBeUndefined();
    expect(normalizeTags("   ")).toBeUndefined();
  });

  it("NONE / 无硬伤 / none / no_pitfall 归一为空数组", () => {
    expect(normalizeTags("NONE")).toEqual([]);
    expect(normalizeTags("无硬伤")).toEqual([]);
    expect(normalizeTags("none")).toEqual([]);
    expect(normalizeTags("no_pitfall")).toEqual([]);
  });

  it("竖线分隔并去重", () => {
    expect(normalizeTags("临高架|塔楼|临高架")).toEqual(["临高架", "塔楼"]);
  });

  it("全角分号与顿号分隔", () => {
    expect(normalizeTags("临高架；塔楼")).toEqual(["临高架", "塔楼"]);
    expect(normalizeTags("临高架、塔楼")).toEqual(["临高架", "塔楼"]);
    expect(normalizeTags("临高架 ; 塔楼")).toEqual(["临高架", "塔楼"]);
  });

  it("与 normalizeCellValue 的 tags 分支一致", () => {
    const tagsColumn = column("communities", "pitfall_tags");
    expect(normalizeCellValue(tagsColumn, "临高架|塔楼|临高架")).toEqual(
      normalizeTags("临高架|塔楼|临高架"),
    );
    expect(normalizeCellValue(tagsColumn, "   ")).toBe(
      normalizeTags("   "),
    );
    expect(normalizeCellValue(tagsColumn, "无硬伤")).toEqual([]);
  });
});

describe("非法值抛 ColumnNormalizationError 且 field 为规范列名", () => {
  it("integer / number 非法值", () => {
    expectColumnError(
      () => normalizeCellValue(column("communities", "avg_price_sqm"), "abc"),
      "avg_price_sqm",
    );
    expectColumnError(
      () => normalizeCellValue(column("communities", "built_year"), "96.5"),
      "built_year",
    );
    expectColumnError(
      () => normalizeCellValue(column("plates", "center_lng"), "东经116"),
      "center_lng",
    );
  });

  it("star / boolean / coordSystem 非法值", () => {
    expectColumnError(
      () => normalizeCellValue(column("plates", "industry_transit_stars"), 6),
      "industry_transit_stars",
    );
    expectColumnError(
      () => normalizeCellValue(column("plates", "industry_transit_stars"), 2.5),
      "industry_transit_stars",
    );
    expectColumnError(
      () => normalizeCellValue(column("communities", "is_benchmark"), "maybe"),
      "is_benchmark",
    );
    expectColumnError(
      () => normalizeCellValue(column("communities", "coord_system"), "cgcs2000"),
      "coord_system",
    );
  });
});

describe("validation/io schemas", () => {
  it("formBooleanSchema: true / 0 / yes", () => {
    expect(formBooleanSchema.parse("true")).toBe(true);
    expect(formBooleanSchema.parse("1")).toBe(true);
    expect(formBooleanSchema.parse("0")).toBe(false);
    expect(formBooleanSchema.parse("false")).toBe(false);
    expect(() => formBooleanSchema.parse("yes")).toThrow();
  });

  it("importFormMetaSchema 缺少 entity 报错", () => {
    expect(() =>
      importFormMetaSchema.parse({ dryRun: "true" }),
    ).toThrow();
    expect(
      importFormMetaSchema.safeParse({ dryRun: "true", entity: "districts" })
        .success,
    ).toBe(false);
  });

  it("plateImportRowSchema 拒绝缺少 name", () => {
    const { name: _name, ...withoutName } = PLATE_BASE;
    expect(plateImportRowSchema.safeParse(withoutName).success).toBe(false);
    expect(plateImportRowSchema.safeParse(PLATE_BASE).success).toBe(true);
  });

  it("产业星级缺少产业依据报错", () => {
    const result = plateImportRowSchema.safeParse({
      ...PLATE_BASE,
      industry_transit_stars: 4,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) => issue.path[0] === "industry_transit_rationale",
        ),
      ).toBe(true);
    }
  });

  it("流动性星级缺少流动性依据报错", () => {
    const result = plateImportRowSchema.safeParse({
      ...PLATE_BASE,
      liquidity_supply_stars: 4,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) => issue.path[0] === "liquidity_supply_rationale",
        ),
      ).toBe(true);
    }
  });

  it("社区品质星级缺少社区品质依据报错", () => {
    const result = communityImportRowSchema.safeParse({
      ...COMMUNITY_BASE,
      community_stars: 4,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) => issue.path[0] === "community_rationale",
        ),
      ).toBe(true);
    }
  });

  it("school_combo_rating 无依据允许", () => {
    expect(
      plateImportRowSchema.safeParse({
        ...PLATE_BASE,
        school_combo_rating: 4,
      }).success,
    ).toBe(true);
    expect(
      communityImportRowSchema.safeParse({
        ...COMMUNITY_BASE,
        school_combo_rating: 4,
      }).success,
    ).toBe(true);
  });

  it("坐标必须成对：板块仅 center_lng 报错", () => {
    const { center_lat: _lat, ...onlyLng } = PLATE_BASE;
    const result = plateImportRowSchema.safeParse(onlyLng);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path[0] === "center_lat"),
      ).toBe(true);
    }
  });

  it("坐标必须成对：小区仅 lng 报错", () => {
    const result = communityImportRowSchema.safeParse({
      ...COMMUNITY_BASE,
      lng: 116.4,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path[0] === "lat"),
      ).toBe(true);
    }
    expect(communityImportRowSchema.safeParse(COMMUNITY_BASE).success).toBe(
      true,
    );
  });

  it("missingCreateFields 返回板块缺失的 4 项", () => {
    expect(missingCreateFields("plates", { name: "望京" })).toEqual([
      "district_name",
      "center_lng",
      "center_lat",
      "avg_price_sqm",
    ]);
    expect(missingCreateFields("communities", { name: "望京新城" })).toEqual([
      "plate_name",
      "avg_price_sqm",
    ]);
  });

  it("zodIssuesToRowErrors 映射 row / field / message", () => {
    const parsed = importFormMetaSchema.safeParse({ dryRun: "true" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const mapped = zodIssuesToRowErrors(parsed.error, 7);
      expect(mapped).toEqual([
        {
          row: 7,
          field: "entity",
          message: "字段取值不在允许范围内",
        },
      ]);
    }

    const booleanError = formBooleanSchema.safeParse("yes");
    expect(booleanError.success).toBe(false);
    if (!booleanError.success) {
      const mapped = zodIssuesToRowErrors(booleanError.error, 2);
      expect(mapped).toHaveLength(1);
      expect(mapped[0]).toMatchObject({ row: 2, field: "file" });
      expect(mapped[0]!.message).toBe("字段取值不在允许范围内");
    }
  });
});
