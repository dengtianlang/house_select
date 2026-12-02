import type { HouseDb } from "../../lib/db/client";
import { DEFAULT_PROFILE_ID } from "../../lib/scoring/constants";
import { createWorkplaceHash } from "../../lib/scoring/workplace-hash";
import type { ManualGeoResponse } from "../../lib/geo/contracts";
import {
  manualGeoPatchSchema,
  type ManualGeoPatchInput,
} from "../../lib/validation/geo-enrichment";
import { AppError } from "../errors";
import { parseInput } from "../parse";
import {
  findGeoCacheRow,
  mergeGeoPayload,
  toGeoPayload,
  upsertGeoCacheRow,
} from "../repositories/geo-repository";
import { findPlateRow } from "../repositories/plate-repository";
import { findCommunityRow } from "../repositories/community-repository";
import { getProfile } from "./profile-service";

/**
 * 手工校准板块/小区的通勤、地铁与 POI 数据。
 * 仅写入 geo_enrichment_cache，未提供的字段保留缓存中的旧值，来源标记为 manual。
 */
export function applyManualGeoPatch(
  input: ManualGeoPatchInput,
  db: HouseDb,
  options?: { profileId?: string },
): ManualGeoResponse {
  const parsed = parseInput(manualGeoPatchSchema, input);

  // 先确认目标存在，并取到数据库中的真实名称用于响应。
  let targetName: string;
  if (parsed.targetType === "plate") {
    const plate = findPlateRow(db, parsed.targetId);
    if (plate === undefined) {
      throw new AppError("NOT_FOUND", `板块不存在：${parsed.targetId}`);
    }
    targetName = plate.name;
  } else {
    const community = findCommunityRow(db, parsed.targetId);
    if (community === undefined) {
      throw new AppError("NOT_FOUND", `小区不存在：${parsed.targetId}`);
    }
    targetName = community.name;
  }

  const profile = getProfile(options?.profileId ?? DEFAULT_PROFILE_ID, db);
  const workplaceHash = createWorkplaceHash(profile.workplaces);

  // 读取当前缓存载荷：缺失时为空载荷，合并时不会误覆盖未提供的字段。
  const current = toGeoPayload(
    findGeoCacheRow(db, parsed.targetType, parsed.targetId, workplaceHash),
  );

  const merged = mergeGeoPayload(current, {
    commuteResult: parsed.commuteResult,
    nearestMetro: parsed.nearestMetro,
    poiSummary: parsed.poiSummary,
  });

  upsertGeoCacheRow(db, {
    id: `geo-${workplaceHash}-${parsed.targetType}-${parsed.targetId}`,
    targetType: parsed.targetType,
    targetId: parsed.targetId,
    workplaceHash,
    source: "manual",
    commuteResult: merged.commuteResult,
    nearestMetro: merged.nearestMetro,
    poiSummary: merged.poiSummary,
    fetchedAt: Date.now(),
  });

  return {
    targetType: parsed.targetType,
    targetId: parsed.targetId,
    targetName,
    source: "manual",
    commuteResult: merged.commuteResult,
    nearestMetro: merged.nearestMetro,
    poiSummary: merged.poiSummary,
  };
}
