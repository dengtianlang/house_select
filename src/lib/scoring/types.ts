export type WorkplaceMode = "transit" | "driving";
export type GeoSource = "amap" | "fallback" | "manual";

export interface Workplace {
  id: string;
  name: string;
  lng: number;
  lat: number;
  mode: WorkplaceMode;
  weight: number;
}

export interface DimensionWeights {
  potential: number;
  school: number;
  quality: number;
  amenities: number;
  finance: number;
}

export interface HardFilters {
  maxCommuteMinutes: number | null;
  allowedDistricts: string[];
  minBuiltYear: number | null;
  excludedTags: string[];
  excludedSchoolRiskTags: string[];
}

export interface PotentialScores {
  industryTransitStars?: number;
  industryTransitRationale?: string;
  liquiditySupplyStars?: number;
  liquiditySupplyRationale?: string;
}

export type StarRating = 1 | 2 | 3 | 4 | 5;

export interface SchoolCard {
  zoneName?: string;
  comboRating?: StarRating;
  riskTags?: string[];
  schoolsSummary?: string;
  policyNotes?: string;
}

export interface QualityScores {
  communityStars?: StarRating;
  communityRationale?: string;
  plotRatio?: number;
  parkingRatio?: number;
  propertyFee?: number;
  heatingType?: string;
}

export interface CommuteResult {
  workplaces: Array<{ workplaceId: string; minutes: number }>;
  /** 003：测算原点来源；小区无坐标时回退板块中心并标注。 */
  origin?: {
    source: "community" | "plate_center";
    note?: string;
  };
}

export interface NearestMetro {
  stationName: string;
  distanceMeters: number;
  lines?: number;
}

export interface PoiSummary {
  convenienceStars: StarRating;
  notes?: string;
  /** 003：结构化原始计数，透明展示 POI 星级依据；旧数据可缺失。 */
  counts?: {
    commercial1km: number;
    hospital3km: number;
    park1500m: number;
  };
}

export interface GeoCachePayload {
  source: GeoSource | null;
  commuteResult: CommuteResult | null;
  nearestMetro: NearestMetro | null;
  poiSummary: PoiSummary | null;
}

export interface UserProfileDTO {
  id: string;
  name: string;
  budgetMinWan: number | null;
  budgetMaxWan: number;
  targetAreaSqm: number;
  downPaymentRatio: number;
  downPaymentWan: number | null;
  loanYears: number;
  interestRate: number;
  maxMonthlyPay: number;
  preferredMinYear: number;
  workplaces: Workplace[];
  weights: DimensionWeights;
  hardFilters: HardFilters;
  createdAt: number;
  updatedAt: number;
}

export interface PlateDTO {
  id: string;
  districtId: string;
  name: string;
  centerLng: number;
  centerLat: number;
  coordSystem: "gcj02";
  avgPriceSqm: number;
  potentialScores: PotentialScores;
  schoolCardDefault: SchoolCard | null;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export type CommunityDataSource = "seed" | "manual" | "import";

export interface CommunityDTO {
  id: string;
  plateId: string;
  name: string;
  isBenchmark: boolean;
  lng: number | null;
  lat: number | null;
  coordSystem: "gcj02";
  avgPriceSqm: number;
  builtYear: number | null;
  buildingType: string | null;
  propertyType: string | null;
  qualityScores: QualityScores | null;
  schoolCard: SchoolCard | null;
  pitfallTags: string[] | null;
  dataSource: CommunityDataSource;
  createdAt: number;
  updatedAt: number;
}

export interface CommunitySummary {
  id: string;
  plateId: string;
  name: string;
  isBenchmark: boolean;
  avgPriceSqm: number;
  builtYear: number | null;
  dataSource: CommunityDataSource;
}

export interface PlateSummary {
  id: string;
  name: string;
  districtId: string;
  avgPriceSqm: number;
  center: { lng: number; lat: number };
  benchmarkCount: number;
}

export type PresetKey = "commuter" | "school" | "improvement" | "asset";

export type DimensionKey = "potential" | "school" | "quality" | "amenities" | "finance";

export type MetricKey =
  | "potential.industry_transit"
  | "potential.liquidity_supply"
  | "school.combo_quality"
  | "school.policy_certainty"
  | "quality.building_age"
  | "quality.community_quality"
  | "quality.pitfall_hardship"
  | "amenities.commute"
  | "amenities.metro_distance"
  | "amenities.poi_convenience"
  | "finance.buyable_area_fit"
  | "finance.monthly_payment_fit";

export interface EvaluationContext {
  profile: UserProfileDTO;
  plate: PlateDTO;
  community: CommunityDTO | null;
  geo: GeoCachePayload;
  districtName?: string;
}

export interface MetricResult {
  key: MetricKey;
  label: string;
  dimension: DimensionKey;
  rawValue: unknown;
  score: number | null;
  weightShareWithinDimension: number;
  rationale: string | null;
  source: "amap" | "fallback" | "manual" | "computed";
  missingReason: string | null;
  inheritedFrom: "plate" | null;
}

export interface DimensionResult {
  key: DimensionKey;
  label: string;
  weight: number;
  score: number | null;
  confidence: number;
  validMetricCount: number;
  totalMetricCount: number;
  metrics: MetricResult[];
}

export interface FinanceResult {
  avgPriceSqm: number;
  buyableAreaSqm: number;
  areaRatio: number;
  targetPriceWan: number;
  downPaymentWan: number;
  loanWan: number;
  monthlyPaymentYuan: number;
  monthlyRatio: number;
}

export type HardFilterCheckKey =
  | "budget"
  | "district"
  | "schoolRisk"
  | "commute"
  | "tags"
  | "builtYear";

export type HardFilterCheckStatus = "pass" | "fail" | "skipped";

export interface HardFilterCheck {
  status: HardFilterCheckStatus;
  detail: string;
}

export interface HardFilterResult {
  passed: boolean;
  rejectionReasons: string[];
  skippedChecks: string[];
  checks: Record<HardFilterCheckKey, HardFilterCheck>;
}

export interface EvaluationResult {
  targetType: "community" | "plate";
  targetId: string;
  targetName: string;
  plateId: string;
  plateName: string;
  districtId: string;
  passedHardFilters: boolean;
  rejectionReasons: string[];
  skippedChecks: string[];
  hardFilterChecks: Record<HardFilterCheckKey, HardFilterCheck>;
  totalScore: number | null;
  confidence: number;
  lowConfidenceWarning: boolean;
  dimensions: DimensionResult[];
  missingMetrics: Array<{ key: MetricKey; reason: string }>;
  finance: FinanceResult;
  isFallbackFromPlateCenter: boolean;
  fallbackNote: string | null;
  schoolCardInheritedFromPlate: boolean;
  dataCoverage: { validMetrics: number; totalMetrics: 12 };
  weightsUsed: DimensionWeights;
}

export interface PlateEvaluation {
  plate: {
    id: string;
    name: string;
    districtId: string;
    avgPriceSqm: number;
    center: { lng: number; lat: number };
  };
  representative: EvaluationResult;
  communities: EvaluationResult[];
  passedBenchmarkCount: number;
  allBenchmarksRejected: boolean;
  isFallbackFromPlateCenter: boolean;
}

export interface EvaluateAllResult {
  profile: UserProfileDTO;
  weightsUsed: DimensionWeights;
  plates: PlateEvaluation[];
  generatedAt: string;
}

export interface EvaluationOptions {
  profileId?: string;
  preset?: PresetKey;
  weights?: DimensionWeights;
  includeRejected?: boolean;
}
