import { describe, expect, it } from "vitest";
import { profilePatchSchema } from "@/lib/validation/profile";
import { normalizeWorkplaces } from "@/lib/scoring/weights";
import { WORKPLACES } from "../fixtures/profile";

describe("画像与工作地归一化", () => {
  it("单个工作地权重强制为 1.0", () => {
    const result = normalizeWorkplaces([{ ...WORKPLACES[0], weight: 0.2 }]);
    expect(result).toHaveLength(1);
    expect(result[0].weight).toBe(1);
  });

  it("两个工作地按比例归一化", () => {
    const result = normalizeWorkplaces([
      { ...WORKPLACES[0], weight: 1 },
      { ...WORKPLACES[1], weight: 3 },
    ]);
    expect(result[0].weight).toBeCloseTo(0.25, 5);
    expect(result[1].weight).toBeCloseTo(0.75, 5);
  });

  it("两个工作地权重全 0 时各取 0.5", () => {
    const result = normalizeWorkplaces([
      { ...WORKPLACES[0], weight: 0 },
      { ...WORKPLACES[1], weight: 0 },
    ]);
    expect(result[0].weight).toBe(0.5);
    expect(result[1].weight).toBe(0.5);
  });

  it("无工作地保持空数组", () => {
    expect(normalizeWorkplaces([])).toEqual([]);
  });

  it("画像局部更新拒绝越界工作地与非法利率", () => {
    expect(
      profilePatchSchema.safeParse({
        workplaces: [{ ...WORKPLACES[0], lng: 120 }],
      }).success,
    ).toBe(false);
    expect(
      profilePatchSchema.safeParse({ interestRate: 30 }).success,
    ).toBe(false);
    expect(
      profilePatchSchema.safeParse({ downPaymentRatio: 1.2 }).success,
    ).toBe(false);
  });

  it("画像局部更新校验预算上下限", () => {
    expect(
      profilePatchSchema.safeParse({
        budgetMinWan: 900,
        budgetMaxWan: 800,
      }).success,
    ).toBe(false);
  });
});
