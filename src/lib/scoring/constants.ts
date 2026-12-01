import type {
  DimensionKey,
  DimensionWeights,
  MetricKey,
  PresetKey,
} from "./types";

export const COORD_BOUNDS = {
  lngMin: 115.4,
  lngMax: 117.6,
  latMin: 39.4,
  latMax: 41.1,
} as const;

export const DEFAULT_PROFILE_ID = "default";
export const LOW_CONFIDENCE_THRESHOLD = 0.7;
export const TOTAL_METRIC_COUNT = 12;

export const DIMENSION_KEYS: readonly DimensionKey[] = [
  "potential",
  "school",
  "quality",
  "amenities",
  "finance",
];

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  potential: "区域潜力",
  school: "学区",
  quality: "居住质量",
  amenities: "周边配套",
  finance: "交易与财务匹配",
};

export interface MetricDefinition {
  key: MetricKey;
  dimension: DimensionKey;
  label: string;
}

export const METRIC_DEFINITIONS: readonly MetricDefinition[] = [
  {
    key: "potential.industry_transit",
    dimension: "potential",
    label: "产业吸附与轨道规划兑现",
  },
  {
    key: "potential.liquidity_supply",
    dimension: "potential",
    label: "二手流动性与新房分流压力",
  },
  { key: "school.combo_quality", dimension: "school", label: "小升初组合质量" },
  {
    key: "school.policy_certainty",
    dimension: "school",
    label: "政策确定性与锁学位风险",
  },
  {
    key: "quality.building_age",
    dimension: "quality",
    label: "房龄与建筑/产权形态",
  },
  {
    key: "quality.community_quality",
    dimension: "quality",
    label: "社区品质与物业印象",
  },
  {
    key: "quality.pitfall_hardship",
    dimension: "quality",
    label: "实地避坑硬伤扣分",
  },
  { key: "amenities.commute", dimension: "amenities", label: "早高峰通勤耗时" },
  {
    key: "amenities.metro_distance",
    dimension: "amenities",
    label: "最近地铁站步行距离",
  },
  {
    key: "amenities.poi_convenience",
    dimension: "amenities",
    label: "商业/三甲医疗/公园综合便利",
  },
  {
    key: "finance.buyable_area_fit",
    dimension: "finance",
    label: "预算可买面积匹配度",
  },
  {
    key: "finance.monthly_payment_fit",
    dimension: "finance",
    label: "估算月供承受度",
  },
] as const;

export const PRESET_WEIGHTS: Record<
  PresetKey,
  { label: string; weights: DimensionWeights }
> = {
  commuter: {
    label: "刚需通勤优先",
    weights: { potential: 20, school: 10, quality: 15, amenities: 35, finance: 20 },
  },
  school: {
    label: "学区兼顾自住",
    weights: { potential: 15, school: 35, quality: 20, amenities: 20, finance: 10 },
  },
  improvement: {
    label: "改善居住优先",
    weights: { potential: 20, school: 15, quality: 35, amenities: 20, finance: 10 },
  },
  asset: {
    label: "资产保值流通",
    weights: { potential: 30, school: 20, quality: 20, amenities: 15, finance: 15 },
  },
};

export const VETO_TAGS = [
  "无电梯",
  "塔楼",
  "回迁房",
  "临高架",
  "临铁路",
  "顶层无电梯",
  "半地下",
] as const;

export const MINOR_PITFALL_TAGS = [
  "临主干道",
  "无明显人车分流",
  "自采暖成本高",
  "车位紧张",
  "物业口碑差",
  "噪音明显",
] as const;

export const MINOR_PITFALL_DEDUCTION = 15;
/** 未被用户列为一票否决的重度硬伤，仍在避坑指标中扣分。 */
export const VETO_PITFALL_DEDUCTION = 20;
export const PITFALL_SCORE_FLOOR = 20;

export const SCHOOL_RISK_TAGS = {
  highRisk: "高滑档风险",
  stableMulti: "稳健多校派位",
  singleSchool: "单校确定",
  nineYear: "九年一贯",
  occupied: "六年一学位已占用",
} as const;

export const SCHOOL_RISK_SCORES = {
  highRisk: 40,
  stableMulti: 75,
  singleSchool: 95,
  nineYear: 95,
  occupiedPenalty: 15,
} as const;

export const PREFERRED_YEAR_BUCKETS = {
  top: 95,
  recent: 75,
  middle: 55,
  old: 45,
} as const;

export const METRO_SCORES = {
  within500: 100,
  within800: 80,
  within1200: 55,
  beyond: 25,
  interchangeBonus: 8,
} as const;
