/** `/data` 与板块详情页的北京示例文本：不含真实隐私信息。 */
export const SAMPLE_BEIKE_DETAIL = `望京西园三区 小区详情
均价8.5万/㎡，2014年建成，板楼，商品房。
物业费3.2元/㎡/月，集中供暖，容积率2.4，车位比1:1.2。
距地铁14号线望京南站约650米。
所属学区望京片区。`;

export const SAMPLE_WECHAT_LISTING = "望京新城 89平米 623万 2001年 板塔结合 满五唯一 2室1厅";

export interface SampleText {
  key: string;
  label: string;
  text: string;
}

export const SAMPLE_TEXTS: SampleText[] = [
  { key: "beike", label: "贝壳小区详情", text: SAMPLE_BEIKE_DETAIL },
  { key: "wechat", label: "微信中介房源", text: SAMPLE_WECHAT_LISTING },
];
