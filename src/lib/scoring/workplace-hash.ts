import { createHash } from "node:crypto";
import type { Workplace } from "./types";

function round5(value: number): number {
  return Math.round(value * 100_000) / 100_000;
}

/**
 * v1 工作地缓存键：只含地点与出行方式，不含权重/工作地 id。
 * 修改工作地坐标或出行方式会自动失效；仅调整权重不会失效。
 */
export function createWorkplaceHash(workplaces: readonly Workplace[]): string {
  const normalized = [...workplaces]
    .map((workplace) => ({
      name: workplace.name,
      lng: round5(workplace.lng),
      lat: round5(workplace.lat),
      mode: workplace.mode,
    }))
    .sort((a, b) =>
      a.name === b.name
        ? a.mode.localeCompare(b.mode)
        : a.name.localeCompare(b.name),
    );

  return createHash("sha256")
    .update(JSON.stringify({ version: "v1", workplaces: normalized }))
    .digest("hex");
}
