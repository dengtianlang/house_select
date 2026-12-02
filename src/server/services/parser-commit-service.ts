import { randomUUID } from "node:crypto";
import type { HouseDb } from "../../lib/db/client";
import type { CommitRequestInput } from "../../lib/validation/parser";
import type { WritableFieldKey } from "../../lib/parser/types";
import type {
  ParseCommitResponse,
  ParsedCommunityFields,
} from "../../lib/parser/types";
import type { QualityScores, SchoolCard } from "../../lib/scoring/types";
import { AppError } from "../errors";
import { findPlateRow } from "../repositories/plate-repository";
import { findCommunityRow } from "../repositories/community-repository";
import { findCommunityByPlateAndName } from "../repositories/parser-repository";
import {
  insertCommunityRow,
  updateCommunityRow,
} from "../repositories/community-repository";
import {
  getDefaultWorkplaceHash,
  upsertNearestMetroCache,
} from "../repositories/parser-repository";

function isUniqueConstraintError(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string };
  return (
    candidate.code === "SQLITE_CONSTRAINT_UNIQUE" ||
    (candidate.message?.includes("UNIQUE constraint") ?? false)
  );
}

function dedupeUnion(existing: readonly string[], incoming: readonly string[]): string[] {
  const result: string[] = [];
  for (const value of [...existing, ...incoming]) {
    if (!result.includes(value)) result.push(value);
  }
  return result;
}

function fieldValue(
  fields: ParsedCommunityFields,
  key: WritableFieldKey,
): unknown {
  switch (key) {
    case "avgPriceSqm":
      return fields.avgPriceSqm;
    case "builtYear":
      return fields.builtYear;
    case "buildingType":
      return fields.buildingType;
    case "propertyType":
      return fields.propertyType;
    case "qualityScores.plotRatio":
      return fields.qualityScores?.plotRatio;
    case "qualityScores.parkingRatio":
      return fields.qualityScores?.parkingRatio;
    case "qualityScores.propertyFee":
      return fields.qualityScores?.propertyFee;
    case "qualityScores.heatingType":
      return fields.qualityScores?.heatingType;
    case "schoolCard.zoneName":
      return fields.schoolCard?.zoneName;
    case "schoolCard.riskTags":
      return fields.schoolCard?.riskTags;
    case "schoolCard.schoolsSummary":
      return fields.schoolCard?.schoolsSummary;
    case "schoolCard.policyNotes":
      return fields.schoolCard?.policyNotes;
    case "pitfallTags":
      return fields.pitfallTags;
    case "nearestMetro":
      return fields.nearestMetro;
  }
}

function applyMetroCache(
  db: HouseDb,
  communityId: string,
  fields: ParsedCommunityFields,
  selectedFields: WritableFieldKey[],
): boolean {
  if (!selectedFields.includes("nearestMetro") || fields.nearestMetro === undefined) {
    return false;
  }
  const hash = getDefaultWorkplaceHash(db);
  if (hash === null) return false;
  upsertNearestMetroCache(db, communityId, hash, fields.nearestMetro);
  return true;
}

function createCommunity(
  input: CommitRequestInput,
  db: HouseDb,
): ParseCommitResponse {
  const plate = findPlateRow(db, input.plateId);
  if (plate === undefined) {
    throw new AppError("INVALID_REFERENCE", `板块不存在：${input.plateId}`);
  }
  if (findCommunityByPlateAndName(db, input.plateId, input.name) !== undefined) {
    throw new AppError(
      "DUPLICATE_COMMUNITY",
      `同一板块下已存在小区：${input.name}`,
    );
  }

  const avgPriceSqm = input.fields.avgPriceSqm;
  if (avgPriceSqm === undefined) {
    throw new AppError("VALIDATION_ERROR", "新建小区必须提供小区均价");
  }

  const qualityScores: QualityScores = {};
  if (input.selectedFields.includes("qualityScores.plotRatio") && input.fields.qualityScores?.plotRatio !== undefined) {
    qualityScores.plotRatio = input.fields.qualityScores.plotRatio;
  }
  if (input.selectedFields.includes("qualityScores.parkingRatio") && input.fields.qualityScores?.parkingRatio !== undefined) {
    qualityScores.parkingRatio = input.fields.qualityScores.parkingRatio;
  }
  if (input.selectedFields.includes("qualityScores.propertyFee") && input.fields.qualityScores?.propertyFee !== undefined) {
    qualityScores.propertyFee = input.fields.qualityScores.propertyFee;
  }
  if (input.selectedFields.includes("qualityScores.heatingType") && input.fields.qualityScores?.heatingType !== undefined) {
    qualityScores.heatingType = input.fields.qualityScores.heatingType;
  }

  const schoolCard: SchoolCard = {};
  if (input.selectedFields.includes("schoolCard.zoneName") && input.fields.schoolCard?.zoneName !== undefined) {
    schoolCard.zoneName = input.fields.schoolCard.zoneName;
  }
  if (input.selectedFields.includes("schoolCard.riskTags") && input.fields.schoolCard?.riskTags !== undefined) {
    schoolCard.riskTags = input.fields.schoolCard.riskTags;
  }
  if (input.selectedFields.includes("schoolCard.schoolsSummary") && input.fields.schoolCard?.schoolsSummary !== undefined) {
    schoolCard.schoolsSummary = input.fields.schoolCard.schoolsSummary;
  }
  if (input.selectedFields.includes("schoolCard.policyNotes") && input.fields.schoolCard?.policyNotes !== undefined) {
    schoolCard.policyNotes = input.fields.schoolCard.policyNotes;
  }

  const inserted = insertCommunityRow(db, {
    id: `community-${randomUUID()}`,
    plateId: input.plateId,
    name: input.name,
    isBenchmark: true,
    lng: null,
    lat: null,
    coordSystem: "gcj02",
    avgPriceSqm,
    builtYear:
      input.selectedFields.includes("builtYear")
        ? input.fields.builtYear ?? null
        : null,
    buildingType:
      input.selectedFields.includes("buildingType")
        ? input.fields.buildingType ?? null
        : null,
    propertyType:
      input.selectedFields.includes("propertyType")
        ? input.fields.propertyType ?? null
        : null,
    qualityScores: Object.keys(qualityScores).length > 0 ? qualityScores : null,
    schoolCard: Object.keys(schoolCard).length > 0 ? schoolCard : null,
    pitfallTags:
      input.selectedFields.includes("pitfallTags") &&
      input.fields.pitfallTags !== undefined
        ? input.fields.pitfallTags
        : null,
    dataSource: "import",
  });

  const metroCacheUpdated = applyMetroCache(
    db,
    inserted.id,
    input.fields,
    input.selectedFields,
  );

  const skippedFields = input.selectedFields.filter(
    (field) => fieldValue(input.fields, field) === undefined,
  );
  const appliedFields = input.selectedFields.filter(
    (field) =>
      fieldValue(input.fields, field) !== undefined &&
      (field !== "nearestMetro" || metroCacheUpdated),
  );

  return {
    communityId: inserted.id,
    targetMode: "create",
    appliedFields,
    skippedFields,
    metroCacheUpdated,
  };
}

function updateCommunity(
  input: CommitRequestInput,
  db: HouseDb,
): ParseCommitResponse {
  const communityId = input.targetCommunityId;
  if (communityId === undefined) {
    throw new AppError("VALIDATION_ERROR", "更新小区时必须提供 targetCommunityId");
  }
  const row = findCommunityRow(db, communityId);
  if (row === undefined) {
    throw new AppError("NOT_FOUND", `小区不存在：${communityId}`);
  }
  if (row.plateId !== input.plateId) {
    throw new AppError("VALIDATION_ERROR", "目标小区不属于指定板块");
  }

  const values: Record<string, unknown> = {};
  const selected = new Set(input.selectedFields);

  if (selected.has("avgPriceSqm") && input.fields.avgPriceSqm !== undefined) {
    values.avgPriceSqm = input.fields.avgPriceSqm;
  }
  if (selected.has("builtYear") && input.fields.builtYear !== undefined) {
    values.builtYear = input.fields.builtYear;
  }
  if (selected.has("buildingType") && input.fields.buildingType !== undefined) {
    values.buildingType = input.fields.buildingType;
  }
  if (selected.has("propertyType") && input.fields.propertyType !== undefined) {
    values.propertyType = input.fields.propertyType;
  }

  const qualityKeys = [
    "plotRatio",
    "parkingRatio",
    "propertyFee",
    "heatingType",
  ] as const;
  let qualityChanged = false;
  const quality: QualityScores = { ...(row.qualityScores ?? {}) };
  for (const key of qualityKeys) {
    if (
      selected.has(`qualityScores.${key}` as WritableFieldKey) &&
      input.fields.qualityScores?.[key] !== undefined
    ) {
      (quality as Record<string, unknown>)[key] =
        input.fields.qualityScores[key];
      qualityChanged = true;
    }
  }
  if (qualityChanged) values.qualityScores = quality;

  const schoolKeys = ["zoneName", "schoolsSummary", "policyNotes"] as const;
  let schoolChanged = false;
  const schoolCard: SchoolCard = { ...(row.schoolCard ?? {}) };
  for (const key of schoolKeys) {
    if (
      selected.has(`schoolCard.${key}` as WritableFieldKey) &&
      input.fields.schoolCard?.[key] !== undefined
    ) {
      schoolCard[key] = input.fields.schoolCard[key];
      schoolChanged = true;
    }
  }
  if (
    selected.has("schoolCard.riskTags") &&
    input.fields.schoolCard?.riskTags !== undefined
  ) {
    const existing = row.schoolCard?.riskTags ?? [];
    schoolCard.riskTags =
      existing.length > 0
        ? dedupeUnion(existing, input.fields.schoolCard.riskTags)
        : input.fields.schoolCard.riskTags;
    schoolChanged = true;
  }
  if (schoolChanged) values.schoolCard = schoolCard;

  if (selected.has("pitfallTags") && input.fields.pitfallTags !== undefined) {
    const existing = row.pitfallTags ?? [];
    values.pitfallTags =
      existing.length > 0
        ? dedupeUnion(existing, input.fields.pitfallTags)
        : input.fields.pitfallTags;
  }

  updateCommunityRow(db, communityId, values);

  const metroCacheUpdated = applyMetroCache(
    db,
    communityId,
    input.fields,
    input.selectedFields,
  );

  const skippedFields = input.selectedFields.filter(
    (field) => fieldValue(input.fields, field) === undefined,
  );
  const appliedFields = input.selectedFields.filter(
    (field) =>
      fieldValue(input.fields, field) !== undefined &&
      (field !== "nearestMetro" || metroCacheUpdated),
  );

  return {
    communityId,
    targetMode: "update",
    appliedFields,
    skippedFields,
    metroCacheUpdated,
  };
}

/** 唯一写入口：单 SQLite 事务内完成 create/update（含可选地铁缓存局部更新）。 */
export function commitParse(
  input: CommitRequestInput,
  db: HouseDb,
): ParseCommitResponse {
  try {
    return db.transaction((tx) =>
      input.targetMode === "create"
        ? createCommunity(input, tx)
        : updateCommunity(input, tx),
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "DUPLICATE_COMMUNITY",
        `同一板块下已存在小区：${input.name}`,
      );
    }
    throw error;
  }
}
