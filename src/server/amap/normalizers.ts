/**
 * 高德 Web 服务响应归一化（纯函数，无 I/O、无环境变量）。
 *
 * AMap v3 响应字段常以字符串承载数字，且空列表可能返回 `""`；
 * 本模块以防御式解析统一转换为评分层契约类型。
 */

import type { NearestMetro, PoiSummary } from "../../lib/scoring/types";
import type { GeocodeResult } from "../../lib/geo/contracts";
import { ratePoi, type PoiCounts } from "../../lib/geo/poi-rating";

/** 北京 GCJ-02 有效边界（含端点）。 */
const BEIJING_LNG_MIN = 115.4;
const BEIJING_LNG_MAX = 117.6;
const BEIJING_LAT_MIN = 39.4;
const BEIJING_LAT_MAX = 41.1;

/** 地铁站 POI 类型码。 */
const METRO_TYPECODE = "150500";

/** 是否为普通对象（排除 null 与数组）。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 读取数组；缺失或非数组一律视为空数组。 */
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** 字符串/数字 → 有限数值；缺失或非法返回 null。 */
function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** 非负数值；缺失、非法或负数返回 null。 */
function toNonNegativeNumber(value: unknown): number | null {
  const parsed = toFiniteNumber(value);
  if (parsed === null || parsed < 0) return null;
  return parsed;
}

/** 计数 → 非负整数；缺失、非法、负数一律按 0 处理。 */
function normalizeCount(value: unknown): number {
  const parsed = toFiniteNumber(value);
  if (parsed === null || parsed <= 0) return 0;
  return Math.floor(parsed);
}

/** 取 AMap 响应中的 route 对象；若入参本身即 route 则直接复用。 */
function resolveRoute(raw: unknown): Record<string, unknown> | null {
  if (!isRecord(raw)) return null;
  const nested = raw.route;
  if (isRecord(nested)) return nested;
  return raw;
}

/** 取响应中的 pois 数组；空字符串 `""` 视为空列表。 */
function extractPois(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (!isRecord(raw)) return [];
  return asArray(raw.pois);
}

/**
 * 高德 duration 单位为秒，向上取整到分钟。
 *
 * @param raw 原始 duration（字符串或数字）
 * @param pathHint 字段路径，仅用于中文错误提示
 * @throws duration 缺失或非法时抛出中文错误
 */
export function normalizeDurationMinutes(
  raw: unknown,
  pathHint: string,
): number {
  const seconds = toFiniteNumber(raw);
  if (seconds === null || seconds < 0) {
    throw new Error(`高德响应字段 ${pathHint} 的耗时缺失或非法，无法换算为分钟`);
  }
  return Math.ceil(seconds / 60);
}

/** 从 `route.paths[0]` 读取 duration 并换算分钟。 */
function normalizePathDuration(raw: unknown, pathHint: string): number {
  const route = resolveRoute(raw);
  const firstPath = route === null ? undefined : asArray(route.paths)[0];
  const duration = isRecord(firstPath) ? firstPath.duration : undefined;
  return normalizeDurationMinutes(duration, pathHint);
}

/** 公交综合路径：`route.transits[0].duration`。 */
export function normalizeTransitMinutes(raw: unknown): number {
  const route = resolveRoute(raw);
  const firstTransit = route === null ? undefined : asArray(route.transits)[0];
  const duration = isRecord(firstTransit) ? firstTransit.duration : undefined;
  return normalizeDurationMinutes(duration, "route.transits[0].duration");
}

/** 驾车路径：`route.paths[0].duration`。 */
export function normalizeDrivingMinutes(raw: unknown): number {
  return normalizePathDuration(raw, "route.paths[0].duration");
}

/** 步行路径：`route.paths[0].duration`。 */
export function normalizeWalkingMinutes(raw: unknown): number {
  return normalizePathDuration(raw, "route.paths[0].duration");
}

/**
 * 周边检索总计数（顶层 `count`）。
 *
 * 缺失或非法返回 0；负数与小数分别按 0 和向下取整处理。
 */
export function extractPoiCount(raw: unknown): number {
  if (!isRecord(raw)) {
    // 兼容调用方直接传入已提取的计数。
    return normalizeCount(raw);
  }
  return normalizeCount(raw.count);
}

/**
 * 步行路径总距离：优先累加 `route.paths[0].steps[].distance`，
 * 无步骤时回退到 `route.paths[0].distance`；不可用返回 null。
 */
function extractWalkingDistance(walkingRaw: unknown): number | null {
  const route = resolveRoute(walkingRaw);
  const firstPath = route === null ? undefined : asArray(route.paths)[0];
  if (!isRecord(firstPath)) return null;

  let sum = 0;
  let hasStep = false;
  for (const step of asArray(firstPath.steps)) {
    if (!isRecord(step)) continue;
    const distance = toNonNegativeNumber(step.distance);
    if (distance === null) continue;
    sum += distance;
    hasStep = true;
  }
  if (hasStep) return sum;

  return toNonNegativeNumber(firstPath.distance);
}

/** 最近地铁站 POI 匹配结果（含 GCJ-02 坐标，供步行距离查询）。 */
export interface NearestMetroPoiMatch {
  stationName: string;
  distanceMeters: number;
  location: { lng: number; lat: number } | null;
  lines?: number;
}

/**
 * 从周边检索响应中找出距离最近的地铁站 POI。
 * 仅考虑 typecode 含 `150500` 或名称含“地铁”的 POI；无可解析距离时返回 null。
 */
export function findNearestMetroPoi(
  aroundRaw: unknown,
): NearestMetroPoiMatch | null {
  let best:
    | {
        name: string;
        distance: number;
        location: { lng: number; lat: number } | null;
        buslines: unknown;
      }
    | null = null;

  for (const poi of extractPois(aroundRaw)) {
    if (!isRecord(poi)) continue;

    const name = typeof poi.name === "string" ? poi.name.trim() : "";
    if (name === "") continue;

    const typecode = typeof poi.typecode === "string" ? poi.typecode : "";
    const isMetro = typecode.includes(METRO_TYPECODE) || name.includes("地铁");
    if (!isMetro) continue;

    const distance = toNonNegativeNumber(poi.distance);
    if (distance === null) continue;

    if (best === null || distance < best.distance) {
      best = {
        name,
        distance,
        location: parseLocation(poi.location),
        buslines: poi.buslines,
      };
    }
  }

  if (best === null) return null;

  const match: NearestMetroPoiMatch = {
    stationName: best.name,
    distanceMeters: best.distance,
    location: best.location,
  };

  if (Array.isArray(best.buslines) && best.buslines.length > 0) {
    match.lines = Math.min(4, best.buslines.length);
  }

  return match;
}

/**
 * 周边 POI → 最近地铁站。
 *
 * 仅考虑 typecode 含 `150500` 或名称含“地铁”的 POI，取 distance 最小者；
 * 提供步行响应时优先采用步行路径累加距离。无可用地铁站返回 null。
 * `lines` 仅在 POI 带非空 `buslines` 数组时按条数填充（上限 4）。
 */
export function normalizeNearestMetro(
  aroundRaw: unknown,
  walkingRaw?: unknown,
): NearestMetro | null {
  const best = findNearestMetroPoi(aroundRaw);
  if (best === null) return null;

  const walkingDistance = extractWalkingDistance(walkingRaw);
  const distanceMeters =
    walkingDistance === null
      ? Math.round(best.distanceMeters)
      : Math.round(walkingDistance);

  const result: NearestMetro = {
    stationName: best.stationName,
    distanceMeters,
  };

  if (best.lines !== undefined) {
    result.lines = best.lines;
  }

  return result;
}

/** 三类 POI → PoiSummary（计数净化后委托 ratePoi 生成星级与备注）。 */
export function normalizePoiSummary(input: {
  commercial: unknown;
  hospital: unknown;
  park: unknown;
}): PoiSummary {
  const counts: PoiCounts = {
    commercial1km: extractPoiCount(input.commercial),
    hospital3km: extractPoiCount(input.hospital),
    park1500m: extractPoiCount(input.park),
  };
  return ratePoi(counts);
}

/** 解析 `"lng,lat"` 字符串坐标；非法返回 null。 */
function parseLocation(raw: unknown): { lng: number; lat: number } | null {
  if (typeof raw !== "string") return null;
  const parts = raw.split(",");
  if (parts.length < 2) return null;

  const lng = toFiniteNumber(parts[0]);
  const lat = toFiniteNumber(parts[1]);
  if (lng === null || lat === null) return null;
  return { lng, lat };
}

/** 坐标是否落在北京 GCJ-02 边界内（含端点）。 */
function isInBeijingBounds(lng: number, lat: number): boolean {
  return (
    lng >= BEIJING_LNG_MIN &&
    lng <= BEIJING_LNG_MAX &&
    lat >= BEIJING_LAT_MIN &&
    lat <= BEIJING_LAT_MAX
  );
}

/**
 * Place 文本检索 → 地理编码候选。
 *
 * 过滤非法坐标与非北京边界，最多返回 `limit` 条（默认 5）；
 * 空 `pois`/`""` 或均不合法时返回空数组。
 */
export function normalizeGeocodeResults(
  raw: unknown,
  limit = 5,
): GeocodeResult[] {
  const maxCount = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  if (maxCount === 0) return [];

  const results: GeocodeResult[] = [];

  for (const poi of extractPois(raw)) {
    if (!isRecord(poi)) continue;

    const location = parseLocation(poi.location);
    if (location === null) continue;
    if (!isInBeijingBounds(location.lng, location.lat)) continue;

    results.push({
      name: typeof poi.name === "string" ? poi.name : "",
      address: typeof poi.address === "string" ? poi.address : "",
      lng: location.lng,
      lat: location.lat,
    });

    if (results.length >= maxCount) break;
  }

  return results;
}
