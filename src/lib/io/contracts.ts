import type {
  CommunityRow,
  DistrictRow,
  GeoCacheRow,
  PlateRow,
  UserProfileRow,
} from "../db/schema";

export type ImportEntity = "plates" | "communities";
export type TemplateFormat = "csv" | "xlsx";

/** CSV/XLSX 单元格原始值（解析层输出，未按列类型规范）。 */
export type TableCell = string | number | boolean | null | undefined;

/** 解析后的二维表格：首行已剥离为 headers。 */
export interface ParsedTable {
  headers: string[];
  rows: TableCell[][];
}

export interface ImportRowError {
  row: number; // 1-based data row index as seen by the user (header excluded)
  field: string; // 规范列名或 "file"; 整文件级错误用 "file"
  message: string; // 中文提示
}

export interface ImportPreviewResult {
  totalRows: number;
  validRows: number;
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  coordConvertedCount: number;
  errors: ImportRowError[];
}

export type ImportCommitResult = ImportPreviewResult;

export interface JsonExportPayload {
  schemaVersion: string; // "1.0"
  exportedAt: string; // ISO 8601
  districts: DistrictRow[];
  plates: PlateRow[];
  communities: CommunityRow[];
  userProfiles: UserProfileRow[];
  geoEnrichmentCache: GeoCacheRow[];
  // schema 未导出对应行类型
  listings: unknown[];
  viewingNotes: unknown[];
}

export interface FileDownload {
  filename: string;
  contentType: string;
  content: string | Uint8Array;
}

export interface TemplateDescriptor extends FileDownload {
  entity: ImportEntity;
  format: TemplateFormat;
}

export const IMPORT_ENTITIES: readonly ImportEntity[] = [
  "plates",
  "communities",
];

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;
