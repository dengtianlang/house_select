import type { HouseDb } from "../db/client";
import {
  communities,
  districts,
  geoEnrichmentCache,
  plates,
  userProfiles,
} from "../db/schema";
import { commuteResultSchema, nearestMetroSchema, poiSummarySchema } from "../validation/geo";
import { latSchema, lngSchema } from "../validation/common";
import { userProfileSchema } from "../validation/profile";
import { toUserProfileDTO } from "../../server/repositories/profile-repository";
import { SEED_COMMUNITIES } from "./communities";
import { SEED_PLATES } from "./plates";
import { DEFAULT_WORKPLACE_HASH } from "./profile-and-geo";
import { getSeedCounts, type SeedCounts } from "./seed";

export interface SeedValidationCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface SeedValidationReport {
  ok: boolean;
  counts: SeedCounts;
  checks: SeedValidationCheck[];
}

function push(
  checks: SeedValidationCheck[],
  name: string,
  ok: boolean,
  detail: string,
): void {
  checks.push({ name, ok, detail });
}

export function validateSeed(db: HouseDb): SeedValidationReport {
  const checks: SeedValidationCheck[] = [];
  const counts = getSeedCounts(db);

  push(checks, "行政区数量", counts.districts === 6, `实际 ${counts.districts} / 期望 6`);
  push(checks, "板块数量", counts.plates === 18, `实际 ${counts.plates} / 期望 18`);
  push(
    checks,
    "标杆小区数量 ≥ 40",
    counts.communities >= 40,
    `实际 ${counts.communities}`,
  );
  push(checks, "默认画像存在", counts.profiles >= 1, `实际 ${counts.profiles}`);
  push(
    checks,
    "fallback 缓存数量",
    counts.geoCaches === 69,
    `实际 ${counts.geoCaches} / 期望 69`,
  );

  const plateRows = db.select().from(plates).all();
  const communityRows = db.select().from(communities).all();
  const districtRows = db.select().from(districts).all();
  const profileRows = db.select().from(userProfiles).all();
  const geoRows = db.select().from(geoEnrichmentCache).all();

  const districtIds = new Set(districtRows.map((row) => row.id));
  const plateIds = new Set(plateRows.map((row) => row.id));

  const badDistricts = plateRows.filter(
    (row) => !districtIds.has(row.districtId),
  );
  push(
    checks,
    "板块行政区外键",
    badDistricts.length === 0,
    badDistricts.length === 0
      ? "全部有效"
      : `无效：${badDistricts.map((row) => row.id).join(", ")}`,
  );

  const badCommunities = communityRows.filter(
    (row) => !plateIds.has(row.plateId),
  );
  push(
    checks,
    "小区板块外键",
    badCommunities.length === 0,
    badCommunities.length === 0
      ? "全部有效"
      : `无效：${badCommunities.map((row) => row.id).join(", ")}`,
  );

  const badPlateCoords = plateRows.filter(
    (row) =>
      !lngSchema.safeParse(row.centerLng).success ||
      !latSchema.safeParse(row.centerLat).success ||
      row.coordSystem !== "gcj02",
  );
  push(
    checks,
    "板块中心点 GCJ-02 / 北京边界",
    badPlateCoords.length === 0,
    badPlateCoords.length === 0
      ? "全部合法"
      : `越界：${badPlateCoords.map((row) => row.id).join(", ")}`,
  );

  const badCommunityCoords = communityRows.filter((row) => {
    const lngOk = row.lng === null || lngSchema.safeParse(row.lng).success;
    const latOk = row.lat === null || latSchema.safeParse(row.lat).success;
    return !lngOk || !latOk || row.coordSystem !== "gcj02";
  });
  push(
    checks,
    "小区坐标 GCJ-02 / 北京边界",
    badCommunityCoords.length === 0,
    badCommunityCoords.length === 0
      ? "全部合法"
      : `越界：${badCommunityCoords.map((row) => row.id).join(", ")}`,
  );

  const profile = profileRows[0];
  const profileParse =
    profile === undefined
      ? { success: false as const }
      : userProfileSchema.safeParse(toUserProfileDTO(profile));
  const badWorkplaces = profile
    ? profile.workplaces.filter(
        (workplace) =>
          !lngSchema.safeParse(workplace.lng).success ||
          !latSchema.safeParse(workplace.lat).success,
      )
    : [];
  push(
    checks,
    "默认画像与工作地坐标",
    profile !== undefined && profileParse.success && badWorkplaces.length === 0,
    profile === undefined
      ? "缺少默认画像"
      : badWorkplaces.length > 0
        ? `越界工作地：${badWorkplaces.map((workplace) => workplace.name).join(", ")}`
        : "画像结构合法",
  );

  const benchmarkCountsByPlate = new Map<string, number>();
  for (const community of communityRows) {
    if (community.isBenchmark) {
      benchmarkCountsByPlate.set(
        community.plateId,
        (benchmarkCountsByPlate.get(community.plateId) ?? 0) + 1,
      );
    }
  }
  const badBenchmarkCounts = plateRows.filter((row) => {
    const count = benchmarkCountsByPlate.get(row.id) ?? 0;
    return count < 2 || count > 4;
  });
  push(
    checks,
    "每个板块 2–4 个标杆小区",
    badBenchmarkCounts.length === 0,
    badBenchmarkCounts.length === 0
      ? "全部满足"
      : `不满足：${badBenchmarkCounts
          .map((row) => `${row.id}=${benchmarkCountsByPlate.get(row.id) ?? 0}`)
          .join(", ")}`,
  );

  const focusedPlateIds = new Set(
    SEED_PLATES.filter((plate) => !["plate-qinghe", "plate-lize", "plate-yizhuang"].includes(plate.id)).map(
      (plate) => plate.id,
    ),
  );
  const badFocusedCounts = [...focusedPlateIds].filter((plateId) => {
    const count = benchmarkCountsByPlate.get(plateId) ?? 0;
    return count < 2 || count > 4;
  });
  push(
    checks,
    "精耕板块标杆数",
    badFocusedCounts.length === 0,
    badFocusedCounts.length === 0
      ? "全部满足"
      : `不满足：${badFocusedCounts.join(", ")}`,
  );

  const seedCommunityIds = new Set(SEED_COMMUNITIES.map((item) => item.id));
  const missingSeedCommunities = [...seedCommunityIds].filter(
    (id) => !communityRows.some((row) => row.id === id),
  );
  push(
    checks,
    "种子小区完整性",
    missingSeedCommunities.length === 0,
    missingSeedCommunities.length === 0
      ? `全部 ${seedCommunityIds.size} 个存在`
      : `缺失：${missingSeedCommunities.join(", ")}`,
  );

  const geoBadSource = geoRows.filter((row) => row.source !== "fallback");
  push(
    checks,
    "缓存来源 fallback",
    geoBadSource.length === 0,
    geoBadSource.length === 0 ? "全部 fallback" : `${geoBadSource.length} 条非 fallback`,
  );

  const geoBadWorkplaces = geoRows.filter((row) => {
    const parsed = commuteResultSchema.safeParse(row.commuteResult);
    if (!parsed.success) return true;
    const ids = new Set(parsed.data.workplaces.map((entry) => entry.workplaceId));
    return !ids.has("wp-wangjing") || !ids.has("wp-guomao");
  });
  push(
    checks,
    "缓存包含两个默认工作地耗时",
    geoBadWorkplaces.length === 0,
    geoBadWorkplaces.length === 0 ? "全部包含" : `${geoBadWorkplaces.length} 条缺失`,
  );

  const geoBadMetro = geoRows.filter(
    (row) => !nearestMetroSchema.safeParse(row.nearestMetro).success,
  );
  push(
    checks,
    "缓存地铁数据",
    geoBadMetro.length === 0,
    geoBadMetro.length === 0 ? "全部合法" : `${geoBadMetro.length} 条缺失/非法`,
  );

  const geoBadPoi = geoRows.filter(
    (row) => !poiSummarySchema.safeParse(row.poiSummary).success,
  );
  push(
    checks,
    "缓存 POI 数据",
    geoBadPoi.length === 0,
    geoBadPoi.length === 0 ? "全部合法" : `${geoBadPoi.length} 条缺失/非法`,
  );

  const badHash = geoRows.filter(
    (row) => row.workplaceHash !== DEFAULT_WORKPLACE_HASH,
  );
  push(
    checks,
    "默认 workplace_hash 一致",
    badHash.length === 0,
    badHash.length === 0 ? "一致" : `${badHash.length} 条不一致`,
  );

  return {
    ok: checks.every((check) => check.ok),
    counts,
    checks,
  };
}
