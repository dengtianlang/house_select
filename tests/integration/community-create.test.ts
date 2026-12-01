import { describe, expect, it } from "vitest";
import { AppError } from "@/server/errors";
import { createCommunity } from "@/server/services/community-service";
import { evaluateCommunity } from "@/server/services/evaluation-service";
import { createTestDb } from "../helpers/db";

function expectAppError(fn: () => unknown, code: string) {
  try {
    fn();
    throw new Error("expected AppError");
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
  }
}

describe("极简新增标杆小区", () => {
  it("仅 3 必填即可入库、标记 manual 并立即参与评分", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        {
          name: "测试新增小区",
          plateId: "plate-wangjing",
          avgPriceSqm: 95000,
        },
        db,
      );

      expect(created.dataSource).toBe("manual");
      expect(created.isBenchmark).toBe(true);
      expect(created.builtYear).toBeNull();
      expect(created.schoolCard).toBeNull();
      expect(created.pitfallTags).toBeNull();

      const evaluation = evaluateCommunity(created.id, {}, db);
      expect(evaluation.totalScore).not.toBeNull();
      expect(evaluation.confidence).toBeLessThan(1);
      expect(evaluation.lowConfidenceWarning).toBe(true);
      expect(evaluation.schoolCardInheritedFromPlate).toBe(true);
      expect(evaluation.finance.buyableAreaSqm).toBeGreaterThan(0);
    } finally {
      close();
    }
  });

  it("同一板块同名小区返回 DUPLICATE_COMMUNITY", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      createCommunity(
        { name: "重复小区", plateId: "plate-wangjing", avgPriceSqm: 90000 },
        db,
      );
      expectAppError(
        () =>
          createCommunity(
            { name: "重复小区", plateId: "plate-wangjing", avgPriceSqm: 80000 },
            db,
          ),
        "DUPLICATE_COMMUNITY",
      );
    } finally {
      close();
    }
  });

  it("无效板块返回 INVALID_REFERENCE，缺字段返回 VALIDATION_ERROR", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      expectAppError(
        () =>
          createCommunity(
            { name: "无板块小区", plateId: "plate-missing", avgPriceSqm: 80000 },
            db,
          ),
        "INVALID_REFERENCE",
      );
      expectAppError(
        () =>
          createCommunity(
            { name: "缺均价", plateId: "plate-wangjing" } as never,
            db,
          ),
        "VALIDATION_ERROR",
      );
    } finally {
      close();
    }
  });
});
