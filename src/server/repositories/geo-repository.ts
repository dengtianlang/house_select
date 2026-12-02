import { and, eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  communities,
  districts,
  geoEnrichmentCache,
  plates,
  type GeoCacheRow,
} from "../../lib/db/schema";
import type {
  CommuteResult,
  GeoCachePayload,
  GeoSource,
  NearestMetro,
  PoiSummary,
} from "../../lib/scoring/types";

/** 待补全的地理目标：板块或标杆小区，坐标始终为 GCJ-02。 */
export interface GeoTargetDescriptor {
  targetType: "plate" | "community";
  targetId: string;
  targetName: string;
  plateId: string;
  plateName: string;
  districtId: string;
  districtName: string;
  lng: number;
  lat: number;
  /** 板块使用自身中心；小区缺坐标时回退板块中心。 */
  coordinateSource: "community" | "plate_center";
}

/** 手工校准可编辑载荷（未提供的字段保持不变）。 */
export interface GeoPayloadPatch {
  commuteResult?: CommuteResult;
  nearestMetro?: NearestMetro;
  poiSummary?: PoiSummary;
}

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

/** 读取指定 workplaceHash 下的全部缓存行。 */
export function listGeoCacheRows(
  db: HouseDb,
  workplaceHash: string,
): GeoCacheRow[] {
  return db
    .select()
    .from(geoEnrichmentCache)
    .where(eq(geoEnrichmentCache.workplaceHash, workplaceHash))
    .all();
}

interface PlateTargetRow {
  plate: typeof plates.$inferSelect;
  districtName: string;
}

function listPlateTargetRows(db: HouseDb): PlateTargetRow[] {
  return db
    .select({ plate: plates, districtName: districts.name })
    .from(plates)
    .innerJoin(districts, eq(plates.districtId, districts.id))
    .orderBy(plates.name)
    .all();
}

/**
 * 展开补全目标：全部板块（中心点）+ 全部标杆小区。
 * 小区缺坐标时回退所属板块中心，并标记 coordinateSource。
 */
export function listGeoTargets(db: HouseDb): GeoTargetDescriptor[] {
  const plateRows = listPlateTargetRows(db);
  const targets: GeoTargetDescriptor[] = [];
  const plateCenters = new Map<
    string,
    {
      name: string;
      districtId: string;
      districtName: string;
      lng: number;
      lat: number;
    }
  >();

  for (const { plate, districtName } of plateRows) {
    plateCenters.set(plate.id, {
      name: plate.name,
      districtId: plate.districtId,
      districtName,
      lng: plate.centerLng,
      lat: plate.centerLat,
    });
    targets.push({
      targetType: "plate",
      targetId: plate.id,
      targetName: plate.name,
      plateId: plate.id,
      plateName: plate.name,
      districtId: plate.districtId,
      districtName,
      lng: plate.centerLng,
      lat: plate.centerLat,
      coordinateSource: "plate_center",
    });
  }

  const communityRows = db
    .select()
    .from(communities)
    .where(eq(communities.isBenchmark, true))
    .orderBy(communities.name)
    .all();

  for (const community of communityRows) {
    const center = plateCenters.get(community.plateId);
    if (center === undefined) continue;

    const hasOwnCoordinate =
      typeof community.lng === "number" &&
      Number.isFinite(community.lng) &&
      typeof community.lat === "number" &&
      Number.isFinite(community.lat);

    targets.push({
      targetType: "community",
      targetId: community.id,
      targetName: community.name,
      plateId: community.plateId,
      plateName: center.name,
      districtId: center.districtId,
      districtName: center.districtName,
      lng: hasOwnCoordinate ? community.lng! : center.lng,
      lat: hasOwnCoordinate ? community.lat! : center.lat,
      coordinateSource: hasOwnCoordinate ? "community" : "plate_center",
    });
  }

  return targets;
}

/**
 * 按 (targetType, targetId, workplaceHash) 唯一键写入缓存；冲突时更新载荷并保留原 id。
 */
export function upsertGeoCacheRow(
  db: HouseDb,
  values: typeof geoEnrichmentCache.$inferInsert,
): GeoCacheRow {
  const row = db
    .insert(geoEnrichmentCache)
    .values(values)
    .onConflictDoUpdate({
      target: [
        geoEnrichmentCache.targetType,
        geoEnrichmentCache.targetId,
        geoEnrichmentCache.workplaceHash,
      ],
      set: {
        source: values.source,
        commuteResult: values.commuteResult ?? null,
        nearestMetro: values.nearestMetro ?? null,
        poiSummary: values.poiSummary ?? null,
        fetchedAt: values.fetchedAt ?? Date.now(),
        updatedAt: Date.now(),
      },
    })
    .returning()
    .all()[0];

  return row;
}

function mergeCommuteResult(
  current: CommuteResult | null,
  patch: CommuteResult,
): CommuteResult {
  const existing = current?.workplaces ?? [];
  const patchById = new Map(
    patch.workplaces.map((workplace) => [workplace.workplaceId, workplace]),
  );
  const existingIds = new Set(existing.map((workplace) => workplace.workplaceId));

  const workplaces = existing.map((workplace) => {
    const replacement = patchById.get(workplace.workplaceId);
    return replacement === undefined
      ? { ...workplace }
      : { workplaceId: replacement.workplaceId, minutes: replacement.minutes };
  });

  for (const workplace of patch.workplaces) {
    if (!existingIds.has(workplace.workplaceId)) {
      workplaces.push({
        workplaceId: workplace.workplaceId,
        minutes: workplace.minutes,
      });
    }
  }

  const origin =
    patch.origin !== undefined ? patch.origin : current?.origin;

  return origin === undefined ? { workplaces } : { workplaces, origin };
}

/**
 * 手工校准载荷合并：
 * - commuteResult 按 workplaceId 合并（未提供的工作地保留旧值）；
 * - nearestMetro / poiSummary 提供时整体替换，未提供保留旧值。
 */
export function mergeGeoPayload(
  current: GeoCachePayload,
  patch: GeoPayloadPatch,
): GeoCachePayload {
  return {
    source: current.source,
    commuteResult:
      patch.commuteResult === undefined
        ? current.commuteResult
        : mergeCommuteResult(current.commuteResult, patch.commuteResult),
    nearestMetro:
      patch.nearestMetro === undefined ? current.nearestMetro : patch.nearestMetro,
    poiSummary:
      patch.poiSummary === undefined ? current.poiSummary : patch.poiSummary,
  };
}
