import { describe, expect, it } from "vitest";

import {
  createAmapResponseError,
  classifyAmapInfoCode,
  GLOBAL_AMAP_INFOCODES,
  isGlobalAmapError,
} from "@/server/amap/errors";
import {
  extractPoiCount,
  normalizeDrivingMinutes,
  normalizeGeocodeResults,
  normalizeNearestMetro,
  normalizePoiSummary,
  normalizeTransitMinutes,
  normalizeWalkingMinutes,
} from "@/server/amap/normalizers";
import {
  drivingPayload,
  placeAroundPayload,
  placeTextPayload,
  transitPayload,
  walkingPayload,
  type FakePoi,
} from "../fixtures/amap";

const BEIJING_METRO_POI = (name: string, distance: number, extra?: Partial<FakePoi>): FakePoi => ({
  name,
  typecode: "150500",
  location: "116.40,39.90",
  distance,
  ...extra,
});

describe("normalizeTransitMinutes（公交综合路径）", () => {
  it("3620 秒向上取整为 61 分钟", () => {
    expect(normalizeTransitMinutes(transitPayload(3620))).toBe(61);
  });

  it("空字符串 duration 抛出中文错误", () => {
    expect(() =>
      normalizeTransitMinutes({ route: { transits: [{ duration: "" }] } }),
    ).toThrow(/耗时缺失或非法/);
  });

  it("缺失 duration 抛出中文错误", () => {
    expect(() =>
      normalizeTransitMinutes({ route: { transits: [{}] } }),
    ).toThrow(/耗时缺失或非法/);
    expect(() => normalizeTransitMinutes({})).toThrow(/耗时缺失或非法/);
  });

  it("非法 duration 抛出中文错误", () => {
    expect(() =>
      normalizeTransitMinutes({ route: { transits: [{ duration: "abc" }] } }),
    ).toThrow(/耗时缺失或非法/);
  });
});

describe("normalizeDrivingMinutes / normalizeWalkingMinutes", () => {
  it("驾车 1850 秒向上取整为 31 分钟", () => {
    expect(normalizeDrivingMinutes(drivingPayload(1850))).toBe(31);
  });

  it("步行 600 秒向上取整为 10 分钟", () => {
    expect(
      normalizeWalkingMinutes(walkingPayload({ durationSeconds: 600 })),
    ).toBe(10);
  });

  it("负 duration 抛出中文错误", () => {
    expect(() => normalizeDrivingMinutes(drivingPayload(-1))).toThrow(
      /耗时缺失或非法/,
    );
    expect(() =>
      normalizeWalkingMinutes(walkingPayload({ durationSeconds: -1 })),
    ).toThrow(/耗时缺失或非法/);
  });

  it("非法 duration 抛出中文错误", () => {
    expect(() =>
      normalizeDrivingMinutes({ route: { paths: [{ duration: "abc" }] } }),
    ).toThrow(/耗时缺失或非法/);
    expect(() =>
      normalizeWalkingMinutes({ route: { paths: [{ duration: null }] } }),
    ).toThrow(/耗时缺失或非法/);
  });
});

describe("extractPoiCount（周边检索计数）", () => {
  it("读取顶层 count，12 保持为 12", () => {
    expect(extractPoiCount(placeAroundPayload(12, []))).toBe(12);
  });

  it("空字符串、缺失与负数均按 0 处理", () => {
    expect(extractPoiCount("")).toBe(0);
    expect(extractPoiCount({})).toBe(0);
    expect(extractPoiCount({ count: "" })).toBe(0);
    expect(extractPoiCount({ count: "-3" })).toBe(0);
  });
});

describe("normalizePoiSummary（POI 计数 → 星级与备注）", () => {
  it("12/2/3 得到 5 星、可解释备注与精确计数", () => {
    const summary = normalizePoiSummary({
      commercial: placeAroundPayload(12, []),
      hospital: placeAroundPayload(2, []),
      park: placeAroundPayload(3, []),
    });

    expect(summary.convenienceStars).toBe(5);
    expect(summary.notes).toContain("12");
    expect(summary.notes).toContain("2");
    expect(summary.notes).toContain("3");
    expect(summary.notes).toBe(
      "1km 商超/菜场 12 处；3km 三甲/综合医院 2 家；1.5km 公园 3 处",
    );
    expect(summary.counts).toEqual({
      commercial1km: 12,
      hospital3km: 2,
      park1500m: 3,
    });
  });
});

describe("normalizeNearestMetro（最近地铁站）", () => {
  it("距离 500 / 900 的两个地铁 POI 中选择 500", () => {
    const result = normalizeNearestMetro(
      placeAroundPayload(2, [
        BEIJING_METRO_POI("地铁一号线A站", 500),
        BEIJING_METRO_POI("地铁二号线B站", 900),
      ]),
    );

    expect(result).not.toBeNull();
    expect(result?.stationName).toBe("地铁一号线A站");
    expect(result?.distanceMeters).toBe(500);
  });

  it("步行 steps 累加 360 米覆盖 POI 距离", () => {
    const result = normalizeNearestMetro(
      placeAroundPayload(1, [BEIJING_METRO_POI("地铁站", 500)]),
      walkingPayload({
        durationSeconds: 600,
        steps: [{ distance: 100 }, { distance: 120 }, { distance: 140 }],
      }),
    );

    expect(result).not.toBeNull();
    expect(result?.stationName).toBe("地铁站");
    expect(result?.distanceMeters).toBe(360);
  });

  it("无地铁 POI 时返回 null", () => {
    const result = normalizeNearestMetro(
      placeAroundPayload(1, [
        {
          name: "24小时便利店",
          typecode: "060200",
          location: "116.40,39.90",
          distance: 100,
        },
      ]),
    );

    expect(result).toBeNull();
  });

  it("非地铁 POI 即使距离更近也被忽略", () => {
    const result = normalizeNearestMetro(
      placeAroundPayload(2, [
        {
          name: "便利店",
          typecode: "060200",
          location: "116.40,39.90",
          distance: 100,
        },
        BEIJING_METRO_POI("地铁站", 800),
      ]),
    );

    expect(result?.stationName).toBe("地铁站");
    expect(result?.distanceMeters).toBe(800);
  });

  it("buslines 数组转换为 lines 计数（上限 4）", () => {
    const result = normalizeNearestMetro(
      placeAroundPayload(1, [
        BEIJING_METRO_POI("地铁站", 500, {
          buslines: [{ name: "1路" }, { name: "2路" }, { name: "3路" }],
        }),
      ]),
    );

    expect(result?.lines).toBe(3);
  });

  it("无 buslines 时 lines 为 undefined，不做猜测", () => {
    const result = normalizeNearestMetro(
      placeAroundPayload(1, [BEIJING_METRO_POI("地铁站", 500)]),
    );

    expect(result).not.toBeNull();
    expect(result?.lines).toBeUndefined();
    expect(result).not.toHaveProperty("lines");
  });
});

describe("normalizeGeocodeResults（地理编码候选过滤）", () => {
  it("保留北京边界内候选并映射字段", () => {
    const results = normalizeGeocodeResults(
      placeTextPayload([
        {
          name: "北京某小区",
          location: "116.40,39.90",
          address: "北京市朝阳区",
        },
      ]),
    );

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      name: "北京某小区",
      address: "北京市朝阳区",
      lng: 116.4,
      lat: 39.9,
    });
  });

  it("过滤上海与非法坐标", () => {
    const results = normalizeGeocodeResults(
      placeTextPayload([
        { name: "上海某小区", location: "121.47,31.23" },
        { name: "非法坐标", location: "abc,def" },
        { name: "缺纬度", location: "116.40" },
        { name: "北京某小区", location: "116.40,39.90" },
      ]),
    );

    expect(results).toHaveLength(1);
    expect(results[0]?.name).toBe("北京某小区");
  });

  it("最多返回 5 条", () => {
    const pois = Array.from({ length: 7 }, (_, index) => ({
      name: `北京候选${index + 1}`,
      location: `116.${40 + index},39.90`,
    }));

    const results = normalizeGeocodeResults(placeTextPayload(pois));

    expect(results).toHaveLength(5);
    expect(results.map((item) => item.name)).toEqual([
      "北京候选1",
      "北京候选2",
      "北京候选3",
      "北京候选4",
      "北京候选5",
    ]);
  });

  it("空 pois（\"\"）返回空数组", () => {
    expect(normalizeGeocodeResults({ pois: "" })).toEqual([]);
    expect(normalizeGeocodeResults(placeTextPayload([]))).toEqual([]);
  });
});

describe("高德错误分类与脱敏", () => {
  it("INVALID_USER_KEY / 10001 为 global，消息含 infocode 且不含 key 或 URL", () => {
    const error = createAmapResponseError({
      status: "0",
      info: "INVALID_USER_KEY",
      infocode: "10001",
    });

    expect(error.kind).toBe("global");
    expect(error.infoCode).toBe("10001");
    expect(error.message).toContain("INVALID_USER_KEY");
    expect(error.message).toContain("10001");
    expect(error.message).not.toContain("key=");
    expect(error.message).not.toContain("fake-test-key");
    expect(error.message).not.toMatch(/https?:\/\//i);
  });

  it.each([...GLOBAL_AMAP_INFOCODES])("%s 为 global", (infocode) => {
    const error = createAmapResponseError({
      status: "0",
      info: "GLOBAL_ERROR",
      infocode,
    });

    expect(error.kind).toBe("global");
    expect(error.infoCode).toBe(infocode);
  });

  it("11111 为 item", () => {
    const error = createAmapResponseError({
      status: "0",
      info: "ENGINE_RESPONSE_DATA_ERROR",
      infocode: "11111",
    });

    expect(error.kind).toBe("item");
    expect(error.infoCode).toBe("11111");
  });

  it("isGlobalAmapError 仅对 global 的 AmapError 返回 true", () => {
    const globalError = createAmapResponseError({
      status: "0",
      info: "INVALID_USER_KEY",
      infocode: "10001",
    });
    const itemError = createAmapResponseError({
      status: "0",
      info: "ENGINE_RESPONSE_DATA_ERROR",
      infocode: "11111",
    });

    expect(isGlobalAmapError(globalError)).toBe(true);
    expect(isGlobalAmapError(itemError)).toBe(false);
    expect(isGlobalAmapError(new Error("普通错误"))).toBe(false);
    expect(isGlobalAmapError({ kind: "global" })).toBe(false);
  });

  it("classifyAmapInfoCode 对名称大小写不敏感", () => {
    expect(classifyAmapInfoCode("daily_query_over_limit")).toBe("global");
    expect(classifyAmapInfoCode("DAILY_QUERY_OVER_LIMIT")).toBe("global");
    expect(classifyAmapInfoCode("Daily_Query_Over_Limit")).toBe("global");
  });

  it("classifyAmapInfoCode 对未知/缺失值返回 item", () => {
    expect(classifyAmapInfoCode("11111")).toBe("item");
    expect(classifyAmapInfoCode("")).toBe("item");
    expect(classifyAmapInfoCode(undefined)).toBe("item");
  });
});
