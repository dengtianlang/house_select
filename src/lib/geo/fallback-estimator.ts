import type { CommuteResult } from "../scoring/types";
import type { LngLat } from "./contracts";
import { haversineMeters } from "./haversine";

/** 公交估算基础分钟数（含候车、步行等固定开销）。 */
export const TRANSIT_BASE_MINUTES = 12;
/** 公交估算平均运行速度（公里/小时）。 */
export const TRANSIT_SPEED_KMH = 18;
/** 驾车估算基础分钟数（含起步、停车等固定开销）。 */
export const DRIVING_BASE_MINUTES = 8;
/** 驾车估算平均运行速度（公里/小时）。 */
export const DRIVING_SPEED_KMH = 26;

export type EstimateMode = "transit" | "driving";

export interface FallbackWorkplace {
  id: string;
  lng: number;
  lat: number;
  mode: EstimateMode;
}

const MODE_PARAMS: Record<EstimateMode, { base: number; speed: number }> = {
  transit: { base: TRANSIT_BASE_MINUTES, speed: TRANSIT_SPEED_KMH },
  driving: { base: DRIVING_BASE_MINUTES, speed: DRIVING_SPEED_KMH },
};

/** 分钟 = ceil(base + 距离km / 速度 * 60)，向上取整，最小 1。 */
export function estimateMinutes(distanceMeters: number, mode: EstimateMode): number {
  const { base, speed } = MODE_PARAMS[mode];
  const distanceKm = Math.max(0, distanceMeters) / 1000;
  const minutes = base + (distanceKm / speed) * 60;
  return Math.max(1, Math.ceil(minutes));
}

/** 逐工作地估算通勤；顺序与入参一致。 */
export function estimateCommute(
  origin: LngLat,
  workplaces: readonly FallbackWorkplace[],
): CommuteResult {
  return {
    workplaces: workplaces.map((workplace) => ({
      workplaceId: workplace.id,
      minutes: estimateMinutes(
        haversineMeters(origin, { lng: workplace.lng, lat: workplace.lat }),
        workplace.mode,
      ),
    })),
  };
}

/** 附加 origin 来源标注（小区自身坐标 / 回退板块中心）并返回新对象。 */
export function withOrigin(
  result: CommuteResult,
  source: "community" | "plate_center",
  note?: string,
): CommuteResult {
  const origin = note === undefined ? { source } : { source, note };
  return {
    workplaces: result.workplaces.map((workplace) => ({ ...workplace })),
    origin,
  };
}
