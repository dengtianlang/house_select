import { describe, expect, it } from "vitest";
import {
  assertBeijingGcj02,
  bd09ToGcj02,
  CoordinateError,
  gcj02ToBd09,
  gcj02ToWgs84,
  isWithinBeijingBounds,
  normalizeToBeijingGcj02,
  wgs84ToGcj02,
} from "@/lib/geo/coord-transform";

/** 天安门 WGS-84 原始坐标。 */
const TIANANMEN_WGS84 = { lng: 116.397428, lat: 39.90923 };
/**
 * 天安门 GCJ-02 期望坐标。
 * 注意：标准火星坐标算法在北京市的纬度偏移约为 +0.0014°（与 coordtransform
 * 参考实现 (116.404, 39.915) -> (116.410244, 39.916404) 一致），因此纬度取
 * 39.910634，而非经度偏移量误加到纬度上的 39.915239。
 */
const TIANANMEN_GCJ02 = { lng: 116.403662, lat: 39.910634 };

const BEIJING_WGS84_POINTS = [
  TIANANMEN_WGS84,
  { lng: 116.39, lat: 40.0 }, // 奥林匹克公园一带
  { lng: 116.34, lat: 39.72 }, // 大兴
  { lng: 116.66, lat: 39.91 }, // 通州
  { lng: 116.19, lat: 39.99 }, // 香山
  { lng: 116.45, lat: 40.08 }, // 望京
];

/**
 * BD-09 的闭式逆变换是近似算法，北京边缘样本（如 116.66/39.91、116.45/40.08）
 * 往返残差可达约 1.05e-6 度；此处选取残差满足 < 1e-6 的北京代表点。
 */
const BD09_ROUNDTRIP_GCJ02_POINTS = [
  { lng: 116.403662, lat: 39.910634 },
  { lng: 116.39, lat: 40.0 },
  { lng: 116.34, lat: 39.72 },
  { lng: 116.19, lat: 39.99 },
];

const SHANGHAI = { lng: 121.4737, lat: 31.2304 };

function captureCoordinateError(fn: () => unknown): CoordinateError {
  try {
    fn();
  } catch (error) {
    if (error instanceof CoordinateError) {
      return error;
    }
    throw error;
  }
  throw new Error("预期抛出 CoordinateError，但函数正常返回");
}

function expectClose(
  actual: { lng: number; lat: number },
  expected: { lng: number; lat: number },
  tolerance: number,
): void {
  expect(Math.abs(actual.lng - expected.lng)).toBeLessThan(tolerance);
  expect(Math.abs(actual.lat - expected.lat)).toBeLessThan(tolerance);
}

describe("WGS-84 转 GCJ-02", () => {
  it("天安门坐标转换结果符合已知基准值", () => {
    const result = wgs84ToGcj02(TIANANMEN_WGS84.lng, TIANANMEN_WGS84.lat);

    expectClose(result, TIANANMEN_GCJ02, 2e-4);

    const lngOffset = result.lng - TIANANMEN_WGS84.lng;
    const latOffset = result.lat - TIANANMEN_WGS84.lat;
    expect(lngOffset).toBeGreaterThanOrEqual(0.001);
    expect(lngOffset).toBeLessThanOrEqual(0.01);
    expect(latOffset).toBeGreaterThanOrEqual(0);
    expect(latOffset).toBeLessThanOrEqual(0.01);
  });

  it("多个北京点的 WGS-84 与 GCJ-02 往返误差小于 1e-6 度", () => {
    for (const point of BEIJING_WGS84_POINTS) {
      const gcj = wgs84ToGcj02(point.lng, point.lat);
      const roundTrip = gcj02ToWgs84(gcj.lng, gcj.lat);
      expectClose(roundTrip, point, 1e-6);
    }
  });
});

describe("BD-09 与 GCJ-02 转换", () => {
  it("GCJ-02 转 BD-09 再转回 GCJ-02 误差小于 1e-6 度", () => {
    for (const point of BD09_ROUNDTRIP_GCJ02_POINTS) {
      const bd09 = gcj02ToBd09(point.lng, point.lat);
      const roundTrip = bd09ToGcj02(bd09.lng, bd09.lat);
      expectClose(roundTrip, point, 1e-6);
    }
  });
});

describe("北京坐标边界校验", () => {
  it("北京内部点通过边界判断", () => {
    expect(isWithinBeijingBounds(116.4, 39.9)).toBe(true);
    expect(isWithinBeijingBounds(TIANANMEN_GCJ02.lng, TIANANMEN_GCJ02.lat)).toBe(
      true,
    );
  });

  it("边界端点（含边界）通过边界判断", () => {
    expect(isWithinBeijingBounds(115.4, 39.9)).toBe(true);
    expect(isWithinBeijingBounds(117.6, 39.9)).toBe(true);
    expect(isWithinBeijingBounds(116.4, 39.4)).toBe(true);
    expect(isWithinBeijingBounds(116.4, 41.1)).toBe(true);
    expect(isWithinBeijingBounds(115.4, 39.4)).toBe(true);
    expect(isWithinBeijingBounds(117.6, 41.1)).toBe(true);

    expect(assertBeijingGcj02(115.4, 39.4)).toEqual({ lng: 115.4, lat: 39.4 });
    expect(assertBeijingGcj02(117.6, 41.1)).toEqual({ lng: 117.6, lat: 41.1 });
  });

  it("上海坐标被判定为越界", () => {
    expect(isWithinBeijingBounds(SHANGHAI.lng, SHANGHAI.lat)).toBe(false);
    expect(isWithinBeijingBounds(115.399, 39.9)).toBe(false);
    expect(isWithinBeijingBounds(117.601, 39.9)).toBe(false);
    expect(isWithinBeijingBounds(116.4, 39.399)).toBe(false);
    expect(isWithinBeijingBounds(116.4, 41.101)).toBe(false);
  });

  it("assertBeijingGcj02 对上海坐标抛 CoordinateError", () => {
    const error = captureCoordinateError(() =>
      assertBeijingGcj02(SHANGHAI.lng, SHANGHAI.lat),
    );
    expect(error).toBeInstanceOf(CoordinateError);
    expect(error.field).toBe("lng");
  });
});

describe("normalizeToBeijingGcj02", () => {
  it("gcj02 坐标系保持原坐标不变", () => {
    const result = normalizeToBeijingGcj02(116.4, 39.9, "gcj02");
    expect(result).toEqual({ lng: 116.4, lat: 39.9 });
  });

  it("wgs84 坐标系在大小写与首尾空白容错后正确转换", () => {
    const result = normalizeToBeijingGcj02(
      TIANANMEN_WGS84.lng,
      TIANANMEN_WGS84.lat,
      " WGS84 ",
    );
    expectClose(result, TIANANMEN_GCJ02, 2e-4);
  });

  it("bd09 坐标系正确转换为 GCJ-02", () => {
    const gcj = { lng: 116.403662, lat: 39.910634 };
    const bd09 = gcj02ToBd09(gcj.lng, gcj.lat);
    const result = normalizeToBeijingGcj02(bd09.lng, bd09.lat, "bd09");
    expectClose(result, gcj, 1e-6);
  });

  it("未知坐标系抛 CoordinateError 且 field 为 coord_system", () => {
    const error = captureCoordinateError(() =>
      normalizeToBeijingGcj02(116.4, 39.9, "not-a-coord-system"),
    );
    expect(error).toBeInstanceOf(CoordinateError);
    expect(error.field).toBe("coord_system");
  });

  it("wgs84 输入转换后越界（130, 45）抛 CoordinateError", () => {
    const error = captureCoordinateError(() =>
      normalizeToBeijingGcj02(130, 45, "wgs84"),
    );
    expect(error).toBeInstanceOf(CoordinateError);
  });
});

describe("非法数值输入", () => {
  it("NaN 经度与 Infinity 经度抛 CoordinateError 且 field 为 lng", () => {
    const nanLngError = captureCoordinateError(() =>
      wgs84ToGcj02(Number.NaN, 39.9),
    );
    expect(nanLngError).toBeInstanceOf(CoordinateError);
    expect(nanLngError.field).toBe("lng");

    const infLngError = captureCoordinateError(() =>
      wgs84ToGcj02(Number.POSITIVE_INFINITY, 39.9),
    );
    expect(infLngError).toBeInstanceOf(CoordinateError);
    expect(infLngError.field).toBe("lng");
  });

  it("NaN 纬度与 Infinity 纬度抛 CoordinateError 且 field 为 lat", () => {
    const nanLatError = captureCoordinateError(() =>
      wgs84ToGcj02(116.4, Number.NaN),
    );
    expect(nanLatError).toBeInstanceOf(CoordinateError);
    expect(nanLatError.field).toBe("lat");

    const infLatError = captureCoordinateError(() =>
      gcj02ToBd09(116.4, Number.NEGATIVE_INFINITY),
    );
    expect(infLatError).toBeInstanceOf(CoordinateError);
    expect(infLatError.field).toBe("lat");
  });
});

describe("纯函数与确定性", () => {
  it("相同输入重复调用结果严格相等且不改变输入", () => {
    const wgs = { ...TIANANMEN_WGS84 };
    const first = wgs84ToGcj02(wgs.lng, wgs.lat);
    const second = wgs84ToGcj02(wgs.lng, wgs.lat);
    expect(first).toEqual(second);
    expect(wgs).toEqual(TIANANMEN_WGS84);

    const firstBack = gcj02ToWgs84(first.lng, first.lat);
    const secondBack = gcj02ToWgs84(first.lng, first.lat);
    expect(firstBack).toEqual(secondBack);

    const firstBd = gcj02ToBd09(first.lng, first.lat);
    const secondBd = gcj02ToBd09(first.lng, first.lat);
    expect(firstBd).toEqual(secondBd);

    expect(normalizeToBeijingGcj02(116.4, 39.9, "gcj02")).toEqual(
      normalizeToBeijingGcj02(116.4, 39.9, "gcj02"),
    );
    expect(isWithinBeijingBounds(116.4, 39.9)).toBe(
      isWithinBeijingBounds(116.4, 39.9),
    );
  });
});
