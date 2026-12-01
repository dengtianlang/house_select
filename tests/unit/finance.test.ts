import { describe, expect, it } from "vitest";
import {
  computeFinance,
  scoreBuyableArea,
  scoreMonthlyPayment,
} from "@/lib/scoring/finance";
import { makeProfile } from "../fixtures/profile";

describe("购买力与等额本息月供", () => {
  it("7.5 万/㎡、600 万、80㎡ 场景", () => {
    const profile = makeProfile({
      budgetMaxWan: 600,
      budgetMinWan: 400,
      targetAreaSqm: 80,
      downPaymentRatio: 0.3,
    });
    const finance = computeFinance(profile, 75000);

    expect(finance.buyableAreaSqm).toBe(80);
    expect(finance.areaRatio).toBe(1);
    expect(finance.targetPriceWan).toBe(600);
    expect(finance.downPaymentWan).toBe(180);
    expect(finance.loanWan).toBe(420);
    expect(finance.monthlyPaymentYuan).toBeCloseTo(18859.88, 1);
    expect(finance.monthlyRatio).toBeCloseTo(18859.88 / 30000, 3);

    expect(scoreBuyableArea(finance.areaRatio)).toBe(90);
    expect(scoreMonthlyPayment(finance.monthlyRatio)).toBe(95);
  });

  it("全款（首付 100%）贷款为 0、月供为 0", () => {
    const finance = computeFinance(
      makeProfile({ downPaymentRatio: 1 }),
      75000,
    );
    expect(finance.loanWan).toBe(0);
    expect(finance.monthlyPaymentYuan).toBe(0);
    expect(finance.monthlyRatio).toBe(0);
    expect(scoreMonthlyPayment(finance.monthlyRatio)).toBe(95);
  });

  it("零利率时月供等于本金除以期数", () => {
    const finance = computeFinance(makeProfile({ interestRate: 0 }), 75000);
    const expected = (finance.loanWan * 10000) / (30 * 12);
    expect(finance.monthlyPaymentYuan).toBeCloseTo(expected, 2);
  });

  it("首付金额优先于首付比例", () => {
    const finance = computeFinance(
      makeProfile({ downPaymentWan: 300, downPaymentRatio: 0.1 }),
      75000,
    );
    expect(finance.targetPriceWan).toBe(525);
    expect(finance.downPaymentWan).toBe(300);
    expect(finance.loanWan).toBe(225);
  });

  it("可买面积匹配度分段边界", () => {
    expect(scoreBuyableArea(0)).toBe(25);
    expect(scoreBuyableArea(0.5)).toBe(50);
    expect(scoreBuyableArea(0.8)).toBe(65);
    expect(scoreBuyableArea(0.9)).toBe(77.5);
    expect(scoreBuyableArea(1)).toBe(90);
    expect(scoreBuyableArea(1.5)).toBe(100);
    expect(scoreBuyableArea(2)).toBe(100);
  });

  it("月供承受度分段边界", () => {
    expect(scoreMonthlyPayment(0)).toBe(95);
    expect(scoreMonthlyPayment(0.75)).toBe(95);
    expect(scoreMonthlyPayment(0.8)).toBe(89);
    expect(scoreMonthlyPayment(1)).toBe(65);
    expect(scoreMonthlyPayment(1.25)).toBe(42.5);
    expect(scoreMonthlyPayment(1.5)).toBe(20);
    expect(scoreMonthlyPayment(3)).toBe(20);
  });

  it("极端均价不产生 NaN / Infinity", () => {
    for (const price of [1, 500000, 10000000]) {
      const finance = computeFinance(makeProfile(), price);
      for (const value of Object.values(finance)) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});
