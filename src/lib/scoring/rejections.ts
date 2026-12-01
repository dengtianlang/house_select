import { roundTo } from "./normalize";

function formatNumber(value: number, digits = 0): string {
  const rounded = roundTo(value, digits);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatBudgetRejection(input: {
  targetAreaSqm: number;
  avgPriceSqm: number;
  requiredWan: number;
  budgetMaxWan: number;
  bufferedBudgetWan: number;
}): string {
  return (
    `超出预算购买力上限：${formatNumber(input.targetAreaSqm, 2)}㎡ × ` +
    `${formatNumber(input.avgPriceSqm)}元/㎡ = ${formatNumber(input.requiredWan)}万元 > ` +
    `预算上限 ${formatNumber(input.budgetMaxWan)}万元 × 1.1 = ` +
    `${formatNumber(input.bufferedBudgetWan)}万元`
  );
}

export function formatDistrictRejection(districtName: string): string {
  return `行政区不符合：${districtName}`;
}

export function formatSchoolRiskRejection(tags: readonly string[]): string {
  return `命中排除学区风险标签：${tags.join("、")}`;
}

export function formatCommuteRejection(
  workplaceName: string,
  minutes: number,
  maxMinutes: number,
): string {
  return `通勤超时：${workplaceName} ${formatNumber(minutes, 1)} 分钟 > 上限 ${formatNumber(maxMinutes, 1)} 分钟`;
}

export function formatTagRejection(tags: readonly string[]): string {
  return `命中排除标签：${tags.join("、")}`;
}

export function formatBuiltYearRejection(
  builtYear: number,
  minBuiltYear: number,
): string {
  return `房龄低于下限：${builtYear} < ${minBuiltYear}`;
}
