import type { LngLat } from "./contracts";

/** 地球平均半径（米），IUGG 推荐值。 */
export const EARTH_RADIUS_METERS = 6_371_008.8;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * GCJ-02 球面大圆距离（米）。
 * 采用标准 Haversine 公式，输入经纬度单位为度，输出恒为非负数。
 */
export function haversineMeters(from: LngLat, to: LngLat): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);

  const sinLat = Math.sin(deltaLat / 2);
  const sinLng = Math.sin(deltaLng / 2);

  const a = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));

  return EARTH_RADIUS_METERS * c;
}

/** 与 {@link haversineMeters} 等价的公里数。 */
export function haversineKm(from: LngLat, to: LngLat): number {
  return haversineMeters(from, to) / 1000;
}
