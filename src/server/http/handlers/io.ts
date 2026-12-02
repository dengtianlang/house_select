import type { HouseDb } from "@/lib/db/client";
import {
  importEntitySchema,
  importFormMetaSchema,
  templateFormatSchema,
} from "../../../lib/validation/io";
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  type ParsedTable,
} from "../../../lib/io/contracts";
import { CsvParseError, parseCsvTable } from "../../io/csv";
import { XlsxParseError, parseXlsxTable } from "../../io/xlsx";
import { AppError } from "../../errors";
import { parseInput } from "../../parse";
import {
  exportCsv,
  exportJson,
} from "../../services/data-export-service";
import {
  commitImport,
  previewImport,
} from "../../services/data-import-service";
import { getImportTemplate } from "../../services/data-template-service";
import { errorResponse, fileResponse, jsonResponse } from "../respond";

/** 模板下载：GET /api/io/templates/[entity]?format=csv|xlsx */
export function handleGetTemplate(
  request: Request,
  entityRaw: string,
): Response {
  try {
    const entity = parseInput(importEntitySchema, entityRaw);
    const formatRaw = new URL(request.url).searchParams.get("format");
    const format =
      formatRaw === null
        ? "csv"
        : parseInput(templateFormatSchema, formatRaw);

    return fileResponse(getImportTemplate(entity, format));
  } catch (error) {
    return errorResponse(error);
  }
}

interface FileLike {
  name: string;
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

function asFileLike(value: FormDataEntryValue | null): FileLike | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Partial<FileLike>;
  if (typeof candidate.name !== "string") return null;
  if (typeof candidate.arrayBuffer !== "function") return null;
  return {
    name: candidate.name,
    size: typeof candidate.size === "number" ? candidate.size : 0,
    arrayBuffer: candidate.arrayBuffer.bind(value),
  };
}

function parseImportTable(filename: string, bytes: Uint8Array): ParsedTable {
  const lower = filename.toLowerCase();
  try {
    if (lower.endsWith(".csv")) {
      return parseCsvTable(bytes);
    }
    if (lower.endsWith(".xlsx")) {
      return parseXlsxTable(bytes);
    }
  } catch (error) {
    if (error instanceof CsvParseError || error instanceof XlsxParseError) {
      throw new AppError("VALIDATION_ERROR", `文件解析失败：${error.message}`);
    }
    throw new AppError("VALIDATION_ERROR", "文件解析失败");
  }

  throw new AppError(
    "VALIDATION_ERROR",
    "仅支持 .csv 或 .xlsx 文件",
  );
}

/** 导入：POST /api/io/import（multipart entity/file/dryRun）。 */
export async function handleImport(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      throw new AppError("VALIDATION_ERROR", "请使用 multipart/form-data 上传文件");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new AppError("VALIDATION_ERROR", "上传表单解析失败");
    }

    const entityRaw = form.get("entity");
    const dryRunRaw = form.get("dryRun");
    const meta = parseInput(importFormMetaSchema, {
      entity: entityRaw,
      // 缺省按预检处理，避免误触写入；调用方需显式传 dryRun=false 才会入库。
      dryRun: typeof dryRunRaw === "string" ? dryRunRaw : "true",
    });

    const file = asFileLike(form.get("file"));
    if (file === null) {
      throw new AppError("VALIDATION_ERROR", "缺少上传文件字段 file");
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      throw new AppError("VALIDATION_ERROR", "文件大小不能超过 5MB");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_IMPORT_FILE_BYTES) {
      throw new AppError("VALIDATION_ERROR", "文件大小不能超过 5MB");
    }
    const table = parseImportTable(file.name, bytes);

    if (table.rows.length > MAX_IMPORT_ROWS) {
      throw new AppError(
        "VALIDATION_ERROR",
        `数据行不能超过 ${MAX_IMPORT_ROWS} 行`,
      );
    }

    const result = meta.dryRun
      ? previewImport(meta.entity, table, db)
      : commitImport(meta.entity, table, db);

    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}

/** 全库 JSON 导出：GET /api/io/export/json。 */
export function handleExportJson(db: HouseDb): Response {
  try {
    return fileResponse(exportJson(db));
  } catch (error) {
    return errorResponse(error);
  }
}

/** 实体 CSV 导出：GET /api/io/export/csv/[entity]。 */
export function handleExportCsv(entityRaw: string, db: HouseDb): Response {
  try {
    const entity = parseInput(importEntitySchema, entityRaw);
    return fileResponse(exportCsv(entity, db));
  } catch (error) {
    return errorResponse(error);
  }
}
