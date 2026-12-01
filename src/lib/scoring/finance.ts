import { clampScore, roundTo } from "./normalize";
import type { FinanceResult, UserProfileDTO } from "./types";

/**
 * 按 plan.md §13.3 计算预算可买面积、等额本息月供与指标 11/12 分数。
 * 所有单位：预算/总价 万元，均价 元/㎡，面积 ㎡，月供 元/月。
 */
export function computeFinance(
  profile: UserProfileDTO,
  avgPriceSqm: number,
): FinanceResult {
  const safeAveragePrice =
    Number.isFinite(avgPriceSqm) && avgPriceSqm > 0 ? avgPriceSqm : 0;

  const rawBuyableArea =
    safeAveragePrice > 0 ? (profile.budgetMaxWan * 10_000) / safeAveragePrice : 0;
  const areaRatio =
    profile.targetAreaSqm > 0 ? rawBuyableArea / profile.targetAreaSqm : 0;

  const targetPriceWan =
    safeAveragePrice > 0
      ? Math.min(
          profile.budgetMaxWan,
          (profile.targetAreaSqm * safeAveragePrice) / 10_000,
        )
      : 0;

  const downPaymentWan =
    profile.downPaymentWan !== null
      ? Math.max(0, Math.min(targetPriceWan, profile.downPaymentWan))
      : targetPriceWan * profile.downPaymentRatio;

  const loanWan = Math.max(0, targetPriceWan - downPaymentWan);
  const loanYuan = loanWan * 10_000;
  const months = profile.loanYears * 12;
  const monthlyRate = profile.interestRate / 100 / 12;

  let monthlyPaymentYuan = 0;
  if (loanYuan > 0 && months > 0) {
    if (monthlyRate === 0) {
      monthlyPaymentYuan = loanYuan / months;
    } else {
      const factor = Math.pow(1 + monthlyRate, months);
      monthlyPaymentYuan = Number.isFinite(factor)
        ? (loanYuan * monthlyRate * factor) / (factor - 1)
        : loanYuan * monthlyRate;
    }
  }

  if (!Number.isFinite(monthlyPaymentYuan)) {
    monthlyPaymentYuan = 0;
  }

  const monthlyRatio =
    profile.maxMonthlyPay > 0 ? monthlyPaymentYuan / profile.maxMonthlyPay : 0;

  return {
    avgPriceSqm: roundTo(safeAveragePrice, 2),
    buyableAreaSqm: roundTo(rawBuyableArea, 1),
    areaRatio: roundTo(areaRatio, 4),
    targetPriceWan: roundTo(targetPriceWan, 2),
    downPaymentWan: roundTo(downPaymentWan, 2),
    loanWan: roundTo(loanWan, 2),
    monthlyPaymentYuan: roundTo(monthlyPaymentYuan, 2),
    monthlyRatio: roundTo(monthlyRatio, 4),
  };
}

export function scoreBuyableArea(areaRatio: number): number {
  if (!Number.isFinite(areaRatio) || areaRatio <= 0) {
    return 25;
  }
  if (areaRatio >= 1) {
    return clampScore(Math.min(100, 90 + 20 * (areaRatio - 1)));
  }
  if (areaRatio >= 0.8) {
    return clampScore(65 + (25 * (areaRatio - 0.8)) / 0.2);
  }
  return clampScore(Math.max(25, 65 - (40 * (0.8 - areaRatio)) / 0.8));
}

export function scoreMonthlyPayment(monthlyRatio: number): number {
  if (!Number.isFinite(monthlyRatio) || monthlyRatio <= 0) {
    return 95;
  }
  if (monthlyRatio <= 0.75) {
    return 95;
  }
  if (monthlyRatio <= 1) {
    return clampScore(95 - (30 * (monthlyRatio - 0.75)) / 0.25);
  }
  return clampScore(Math.max(20, 65 - (45 * (monthlyRatio - 1)) / 0.5));
}
