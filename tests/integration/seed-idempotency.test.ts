import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  communities,
  geoEnrichmentCache,
  userProfiles,
} from "@/lib/db/schema";
import { seedDatabase, getSeedCounts } from "@/lib/seed/seed";
import { createTestDb } from "../helpers/db";

describe("种子初始化幂等性", () => {
  it("首次初始化写入 6/18/51/1/69，重复执行不翻倍", () => {
    const { db, close } = createTestDb({ seed: false });
    try {
      const first = seedDatabase(db);
      expect(first).toEqual({
        districts: 6,
        plates: 18,
        communities: 51,
        profiles: 1,
        geoCaches: 69,
      });

      const second = seedDatabase(db);
      expect(second).toEqual(first);
      expect(getSeedCounts(db)).toEqual(first);
    } finally {
      close();
    }
  });

  it("重复初始化不覆盖用户已修改的小区与画像", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      db.update(communities)
        .set({ avgPriceSqm: 99999 })
        .where(eq(communities.id, "community-wangjing-02"))
        .run();
      db.update(userProfiles)
        .set({ budgetMaxWan: 700 })
        .where(eq(userProfiles.id, "default"))
        .run();

      const counts = seedDatabase(db);
      expect(counts.communities).toBe(51);
      expect(counts.profiles).toBe(1);

      const community = db
        .select()
        .from(communities)
        .where(eq(communities.id, "community-wangjing-02"))
        .all()[0];
      expect(community.avgPriceSqm).toBe(99999);

      const profile = db
        .select()
        .from(userProfiles)
        .where(eq(userProfiles.id, "default"))
        .all()[0];
      expect(profile.budgetMaxWan).toBe(700);
    } finally {
      close();
    }
  });

  it("fallback 缓存全部为 fallback 来源且绑定默认工作地哈希", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const cacheRows = db.select().from(geoEnrichmentCache).all();
      expect(cacheRows).toHaveLength(69);
      for (const row of cacheRows) {
        expect(row.source).toBe("fallback");
        expect(row.workplaceHash).toHaveLength(64);
      }
    } finally {
      close();
    }
  });
});
