import { describe, expect, it } from "vitest";
import { AppError } from "@/server/errors";
import { createCommunity, updateCommunity } from "@/server/services/community-service";
import { evaluateCommunity } from "@/server/services/evaluation-service";
import { createTestDb } from "../helpers/db";

describe("补充学区卡片/质量/避坑标签后置信度提升", () => {
  it("创建 → 评估 → 更新 → 重新评估", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        { name: "置信度测试小区", plateId: "plate-wangjing", avgPriceSqm: 95000 },
        db,
      );

      const before = evaluateCommunity(created.id, {}, db);
      expect(before.confidence).toBe(0.5);

      const updated = updateCommunity(
        created.id,
        {
          builtYear: 2010,
          buildingType: "板楼",
          propertyType: "商品房",
          qualityScores: {
            communityStars: 4,
            communityRationale: "物业维护较好，社区成熟",
          },
          schoolCard: {
            zoneName: "望京片区",
            comboRating: 4,
            riskTags: ["稳健多校派位"],
            schoolsSummary: "测试代表校",
            policyNotes: "测试政策",
          },
          pitfallTags: [],
        },
        db,
      );

      expect(updated.builtYear).toBe(2010);
      expect(updated.qualityScores?.communityStars).toBe(4);
      expect(updated.schoolCard?.comboRating).toBe(4);
      expect(updated.pitfallTags).toEqual([]);

      const after = evaluateCommunity(created.id, {}, db);
      expect(after.confidence).toBe(0.65);
      expect(after.confidence).toBeGreaterThan(before.confidence);

      const school = after.dimensions.find((item) => item.key === "school");
      const quality = after.dimensions.find((item) => item.key === "quality");
      expect(school?.validMetricCount).toBe(2);
      expect(quality?.validMetricCount).toBe(3);
    } finally {
      close();
    }
  });

  it("更新时主观星级缺少 rationale 被拒绝", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        { name: "非法更新小区", plateId: "plate-wangjing", avgPriceSqm: 90000 },
        db,
      );
      try {
        updateCommunity(
          created.id,
          { qualityScores: { communityStars: 4 } },
          db,
        );
        throw new Error("expected AppError");
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("VALIDATION_ERROR");
      }
    } finally {
      close();
    }
  });

  it("改名与其他小区冲突时返回 DUPLICATE_COMMUNITY", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        { name: "待改名小区", plateId: "plate-wangjing", avgPriceSqm: 90000 },
        db,
      );
      try {
        updateCommunity(created.id, { name: "融科橄榄城" }, db);
        throw new Error("expected AppError");
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("DUPLICATE_COMMUNITY");
      }
    } finally {
      close();
    }
  });
});
