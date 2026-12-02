import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  communities,
  geoEnrichmentCache,
  plates,
  type CommunityRow,
  type GeoCacheRow,
  type PlateRow,
} from "../../lib/db/schema";
import { DEFAULT_PROFILE_ID } from "../../lib/scoring/constants";
import { createWorkplaceHash } from "../../lib/scoring/workplace-hash";
import type {
  CommunityDataSource,
  NearestMetro,
} from "../../lib/scoring/types";
import type { ExistingCommunitySnapshot } from "../../lib/parser/types";
import { findProfile } from "./profile-repository";

export function toExistingCommunitySnapshot(
  row: CommunityRow,
): ExistingCommunitySnapshot {
  return {
    id: row.id,
    plateId: row.plateId,
    name: row.name,
    dataSource: row.dataSource as CommunityDataSource,
    avgPriceSqm: row.avgPriceSqm,
    builtYear: row.builtYear,
    buildingType: row.buildingType,
    propertyType: row.propertyType,
    qualityScores: row.qualityScores,
    schoolCard: row.schoolCard,
    pitfallTags: row.pitfallTags,
  };
}

/** 按板块名称/别名匹配：支持 `酒仙桥/将台` 这类以斜杠分列的库内名称。 */
export function findPlateRowsByHint(db: HouseDb, hint: string): PlateRow[] {
  const normalized = hint.trim();
  if (normalized.length === 0) return [];
  return db
    .select()
    .from(plates)
    .orderBy(plates.name)
    .all()
    .filter((row) => {
      if (row.name === normalized) return true;
      if (row.name.includes(normalized)) return true;
      return row.name
        .split("/")
        .some((alias) => alias.trim() === normalized);
    });
}

export function findCommunityRowsByName(db: HouseDb, name: string): CommunityRow[] {
  const normalized = name.trim();
  if (normalized.length === 0) return [];
  return db
    .select()
    .from(communities)
    .where(eq(communities.name, normalized))
    .all();
}

export function findCommunityByPlateAndName(
  db: HouseDb,
  plateId: string,
  name: string,
): CommunityRow | undefined {
  return db
    .select()
    .from(communities)
    .where(
      and(eq(communities.plateId, plateId), eq(communities.name, name.trim())),
    )
    .all()[0];
}

export function findGeoCacheRowForCommunity(
  db: HouseDb,
  communityId: string,
  workplaceHash: string,
): GeoCacheRow | undefined {
  return db
    .select()
    .from(geoEnrichmentCache)
    .where(
      and(
        eq(geoEnrichmentCache.targetType, "community"),
        eq(geoEnrichmentCache.targetId, communityId),
        eq(geoEnrichmentCache.workplaceHash, workplaceHash),
      ),
    )
    .all()[0];
}

/** 默认画像当前工作地缓存键；画像缺失时返回 null（预览不使用其它画像）。 */
export function getDefaultWorkplaceHash(db: HouseDb): string | null {
  const profile = findProfile(db, DEFAULT_PROFILE_ID);
  if (profile === undefined) return null;
  return createWorkplaceHash(profile.workplaces);
}

/**
 * 局部更新最近地铁缓存：已有行只改 nearestMetro/fetchedAt/updatedAt（以及 fallback→manual），
 * 保留 commuteResult 与 poiSummary；无行才新建 manual 行。
 */
export function upsertNearestMetroCache(
  db: HouseDb,
  communityId: string,
  workplaceHash: string,
  nearestMetro: NearestMetro,
): boolean {
  const existing = findGeoCacheRowForCommunity(db, communityId, workplaceHash);
  const now = Date.now();

  if (existing !== undefined) {
    db.update(geoEnrichmentCache)
      .set({
        nearestMetro,
        source: existing.source === "amap" || existing.source === "manual"
          ? existing.source
          : "manual",
        fetchedAt: now,
        updatedAt: now,
      })
      .where(eq(geoEnrichmentCache.id, existing.id))
      .run();
    return true;
  }

  db.insert(geoEnrichmentCache)
    .values({
      id: `geo-${randomUUID()}`,
      targetType: "community",
      targetId: communityId,
      workplaceHash,
      source: "manual",
      commuteResult: null,
      nearestMetro,
      poiSummary: null,
      fetchedAt: now,
    })
    .run();
  return true;
}
