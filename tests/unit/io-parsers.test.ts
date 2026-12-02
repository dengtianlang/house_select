import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import { COMMUNITY_COLUMNS, PLATE_COLUMNS } from "@/lib/io/columns";
import {
  CsvParseError,
  parseCsvTable,
  serializeCsv,
} from "@/server/io/csv";
import {
  parseXlsxTable,
  serializeXlsx,
  XlsxParseError,
} from "@/server/io/xlsx";
import { getImportTemplate } from "@/server/services/data-template-service";

import {
  BOM,
  PLATE_CSV_SAMPLE,
  buildXlsxBytes,
} from "../fixtures/geo-io";

describe("parseCsvTable", () => {
  it("解析板块 CSV：16 个中文表头、2 行数据且保留值（兼容 CRLF）", () => {
    const table = parseCsvTable(PLATE_CSV_SAMPLE);

    expect(table.headers).toHaveLength(16);
    expect(table.headers[0]).toBe("名称");
    expect(table.headers.every((header) => !header.includes("\r"))).toBe(true);

    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]).toHaveLength(16);
    expect(table.rows[0]?.[0]).toBe("望京");
    expect(table.rows[0]?.[2]).toBe("116.472");
    expect(table.rows[1]?.[0]).toBe("管庄");
  });

  it("解析引号内逗号与内嵌换行", () => {
    const table = parseCsvTable('a,b,c\n"x,y","line1\nline2",z');

    expect(table.headers).toEqual(["a", "b", "c"]);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]?.[0]).toBe("x,y");
    expect(table.rows[0]?.[1]).toBe("line1\nline2");
    expect(table.rows[0]?.[2]).toBe("z");
  });

  it("丢弃尾部空行与仅含空字段的行", () => {
    const table = parseCsvTable(`${PLATE_CSV_SAMPLE}\n\n,\n`);

    expect(table.rows).toHaveLength(2);
  });

  it("空输入与纯 BOM 输入返回空表格", () => {
    expect(parseCsvTable("")).toEqual({ headers: [], rows: [] });
    expect(parseCsvTable(BOM)).toEqual({ headers: [], rows: [] });
    expect(parseCsvTable(new Uint8Array(0))).toEqual({
      headers: [],
      rows: [],
    });
  });

  it("未闭合引号抛出 CsvParseError 且提示包含行号", () => {
    let caught: unknown;
    try {
      parseCsvTable('a,b\n"unclosed,value');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(CsvParseError);
    expect((caught as Error).message).toContain("行");
  });
});

describe("serializeCsv", () => {
  it("输出以 BOM 开头并可无损回导中文、逗号、换行、数字/布尔与 null", () => {
    const headers = ["名称", "说明", "数值"];
    const rows = [
      ["望京", "产业强,地铁多", 116.472],
      ["管庄", "line1\nline2", true],
      ["空值", null, null],
    ];

    const csv = serializeCsv(headers, rows);
    expect(csv.startsWith(BOM)).toBe(true);

    const parsed = parseCsvTable(csv);
    expect(parsed.headers).toEqual(headers);
    expect(parsed.rows).toEqual([
      ["望京", "产业强,地铁多", "116.472"],
      ["管庄", "line1\nline2", "true"],
      ["空值", "", ""],
    ]);
  });
});

describe("parseXlsxTable", () => {
  it("解析 XLSX：2 个表头、尾部全空行被丢弃、数值保持 number", () => {
    const table = parseXlsxTable(
      buildXlsxBytes(
        ["name", "avg_price_sqm"],
        [
          ["测试", "80000"],
          [null, null],
        ],
      ),
    );

    expect(table.headers).toEqual(["name", "avg_price_sqm"]);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toEqual(["测试", "80000"]);

    // 传入数值单元格时保持 number 类型。
    const numeric = parseXlsxTable(buildXlsxBytes(["avg_price_sqm"], [[80000]]));
    expect(numeric.rows[0]?.[0]).toBe(80000);
    expect(typeof numeric.rows[0]?.[0]).toBe("number");
  });

  it("裁掉尾部空列", () => {
    const table = parseXlsxTable(
      buildXlsxBytes(["a", "b", ""], [["1", "2", ""]]),
    );

    expect(table.headers).toHaveLength(2);
    expect(table.headers).toEqual(["a", "b"]);
    expect(table.rows[0]).toHaveLength(2);
    expect(table.rows[0]).toEqual(["1", "2"]);
  });

  it("空字节抛出 XlsxParseError", () => {
    expect(() => parseXlsxTable(new Uint8Array(0))).toThrow(XlsxParseError);
  });
});

describe("导入模板", () => {
  it("板块 CSV 模板：BOM、规范表头、1 行示例", () => {
    const template = getImportTemplate("plates", "csv");

    expect(template.filename).toBe("house-plates-template.csv");
    expect(template.contentType).toBe("text/csv; charset=utf-8");
    expect(typeof template.content).toBe("string");

    const content = template.content as string;
    expect(content.startsWith(BOM)).toBe(true);

    const parsed = parseCsvTable(content);
    expect(parsed.headers).toEqual(PLATE_COLUMNS.map((column) => column.key));
    expect(parsed.rows).toHaveLength(1);
  });

  it("小区 XLSX 模板：数据/字段说明 sheet 与规范表头", () => {
    const template = getImportTemplate("communities", "xlsx");

    expect(template.filename).toBe("house-communities-template.xlsx");
    expect(template.contentType).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(template.content).toBeInstanceOf(Uint8Array);

    const content = template.content as Uint8Array;
    const workbook = XLSX.read(content, { type: "array" });
    expect(workbook.SheetNames).toContain("数据");
    expect(workbook.SheetNames).toContain("字段说明");

    const parsed = parseXlsxTable(content);
    expect(parsed.headers).toEqual(
      COMMUNITY_COLUMNS.map((column) => column.key),
    );
  });

  it("serializeXlsx 带字段说明后首个 sheet 表头可回导", () => {
    const bytes = serializeXlsx({
      headers: ["名称", "均价"],
      rows: [["望京", 80000]],
      fieldNotes: [{ field: "名称", note: "板块名称" }],
    });

    const parsed = parseXlsxTable(bytes);
    expect(parsed.headers).toEqual(["名称", "均价"]);
    expect(parsed.rows).toHaveLength(1);
  });
});
