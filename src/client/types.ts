import type {
  CommunityDTO,
  DimensionWeights,
  EvaluateAllResult,
  EvaluationResult,
  GeoSource,
  PlateEvaluation,
  PlateSummary,
  PresetKey,
  UserProfileDTO,
} from "@/lib/scoring/types";
import type {
  CoordinateSource,
  EnrichmentItemResult,
  EnrichmentMode,
  EnrichmentRequest,
  EnrichmentRunResult,
  EnrichmentScope,
  GeocodeResponse,
  GeocodeResult,
  GeoMode,
  GeoStatusCounts,
  GeoStatusResponse,
  GeoTargetStatus,
  GeoTargetType,
  GeoWorkplaceSummary,
  ManualGeoPatch,
  ManualGeoResponse,
} from "@/lib/geo/contracts";
import type {
  FileDownload,
  ImportCommitResult,
  ImportEntity,
  ImportPreviewResult,
  ImportRowError,
  JsonExportPayload,
  TemplateFormat,
} from "@/lib/io/contracts";

export type {
  CoordinateSource,
  EnrichmentItemResult,
  EnrichmentMode,
  EnrichmentRequest,
  EnrichmentRunResult,
  EnrichmentScope,
  GeocodeResponse,
  GeocodeResult,
  GeoMode,
  GeoStatusCounts,
  GeoStatusResponse,
  GeoTargetStatus,
  GeoTargetType,
  GeoWorkplaceSummary,
  ManualGeoPatch,
  ManualGeoResponse,
  FileDownload,
  ImportCommitResult,
  ImportEntity,
  ImportPreviewResult,
  ImportRowError,
  JsonExportPayload,
  TemplateFormat,
};

/** 浏览器侧下载得到的文件（含 Content-Disposition 文件名）。 */
export interface DownloadedFile {
  filename: string;
  contentType: string;
  blob: Blob;
}

export type ExportKind = "json" | "sqlite" | "csv";

export type DistrictSummary = { id: string; name: string };

export type CommuteCacheStatus = {
  workplaceHash: string;
  available: boolean;
  rowCount: number;
  source: GeoSource | null;
};

export type ProfileResponse = {
  profile: UserProfileDTO;
  commuteCache: CommuteCacheStatus;
};

export type HealthResponse = {
  ok: boolean;
  mode: "local-first";
  seeded: boolean;
  counts?: {
    districts: number;
    plates: number;
    communities: number;
    profiles: number;
    geoCaches: number;
  };
  hint?: string;
  version: "002";
};

export interface MapPoint {
  kind: "plate" | "community";
  id: string;
  plateId: string;
  name: string;
  lng: number;
  lat: number;
  avgPriceSqm: number;
  score: number | null;
  confidence: number;
  passedHardFilters: boolean;
  isFallbackFromPlateCenter: boolean;
}

export interface DashboardEvaluationResponse extends EvaluateAllResult {
  districts: DistrictSummary[];
  districtsById: Record<string, string>;
  mapPoints: MapPoint[];
}

export interface PlatesResponse {
  plates: PlateSummary[];
  districts: DistrictSummary[];
  districtNames: Record<string, string>;
}

export interface PlateDetailResponse {
  evaluation: PlateEvaluation;
  communities: CommunityDTO[];
  districtName?: string;
}

export interface CommunityDetailResponse {
  community: CommunityDTO;
  evaluation: EvaluationResult;
}

export interface CommunityMutationResponse {
  community: CommunityDTO;
  evaluation: EvaluationResult;
}

export type CompareTarget =
  | { type: "plate"; id: string }
  | { type: "community"; id: string };

export interface CompareItem {
  key: string;
  type: "plate" | "community";
  id: string;
  label: string;
  sublabel: string;
  evaluation: EvaluationResult;
  community: CommunityDTO | null;
  avgPriceSqm: number;
  score: number | null;
  confidence: number;
}

export interface CompareParseResult {
  targets: CompareTarget[];
  invalid: string[];
  truncated: boolean;
}

export type MapCapabilityMode = "amap" | "fallback";

export type MapFallbackReason =
  | "configured"
  | "no-key"
  | "missing-security"
  | "load-failed"
  | "timeout";

export interface MapCapability {
  mode: MapCapabilityMode;
  reason: MapFallbackReason;
}

export interface MapMarker {
  kind: "plate" | "community" | "workplace";
  id: string;
  plateId?: string;
  name: string;
  lng: number;
  lat: number;
  score?: number | null;
  avgPriceSqm?: number;
  passedHardFilters?: boolean;
  isFallback?: boolean;
}

export interface MapLine {
  from: { lng: number; lat: number };
  to: { lng: number; lat: number };
}

export type ViewMode = "pass" | "all";

export interface EvaluationRequestBody {
  profileId?: string;
  preset?: PresetKey;
  weights?: DimensionWeights;
  includeRejected?: boolean;
}

export interface EvaluationQuery {
  profileId?: string;
  preset?: PresetKey;
  includeRejected?: boolean;
}

/** 004 粘贴解析：请求体与共享响应 DTO。 */
export type ParsePreviewRequest = {
  rawText: string;
  mode?: "regex" | "llm";
  plateIdHint?: string;
  nameOverride?: string;
};

export type {
  DiffFieldItem,
  ListingHints,
  ParseCommitRequest,
  ParseCommitResponse,
  ParsePreviewResponse,
  ParsedCommunityFields,
  ParserStatusResponse,
} from "@/lib/parser/types";
