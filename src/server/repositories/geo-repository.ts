import { and, eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  geoEnrichmentCache,
  type GeoCacheRow,
} from "../../lib/db/schema";
import type { GeoCachePayload, GeoSource } from "../../lib/scoring/types";

export function findGeoCacheRow(
  db: HouseDb,
  targetType: "plate" | "community",
  targetId: string,
  workplaceHash: string,
): GeoCacheRow | undefined {
  return db
    .select()
    .from(geoEnrichmentCache)
    .where(
      and(
        eq(geoEnrichmentCache.targetType, targetType),
        eq(geoEnrichmentCache.targetId, targetId),
        eq(geoEnrichmentCache.workplaceHash, workplaceHash),
      ),
    )
    .all()[0];
}

export function toGeoPayload(row: GeoCacheRow | undefined): GeoCachePayload {
  if (row === undefined) {
    return {
      source: null,
      commuteResult: null,
      nearestMetro: null,
      poiSummary: null,
    };
  }
  const source: GeoSource =
    row.source === "amap" || row.source === "manual" ? row.source : "fallback";
  return {
    source,
    commuteResult: row.commuteResult,
    nearestMetro: row.nearestMetro,
    poiSummary: row.poiSummary,
  };
}

export function getGeoPayload(
  db: HouseDb,
  targetType: "plate" | "community",
  targetId: string,
  workplaceHash: string,
): GeoCachePayload {
  return toGeoPayload(findGeoCacheRow(db, targetType, targetId, workplaceHash));
}

export function insertGeoCacheRow(
  db: HouseDb,
  values: typeof geoEnrichmentCache.$inferInsert,
): GeoCacheRow {
  return db.insert(geoEnrichmentCache).values(values).returning().all()[0];
}

export interface GeoCacheSummary {
  workplaceHash: string;
  rowCount: number;
  source: GeoSource | null;
}

export function getGeoCacheSummaryByHash(
  db: HouseDb,
  workplaceHash: string,
): GeoCacheSummary {
  const rows = db
    .select()
    .from(geoEnrichmentCache)
    .where(eq(geoEnrichmentCache.workplaceHash, workplaceHash))
    .all();

  const firstSource = rows[0]?.source;
  const source: GeoSource | null =
    firstSource === "amap" || firstSource === "manual" || firstSource === "fallback"
      ? firstSource
      : null;

  return {
    workplaceHash,
    rowCount: rows.length,
    source,
  };
}
