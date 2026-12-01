import { randomUUID } from "node:crypto";
import { getDb, type HouseDb } from "../../lib/db/client";
import type { CommunityDTO } from "../../lib/scoring/types";
import {
  communityCreateSchema,
  communityUpdateSchema,
  type CommunityCreateInput,
  type CommunityUpdateInput,
} from "../../lib/validation/community";
import { AppError } from "../errors";
import { parseInput } from "../parse";
import {
  findCommunityRow,
  insertCommunityRow,
  toCommunityDTO,
  updateCommunityRow,
} from "../repositories/community-repository";
import { findPlateRow } from "../repositories/plate-repository";

function isUniqueConstraintError(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string };
  return (
    candidate.code === "SQLITE_CONSTRAINT_UNIQUE" ||
    (candidate.message?.includes("UNIQUE constraint failed") ?? false) ||
    (candidate.message?.includes("UNIQUE constraint") ?? false)
  );
}

function ensurePlateExists(db: HouseDb, plateId: string): void {
  if (findPlateRow(db, plateId) === undefined) {
    throw new AppError("INVALID_REFERENCE", `板块不存在：${plateId}`);
  }
}

export function createCommunity(
  input: CommunityCreateInput,
  db: HouseDb = getDb(),
): CommunityDTO {
  const parsed = parseInput(communityCreateSchema, input);
  ensurePlateExists(db, parsed.plateId);

  try {
    const row = insertCommunityRow(db, {
      id: `community-${randomUUID()}`,
      plateId: parsed.plateId,
      name: parsed.name,
      isBenchmark: parsed.isBenchmark ?? true,
      lng: parsed.lng ?? null,
      lat: parsed.lat ?? null,
      coordSystem: "gcj02",
      avgPriceSqm: parsed.avgPriceSqm,
      builtYear: parsed.builtYear ?? null,
      buildingType: parsed.buildingType ?? null,
      propertyType: parsed.propertyType ?? null,
      qualityScores: parsed.qualityScores ?? null,
      schoolCard: parsed.schoolCard ?? null,
      pitfallTags:
        parsed.pitfallTags === undefined ? null : parsed.pitfallTags,
      dataSource: "manual",
    });
    return toCommunityDTO(row);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "DUPLICATE_COMMUNITY",
        `同一板块下已存在小区：${parsed.name}`,
      );
    }
    throw error;
  }
}

export function updateCommunity(
  id: string,
  patch: CommunityUpdateInput,
  db: HouseDb = getDb(),
): CommunityDTO {
  const parsed = parseInput(communityUpdateSchema, patch);
  const row = findCommunityRow(db, id);
  if (row === undefined) {
    throw new AppError("NOT_FOUND", `小区不存在：${id}`);
  }
  if (parsed.plateId !== undefined) {
    ensurePlateExists(db, parsed.plateId);
  }

  const existing = toCommunityDTO(row);
  const finalLng = parsed.lng !== undefined ? parsed.lng : existing.lng;
  const finalLat = parsed.lat !== undefined ? parsed.lat : existing.lat;
  if (
    (finalLng !== null && finalLat === null) ||
    (finalLng === null && finalLat !== null)
  ) {
    throw new AppError("VALIDATION_ERROR", "lng 与 lat 必须同时存在或同时留空");
  }

  const values: Record<string, unknown> = {};
  if (parsed.name !== undefined) values.name = parsed.name;
  if (parsed.plateId !== undefined) values.plateId = parsed.plateId;
  if (parsed.avgPriceSqm !== undefined) values.avgPriceSqm = parsed.avgPriceSqm;
  if (parsed.isBenchmark !== undefined) values.isBenchmark = parsed.isBenchmark;
  if (parsed.lng !== undefined) values.lng = parsed.lng;
  if (parsed.lat !== undefined) values.lat = parsed.lat;
  if (parsed.builtYear !== undefined) values.builtYear = parsed.builtYear;
  if (parsed.buildingType !== undefined) values.buildingType = parsed.buildingType;
  if (parsed.propertyType !== undefined) values.propertyType = parsed.propertyType;
  if (parsed.qualityScores !== undefined) values.qualityScores = parsed.qualityScores;
  if (parsed.schoolCard !== undefined) values.schoolCard = parsed.schoolCard;
  if (parsed.pitfallTags !== undefined) values.pitfallTags = parsed.pitfallTags;
  values.coordSystem = "gcj02";

  try {
    const updated = updateCommunityRow(db, id, values);
    if (updated === undefined) {
      throw new AppError("NOT_FOUND", `小区不存在：${id}`);
    }
    return toCommunityDTO(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "DUPLICATE_COMMUNITY",
        `同一板块下已存在小区：${parsed.name ?? existing.name}`,
      );
    }
    throw error;
  }
}
