/** 004 离线正则解析器测试样本：覆盖 6 类典型北京文本，不含真实隐私信息。 */

export const SAMPLE_BEIKE_DETAIL = `望京西园三区 小区详情
均价8.5万/㎡，2014年建成，板楼，商品房。
物业费3.2元/㎡/月，集中供暖，容积率2.4，车位比1:1.2。
距地铁14号线望京南站约650米。
所属学区望京片区。`;

export const SAMPLE_WECHAT_LISTING =
  "望京新城 89平米 623万 2001年 板塔结合 满五唯一 2室1厅";

export const SAMPLE_SCHOOL_RISK = `小区：融科橄榄城（望京）
学区：望京片区，划片多校派位，六年一学位已占用。
对口学校：望京实验、陈经纶分校。
政策：多校派位为主，学位占用需核查。`;

export const SAMPLE_NEGATION = `纯板楼、有电梯、人车分流、距地铁14号线望京南站约500米，但北侧临高架、远离主干道。`;

export const SAMPLE_MINIMAL = "融科橄榄城 望京 9.6万/平";

export const SAMPLE_NOISE = "明天上午十点开会别忘了";

export interface ParserSample {
  key: string;
  label: string;
  text: string;
}

export const PARSER_SAMPLES: ParserSample[] = [
  { key: "beike", label: "贝壳小区详情", text: SAMPLE_BEIKE_DETAIL },
  { key: "wechat", label: "微信中介房源", text: SAMPLE_WECHAT_LISTING },
  { key: "school", label: "学区风险段落", text: SAMPLE_SCHOOL_RISK },
  { key: "negation", label: "否定语境避坑", text: SAMPLE_NEGATION },
  { key: "minimal", label: "极简两字段", text: SAMPLE_MINIMAL },
  { key: "noise", label: "无房产噪声", text: SAMPLE_NOISE },
];
