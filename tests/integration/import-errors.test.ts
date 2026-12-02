import { describe, expect, it } from "vitest";

import { communities, plates } from "@/lib/db/schema";
import type { ImportPreviewResult, ParsedTable } from "@/lib/io/contracts";
import { AppError } from "@/server/errors";
import { parseCsvTable } from "@/server/io/csv";
import { insertPlateRow } from "@/server/repositories/import-repository";
import {
  commitImport,
  previewImport,
} from "@/server/services/data-import-service";

import { createTestDb } from "../helpers/db";

/** 小区导入测试列（覆盖所有需要断言的字段）。 */
const COMMUNITY_HEADERS = [
  "name",
  "plate_name",
  "district_name",
  "lng",
  "lat",
  "coord_system",
  "avg_price_sqm",
  "community_stars",
  "community_rationale",
] as const;

/** 板块导入测试列（覆盖所有需要断言的字段）。 */
const PLATE_HEADERS = [
  "name",
  "district_name",
  "center_lng",
  "center_lat",
  "coord_system",
  "avg_price_sqm",
  "industry_transit_stars",
  "industry_transit_rationale",
] as const;

type RowValues = Record<string, string>;

/** headers + 二维行 → CSV 文本（行间 \n 连接）。 */
function csv(headers: readonly string[], rows: readonly string[][]): string {
  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

/** 按表头顺序把对象展开为一行单元格，缺失列填空。 */
function toRow(headers: readonly string[], values: RowValues): string[] {
  return headers.map((header) => values[header] ?? "");
}

function communityTable(rows: readonly RowValues[]): ParsedTable {
  return parseCsvTable(
    csv(
      COMMUNITY_HEADERS,
      rows.map((values) => toRow(COMMUNITY_HEADERS, values)),
    ),
  );
}

function plateTable(rows: readonly RowValues[]): ParsedTable {
  return parseCsvTable(
    csv(PLATE_HEADERS, rows.map((values) => toRow(PLATE_HEADERS, values))),
  );
}

/** 断言 fn 抛出指定 code 的 AppError，并返回错误对象以便检查 details。 */
function assertAppError(fn: () => unknown, code: string): AppError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return error as AppError;
  }
  throw new Error(`expected AppError ${code}`);
}

function baseCommunity(overrides: RowValues = {}): RowValues {
  return {
    name: "测试小区",
    plate_name: "望京",
    district_name: "",
    lng: "",
    lat: "",
    coord_system: "",
    avg_price_sqm: "90000",
    community_stars: "",
    community_rationale: "",
    ...overrides,
  };
}

function basePlate(overrides: RowValues = {}): RowValues {
  return {
    name: "测试板块",
    district_name: "朝阳",
    center_lng: "116.47",
    center_lat: "39.996",
    coord_system: "gcj02",
    avg_price_sqm: "90000",
    industry_transit_stars: "",
    industry_transit_rationale: "",
    ...overrides,
  };
}

describe("导入错误行", () => {
  it("缺少必填列", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const table = parseCsvTable(
        csv(["name", "plate_name"], [["缺列小区", "望京"]]),
      );

      const preview = previewImport("communities", table, db);

      expect(preview.validRows).toBe(0);
      const missingColumn = preview.errors.find(
        (error) => error.row === 0 && error.field === "avg_price_sqm",
      );
      expect(missingColumn).toBeDefined();
      expect(missingColumn?.message).toContain("缺少必填列");
    } finally {
      close();
    }
  });

  it("未知板块", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const table = communityTable([
        baseCommunity({
          name: "未知板块小区",
          plate_name: "不存在板块",
        }),
      ]);

      const preview = previewImport("communities", table, db);

      const error = preview.errors.find((item) => item.row === 1);
      expect(error?.field).toBe("plate_name");
      expect(error?.message).toContain("板块不存在");
    } finally {
      close();
    }
  });

  it("未知行政区", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const table = plateTable([
        basePlate({
          name: "火星板块",
          district_name: "火星区",
        }),
      ]);

      const preview = previewImport("plates", table, db);

      const error = preview.errors.find((item) => item.row === 1);
      expect(error?.field).toBe("district_name");
      expect(error?.message).toContain("行政区不存在");
    } finally {
      close();
    }
  });

  it("均价非法", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const table = communityTable([
        baseCommunity({ name: "零均价小区", avg_price_sqm: "0" }),
        baseCommunity({ name: "负均价小区", avg_price_sqm: "-5" }),
      ]);

      const preview = previewImport("communities", table, db);

      const priceErrors = preview.errors.filter(
        (item) => item.field === "avg_price_sqm",
      );
      expect(priceErrors).toHaveLength(2);
      expect(priceErrors.map((item) => item.row).sort()).toEqual([1, 2]);
    } finally {
      close();
    }
  });

  it("坐标越界/非法", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const communityPreview = previewImport(
        "communities",
        communityTable([
          baseCommunity({
            name: "越界坐标小区",
            lng: "121.47",
            lat: "31.23",
            coord_system: "gcj02",
          }),
        ]),
        db,
      );

      const communityError = communityPreview.errors.find(
        (item) => item.row === 1,
      );
      expect(communityError?.field).toBe("lng");
      expect(communityError?.message).toContain("超出北京");

      const platePreview = previewImport(
        "plates",
        plateTable([
          basePlate({
            name: "越界板块",
            center_lng: "121.47",
            center_lat: "31.23",
            coord_system: "gcj02",
          }),
        ]),
        db,
      );

      const plateError = platePreview.errors.find((item) => item.row === 1);
      expect(plateError?.field).toBe("center_lng");
      expect(plateError?.message).toContain("超出北京");
    } finally {
      close();
    }
  });

  it("星级无依据", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const communityPreview = previewImport(
        "communities",
        communityTable([
          baseCommunity({
            name: "星空无依据小区",
            community_stars: "5",
            community_rationale: "",
          }),
        ]),
        db,
      );

      const communityError = communityPreview.errors.find(
        (item) => item.row === 1,
      );
      expect(communityError?.field).toBe("community_rationale");
      expect(communityError?.message).toContain("依据");

      const platePreview = previewImport(
        "plates",
        plateTable([
          basePlate({
            name: "星空无依据板块",
            industry_transit_stars: "4",
            industry_transit_rationale: "",
          }),
        ]),
        db,
      );

      const plateError = platePreview.errors.find((item) => item.row === 1);
      expect(plateError?.field).toBe("industry_transit_rationale");
      expect(plateError?.message).toContain("依据");
    } finally {
      close();
    }
  });

  it("跨区板块重名", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      for (const [suffix, districtId] of [
        ["chaoyang", "district-chaoyang"],
        ["tongzhou", "district-tongzhou"],
      ] as const) {
        insertPlateRow(db, {
          id: `plate-same-name-${suffix}`,
          districtId,
          name: "同名板块",
          centerLng: 116.47,
          centerLat: 39.996,
          coordSystem: "gcj02",
          avgPriceSqm: 80000,
          potentialScores: {},
          schoolCardDefault: null,
          tags: [],
        });
      }

      const ambiguousPreview = previewImport(
        "communities",
        communityTable([
          baseCommunity({
            name: "同名板块小区",
            plate_name: "同名板块",
            district_name: "",
          }),
        ]),
        db,
      );

      const ambiguousError = ambiguousPreview.errors.find(
        (item) => item.row === 1,
      );
      expect(ambiguousError?.field).toBe("plate_name");
      expect(ambiguousError?.message).toContain("跨行政区重名");

      const disambiguatedPreview = previewImport(
        "communities",
        communityTable([
          baseCommunity({
            name: "同名板块小区",
            plate_name: "同名板块",
            district_name: "朝阳",
          }),
        ]),
        db,
      );

      expect(disambiguatedPreview.errors).toHaveLength(0);
      expect(disambiguatedPreview.validRows).toBe(1);
      expect(disambiguatedPreview.createdCount).toBe(1);
    } finally {
      close();
    }
  });

  it("同文件重复唯一键", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const table = communityTable([
        baseCommunity({ name: "重复唯一键小区", plate_name: "望京" }),
        baseCommunity({ name: "重复唯一键小区", plate_name: "望京" }),
      ]);

      const preview = previewImport("communities", table, db);

      expect(preview.validRows).toBe(1);
      const duplicateError = preview.errors.find(
        (item) => item.row === 2 && item.field === "name",
      );
      expect(duplicateError).toBeDefined();
      expect(duplicateError?.message).toContain("重复唯一键");
    } finally {
      close();
    }
  });

  it("任一错误零写入", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const beforeCommunities = db.select().from(communities).all().length;
      const beforePlates = db.select().from(plates).all().length;

      const table = communityTable([
        baseCommunity({
          name: "零写入有效小区",
          plate_name: "望京",
          avg_price_sqm: "80000",
        }),
        baseCommunity({
          name: "零写入无效小区",
          plate_name: "望京",
          avg_price_sqm: "0",
        }),
      ]);

      const error = assertAppError(
        () => commitImport("communities", table, db),
        "IMPORT_HAS_ERRORS",
      );

      const details = error.details as ImportPreviewResult;
      expect(details.errors.length).toBeGreaterThan(0);

      expect(db.select().from(communities).all().length).toBe(
        beforeCommunities,
      );
      expect(db.select().from(plates).all().length).toBe(beforePlates);
    } finally {
      close();
    }
  });
});
