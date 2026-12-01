import { eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  districts,
  plates,
  type DistrictRow,
  type PlateRow,
} from "../../lib/db/schema";
import type { PlateDTO } from "../../lib/scoring/types";

export function toPlateDTO(row: PlateRow): PlateDTO {
  return {
    id: row.id,
    districtId: row.districtId,
    name: row.name,
    centerLng: row.centerLng,
    centerLat: row.centerLat,
    coordSystem: "gcj02",
    avgPriceSqm: row.avgPriceSqm,
    potentialScores: row.potentialScores,
    schoolCardDefault: row.schoolCardDefault,
    tags: row.tags,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listPlateRows(db: HouseDb): PlateRow[] {
  return db.select().from(plates).orderBy(plates.name).all();
}

export function findPlateRow(db: HouseDb, id: string): PlateRow | undefined {
  return db.select().from(plates).where(eq(plates.id, id)).all()[0];
}

export function findPlate(db: HouseDb, id: string): PlateDTO | undefined {
  const row = findPlateRow(db, id);
  return row === undefined ? undefined : toPlateDTO(row);
}

export function listDistrictRows(db: HouseDb): DistrictRow[] {
  return db.select().from(districts).orderBy(districts.name).all();
}

export function findDistrictRow(
  db: HouseDb,
  id: string,
): DistrictRow | undefined {
  return db.select().from(districts).where(eq(districts.id, id)).all()[0];
}
