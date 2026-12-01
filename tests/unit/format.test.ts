import { describe, expect, it } from "vitest";
import {
  formatArea,
  formatConfidence,
  formatMetricRaw,
  formatMonthly,
  formatPricePerSqm,
  formatScore,
  formatSource,
  isLowConfidence,
} from "@/client/format";

describe("前端格式化", () => {
  it("null 分值显示待补全，绝不显示 0", () => {
    expect(formatScore(null)).toBe("待补全");
    expect(formatScore(88.5)).toBe("88.5");
  });

  it("Confidence 百分比与低置信度判定", () => {
    expect(formatConfidence(0.655)).toBe("66%");
    expect(isLowConfidence(0.69)).toBe(true);
    expect(isLowConfidence(0.7)).toBe(false);
  });

  it("价格、面积、月供格式", () => {
    expect(formatPricePerSqm(95000)).toBe("9.5万/㎡");
    expect(formatArea(80)).toBe("80.0㎡");
    expect(formatMonthly(18859.88)).toBe("18,860元/月");
  });

  it("避坑标签三态在原始值中可区分", () => {
    expect(
      formatMetricRaw("quality.pitfall_hardship", { pitfallTags: null }),
    ).toBe("未采集");
    expect(
      formatMetricRaw("quality.pitfall_hardship", { pitfallTags: [] }),
    ).toBe("确认无硬伤");
    expect(
      formatMetricRaw("quality.pitfall_hardship", {
        pitfallTags: ["无电梯", "临高架"],
      }),
    ).toBe("无电梯、临高架");
  });

  it("通勤与地铁原始值可读", () => {
    expect(
      formatMetricRaw("amenities.commute", {
        maxCommuteMinutes: 75,
        workplaces: [
          { name: "望京", minutes: 21 },
          { name: "国贸", minutes: 51 },
        ],
      }),
    ).toContain("望京 21 分钟");
    expect(
      formatMetricRaw("amenities.metro_distance", {
        stationName: "望京站",
        distanceMeters: 450,
        lines: 2,
      }),
    ).toContain("望京站");
  });

  it("来源徽章中文化", () => {
    expect(formatSource("amap")).toBe("高德实测");
    expect(formatSource("fallback")).toBe("预置估算");
    expect(formatSource("manual")).toBe("人工修正");
  });
});
