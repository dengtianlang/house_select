import type { CompareParseResult, CompareTarget } from "./types";

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;
export const COMPARE_STORAGE_KEY = "house.compareTargets.v1";
export const COMPARE_CHANGE_EVENT = "house:compare-change";

export function targetKey(target: CompareTarget): string {
  return `${target.type}:${target.id}`;
}

function decodeMaybe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseCompareTargets(
  raw: string | null | undefined,
  max: number = MAX_COMPARE,
): CompareParseResult {
  if (!raw) {
    return { targets: [], invalid: [], truncated: false };
  }

  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const targets: CompareTarget[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  let truncated = false;

  for (const part of parts) {
    const decoded = decodeMaybe(part);
    const separator = decoded.indexOf(":");
    if (separator <= 0) {
      invalid.push(part);
      continue;
    }
    const type = decoded.slice(0, separator);
    const id = decoded.slice(separator + 1).trim();
    if ((type !== "plate" && type !== "community") || id.length === 0) {
      invalid.push(part);
      continue;
    }
    const target: CompareTarget = { type, id };
    const key = targetKey(target);
    if (seen.has(key)) continue;
    seen.add(key);
    if (targets.length >= max) {
      truncated = true;
      continue;
    }
    targets.push(target);
  }

  return { targets, invalid, truncated };
}

export function serializeCompareTargets(targets: readonly CompareTarget[]): string {
  return targets.map(targetKey).join(",");
}

export function upsertCompareTarget(
  targets: readonly CompareTarget[],
  target: CompareTarget,
  max: number = MAX_COMPARE,
): { targets: CompareTarget[]; limited: boolean } {
  const key = targetKey(target);
  if (targets.some((item) => targetKey(item) === key)) {
    return { targets: [...targets], limited: false };
  }
  if (targets.length >= max) {
    return { targets: [...targets], limited: true };
  }
  return { targets: [...targets, target], limited: false };
}

export function removeCompareTarget(
  targets: readonly CompareTarget[],
  key: string,
): CompareTarget[] {
  return targets.filter((target) => targetKey(target) !== key);
}

export function dispatchCompareChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(COMPARE_CHANGE_EVENT));
}

export function readCompareDraft(): CompareTarget[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    return parseCompareTargets(raw).targets;
  } catch {
    return [];
  }
}

export function writeCompareDraft(targets: readonly CompareTarget[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      COMPARE_STORAGE_KEY,
      serializeCompareTargets(targets),
    );
  } catch {
    // localStorage 不可用时忽略，页面仍可通过 URL 工作
  }
  dispatchCompareChange();
}
