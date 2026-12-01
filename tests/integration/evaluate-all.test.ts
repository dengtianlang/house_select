import { describe, expect, it } from "vitest";
import { plates as platesTable } from "@/lib/db/schema";
import {
  evaluateAll,
  evaluateCommunity,
  evaluatePlate,
  listBenchmarkCommunities,
  listPlates,
} from "@/server/services/evaluation-service";
import { createTestDb } from "../helpers/db";

describe("种子库全量评估", () => {
  it("18 个板块均可评估，且每个结果含 12 项指标明细", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const result = evaluateAll({}, db);
      expect(result.plates).toHaveLength(18);
      expect(result.profile.id).toBe("default");

      for (const plate of result.plates) {
        const metricCount = plate.representative.dimensions.reduce(
          (total, dimension) => total + dimension.metrics.length,
          0,
        );
        expect(metricCount).toBe(12);
        expect(plate.representative.dataCoverage.totalMetrics).toBe(12);
      }
    } finally {
      close();
    }
  });

  it("切换预设权重会改变板块排序", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const commuter = evaluateAll({ preset: "commuter" }, db);
      const school = evaluateAll({ preset: "school" }, db);
      const commuterOrder = commuter.plates.map((plate) => plate.plate.id);
      const schoolOrder = school.plates.map((plate) => plate.plate.id);
      expect(commuterOrder.join(",")).not.toBe(schoolOrder.join(","));
      expect(school.weightsUsed.school).toBe(35);
    } finally {
      close();
    }
  });

  it("梨园板块全部标杆被通勤门槛淘汰时取最佳并保留原因", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const plate = evaluatePlate("plate-liyuan", {}, db);
      expect(plate.allBenchmarksRejected).toBe(true);
      expect(plate.passedBenchmarkCount).toBe(0);
      expect(plate.communities.length).toBeGreaterThan(0);
      expect(
        plate.communities.every((community) => !community.passedHardFilters),
      ).toBe(true);
      expect(plate.representative.rejectionReasons.length).toBeGreaterThan(0);
    } finally {
      close();
    }
  });

  it("includeRejected = false 时只返回通过项", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const plate = evaluatePlate(
        "plate-liyuan",
        { includeRejected: false },
        db,
      );
      expect(plate.communities).toHaveLength(0);
      expect(plate.allBenchmarksRejected).toBe(true);
    } finally {
      close();
    }
  });

  it("evaluateAll 排序遵守硬门槛优先：合格板块排在全员淘汰板块之前", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const result = evaluateAll({}, db);
      let seenRejected = false;
      for (const plate of result.plates) {
        if (!plate.representative.passedHardFilters) {
          seenRejected = true;
        } else {
          expect(seenRejected).toBe(false);
        }
      }
      expect(
        result.plates.some(
          (plate) => !plate.representative.passedHardFilters,
        ),
      ).toBe(true);
    } finally {
      close();
    }
  });

  it("evaluateAll 的 includeRejected = false 会移除全员淘汰的空壳板块", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const filtered = evaluateAll({ includeRejected: false }, db);
      expect(
        filtered.plates.every(
          (plate) => plate.representative.passedHardFilters,
        ),
      ).toBe(true);
      expect(
        filtered.plates.some((plate) => plate.plate.id === "plate-liyuan"),
      ).toBe(false);
      expect(filtered.plates.length).toBeLessThan(18);
    } finally {
      close();
    }
  });

  it("无标杆小区的新板块自动降级为板块中心点", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      db.insert(platesTable)
        .values({
          id: "plate-empty",
          districtId: "district-chaoyang",
          name: "空板块",
          centerLng: 116.45,
          centerLat: 39.95,
          coordSystem: "gcj02",
          avgPriceSqm: 80000,
          potentialScores: {
            industryTransitStars: 3,
            industryTransitRationale: "测试",
            liquiditySupplyStars: 3,
            liquiditySupplyRationale: "测试",
          },
          schoolCardDefault: {
            zoneName: "空板块片区",
            comboRating: 3,
            riskTags: ["稳健多校派位"],
          },
          tags: [],
        })
        .run();

      const plate = evaluatePlate("plate-empty", {}, db);
      expect(plate.isFallbackFromPlateCenter).toBe(true);
      expect(plate.communities).toHaveLength(0);
      expect(plate.representative.targetType).toBe("plate");
      expect(plate.representative.targetId).toBe("plate-empty");
      expect(plate.representative.isFallbackFromPlateCenter).toBe(true);
      expect(plate.representative.confidence).toBeLessThan(1);
      expect(plate.representative.fallbackNote).toContain("板块中心点");
    } finally {
      close();
    }
  });

  it("查询接口返回板块与标杆小区摘要", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      expect(listPlates(db)).toHaveLength(18);
      expect(listPlates(db)[0].benchmarkCount).toBeGreaterThanOrEqual(2);
      expect(listBenchmarkCommunities("plate-wangjing", db)).toHaveLength(3);
    } finally {
      close();
    }
  });

  it("单小区评估可返回财务联动与硬门槛明细", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const result = evaluateCommunity("community-wangjing-02", {}, db);
      expect(result.finance.buyableAreaSqm).toBeGreaterThan(0);
      expect(result.finance.monthlyPaymentYuan).toBeGreaterThan(0);
      expect(result.hardFilterChecks.budget.status).toBe("pass");
      expect(result.dimensions).toHaveLength(5);
      expect(result.weightsUsed.amenities).toBe(35);
    } finally {
      close();
    }
  });
});
