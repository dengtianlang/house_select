import type {
  CommuteResult,
  GeoSource,
  NearestMetro,
  PoiSummary,
  WorkplaceMode,
} from "../scoring/types";

/** GCJ-02 经纬度坐标点。 */
export interface LngLat {
  lng: number;
  lat: number;
}

/** 地理数据运行模式：在线增强或纯本地降级。 */
export type GeoMode = "amap" | "fallback";

/** 地理数据作用对象类型。 */
export type GeoTargetType = "plate" | "community";

/** 批量补全范围。 */
export type EnrichmentScope = "all" | "missing_or_fallback" | "plate";

/** 批量补全模式。 */
export type EnrichmentMode = "auto" | "fallback_only";

/** 坐标来源：小区自身坐标或板块中心回退。 */
export type CoordinateSource = "community" | "plate_center";

/** 当前工作地哈希下的地理数据来源分布统计。 */
export interface GeoStatusCounts {
  total: number;
  amap: number;
  fallback: number;
  manual: number;
  missing: number;
}

/** 单个板块或小区的地理数据状态。 */
export interface GeoTargetStatus {
  targetType: GeoTargetType;
  targetId: string;
  name: string;
  /** null 表示当前 workplaceHash 下缺失。 */
  source: GeoSource | null;
  coordinateSource: CoordinateSource;
  commuteResult: CommuteResult | null;
  nearestMetro: NearestMetro | null;
  poiSummary: PoiSummary | null;
  fetchedAt: number | null;
}

/** 当前画像工作地摘要（供手工校准绑定真实 workplaceId）。 */
export interface GeoWorkplaceSummary {
  id: string;
  name: string;
  mode: WorkplaceMode;
}

/** 地理数据状态接口响应。 */
export interface GeoStatusResponse {
  mode: GeoMode;
  hasWebServiceKey: boolean;
  workplaceHash: string;
  counts: GeoStatusCounts;
  inProgress: boolean;
  lastFetchedAt: number | null;
  /** 当前画像工作地列表，供手工校准关联真实 workplaceId。 */
  workplaces?: GeoWorkplaceSummary[];
  /** 仅 includeTargets=1 时返回。 */
  targets?: GeoTargetStatus[];
}

/** 批量地理数据补全请求。 */
export interface EnrichmentRequest {
  /** 缺省 "missing_or_fallback"。 */
  scope?: EnrichmentScope;
  /** scope="plate" 时必需。 */
  plateId?: string;
  forceRefresh?: boolean;
  overwriteManual?: boolean;
  /** 缺省 "auto"。 */
  mode?: EnrichmentMode;
}

/** 单个补全任务的处理结果状态。 */
export type EnrichmentItemStatus =
  | "enriched"
  | "skipped_cache"
  | "skipped_manual"
  | "fallback"
  | "failed";

/** 单个对象的补全结果明细。 */
export interface EnrichmentItemResult {
  targetType: GeoTargetType;
  targetId: string;
  targetName: string;
  status: EnrichmentItemStatus;
  source: GeoSource;
  coordinateSource: CoordinateSource;
  warnings: string[];
  reason: string | null;
}

/** 批量补全整体结果汇总。 */
export interface EnrichmentRunResult {
  requested: number;
  enriched: number;
  skippedCache: number;
  skippedManual: number;
  fallbackGenerated: number;
  failed: number;
  items: EnrichmentItemResult[];
  /** 脱敏后的全局错误摘要。 */
  globalError?: string | null;
}

/** 手工修正地理数据补丁。 */
export interface ManualGeoPatch {
  targetType: GeoTargetType;
  targetId: string;
  commuteResult?: CommuteResult;
  nearestMetro?: NearestMetro;
  poiSummary?: PoiSummary;
}

/** 手工校准成功响应：写入后的完整载荷。 */
export interface ManualGeoResponse {
  targetType: GeoTargetType;
  targetId: string;
  targetName: string;
  source: "manual";
  commuteResult: CommuteResult | null;
  nearestMetro: NearestMetro | null;
  poiSummary: PoiSummary | null;
}

/** 地理编码候选结果。 */
export interface GeocodeResult {
  name: string;
  address: string;
  lng: number;
  lat: number;
}

/** 地理编码接口响应。 */
export interface GeocodeResponse {
  mode: GeoMode;
  results: GeocodeResult[];
  warning: string | null;
}
