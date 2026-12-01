import { and, eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  communities,
  type CommunityRow,
} from "../../lib/db/schema";
import type {
  CommunityDTO,
  CommunitySummary,
  CommunityDataSource,
} from "../../lib/scoring/types";

export function toCommunityDTO(row: CommunityRow): CommunityDTO {
  return {
    id: row.id,
    plateId: row.plateId,
    name: row.name,
    isBenchmark: row.isBenchmark,
    lng: row.lng,
    lat: row.lat,
    coordSystem: "gcj02",
    avgPriceSqm: row.avgPriceSqm,
    builtYear: row.builtYear,
    buildingType: row.buildingType,
    propertyType: row.propertyType,
    qualityScores: row.qualityScores,
    schoolCard: row.schoolCard,
    pitfallTags: row.pitfallTags,
    dataSource: row.dataSource as CommunityDataSource,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toCommunitySummary(row: CommunityRow): CommunitySummary {
  return {
    id: row.id,
    plateId: row.plateId,
    name: row.name,
    isBenchmark: row.isBenchmark,
    avgPriceSqm: row.avgPriceSqm,
    builtYear: row.builtYear,
    dataSource: row.dataSource as CommunityDataSource,
  };
}

export function findCommunityRow(
  db: HouseDb,
  id: string,
): CommunityRow | undefined {
  return db.select().from(communities).where(eq(communities.id, id)).all()[0];
}

export function findCommunity(
  db: HouseDb,
  id: string,
): CommunityDTO | undefined {
  const row = findCommunityRow(db, id);
  return row === undefined ? undefined : toCommunityDTO(row);
}

export function listCommunityRows(db: HouseDb): CommunityRow[] {
  return db.select().from(communities).orderBy(communities.name).all();
}

export function listCommunityRowsByPlate(
  db: HouseDb,
  plateId: string,
  benchmarksOnly = false,
): CommunityRow[] {
  const where = benchmarksOnly
    ? and(eq(communities.plateId, plateId), eq(communities.isBenchmark, true))
    : eq(communities.plateId, plateId);
  return db.select().from(communities).where(where).orderBy(communities.name).all();
}

export function listCommunitySummariesByPlate(
  db: HouseDb,
  plateId: string,
): CommunitySummary[] {
  return listCommunityRowsByPlate(db, plateId, true).map(toCommunitySummary);
}

export function countBenchmarksByPlate(db: HouseDb, plateId: string): number {
  return listCommunityRowsByPlate(db, plateId, true).length;
}

export function insertCommunityRow(
  db: HouseDb,
  values: typeof communities.$inferInsert,
): CommunityRow {
  return db.insert(communities).values(values).returning().all()[0];
}

export function updateCommunityRow(
  db: HouseDb,
  id: string,
  values: Partial<typeof communities.$inferInsert>,
): CommunityRow | undefined {
  return db
    .update(communities)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(communities.id, id))
    .returning()
    .all()[0];
}
