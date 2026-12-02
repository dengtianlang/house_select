import { describe, expect, it, vi } from "vitest";
import { parseRegexText } from "@/lib/parser";
import {
  PARSER_SAMPLES,
  SAMPLE_BEIKE_DETAIL,
  SAMPLE_MINIMAL,
  SAMPLE_NEGATION,
  SAMPLE_NOISE,
  SAMPLE_SCHOOL_RISK,
  SAMPLE_WECHAT_LISTING,
} from "../fixtures/parser-samples";

function parse(sample: string) {
  return parseRegexText(sample);
}

describe("US1 本地离线正则解析器", () => {
  it("贝壳小区详情：抽取全部客观字段并保留来源片段", () => {
    const result = parse(SAMPLE_BEIKE_DETAIL);
    expect(result.parsed.name).toBe("望京西园三区");
    expect(result.parsed.plateNameHint).toBe("望京");
    expect(result.parsed.avgPriceSqm).toBe(85000);
    expect(result.parsed.builtYear).toBe(2014);
    expect(result.parsed.buildingType).toBe("板楼");
    expect(result.parsed.propertyType).toBe("商品房");
    expect(result.parsed.qualityScores).toEqual({
      plotRatio: 2.4,
      parkingRatio: 1.2,
      propertyFee: 3.2,
      heatingType: "集中供暖",
    });
    expect(result.parsed.nearestMetro).toEqual({
      stationName: "望京南站",
      distanceMeters: 650,
      lines: 1,
    });
    expect(result.parsed.schoolCard?.zoneName).toBe("望京片区");
    expect(result.evidence.avgPriceSqm).toContain("万/㎡");
    expect(result.evidence.nearestMetro).toContain("望京南站");
  });

  it("微信中介文本：唯一总价+面积反推均价并输出房源参考摘要", () => {
    const result = parse(SAMPLE_WECHAT_LISTING);
    expect(result.parsed.name).toBe("望京新城");
    expect(result.parsed.avgPriceSqm).toBe(70000);
    expect(result.parsed.builtYear).toBe(2001);
    expect(result.parsed.buildingType).toBe("板塔结合");
    expect(result.listingHints).toEqual({
      totalPriceWan: 623,
      areaSqm: 89,
      layout: "2室1厅",
      tradeTags: ["满五唯一"],
      derivedAvgPriceFormula: "623万 ÷ 89㎡ ≈ 70,000元/㎡",
    });
    expect(result.parsed.qualityScores ?? {}).not.toHaveProperty("communityStars");
  });

  it("学区风险段落：规范标签映射且不生成主观星级", () => {
    const result = parse(SAMPLE_SCHOOL_RISK);
    expect(result.parsed.name).toBe("融科橄榄城");
    expect(result.parsed.plateNameHint).toBe("望京");
    expect(result.parsed.avgPriceSqm).toBeUndefined();
    expect(result.parsed.schoolCard).toEqual({
      zoneName: "望京片区",
      riskTags: ["稳健多校派位", "六年一学位已占用"],
      schoolsSummary: "望京实验、陈经纶分校",
      policyNotes: "多校派位为主,学位占用需核查",
    });
    expect(result.parsed.schoolCard ?? {}).not.toHaveProperty("comboRating");
  });

  it("否定语境：有电梯/纯板楼/人车分流/远离主干道不误触发硬伤", () => {
    const result = parse(SAMPLE_NEGATION);
    expect(result.parsed.pitfallTags).toEqual(["临高架"]);
    expect(result.parsed.pitfallTags).not.toContain("无电梯");
    expect(result.parsed.pitfallTags).not.toContain("塔楼");
    expect(result.parsed.pitfallTags).not.toContain("无明显人车分流");
    expect(result.parsed.pitfallTags).not.toContain("临主干道");
    expect(result.parsed.buildingType).toBe("板楼");
    expect(result.parsed.nearestMetro).toEqual({
      stationName: "望京南站",
      distanceMeters: 500,
      lines: 1,
    });
  });

  it("极简文本：仅抽取 name / 板块提示 / 均价，其余保持 undefined", () => {
    const result = parse(SAMPLE_MINIMAL);
    expect(result.parsed.name).toBe("融科橄榄城");
    expect(result.parsed.plateNameHint).toBe("望京");
    expect(result.parsed.avgPriceSqm).toBe(96000);
    expect(result.parsed.builtYear).toBeUndefined();
    expect(result.parsed.buildingType).toBeUndefined();
    expect(result.parsed.qualityScores).toBeUndefined();
    expect(result.parsed.schoolCard).toBeUndefined();
    expect(result.parsed.pitfallTags).toBeUndefined();
    expect(result.parsed.nearestMetro).toBeUndefined();
  });

  it("无房产关键词噪声：返回空结果与温和提示，不抛异常", () => {
    const result = parse(SAMPLE_NOISE);
    expect(result.parsed).toEqual({});
    expect(result.listingHints).toEqual({});
    expect(result.warnings.join("")).toContain("未能从文本中识别出小区或价格信息");
  });

  it("价格歧义与数字排除：直接均价优先、多组总价不反推、号线/米/户型/物业费/满年不误判", () => {
    const both = parse("总价620万 89㎡ 均价85000元/㎡ 满五唯一");
    expect(both.parsed.avgPriceSqm).toBe(85000);
    expect(both.listingHints.totalPriceWan).toBe(620);
    expect(both.listingHints.areaSqm).toBe(89);
    expect(both.listingHints.derivedAvgPriceFormula).toBeUndefined();

    const ambiguous = parse("房源A 500万 80㎡，房源B 600万 90㎡");
    expect(ambiguous.parsed.avgPriceSqm).toBeUndefined();
    expect(ambiguous.warnings.join("")).toContain("多组总价/面积");

    const noiseNumbers = parse(
      "距地铁14号线望京南站600米，2室1厅，物业费3.2元/㎡/月，满5年，2014年建成",
    );
    expect(noiseNumbers.parsed.builtYear).toBe(2014);
    expect(noiseNumbers.parsed.avgPriceSqm).toBeUndefined();
    expect(noiseNumbers.listingHints.areaSqm).toBeUndefined();
    expect(noiseNumbers.listingHints.layout).toBe("2室1厅");
    expect(noiseNumbers.listingHints.tradeTags).toEqual(["满五"]);
  });

  it("零外网请求：解析全部样本不调用 fetch", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      for (const sample of PARSER_SAMPLES) parse(sample.text);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("任何样本都不产生 communityStars 或 comboRating", () => {
    for (const sample of PARSER_SAMPLES) {
      const result = parse(sample.text);
      expect(result.parsed.qualityScores ?? {}).not.toHaveProperty("communityStars");
      expect(result.parsed.schoolCard ?? {}).not.toHaveProperty("comboRating");
    }
  });

  it("支持 w/平、均价w、1200米四位数地铁距离与回迁房/央产房/两限房产权", () => {
    const metroLong = parse(
      "测试盘A 望京 8.5w/平 距地铁14号线望京站约1200米 央产房",
    );
    expect(metroLong.parsed.avgPriceSqm).toBe(85000);
    expect(metroLong.parsed.nearestMetro).toEqual({
      stationName: "望京站",
      distanceMeters: 1200,
      lines: 1,
    });
    expect(metroLong.parsed.propertyType).toBe("央产房");

    const avgW = parse("测试盘B 望京 均价9.2w 回迁房");
    expect(avgW.parsed.avgPriceSqm).toBe(92000);
    expect(avgW.parsed.propertyType).toBe("回迁房");

    const liangxian = parse("测试盘C 望京 两限房 均价4.8万/㎡");
    expect(liangxian.parsed.propertyType).toBe("两限房");
  });
});
