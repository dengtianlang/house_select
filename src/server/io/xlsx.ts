import * as XLSX from "xlsx";

import type { ParsedTable, TableCell } from "@/lib/io/contracts";

/** 默认数据工作表名。 */
const DEFAULT_SHEET_NAME = "数据";
/** 字段说明工作表名。 */
const FIELD_NOTES_SHEET_NAME = "字段说明";

/** XLSX 解析错误（中文提示）。 */
export class XlsxParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XlsxParseError";
  }
}

/** 单元格是否为空：null/undefined 或纯空白字符串。 */
function isBlankCell(value: TableCell): boolean {
  return value == null || (typeof value === "string" && value.trim() === "");
}

/** 表头判定文本：忽略 BOM 并去除首尾空白。 */
function headerText(value: TableCell): string {
  if (value == null) return "";
  return String(value).replace(/﻿/g, "").trim();
}

/** 保留原始值：null/undefined 归一为 ""，其余原样返回（不做 trim）。 */
function normalizeCell(value: TableCell): TableCell {
  return value == null ? "" : value;
}

/**
 * 解析 XLSX 字节为首个工作表的数据表。
 * 首行作为表头；裁掉尾部空列与尾部全空数据行；单元格值保持原始类型。
 */
export function parseXlsxTable(input: Uint8Array): ParsedTable {
  if (input.length === 0) {
    throw new XlsxParseError("XLSX 文件为空");
  }

  let workbook: XLSX.WorkBook;
  try {
    // 以二进制数组方式读取，避免依赖文件系统。
    workbook = XLSX.read(input, { type: "array" });
  } catch {
    throw new XlsxParseError("XLSX 文件为空");
  }

  const sheetName = workbook?.SheetNames?.[0];
  const sheet = sheetName ? workbook.Sheets?.[sheetName] : undefined;
  if (!sheet) {
    throw new XlsxParseError("XLSX 文件为空");
  }

  const matrix = XLSX.utils.sheet_to_json<TableCell[]>(sheet, {
    header: 1,
    raw: true,
    defval: "",
  });

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerRow = matrix[0] ?? [];

  // 找到最后一个“有效表头”列：忽略 BOM 与空白。
  let lastNonEmptyHeader = -1;
  for (let index = 0; index < headerRow.length; index += 1) {
    if (headerText(headerRow[index]) !== "") {
      lastNonEmptyHeader = index;
    }
  }

  // 没有任何有效表头时返回空表。
  if (lastNonEmptyHeader < 0) {
    return { headers: [], rows: [] };
  }

  const width = lastNonEmptyHeader + 1;

  // 表头保持原始值（仅 null/undefined 归一为 ""），并裁掉尾部空列。
  const headers: string[] = headerRow
    .slice(0, width)
    .map((cell) => String(normalizeCell(cell)));

  // 数据行同样裁到有效列宽；尾部全空行稍后剔除。
  const rows: TableCell[][] = [];
  for (let rowIndex = 1; rowIndex < matrix.length; rowIndex += 1) {
    const rawRow = matrix[rowIndex] ?? [];
    rows.push(
      rawRow.slice(0, width).map((cell) => normalizeCell(cell)),
    );
  }

  // 从末尾删除所有单元格均为空的数据行。
  let lastNonEmptyRow = rows.length;
  while (lastNonEmptyRow > 0 && rows[lastNonEmptyRow - 1].every(isBlankCell)) {
    lastNonEmptyRow -= 1;
  }
  rows.length = lastNonEmptyRow;

  return { headers, rows };
}

/** 序列化为 XLSX 字节；可选追加“字段说明”工作表。 */
export function serializeXlsx(input: {
  headers: readonly string[];
  rows: readonly (readonly TableCell[])[];
  sheetName?: string;
  fieldNotes?: ReadonlyArray<{ field: string; note: string }>;
}): Uint8Array {
  const sheetName = input.sheetName ?? DEFAULT_SHEET_NAME;

  // aoa_to_sheet 需要可变二维数组，这里复制一份避免修改入参。
  const data: TableCell[][] = [
    [...input.headers],
    ...input.rows.map((row) => [...row]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet<TableCell>(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  if (input.fieldNotes && input.fieldNotes.length > 0) {
    const notesSheet = XLSX.utils.aoa_to_sheet<string>([
      ["字段", "说明"],
      ...input.fieldNotes.map((note) => [note.field, note.note]),
    ]);
    XLSX.utils.book_append_sheet(
      workbook,
      notesSheet,
      FIELD_NOTES_SHEET_NAME,
    );
  }

  const output = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Uint8Array;

  return new Uint8Array(output);
}
