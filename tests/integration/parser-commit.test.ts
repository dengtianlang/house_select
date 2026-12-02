import { describe, expect, it } from "vitest";
import type { WritableFieldKey } from "@/lib/parser/types";
import { DEFAULT_PROFILE_ID } from "@/lib/scoring/constants";
import { DEFAULT_WORKPLACE_HASH } from "@/lib/seed/profile-and-geo";
import { createCommunity } from "@/server/services/community-service";
import { commitParse } from "@/server/services/parser-commit-service";
import { evaluateCommunity } from "@/server/services/evaluation-service";
import { insertGeoCacheRow } from "@/server/repositories/geo-repository";
import { createTestDb } from "../helpers/db";

function selected(...fields: WritableFieldKey[]): WritableFieldKey[] {
  return fields;
}

describe("US2 确认提交：单事务安全局部写入", () => {
  it("create：极简 3 项必填入库后可立即参与评分", () => {
    const testDb = createTestDb({ seed: true });
    try {
      const name = `提交新建小区-${Date.now()}`;
      const result = commitParse(
        {
          targetMode: "create",
          plateId: "plate-wangjing",
          name,
          fields: { avgPriceSqm: 88000, builtYear: 2012 },
          selectedFields: selected("avgPriceSqm", "builtYear"),
        },
        testDb.db,
      );

      expect(result.targetMode).toBe("create");
      expect(result.appliedFields).toEqual(["avgPriceSqm", "builtYear"]);
      expect(result.skippedFields).toEqual([]);

      const evaluation = evaluateCommunity(result.communityId, {}, testDb.db);
      expect(evaluation.totalScore).not.toBeNull();

      const row = testDb.sqlite
        .prepare("SELECT * FROM communities WHERE id = ?")
        .get(result.communityId) as { data_source: string; school_card: string | null };
      expect(row.data_source).toBe("import");
      expect(row.school_card).toBeNull();
    } finally {
      testDb.close();
    }
  });

  it("update：仅写 selectedFields，保留 manual 来源、未选字段与复合字段旧值", () => {
    const testDb = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        {
          name: `人工核定小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 90000,
          isBenchmark: true,
          builtYear: 2008,
          propertyType: "商品房",
          qualityScores: {
            communityStars: 4,
            communityRationale: "人工核定物业依据",
          },
          schoolCard: {
            comboRating: 4,
            zoneName: "望京片区",
            riskTags: ["稳健多校派位"],
          },
          pitfallTags: ["无电梯"],
        },
        testDb.db,
      );

      const result = commitParse(
        {
          targetMode: "update",
          targetCommunityId: created.id,
          plateId: "plate-wangjing",
          name: created.name,
          fields: {
            avgPriceSqm: 99000,
            builtYear: 2012,
            qualityScores: { plotRatio: 2.4 },
            schoolCard: {
              zoneName: "新片区",
              riskTags: ["稳健多校派位", "六年一学位已占用"],
            },
            pitfallTags: ["临主干道"],
          },
          selectedFields: selected(
            "avgPriceSqm",
            "builtYear",
            "qualityScores.plotRatio",
            "schoolCard.zoneName",
            "schoolCard.riskTags",
            "pitfallTags",
          ),
        },
        testDb.db,
      );

      expect(result.targetMode).toBe("update");
      expect(result.communityId).toBe(created.id);

      const row = testDb.sqlite
        .prepare("SELECT * FROM communities WHERE id = ?")
        .get(created.id) as {
        data_source: string;
        avg_price_sqm: number;
        built_year: number;
        property_type: string;
        quality_scores: string;
        school_card: string;
        pitfall_tags: string;
      };
      expect(row.data_source).toBe("manual");
      expect(row.avg_price_sqm).toBe(99000);
      expect(row.built_year).toBe(2012);
      expect(row.property_type).toBe("商品房");

      const quality = JSON.parse(row.quality_scores) as {
        communityStars: number;
        communityRationale: string;
        plotRatio: number;
      };
      expect(quality.communityStars).toBe(4);
      expect(quality.communityRationale).toBe("人工核定物业依据");
      expect(quality.plotRatio).toBe(2.4);

      const school = JSON.parse(row.school_card) as {
        comboRating: number;
        zoneName: string;
        riskTags: string[];
      };
      expect(school.comboRating).toBe(4);
      expect(school.zoneName).toBe("新片区");
      expect(school.riskTags).toEqual(["稳健多校派位", "六年一学位已占用"]);

      // 既有非空标签取并集，绝不丢旧标签。
      expect(JSON.parse(row.pitfall_tags)).toEqual(["无电梯", "临主干道"]);
    } finally {
      testDb.close();
    }
  });

  it("显式空数组 pitfallTags：用户勾选后按提交值写入（不并入旧空数组）", () => {
    const testDb = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        {
          name: `无硬伤确认小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 90000,
          pitfallTags: [],
        },
        testDb.db,
      );

      commitParse(
        {
          targetMode: "update",
          targetCommunityId: created.id,
          plateId: "plate-wangjing",
          name: created.name,
          fields: { pitfallTags: ["临高架"] },
          selectedFields: selected("pitfallTags"),
        },
        testDb.db,
      );

      const row = testDb.sqlite
        .prepare("SELECT pitfall_tags FROM communities WHERE id = ?")
        .get(created.id) as { pitfall_tags: string };
      expect(JSON.parse(row.pitfall_tags)).toEqual(["临高架"]);
    } finally {
      testDb.close();
    }
  });

  it("nearestMetro 局部更新既有缓存：保留 commuteResult/poiSummary，fallback→manual", () => {
    const testDb = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        {
          name: `地铁缓存小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 90000,
        },
        testDb.db,
      );

      insertGeoCacheRow(testDb.db, {
        id: `geo-test-${created.id}`,
        targetType: "community",
        targetId: created.id,
        workplaceHash: DEFAULT_WORKPLACE_HASH,
        source: "fallback",
        commuteResult: {
          workplaces: [
            { workplaceId: "wp-wangjing", minutes: 20 },
            { workplaceId: "wp-guomao", minutes: 45 },
          ],
        },
        nearestMetro: { stationName: "望京站", distanceMeters: 900, lines: 2 },
        poiSummary: { convenienceStars: 4, notes: "既有 POI 摘要" },
        fetchedAt: Date.UTC(2026, 11, 1),
      });

      const result = commitParse(
        {
          targetMode: "update",
          targetCommunityId: created.id,
          plateId: "plate-wangjing",
          name: created.name,
          fields: {
            nearestMetro: { stationName: "望京南站", distanceMeters: 650, lines: 1 },
          },
          selectedFields: selected("nearestMetro"),
        },
        testDb.db,
      );
      expect(result.metroCacheUpdated).toBe(true);

      const row = testDb.sqlite
        .prepare(
          "SELECT * FROM geo_enrichment_cache WHERE target_type = 'community' AND target_id = ?",
        )
        .get(created.id) as {
        source: string;
        commute_result: string;
        nearest_metro: string;
        poi_summary: string;
      };
      expect(row.source).toBe("manual");
      expect(JSON.parse(row.commute_result)).toEqual({
        workplaces: [
          { workplaceId: "wp-wangjing", minutes: 20 },
          { workplaceId: "wp-guomao", minutes: 45 },
        ],
      });
      expect(JSON.parse(row.poi_summary)).toEqual({
        convenienceStars: 4,
        notes: "既有 POI 摘要",
      });
      expect(JSON.parse(row.nearest_metro)).toEqual({
        stationName: "望京南站",
        distanceMeters: 650,
        lines: 1,
      });
    } finally {
      testDb.close();
    }
  });

  it("更新小区不触碰 viewing_notes 与 listings", () => {
    const testDb = createTestDb({ seed: true });
    try {
      const created = createCommunity(
        {
          name: `看房笔记保护小区-${Date.now()}`,
          plateId: "plate-wangjing",
          avgPriceSqm: 90000,
        },
        testDb.db,
      );

      testDb.sqlite
        .prepare(
          "INSERT INTO listings (id, community_id, layout, area_sqm, ask_price_wan, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .run("listing-test", created.id, "2室1厅", 88, 600, 1, 1);
      testDb.sqlite
        .prepare(
          "INSERT INTO viewing_notes (id, listing_id, profile_id, rating, pros, cons, visited_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          "note-test",
          "listing-test",
          DEFAULT_PROFILE_ID,
          4,
          "采光好",
          "临街噪音",
          1,
          1,
          1,
        );

      commitParse(
        {
          targetMode: "update",
          targetCommunityId: created.id,
          plateId: "plate-wangjing",
          name: created.name,
          fields: { avgPriceSqm: 91000, builtYear: 2015 },
          selectedFields: selected("avgPriceSqm", "builtYear"),
        },
        testDb.db,
      );

      const note = testDb.sqlite
        .prepare("SELECT * FROM viewing_notes WHERE id = 'note-test'")
        .get() as { pros: string; cons: string; rating: number };
      expect(note.pros).toBe("采光好");
      expect(note.cons).toBe("临街噪音");
      expect(note.rating).toBe(4);

      const listing = testDb.sqlite
        .prepare("SELECT * FROM listings WHERE id = 'listing-test'")
        .get() as { layout: string; area_sqm: number; ask_price_wan: number };
      expect(listing.layout).toBe("2室1厅");
      expect(listing.area_sqm).toBe(88);
      expect(listing.ask_price_wan).toBe(600);
    } finally {
      testDb.close();
    }
  });
});
