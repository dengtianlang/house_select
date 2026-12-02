import { randomUUID } from "node:crypto";
import type { HouseDb } from "../../lib/db/client";
import type { CommunityRow, PlateRow } from "../../lib/db/schema";
import type {
  ImportCommitResult,
  ImportEntity,
  ImportPreviewResult,
  ImportRowError,
  ParsedTable,
  TableCell,
} from "../../lib/io/contracts";
import {
  ColumnNormalizationError,
  getColumns,
  normalizeCellValue,
  resolveHeader,
  type ColumnDefinition,
  type ColumnValue,
} from "../../lib/io/columns";
import { normalizeToBeijingGcj02, CoordinateError } from "../../lib/geo/coord-transform";
import {
  importRowSchemaFor,
  missingCreateFields,
  zodIssuesToRowErrors,
  type CommunityImportRow,
  type PlateImportRow,
} from "../../lib/validation/io";
import { AppError } from "../errors";
import {
  buildCommunityInsert,
  buildPlateInsert,
  mergeCommunityImport,
  mergePlateImport,
} from "../io/merge";
import {
  findCommunityForImport,
  findDistrictByName,
  findPlateByDistrictAndName,
  insertPlateRow,
  listPlateCandidatesByName,
  updatePlateRow,
} from "../repositories/import-repository";
import {
  insertCommunityRow,
  updateCommunityRow,
} from "../repositories/community-repository";

type PlateInsert = typeof buildPlateInsert extends (
  ...args: never[]
) => infer R
  ? R
  : never;

interface PlateCreateAction {
  kind: "create";
  entity: "plates";
  values: ReturnType<typeof buildPlateInsert>;
}

interface PlateUpdateAction {
  kind: "update";
  entity: "plates";
  id: string;
  values: Record<string, unknown>;
}

interface PlateKeepAction {
  kind: "unchanged";
  entity: "plates";
}

interface CommunityCreateAction {
  kind: "create";
  entity: "communities";
  values: ReturnType<typeof buildCommunityInsert>;
}

interface CommunityUpdateAction {
  kind: "update";
  entity: "communities";
  id: string;
  values: Record<string, unknown>;
}

interface CommunityKeepAction {
  kind: "unchanged";
  entity: "communities";
}

type PlannedAction =
  | PlateCreateAction
  | PlateUpdateAction
  | PlateKeepAction
  | CommunityCreateAction
  | CommunityUpdateAction
  | CommunityKeepAction;

interface ImportPlan {
  preview: ImportPreviewResult;
  actions: PlannedAction[];
}

/** 空白单元格（用于跳过整行空白数据）。 */
function isBlankCell(cell: TableCell): boolean {
  if (cell == null) return true;
  return typeof cell === "string" && cell.trim() === "";
}

function isBlankRow(row: TableCell[]): boolean {
  return row.every(isBlankCell);
}

/** 唯一键名称归一：纯 ASCII 大小写不敏感，中文精确比较。 */
function keyName(name: string): string {
  const trimmed = name.trim();
  return /^[^\u0080-￿]*$/u.test(trimmed)
    ? trimmed.toLowerCase()
    : trimmed;
}

/** 解析表头：规范列 key → 列下标；未知列忽略，重复规范列报整文件错误。 */
function buildHeaderMap(
  entity: ImportEntity,
  headers: readonly string[],
  errors: ImportRowError[],
): Map<string, { column: ColumnDefinition; index: number }> | null {
  const columns = getColumns(entity);
  const byKey = new Map(
    columns.map((column) => [column.key, column] as const),
  );
  const map = new Map<string, { column: ColumnDefinition; index: number }>();

  headers.forEach((header, index) => {
    const column = resolveHeader(entity, header);
    if (column === undefined) return;
    if (map.has(column.key)) {
      errors.push({
        row: 0,
        field: column.key,
        message: `表头存在重复列：${header}`,
      });
      return;
    }
    map.set(column.key, { column, index });
  });

  for (const column of columns) {
    if (!column.requiredOnCreate) continue;
    if (!map.has(column.key)) {
      errors.push({
        row: 0,
        field: column.key,
        message: `缺少必填列：${column.header}（可用别名：${column.aliases.join(" / ")}）`,
      });
    }
  }

  // 至少有名称/引用等识别列；否则无法进行任何行级处理。
  if (!byKey.has("name") || !map.has("name")) {
    return null;
  }

  return errors.some((error) => error.row === 0) ? null : map;
}

/** 按规范列解析一行单元格；单元格规范化错误逐项记录。 */
function normalizeRowValues(
  table: ParsedTable,
  headerMap: Map<string, { column: ColumnDefinition; index: number }>,
  rowIndex: number,
  rowErrors: ImportRowError[],
): Record<string, ColumnValue> {
  const values: Record<string, ColumnValue> = {};
  const rowNumber = rowIndex + 1;

  for (const [key, { column, index }] of headerMap) {
    const raw = table.rows[rowIndex]?.[index];
    if (raw === undefined) continue;
    try {
      const value = normalizeCellValue(column, raw);
      if (value !== undefined) values[key] = value;
    } catch (error) {
      if (error instanceof ColumnNormalizationError) {
        rowErrors.push({
          row: rowNumber,
          field: error.field,
          message: error.message,
        });
      } else {
        rowErrors.push({
          row: rowNumber,
          field: column.key,
          message: "单元格解析失败",
        });
      }
    }
  }

  return values;
}

function coordinateErrorField(
  entity: ImportEntity,
  field: CoordinateError["field"],
): string {
  if (entity === "plates") {
    if (field === "lng") return "center_lng";
    if (field === "lat") return "center_lat";
  }
  return field;
}

/** 板块行 → 新建/更新/未变动作。 */
function planPlateRow(
  db: HouseDb,
  rowNumber: number,
  values: Record<string, ColumnValue>,
  rowErrors: ImportRowError[],
  seenKeys: Set<string>,
  coordStats: { converted: number },
): PlannedAction | null {
  const name = values.name;
  if (typeof name !== "string" || name.trim() === "") {
    rowErrors.push({ row: rowNumber, field: "name", message: "板块名称不能为空" });
    return null;
  }

  const districtName = values.district_name;
  if (typeof districtName !== "string" || districtName.trim() === "") {
    rowErrors.push({
      row: rowNumber,
      field: "district_name",
      message: "板块所属行政区不能为空",
    });
    return null;
  }

  const district = findDistrictByName(db, districtName);
  if (district === undefined) {
    rowErrors.push({
      row: rowNumber,
      field: "district_name",
      message: `行政区不存在：${districtName}`,
    });
    return null;
  }

  const existing = findPlateByDistrictAndName(db, district.id, name);
  const uniqueKey = `${district.id}::${keyName(name)}`;
  if (seenKeys.has(uniqueKey)) {
    rowErrors.push({
      row: rowNumber,
      field: "name",
      message: "同文件存在重复唯一键（行政区 + 板块名称）",
    });
    return null;
  }
  seenKeys.add(uniqueKey);

  const hasInputLng = values.center_lng !== undefined;
  const hasInputLat = values.center_lat !== undefined;
  const row: Record<string, unknown> = {
    ...values,
    name,
    district_name: districtName,
  };

  if (existing !== undefined) {
    if (!hasInputLng && !hasInputLat) {
      row.center_lng = existing.centerLng;
      row.center_lat = existing.centerLat;
    }
    if (row.avg_price_sqm === undefined) {
      row.avg_price_sqm = existing.avgPriceSqm;
    }
  } else {
    const missing = missingCreateFields("plates", row);
    for (const field of missing) {
      rowErrors.push({
        row: rowNumber,
        field,
        message: `新建板块时必填：${field}`,
      });
    }
    if (missing.length > 0) return null;
  }

  const parsedResult = importRowSchemaFor("plates").safeParse(row);
  if (!parsedResult.success) {
    rowErrors.push(...zodIssuesToRowErrors(parsedResult.error, rowNumber));
    return null;
  }
  const parsed = parsedResult.data as PlateImportRow;

  const useCoordSystem =
    hasInputLng || hasInputLat ? (parsed.coord_system ?? "gcj02") : "gcj02";

  let center: { lng: number; lat: number };
  try {
    center = normalizeToBeijingGcj02(
      parsed.center_lng,
      parsed.center_lat,
      useCoordSystem,
    );
  } catch (error) {
    if (error instanceof CoordinateError) {
      rowErrors.push({
        row: rowNumber,
        field: coordinateErrorField("plates", error.field),
        message: error.message,
      });
      return null;
    }
    throw error;
  }

  if (useCoordSystem !== "gcj02") {
    coordStats.converted += 1;
  }

  const target = {
    districtId: district.id,
    centerLng: center.lng,
    centerLat: center.lat,
  };

  if (existing === undefined) {
    return {
      kind: "create",
      entity: "plates",
      values: buildPlateInsert(`plate-${randomUUID()}`, parsed, target),
    };
  }

  const merged = mergePlateImport(existing, parsed, target);
  if (!merged.changed) {
    return { kind: "unchanged", entity: "plates" };
  }
  return {
    kind: "update",
    entity: "plates",
    id: existing.id,
    values: merged.values,
  };
}

/** 小区行 → 新建/更新/未变动作。 */
function planCommunityRow(
  db: HouseDb,
  rowNumber: number,
  values: Record<string, ColumnValue>,
  rowErrors: ImportRowError[],
  seenKeys: Set<string>,
  coordStats: { converted: number },
): PlannedAction | null {
  const name = values.name;
  if (typeof name !== "string" || name.trim() === "") {
    rowErrors.push({ row: rowNumber, field: "name", message: "小区名称不能为空" });
    return null;
  }

  const plateName = values.plate_name;
  if (typeof plateName !== "string" || plateName.trim() === "") {
    rowErrors.push({
      row: rowNumber,
      field: "plate_name",
      message: "所属板块不能为空",
    });
    return null;
  }

  const districtName =
    typeof values.district_name === "string" && values.district_name.trim() !== ""
      ? values.district_name
      : undefined;

  let candidates = listPlateCandidatesByName(db, plateName);
  if (candidates.length > 1 && districtName !== undefined) {
    const district = findDistrictByName(db, districtName);
    if (district === undefined) {
      rowErrors.push({
        row: rowNumber,
        field: "district_name",
        message: `行政区不存在：${districtName}`,
      });
      return null;
    }
    candidates = candidates.filter(
      (candidate) => candidate.plate.districtId === district.id,
    );
  }

  if (candidates.length === 0) {
    rowErrors.push({
      row: rowNumber,
      field: "plate_name",
      message: `板块不存在：${plateName}${
        districtName === undefined ? "" : `（行政区：${districtName}）`
      }`,
    });
    return null;
  }

  if (candidates.length > 1) {
    rowErrors.push({
      row: rowNumber,
      field: "plate_name",
      message: "板块名称跨行政区重名，请补充 district_name 行政区",
    });
    return null;
  }

  const plate = candidates[0].plate;
  const existing = findCommunityForImport(db, plate.id, name);
  const uniqueKey = `${plate.id}::${keyName(name)}`;
  if (seenKeys.has(uniqueKey)) {
    rowErrors.push({
      row: rowNumber,
      field: "name",
      message: "同文件存在重复唯一键（板块 + 小区名称）",
    });
    return null;
  }
  seenKeys.add(uniqueKey);

  const row: Record<string, unknown> = {
    ...values,
    name,
    plate_name: plateName,
  };

  if (existing !== undefined && row.avg_price_sqm === undefined) {
    row.avg_price_sqm = existing.avgPriceSqm;
  } else if (existing === undefined) {
    const missing = missingCreateFields("communities", row);
    for (const field of missing) {
      rowErrors.push({
        row: rowNumber,
        field,
        message: `新建小区时必填：${field}`,
      });
    }
    if (missing.length > 0) return null;
  }

  const parsedResult = importRowSchemaFor("communities").safeParse(row);
  if (!parsedResult.success) {
    rowErrors.push(...zodIssuesToRowErrors(parsedResult.error, rowNumber));
    return null;
  }
  const parsed = parsedResult.data as CommunityImportRow;

  const hasInputLng = values.lng !== undefined;
  const hasInputLat = values.lat !== undefined;
  let lng = existing?.lng ?? null;
  let lat = existing?.lat ?? null;

  if (hasInputLng || hasInputLat) {
    const useCoordSystem = parsed.coord_system ?? "gcj02";
    try {
      const converted = normalizeToBeijingGcj02(
        parsed.lng as number,
        parsed.lat as number,
        useCoordSystem,
      );
      lng = converted.lng;
      lat = converted.lat;
      if (useCoordSystem !== "gcj02") {
        coordStats.converted += 1;
      }
    } catch (error) {
      if (error instanceof CoordinateError) {
        rowErrors.push({
          row: rowNumber,
          field: coordinateErrorField("communities", error.field),
          message: error.message,
        });
        return null;
      }
      throw error;
    }
  }

  const target = { plateId: plate.id, lng, lat };

  if (existing === undefined) {
    return {
      kind: "create",
      entity: "communities",
      values: buildCommunityInsert(
        `community-${randomUUID()}`,
        parsed,
        target,
      ),
    };
  }

  const merged = mergeCommunityImport(existing, parsed, target);
  if (!merged.changed) {
    return { kind: "unchanged", entity: "communities" };
  }
  return {
    kind: "update",
    entity: "communities",
    id: existing.id,
    values: merged.values,
  };
}

/** 预检：只读规划所有行，绝不写库。 */
function planImport(
  entity: ImportEntity,
  table: ParsedTable,
  db: HouseDb,
): ImportPlan {
  const errors: ImportRowError[] = [];
  const actions: PlannedAction[] = [];
  const seenKeys = new Set<string>();
  const coordStats = { converted: 0 };

  const nonBlankRows: Array<{ index: number; row: TableCell[] }> = [];
  table.rows.forEach((row, index) => {
    if (!isBlankRow(row)) nonBlankRows.push({ index, row });
  });

  if (table.headers.length === 0) {
    errors.push({ row: 0, field: "file", message: "文件为空或缺少表头" });
  }
  if (nonBlankRows.length === 0) {
    errors.push({ row: 0, field: "file", message: "文件无数据行" });
  }
  if (nonBlankRows.length > 2000) {
    errors.push({ row: 0, field: "file", message: "数据行不能超过 2000 行" });
  }

  const headerMap = buildHeaderMap(entity, table.headers, errors);
  if (headerMap === null || errors.some((error) => error.row === 0)) {
    return {
      preview: {
        totalRows: nonBlankRows.length,
        validRows: 0,
        createdCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
        coordConvertedCount: 0,
        errors,
      },
      actions: [],
    };
  }

  let validRows = 0;
  for (const { index, row } of nonBlankRows) {
    const rowNumber = index + 1;
    const rowErrors: ImportRowError[] = [];
    const values = normalizeRowValues(table, headerMap, index, rowErrors);

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
      continue;
    }

    const action =
      entity === "plates"
        ? planPlateRow(db, rowNumber, values, rowErrors, seenKeys, coordStats)
        : planCommunityRow(
            db,
            rowNumber,
            values,
            rowErrors,
            seenKeys,
            coordStats,
          );

    if (rowErrors.length > 0 || action === null) {
      errors.push(...rowErrors);
      continue;
    }

    validRows += 1;
    actions.push(action);
  }

  errors.sort((a, b) => a.row - b.row || a.field.localeCompare(b.field));

  return {
    preview: {
      totalRows: nonBlankRows.length,
      validRows,
      createdCount: actions.filter((action) => action.kind === "create").length,
      updatedCount: actions.filter((action) => action.kind === "update").length,
      unchangedCount: actions.filter((action) => action.kind === "unchanged")
        .length,
      coordConvertedCount: coordStats.converted,
      errors,
    },
    actions,
  };
}

/** 导入预检：dryRun 使用，返回统计与行级错误，不写库。 */
export function previewImport(
  entity: ImportEntity,
  table: ParsedTable,
  db: HouseDb,
): ImportPreviewResult {
  return planImport(entity, table, db).preview;
}

/**
 * 确认导入：任一错误行存在时抛出 IMPORT_HAS_ERRORS 且零写入；
 * 全部通过后在单个事务内按唯一键创建/更新。
 */
export function commitImport(
  entity: ImportEntity,
  table: ParsedTable,
  db: HouseDb,
): ImportCommitResult {
  const plan = planImport(entity, table, db);

  if (plan.preview.errors.length > 0) {
    throw new AppError(
      "IMPORT_HAS_ERRORS",
      "导入包含错误，未写入任何数据",
      plan.preview,
    );
  }

  db.transaction((tx) => {
    const htx = tx as unknown as HouseDb;
    for (const action of plan.actions) {
      if (action.kind === "create" && action.entity === "plates") {
        insertPlateRow(htx, action.values);
      } else if (action.kind === "update" && action.entity === "plates") {
        updatePlateRow(htx, action.id, action.values as Partial<PlateRow>);
      } else if (action.kind === "create" && action.entity === "communities") {
        insertCommunityRow(htx, action.values);
      } else if (action.kind === "update" && action.entity === "communities") {
        updateCommunityRow(
          htx,
          action.id,
          action.values as Partial<CommunityRow>,
        );
      }
    }
  });

  return plan.preview;
}
