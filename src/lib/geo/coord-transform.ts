import type { LngLat } from "./contracts";
import { COORD_BOUNDS } from "../scoring/constants";

/** 声明坐标系类型：国测局 GCJ-02、GPS 原始 WGS-84 或百度 BD-09。 */
export type CoordSystemInput = "gcj02" | "wgs84" | "bd09";

/** 坐标转换与校验错误，field 标识出错的字段。 */
export class CoordinateError extends Error {
  readonly field: "lng" | "lat" | "coord_system";

  constructor(message: string, field: "lng" | "lat" | "coord_system" = "lng") {
    super(message);
    this.name = "CoordinateError";
    this.field = field;
  }
}

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;
const X_PI = (Math.PI * 3000) / 180;

function assertFinitePair(lng: number, lat: number): void {
  if (!Number.isFinite(lng)) {
    throw new CoordinateError(`经度无效: ${String(lng)}`, "lng");
  }
  if (!Number.isFinite(lat)) {
    throw new CoordinateError(`纬度无效: ${String(lat)}`, "lat");
  }
}

function outOfChina(lng: number, lat: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret +=
    ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret +=
    ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) *
      2.0) /
    3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret +=
    ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret +=
    ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) *
      2.0) /
    3.0;
  return ret;
}

function wgs84ToGcj02Raw(lng: number, lat: number): LngLat {
  if (outOfChina(lng, lat)) {
    return { lng, lat };
  }
  const x = lng - 105.0;
  const y = lat - 35.0;
  let dLat = transformLat(x, y);
  let dLng = transformLng(x, y);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return { lng: lng + dLng, lat: lat + dLat };
}

/**
 * WGS-84（GPS 原始坐标）转 GCJ-02（火星坐标）。
 * 非法输入抛 CoordinateError。
 */
export function wgs84ToGcj02(lng: number, lat: number): LngLat {
  assertFinitePair(lng, lat);
  return wgs84ToGcj02Raw(lng, lat);
}

/**
 * GCJ-02 转 WGS-84（迭代逼近求逆，供往返误差测试）。
 * 非法输入抛 CoordinateError。
 */
export function gcj02ToWgs84(lng: number, lat: number): LngLat {
  assertFinitePair(lng, lat);
  let wgsLng = lng;
  let wgsLat = lat;
  for (let i = 0; i < 10; i += 1) {
    const converted = wgs84ToGcj02Raw(wgsLng, wgsLat);
    const errLng = converted.lng - lng;
    const errLat = converted.lat - lat;
    wgsLng -= errLng;
    wgsLat -= errLat;
    if (Math.abs(errLng) < 1e-9 && Math.abs(errLat) < 1e-9) {
      break;
    }
  }
  return { lng: wgsLng, lat: wgsLat };
}

/**
 * GCJ-02 转 BD-09（百度坐标）。
 * 非法输入抛 CoordinateError。
 */
export function gcj02ToBd09(lng: number, lat: number): LngLat {
  assertFinitePair(lng, lat);
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
  return {
    lng: z * Math.cos(theta) + 0.0065,
    lat: z * Math.sin(theta) + 0.006,
  };
}

/**
 * BD-09 转 GCJ-02。
 * 非法输入抛 CoordinateError。
 */
export function bd09ToGcj02(lng: number, lat: number): LngLat {
  assertFinitePair(lng, lat);
  const x = lng - 0.0065;
  const y = lat - 0.006;
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI);
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI);
  return { lng: z * Math.cos(theta), lat: z * Math.sin(theta) };
}

/** 判断坐标是否落在北京有效范围内（含边界）。 */
export function isWithinBeijingBounds(lng: number, lat: number): boolean {
  return (
    lng >= COORD_BOUNDS.lngMin &&
    lng <= COORD_BOUNDS.lngMax &&
    lat >= COORD_BOUNDS.latMin &&
    lat <= COORD_BOUNDS.latMax
  );
}

/** 校验坐标在北京有效范围内，越界抛 CoordinateError。 */
export function assertBeijingGcj02(lng: number, lat: number): LngLat {
  assertFinitePair(lng, lat);
  if (!isWithinBeijingBounds(lng, lat)) {
    throw new CoordinateError(`坐标超出北京有效范围: (${lng}, ${lat})`, "lng");
  }
  return { lng, lat };
}

/**
 * 按声明坐标系转换为 GCJ-02，并校验北京有效范围。
 * 坐标系匹配忽略大小写与首尾空白；未知坐标系抛 CoordinateError。
 */
export function normalizeToBeijingGcj02(
  lng: number,
  lat: number,
  coordSystem: CoordSystemInput | string,
): LngLat {
  assertFinitePair(lng, lat);
  const normalized = String(coordSystem).trim().toLowerCase();
  let converted: LngLat;
  switch (normalized) {
    case "gcj02":
      converted = { lng, lat };
      break;
    case "wgs84":
      converted = wgs84ToGcj02Raw(lng, lat);
      break;
    case "bd09":
      converted = bd09ToGcj02(lng, lat);
      break;
    default:
      throw new CoordinateError(`不支持的坐标系: ${normalized}`, "coord_system");
  }
  return assertBeijingGcj02(converted.lng, converted.lat);
}
