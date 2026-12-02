import Papa from "papaparse";

import type { ParsedTable, TableCell } from "@/lib/io/contracts";

/** UTF-8 BOM 字符（﻿）。 */
const BOM = "﻿";

/** Papa 解析错误提示的最大展示长度，避免把超长原文透传给用户。 */
const MAX_ERROR_DETAIL_LENGTH = 120;

/** CSV 解析错误（中文提示）。 */
export class CsvParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvParseError";
  }
}

/** 头行单元格 → 表头字符串：null/undefined → ""，其余转字符串；不做 trim。 */
function toHeaderCell(cell: string | null | undefined): string {
  return cell == null ? "" : String(cell);
}

/** 数据单元格归一：null/undefined → ""，其余保留原值；不做 trim。 */
function normalizeCell(cell: TableCell): TableCell {
  return cell == null ? "" : cell;
}

/** 构造带行号提示的中文解析错误信息。 */
function buildParseErrorMessage(error: Papa.ParseError): string {
  const detail = error.message.slice(0, MAX_ERROR_DETAIL_LENGTH).trim();
  const rowHint =
    typeof error.row === "number" ? `第 ${error.row + 1} 行：` : "";

  return `CSV 解析失败（${rowHint}${detail}）`;
}

/**
 * 解析 CSV 文本或字节为二维表格。
 *
 * - Uint8Array 按 UTF-8 解码；字符串直接使用。
 * - 去除首个 UTF-8 BOM，兼容 CRLF / LF、引号内逗号与换行、空尾行。
 * - 首行作为 headers，其余作为 rows；空文件返回空表格。
 * - 单元格不做 trim（规范化留给上层列处理）。
 */
export function parseCsvTable(input: Uint8Array | string): ParsedTable {
  let text =
    typeof input === "string"
      ? input
      : new TextDecoder("utf-8").decode(input);

  // 仅剥离开头的一个 BOM；正文中的 ﻿ 原样保留。
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }

  const result = Papa.parse<string[]>(text, {
    // 贪婪跳过空行：兼容末尾多余空行与仅含空白/空字段的行。
    skipEmptyLines: "greedy",
  });

  // 存在非空错误信息即视为解析失败；只暴露首个错误与行号，不透传原始大段内容。
  // UndetectableDelimiter 只是“无法探测分隔符、回退为逗号”的提示（单列 CSV 与空文件
  // 也会触发），不阻断解析；其余带信息的错误（如引号未闭合）仍然抛出。
  const firstError = result.errors.find(
    (error) =>
      error.code !== "UndetectableDelimiter" &&
      error.message.trim() !== "",
  );
  if (firstError) {
    throw new CsvParseError(buildParseErrorMessage(firstError));
  }

  // 空文件（含仅 BOM / 仅空白 / 空尾行）直接返回空表格。
  if (result.data.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerRow = result.data[0] ?? [];
  const headers = headerRow.map(toHeaderCell);
  const rows: TableCell[][] = result.data
    .slice(1)
    .map((row) => row.map(normalizeCell));

  return { headers, rows };
}

/**
 * 序列化为 CSV 文本。
 * 统一使用 \n 换行并前置 UTF-8 BOM，保证 Excel 打开中文不乱码且可直接回导。
 */
export function serializeCsv(
  headers: readonly string[],
  rows: readonly (readonly TableCell[])[],
): string {
  // 复制只读入参为可变数组，避免序列化过程修改调用方数据。
  const text = Papa.unparse(
    {
      fields: [...headers],
      data: rows.map((row) => row.map((cell) => normalizeCell(cell))),
    },
    { newline: "\n" },
  );

  return BOM + text;
}
