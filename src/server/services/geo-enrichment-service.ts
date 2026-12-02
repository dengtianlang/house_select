/**
 * 地理数据补全服务。
 *
 * 职责：
 * - 汇总当前画像（workplaceHash）下的地理缓存覆盖状态；
 * - 在单进程运行锁保护下批量补全板块/标杆小区；
 * - 有高德 Key 且自动模式时调用高德，无 Key 或 fallback_only 时生成本地估算；
 * - 逐目标汇报结果，遇到全局高德错误立即中止剩余目标。
 *
 * 本模块不读取环境变量、不直接发起网络请求，所有高德调用均经由注入的
 * `AmapClient`（由 `src/server/amap/**` 白名单边界负责）。
 */

import type { HouseDb } from "../../lib/db/client";
import type { GeoCacheRow } from "../../lib/db/schema";
import {
  estimateCommute,
  withOrigin,
} from "../../lib/geo/fallback-estimator";
import type {
  CoordinateSource,
  EnrichmentItemResult,
  EnrichmentRequest,
  EnrichmentRunResult,
  GeoStatusCounts,
  GeoStatusResponse,
  GeoTargetStatus,
  LngLat,
} from "../../lib/geo/contracts";
import type {
  CommuteResult,
  GeoSource,
  NearestMetro,
  PoiSummary,
  Workplace,
} from "../../lib/scoring/types";
import { DEFAULT_PROFILE_ID } from "../../lib/scoring/constants";
import { createWorkplaceHash } from "../../lib/scoring/workplace-hash";
import { enrichmentRequestSchema } from "../../lib/validation/geo-enrichment";
import { getAmapMode, hasAmapWebServiceKey } from "../amap/config";
import { getDefaultAmapClient, type AmapClient } from "../amap/client";
import { AmapError, isGlobalAmapError } from "../amap/errors";
import {
  findNearestMetroPoi,
  normalizeDrivingMinutes,
  normalizeNearestMetro,
  normalizePoiSummary,
  normalizeTransitMinutes,
} from "../amap/normalizers";
import { AppError } from "../errors";
import { parseInput } from "../parse";
import {
  findGeoCacheRow,
  listGeoCacheRows,
  listGeoTargets,
  upsertGeoCacheRow,
  type GeoTargetDescriptor,
} from "../repositories/geo-repository";
import { findPlateRow } from "../repositories/plate-repository";
import { getProfile } from "./profile-service";

/** 单进程内是否已有补全任务在运行。 */
let enrichmentInProgress = false;

/** 当前是否有补全任务在运行（供状态接口展示 inProgress）。 */
export function isGeoEnrichmentInProgress(): boolean {
  return enrichmentInProgress;
}

/** 仅供测试重置模块级运行锁，避免用例之间互相污染。 */
export function resetGeoEnrichmentStateForTests(): void {
  enrichmentInProgress = false;
}

/** 读取缓存行的来源；未知来源按本地估算归一，缺失行返回 null。 */
function normalizeRowSource(row: GeoCacheRow | undefined): GeoSource | null {
  if (row === undefined) return null;
  if (row.source === "amap" || row.source === "manual") return row.source;
  return "fallback";
}

/** 目标与缓存行的复合键，避免不同 targetType 下同名 id 冲突。 */
function targetKey(targetType: string, targetId: string): string {
  return JSON.stringify([targetType, targetId]);
}

/** 目标缓存行主键。 */
function buildCacheId(
  workplaceHash: string,
  target: Pick<GeoTargetDescriptor, "targetType" | "targetId">,
): string {
  return `geo-${workplaceHash}-${target.targetType}-${target.targetId}`;
}

/** 汇总当前画像下的地理数据覆盖状态。 */
export function getGeoStatus(
  db: HouseDb,
  options?: { profileId?: string; includeTargets?: boolean },
): GeoStatusResponse {
  const profileId = options?.profileId ?? DEFAULT_PROFILE_ID;
  const profile = getProfile(profileId, db);
  const workplaceHash = createWorkplaceHash(profile.workplaces);
  const targets = listGeoTargets(db);
  const rows = listGeoCacheRows(db, workplaceHash);

  // 仅按目标清单匹配缓存行，清单之外的历史行不计入统计。
  const rowByKey = new Map<string, GeoCacheRow>();
  for (const row of rows) {
    rowByKey.set(targetKey(row.targetType, row.targetId), row);
  }

  const counts: GeoStatusCounts = {
    total: targets.length,
    amap: 0,
    fallback: 0,
    manual: 0,
    missing: 0,
  };
  let lastFetchedAt: number | null = null;
  const targetStatuses: GeoTargetStatus[] = [];

  for (const target of targets) {
    const row = rowByKey.get(targetKey(target.targetType, target.targetId));
    const source = normalizeRowSource(row);

    if (source === "amap") counts.amap += 1;
    else if (source === "manual") counts.manual += 1;
    else if (source === "fallback") counts.fallback += 1;
    else counts.missing += 1;

    if (
      row !== undefined &&
      (lastFetchedAt === null || row.fetchedAt > lastFetchedAt)
    ) {
      lastFetchedAt = row.fetchedAt;
    }

    targetStatuses.push({
      targetType: target.targetType,
      targetId: target.targetId,
      name: target.targetName,
      source,
      coordinateSource: target.coordinateSource,
      commuteResult: row?.commuteResult ?? null,
      nearestMetro: row?.nearestMetro ?? null,
      poiSummary: row?.poiSummary ?? null,
      fetchedAt: row?.fetchedAt ?? null,
    });
  }

  const response: GeoStatusResponse = {
    mode: getAmapMode(),
    hasWebServiceKey: hasAmapWebServiceKey(),
    workplaceHash,
    counts,
    inProgress: enrichmentInProgress,
    lastFetchedAt,
    workplaces: profile.workplaces.map((workplace) => ({
      id: workplace.id,
      name: workplace.name,
      mode: workplace.mode,
    })),
  };

  // 仅在明确请求时返回逐目标明细，避免状态接口默认载荷过大。
  if (options?.includeTargets === true) {
    response.targets = targetStatuses;
  }

  return response;
}

const BEIJING_MORNING_PEAK_TIME = "08:30";
const BEIJING_UTC_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 返回北京时间下一个工作日的 `YYYY-MM-DD` 日期，固定用于早高峰公交规划。 */
export function nextBeijingWeekdayDate(nowMs: number = Date.now()): string {
  const bj = new Date(nowMs + BEIJING_UTC_OFFSET_MS);
  bj.setUTCDate(bj.getUTCDate() + 1);
  while (bj.getUTCDay() === 0 || bj.getUTCDay() === 6) {
    bj.setUTCDate(bj.getUTCDate() + 1);
  }
  const year = bj.getUTCFullYear();
  const month = String(bj.getUTCMonth() + 1).padStart(2, "0");
  const day = String(bj.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** 逐工作地调用高德路径规划；任一工作地失败都会让整段通勤失败。 */
async function fetchCommuteResult(
  client: AmapClient,
  origin: LngLat,
  workplaces: readonly Workplace[],
  nowMs: number,
): Promise<CommuteResult> {
  const results: Array<{ workplaceId: string; minutes: number }> = [];
  const transitDate = nextBeijingWeekdayDate(nowMs);

  for (const workplace of workplaces) {
    const workplacePoint: LngLat = { lng: workplace.lng, lat: workplace.lat };
    if (workplace.mode === "driving") {
      const raw = await client.drivingRoute(origin, workplacePoint);
      results.push({
        workplaceId: workplace.id,
        minutes: normalizeDrivingMinutes(raw),
      });
    } else {
      const raw = await client.transitRoute(origin, workplacePoint, {
        date: transitDate,
        time: BEIJING_MORNING_PEAK_TIME,
      });
      results.push({
        workplaceId: workplace.id,
        minutes: normalizeTransitMinutes(raw),
      });
    }
  }

  return { workplaces: results };
}

/** 周边检索最近地铁站，并在可定位时补充步行距离。 */
async function fetchNearestMetro(
  client: AmapClient,
  origin: LngLat,
): Promise<NearestMetro | null> {
  const aroundRaw = await client.placeAround(origin, {
    keywords: "地铁站",
    radius: 1500,
    types: "150500",
  });

  const match = findNearestMetroPoi(aroundRaw);
  if (match !== null && match.location !== null) {
    const walkingRaw = await client.walkingRoute(origin, match.location);
    return normalizeNearestMetro(aroundRaw, walkingRaw);
  }

  return normalizeNearestMetro(aroundRaw);
}

/** 三类周边 POI 检索并归一为便利度摘要。 */
async function fetchPoiSummary(
  client: AmapClient,
  origin: LngLat,
): Promise<PoiSummary> {
  const commercial = await client.placeAround(origin, {
    keywords: "超市",
    radius: 1000,
  });
  const hospital = await client.placeAround(origin, {
    keywords: "三甲医院",
    radius: 3000,
  });
  const park = await client.placeAround(origin, {
    keywords: "公园",
    radius: 1500,
  });

  return normalizePoiSummary({ commercial, hospital, park });
}

/** 单个目标的三个高德补全分区结果。 */
interface AmapSectionOutcome {
  commuteResult: CommuteResult | null;
  nearestMetro: NearestMetro | null;
  poiSummary: PoiSummary | null;
  commuteOk: boolean;
  metroOk: boolean;
  poiOk: boolean;
  warnings: string[];
  /** 非空表示遇到需中止整批的全局高德错误。 */
  globalError: string | null;
}

/** 把高德错误折叠为脱敏提示；非高德错误使用统一文案。 */
function sectionWarning(error: unknown): string {
  return error instanceof AmapError ? error.message : "高德单项请求失败";
}

/**
 * 依次执行通勤、地铁、POI 三个分区；每个分区独立 try/catch。
 * 遇到全局高德错误立即返回，不再发起后续调用。
 */
async function fetchAmapSections(
  client: AmapClient,
  origin: LngLat,
  workplaces: readonly Workplace[],
  nowMs: number,
): Promise<AmapSectionOutcome> {
  const outcome: AmapSectionOutcome = {
    commuteResult: null,
    nearestMetro: null,
    poiSummary: null,
    commuteOk: false,
    metroOk: false,
    poiOk: false,
    warnings: [],
    globalError: null,
  };

  // 通勤分区
  try {
    outcome.commuteResult = await fetchCommuteResult(
      client,
      origin,
      workplaces,
      nowMs,
    );
    outcome.commuteOk = true;
  } catch (error) {
    if (isGlobalAmapError(error)) {
      outcome.globalError =
        error instanceof AmapError ? error.message : "高德服务错误";
      return outcome;
    }
    outcome.warnings.push(sectionWarning(error));
  }

  // 地铁分区
  try {
    outcome.nearestMetro = await fetchNearestMetro(client, origin);
    outcome.metroOk = true;
  } catch (error) {
    if (isGlobalAmapError(error)) {
      outcome.globalError =
        error instanceof AmapError ? error.message : "高德服务错误";
      return outcome;
    }
    outcome.warnings.push(sectionWarning(error));
  }

  // POI 分区
  try {
    outcome.poiSummary = await fetchPoiSummary(client, origin);
    outcome.poiOk = true;
  } catch (error) {
    if (isGlobalAmapError(error)) {
      outcome.globalError =
        error instanceof AmapError ? error.message : "高德服务错误";
      return outcome;
    }
    outcome.warnings.push(sectionWarning(error));
  }

  return outcome;
}

/** 批量补全请求处理结果计数（不含 items）。 */
interface EnrichmentCounters {
  enriched: number;
  skippedCache: number;
  skippedManual: number;
  fallbackGenerated: number;
  failed: number;
}

/**
 * 在单进程运行锁保护下批量补全地理数据。
 *
 * 重复触发返回 `ENRICHMENT_IN_PROGRESS`；无论成功失败都在 finally 释放锁。
 */
export async function runGeoEnrichment(
  input: EnrichmentRequest,
  db: HouseDb,
  options?: {
    client?: AmapClient;
    hasKey?: boolean;
    now?: () => number;
    profileId?: string;
  },
): Promise<EnrichmentRunResult> {
  // 同步抢占运行锁，避免并发触发重复外呼。
  if (enrichmentInProgress) {
    throw new AppError(
      "ENRICHMENT_IN_PROGRESS",
      "地理补全正在进行中，请稍后再试",
    );
  }
  enrichmentInProgress = true;

  try {
    const parsed = parseInput(enrichmentRequestSchema, input);
    const scope = parsed.scope ?? "missing_or_fallback";
    const mode = parsed.mode ?? "auto";
    const forceRefresh = parsed.forceRefresh ?? false;
    const overwriteManual = parsed.overwriteManual ?? false;

    const profileId = options?.profileId ?? DEFAULT_PROFILE_ID;
    const profile = getProfile(profileId, db);
    const workplaceHash = createWorkplaceHash(profile.workplaces);

    const client = options?.client ?? getDefaultAmapClient();
    const amapAvailable = options?.hasKey ?? client.hasKey;
    const now = options?.now ?? Date.now;

    const allTargets = listGeoTargets(db);

    // scope=plate 时先校验板块存在，避免空跑。
    if (scope === "plate") {
      const plateId = parsed.plateId ?? "";
      if (findPlateRow(db, plateId) === undefined) {
        throw new AppError("NOT_FOUND", `板块不存在：${plateId}`);
      }
    }

    const filteredTargets = allTargets.filter((target) => {
      if (scope === "all") return true;
      if (scope === "plate") return target.plateId === parsed.plateId;

      // missing_or_fallback：缺失或来源为本地估算的目标。
      const row = findGeoCacheRow(
        db,
        target.targetType,
        target.targetId,
        workplaceHash,
      );
      return row === undefined || normalizeRowSource(row) === "fallback";
    });

    const counters: EnrichmentCounters = {
      enriched: 0,
      skippedCache: 0,
      skippedManual: 0,
      fallbackGenerated: 0,
      failed: 0,
    };
    const items: EnrichmentItemResult[] = [];
    let globalError: string | undefined;
    let aborted = false;

    for (const target of filteredTargets) {
      if (aborted) break;

      const existing = findGeoCacheRow(
        db,
        target.targetType,
        target.targetId,
        workplaceHash,
      );
      const existingSource = normalizeRowSource(existing);
      const cacheId = buildCacheId(workplaceHash, target);
      const itemBase = {
        targetType: target.targetType,
        targetId: target.targetId,
        targetName: target.targetName,
        coordinateSource: target.coordinateSource,
      } satisfies Pick<
        EnrichmentItemResult,
        "targetType" | "targetId" | "targetName" | "coordinateSource"
      >;

      // 有 Key 且自动模式：优先命中缓存，其次保护手工校准，其余调用高德。
      if (amapAvailable && mode === "auto") {
        if (existingSource === "amap" && !forceRefresh) {
          items.push({
            ...itemBase,
            status: "skipped_cache",
            source: "amap",
            warnings: [],
            reason: "已有高德缓存",
          });
          counters.skippedCache += 1;
          continue;
        }

        if (existingSource === "manual" && !overwriteManual) {
          items.push({
            ...itemBase,
            status: "skipped_manual",
            source: "manual",
            warnings: [],
            reason: "手工校准受保护",
          });
          counters.skippedManual += 1;
          continue;
        }

        const origin: LngLat = { lng: target.lng, lat: target.lat };
        const outcome = await fetchAmapSections(
          client,
          origin,
          profile.workplaces,
          now(),
        );

        // 全局错误：记录摘要、当前项失败、不写缓存、停止后续目标。
        if (outcome.globalError !== null) {
          globalError = outcome.globalError;
          aborted = true;
          items.push({
            ...itemBase,
            status: "failed",
            source: existingSource ?? "fallback",
            warnings: outcome.warnings.slice(),
            reason:
              outcome.warnings.length > 0
                ? outcome.warnings.join("；")
                : outcome.globalError,
          });
          counters.failed += 1;
          break;
        }

        const succeeded =
          outcome.commuteOk || outcome.metroOk || outcome.poiOk;

        if (!succeeded) {
          // 三个分区全部失败：保留原缓存，不覆盖已有数据。
          items.push({
            ...itemBase,
            status: "failed",
            source: existingSource ?? "fallback",
            warnings: outcome.warnings.slice(),
            reason:
              outcome.warnings.length > 0
                ? outcome.warnings.join("；")
                : "高德请求全部失败",
          });
          counters.failed += 1;
          continue;
        }

        // 至少一个分区成功：写入高德来源，失败字段留空。
        upsertGeoCacheRow(db, {
          id: cacheId,
          targetType: target.targetType,
          targetId: target.targetId,
          workplaceHash,
          source: "amap",
          commuteResult: outcome.commuteOk ? outcome.commuteResult : null,
          nearestMetro: outcome.metroOk ? outcome.nearestMetro : null,
          poiSummary: outcome.poiOk ? outcome.poiSummary : null,
          fetchedAt: now(),
        });

        items.push({
          ...itemBase,
          status: "enriched",
          source: "amap",
          warnings: outcome.warnings.slice(),
          reason: null,
        });
        counters.enriched += 1;
        continue;
      }

      // 无 Key 或 fallback_only：绝不覆盖高德与手工校准结果。
      if (existingSource === "manual") {
        items.push({
          ...itemBase,
          status: "skipped_manual",
          source: "manual",
          warnings: [],
          reason: "手工校准受保护",
        });
        counters.skippedManual += 1;
        continue;
      }

      if (existingSource === "amap") {
        items.push({
          ...itemBase,
          status: "skipped_cache",
          source: "amap",
          warnings: [],
          reason: "已有高德缓存",
        });
        counters.skippedCache += 1;
        continue;
      }

      if (existingSource === "fallback" && !forceRefresh) {
        items.push({
          ...itemBase,
          status: "skipped_cache",
          source: "fallback",
          warnings: [],
          reason: "已有本地估算缓存",
        });
        counters.skippedCache += 1;
        continue;
      }

      // 生成本地估算：仅填充通勤，地铁/POI 保持 null 以诚实反映置信度。
      const estimated = estimateCommute(
        { lng: target.lng, lat: target.lat },
        profile.workplaces.map((workplace) => ({
          id: workplace.id,
          lng: workplace.lng,
          lat: workplace.lat,
          mode: workplace.mode,
        })),
      );
      const note =
        target.coordinateSource === "plate_center"
          ? "本地距离估算；小区无坐标，使用板块中心"
          : "本地距离估算，未调用高德服务";
      const commuteResult = withOrigin(
        estimated,
        target.coordinateSource,
        note,
      );

      upsertGeoCacheRow(db, {
        id: cacheId,
        targetType: target.targetType,
        targetId: target.targetId,
        workplaceHash,
        source: "fallback",
        commuteResult,
        nearestMetro: null,
        poiSummary: null,
        fetchedAt: now(),
      });

      items.push({
        ...itemBase,
        status: "fallback",
        source: "fallback",
        warnings: [],
        reason: null,
      });
      counters.fallbackGenerated += 1;
    }

    const result: EnrichmentRunResult = {
      // 透明反映筛选后的目标总数；全局中止时 items 可能少于该值。
      requested: filteredTargets.length,
      enriched: counters.enriched,
      skippedCache: counters.skippedCache,
      skippedManual: counters.skippedManual,
      fallbackGenerated: counters.fallbackGenerated,
      failed: counters.failed,
      items,
    };

    if (globalError !== undefined) {
      result.globalError = globalError;
    }

    return result;
  } finally {
    enrichmentInProgress = false;
  }
}
