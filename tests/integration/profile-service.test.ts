import { describe, expect, it } from "vitest";
import { AppError } from "@/server/errors";
import { getProfile, updateProfile } from "@/server/services/profile-service";
import { createTestDb } from "../helpers/db";
import { WORKPLACES } from "../fixtures/profile";

function expectAppError(fn: () => unknown, code: string) {
  try {
    fn();
    throw new Error("expected AppError");
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
  }
}

describe("画像服务", () => {
  it("读取默认画像", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const profile = getProfile("default", db);
      expect(profile.name).toContain("默认画像");
      expect(profile.workplaces).toHaveLength(2);
    } finally {
      close();
    }
  });

  it("局部更新预算、权重与硬门槛并持久化", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const updated = updateProfile(
        {
          budgetMaxWan: 700,
          weights: {
            potential: 1,
            school: 1,
            quality: 1,
            amenities: 1,
            finance: 1,
          },
          hardFilters: { maxCommuteMinutes: 50 },
        },
        db,
      );

      expect(updated.budgetMaxWan).toBe(700);
      for (const value of Object.values(updated.weights)) {
        expect(value).toBeCloseTo(20, 5);
      }
      expect(updated.hardFilters.maxCommuteMinutes).toBe(50);
      expect(updated.hardFilters.allowedDistricts).toEqual([]);

      const reloaded = getProfile("default", db);
      expect(reloaded.budgetMaxWan).toBe(700);
      expect(reloaded.weights.potential).toBeCloseTo(20, 5);
    } finally {
      close();
    }
  });

  it("单工作地权重归一化为 1", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const updated = updateProfile(
        {
          workplaces: [{ ...WORKPLACES[0], weight: 0.2 }],
        },
        db,
      );
      expect(updated.workplaces).toHaveLength(1);
      expect(updated.workplaces[0].weight).toBe(1);
    } finally {
      close();
    }
  });

  it("不存在画像返回 NOT_FOUND，非法更新返回 VALIDATION_ERROR", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      expectAppError(() => getProfile("missing", db), "NOT_FOUND");
      expectAppError(
        () => updateProfile({ budgetMinWan: 900, budgetMaxWan: 800 }, db),
        "VALIDATION_ERROR",
      );
    } finally {
      close();
    }
  });
});
