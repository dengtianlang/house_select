import type { PotentialScores, SchoolCard } from "../scoring/types";

export interface DistrictSeed {
  id: string;
  name: string;
  schoolPolicySummary: string;
}

export interface PlateSeed {
  id: string;
  districtId: string;
  name: string;
  centerLng: number;
  centerLat: number;
  avgPriceSqm: number;
  potentialScores: PotentialScores;
  schoolCardDefault: SchoolCard;
  tags: string[];
}

export const SEED_DISTRICTS: DistrictSeed[] = [
  {
    id: "district-chaoyang",
    name: "朝阳",
    schoolPolicySummary:
      "朝阳以多校划片为主，部分片区九年一贯；重点关注小升初派位质量与六年一学位占用。",
  },
  {
    id: "district-dongcheng",
    name: "东城",
    schoolPolicySummary:
      "东城锁区，单校与九年一贯确定性相对较高；需核查六年一学位与多校派位风险。",
  },
  {
    id: "district-tongzhou",
    name: "通州",
    schoolPolicySummary:
      "副中心教育增量明显，多校派位与新建校兑现节奏需持续跟踪。",
  },
  {
    id: "district-haidian",
    name: "海淀",
    schoolPolicySummary:
      "海淀学位竞争激烈，多校派位与点招政策变化快，学区溢价需谨慎评估。",
  },
  {
    id: "district-fengtai",
    name: "丰台",
    schoolPolicySummary:
      "丰台学区确定性中等，丽泽等片区教育配套处于成长期。",
  },
  {
    id: "district-daxing",
    name: "大兴",
    schoolPolicySummary:
      "亦庄教育配套持续补强，多校派位与新建校兑现需跟踪。",
  },
];

export const SEED_PLATES: PlateSeed[] = [
  {
    id: "plate-wangjing",
    districtId: "district-chaoyang",
    name: "望京",
    centerLng: 116.47,
    centerLat: 39.996,
    avgPriceSqm: 95000,
    potentialScores: {
      industryTransitStars: 5,
      industryTransitRationale:
        "望京总部经济与互联网产业吸附强，14/17 号线通勤辐射稳定。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale:
        "二手成交活跃，但望京新房与次新供应形成一定分流压力。",
    },
    schoolCardDefault: {
      zoneName: "望京片区",
      comboRating: 4,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "望京实验、陈经纶分校等，派位质量中等偏上",
      policyNotes: "多校派位为主，六年一学位需核查占用情况",
    },
    tags: ["东北部通勤圈", "产业强", "次新与老小区分化"],
  },
  {
    id: "plate-jiuxianqiao",
    districtId: "district-chaoyang",
    name: "酒仙桥/将台",
    centerLng: 116.492,
    centerLat: 39.974,
    avgPriceSqm: 88000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "酒仙桥/将台靠近望京与 CBD，14 号线与 12 号线规划提升通勤预期。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale:
        "老小区与次新混合，流动性中等，新房分流较明显。",
    },
    schoolCardDefault: {
      zoneName: "酒仙桥片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "酒仙桥一小、将台路片区，派位确定性一般",
      policyNotes: "以多校派位为主，需关注片区内校际差异",
    },
    tags: ["老破小与次新断层", "望京/CBD 双辐射"],
  },
  {
    id: "plate-taiyangong",
    districtId: "district-chaoyang",
    name: "太阳宫",
    centerLng: 116.447,
    centerLat: 39.972,
    avgPriceSqm: 105000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "太阳宫成熟居住区，10/17 号线连接望京与国贸，就业辐射稳定。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "高端次新成交活跃，流动性较好。",
    },
    schoolCardDefault: {
      zoneName: "太阳宫片区",
      comboRating: 4,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "人大附朝阳实验等，片区口碑较好",
      policyNotes: "多校派位与学位占用需逐校核查",
    },
    tags: ["成熟改善", "地铁沿线", "价格高"],
  },
  {
    id: "plate-chaoqing",
    districtId: "district-chaoyang",
    name: "朝青/青年路",
    centerLng: 116.517,
    centerLat: 39.929,
    avgPriceSqm: 72000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "朝青商业与 6 号线通勤成熟，青年路商圈吸附强。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "二手成交活跃，刚需与改善需求稳定。",
    },
    schoolCardDefault: {
      zoneName: "朝青片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "星河实验、十里堡片区，派位中等",
      policyNotes: "多校派位为主，片区内学校差异较大",
    },
    tags: ["6 号线", "商业成熟", "刚需友好"],
  },
  {
    id: "plate-beiyuan",
    districtId: "district-chaoyang",
    name: "北苑/来广营",
    centerLng: 116.424,
    centerLat: 40.041,
    avgPriceSqm: 68000,
    potentialScores: {
      industryTransitStars: 3,
      industryTransitRationale:
        "北苑/来广营承接望京外溢，13 号线与 17 号线提升通勤便利。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "次新供应较多，新房分流压力中等。",
    },
    schoolCardDefault: {
      zoneName: "北苑片区",
      comboRating: 3,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "朝外、和平街等分校，派位确定性一般",
      policyNotes: "新建校兑现与多校派位需跟踪",
    },
    tags: ["望京外溢", "次新多", "总价友好"],
  },
  {
    id: "plate-changying",
    districtId: "district-chaoyang",
    name: "常营/管庄",
    centerLng: 116.599,
    centerLat: 39.929,
    avgPriceSqm: 55000,
    potentialScores: {
      industryTransitStars: 3,
      industryTransitRationale:
        "常营/管庄 6 号线通勤成熟，承接朝阳东部与副中心产业辐射。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "刚需成交活跃，新房供应形成分流。",
    },
    schoolCardDefault: {
      zoneName: "常营片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "陈经纶保利、常营片区，派位中等",
      policyNotes: "多校派位为主，片区内口碑分化",
    },
    tags: ["6 号线", "刚需", "价格洼地"],
  },
  {
    id: "plate-shuangjing",
    districtId: "district-chaoyang",
    name: "双井/百子湾",
    centerLng: 116.462,
    centerLat: 39.893,
    avgPriceSqm: 82000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "双井/百子湾紧邻 CBD，7/10 号线通勤强，租售需求活跃。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "CBD 外溢成交活跃，流动性好。",
    },
    schoolCardDefault: {
      zoneName: "双井片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "垂杨柳、劲松片区，派位确定性一般",
      policyNotes: "多校派位为主，老小区学区溢价需谨慎",
    },
    tags: ["CBD 通勤", "老小区多", "租售活跃"],
  },
  {
    id: "plate-yayuncun",
    districtId: "district-chaoyang",
    name: "亚运村/安贞",
    centerLng: 116.409,
    centerLat: 39.966,
    avgPriceSqm: 85000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "亚运村/安贞成熟城区，8/10 号线与北部产业辐射稳定。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "改善需求稳定，二手流动性较好。",
    },
    schoolCardDefault: {
      zoneName: "亚运村片区",
      comboRating: 4,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "中关村朝阳、安贞片区，口碑中等偏上",
      policyNotes: "多校派位与学位占用需逐校确认",
    },
    tags: ["成熟城区", "改善", "地铁密集"],
  },
  {
    id: "plate-hepingli",
    districtId: "district-dongcheng",
    name: "和平里",
    centerLng: 116.421,
    centerLat: 39.958,
    avgPriceSqm: 115000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "和平里东城核心，5 号线/13 号线通勤与城央资源稳定。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "东城学区房成交活跃，流动性强。",
    },
    schoolCardDefault: {
      zoneName: "和平里片区",
      comboRating: 5,
      riskTags: ["单校确定", "六年一学位"],
      schoolsSummary: "和平里一小、171 等，单校确定性较高",
      policyNotes: "单校为主，六年一学位占用必须核查",
    },
    tags: ["东城学区", "城央", "老房多"],
  },
  {
    id: "plate-chongwenmen",
    districtId: "district-dongcheng",
    name: "崇文门",
    centerLng: 116.418,
    centerLat: 39.9,
    avgPriceSqm: 105000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "崇文门城央商圈，2/5 号线通勤便利，就业与生活资源成熟。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "核心区成交活跃，流动性较好。",
    },
    schoolCardDefault: {
      zoneName: "崇文门片区",
      comboRating: 4,
      riskTags: ["单校确定", "六年一学位"],
      schoolsSummary: "崇文小学、汇文片区，口碑较好",
      policyNotes: "单校确定性较高，学位占用需核查",
    },
    tags: ["城央", "学区", "商业成熟"],
  },
  {
    id: "plate-guangqumen",
    districtId: "district-dongcheng",
    name: "广渠门",
    centerLng: 116.437,
    centerLat: 39.895,
    avgPriceSqm: 100000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "广渠门东城南部，7 号线与城央资源，通勤稳定。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "东城南部改善成交活跃。",
    },
    schoolCardDefault: {
      zoneName: "广渠门片区",
      comboRating: 4,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "广渠门中学、花市片区，口碑中等偏上",
      policyNotes: "多校派位与学位占用需核查",
    },
    tags: ["东城南部", "学区", "改善"],
  },
  {
    id: "plate-dongzhimen",
    districtId: "district-dongcheng",
    name: "东直门/北新桥",
    centerLng: 116.434,
    centerLat: 39.941,
    avgPriceSqm: 108000,
    potentialScores: {
      industryTransitStars: 5,
      industryTransitRationale:
        "东直门枢纽与使馆区，2/13 号线通勤极强，就业辐射广。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "城央稀缺房源成交活跃，流动性强。",
    },
    schoolCardDefault: {
      zoneName: "东直门片区",
      comboRating: 5,
      riskTags: ["单校确定", "九年一贯"],
      schoolsSummary: "史家、东直门片区，确定性高",
      policyNotes: "单校/九年一贯为主，仍需核对当年政策",
    },
    tags: ["枢纽", "城央", "学区强"],
  },
  {
    id: "plate-yunhe",
    districtId: "district-tongzhou",
    name: "运河核心区/新华大街",
    centerLng: 116.663,
    centerLat: 39.909,
    avgPriceSqm: 52000,
    potentialScores: {
      industryTransitStars: 5,
      industryTransitRationale:
        "副中心行政与运河商务区，6 号线/平谷线规划增量明确。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "次新供应多，新房分流压力较大。",
    },
    schoolCardDefault: {
      zoneName: "运河核心区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "北京小学通州分校等，派位中等",
      policyNotes: "新建校兑现与多校派位需跟踪",
    },
    tags: ["副中心", "规划增量", "次新多"],
  },
  {
    id: "plate-wuzixueyuan",
    districtId: "district-tongzhou",
    name: "物资学院/草房",
    centerLng: 116.626,
    centerLat: 39.924,
    avgPriceSqm: 42000,
    potentialScores: {
      industryTransitStars: 3,
      industryTransitRationale:
        "6 号线东端通勤，承接副中心外溢，通勤时间可控。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "刚需成交为主，流动性中等。",
    },
    schoolCardDefault: {
      zoneName: "物资学院片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "物资学院、草房片区，派位中等",
      policyNotes: "多校派位为主，教育资源仍在补强",
    },
    tags: ["6 号线", "总价低", "外溢"],
  },
  {
    id: "plate-liyuan",
    districtId: "district-tongzhou",
    name: "梨园/九棵树",
    centerLng: 116.639,
    centerLat: 39.88,
    avgPriceSqm: 43000,
    potentialScores: {
      industryTransitStars: 3,
      industryTransitRationale:
        "梨园/九棵树成熟居住区，八通线通勤成熟。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "刚需成交稳定，次新供应分流。",
    },
    schoolCardDefault: {
      zoneName: "梨园片区",
      comboRating: 3,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "梨园、九棵树片区，派位中等",
      policyNotes: "多校派位为主，学位占用需核查",
    },
    tags: ["八通线", "成熟社区", "总价友好"],
  },
  {
    id: "plate-qinghe",
    districtId: "district-haidian",
    name: "清河/上地",
    centerLng: 116.307,
    centerLat: 40.033,
    avgPriceSqm: 85000,
    potentialScores: {
      industryTransitStars: 5,
      industryTransitRationale:
        "上地产业与 13 号线，互联网就业吸附强。",
      liquiditySupplyStars: 4,
      liquiditySupplyRationale: "海淀成交活跃，学区溢价明显。",
    },
    schoolCardDefault: {
      zoneName: "清河片区",
      comboRating: 4,
      riskTags: ["稳健多校派位", "六年一学位"],
      schoolsSummary: "清河、上地片区，派位竞争激烈",
      policyNotes: "多校派位与学位占用需逐校核查",
    },
    tags: ["产业强", "海淀学区", "通勤强"],
  },
  {
    id: "plate-lize",
    districtId: "district-fengtai",
    name: "丽泽",
    centerLng: 116.322,
    centerLat: 39.865,
    avgPriceSqm: 70000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "丽泽金融商务区增量，14/16 号线提升通勤与就业。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "新盘供应多，二手流动性仍在成长。",
    },
    schoolCardDefault: {
      zoneName: "丽泽片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "丽泽、丰台片区，教育配套成长中",
      policyNotes: "多校派位为主，新建校兑现需跟踪",
    },
    tags: ["金融商务区", "规划增量", "新盘多"],
  },
  {
    id: "plate-yizhuang",
    districtId: "district-daxing",
    name: "亦庄核心区",
    centerLng: 116.506,
    centerLat: 39.795,
    avgPriceSqm: 55000,
    potentialScores: {
      industryTransitStars: 4,
      industryTransitRationale:
        "亦庄产业与 17 号线/亦庄线，职住平衡较好。",
      liquiditySupplyStars: 3,
      liquiditySupplyRationale: "新房供应多，二手流动性中等。",
    },
    schoolCardDefault: {
      zoneName: "亦庄片区",
      comboRating: 3,
      riskTags: ["稳健多校派位"],
      schoolsSummary: "亦庄实验、人大附经开片区，派位中等",
      policyNotes: "多校派位为主，教育配套持续补强",
    },
    tags: ["产业", "职住平衡", "新房多"],
  },
];
