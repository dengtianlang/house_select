import { describe, expect, it } from "vitest";

import type { HouseDb, SqliteDatabase } from "@/lib/db/client";
import { normalizeToBeijingGcj02 } from "@/lib/geo/coord-transform";
import type { ParsedTable } from "@/lib/io/contracts";
import { parseCsvTable, serializeCsv } from "@/server/io/csv";
import {
  findCommunityForImport,
  findDistrictByName,
  listPlateCandidatesByName,
} from "@/server/repositories/import-repository";
import { commitImport, previewImport } from "@/server/services/data-import-service";
import { createTestDb, type TestDatabase } from "../helpers/db";
import {
  COMMUNITY_CSV_SAMPLE,
  PLATE_CSV_SAMPLE,
  WGS84_BEIJING,
} from "../fixtures/geo-io";

const SEED_COMMUNITY_ID = "community-wangjing-01";
const RONGKE_NAME = "融科橄榄城";
const RONGKE_BEFORE_IMPORT_AVG_PRICE = 95000;

function countRows(sqlite: SqliteDatabase, table: string): number {
  const row = sqlite
    .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
    .get() as { n: number };
  return row.n;
}

function rongkeRow(db: HouseDb) {
  const candidate = listPlateCandidatesByName(db, "望京")[0];
  if (candidate === undefined) {
    throw new Error("种子板块望京不存在");
  }
  const row = findCommunityForImport(db, candidate.plate.id, RONGKE_NAME);
  if (row === undefined) {
    throw new Error("种子小区融科橄榄城不存在");
  }
  return row;
}

function importPlateFixture(db: HouseDb, table: ParsedTable = parseCsvTable(PLATE_CSV_SAMPLE)) {
  return commitImport("plates", table, db);
}

function importCommunityFixture(
  db: HouseDb,
  table: ParsedTable = parseCsvTable(COMMUNITY_CSV_SAMPLE),
) {
  return commitImport("communities", table, db);
}

describe("导入幂等与字段保护", () => {
  it("板块与小区导入两遍完全幂等", () => {
    const { db, sqlite, close }: TestDatabase = createTestDb({ seed: true });
    try {
      const plateTable = parseCsvTable(PLATE_CSV_SAMPLE);

      const platePreview = previewImport("plates", plateTable, db);
      expect(platePreview.createdCount).toBe(1);
      expect(platePreview.updatedCount).toBe(1);
      expect(platePreview.unchangedCount).toBe(0);
      expect(platePreview.errors).toEqual([]);

      const firstPlate = commitImport("plates", plateTable, db);
      expect(firstPlate.createdCount).toBe(1);
      expect(firstPlate.updatedCount).toBe(1);
      expect(firstPlate.unchangedCount).toBe(0);
      expect(firstPlate.errors).toEqual([]);

      const plateCountAfterFirst = countRows(sqlite, "plates");
      const secondPlate = commitImport("plates", plateTable, db);
      expect(secondPlate.createdCount).toBe(0);
      expect(secondPlate.updatedCount).toBe(0);
      expect(secondPlate.unchangedCount).toBe(2);
      expect(secondPlate.errors).toEqual([]);
      expect(countRows(sqlite, "plates")).toBe(plateCountAfterFirst);

      const communityTable = parseCsvTable(COMMUNITY_CSV_SAMPLE);
      const firstCommunity = importCommunityFixture(db, communityTable);
      expect(firstCommunity.createdCount).toBe(1);
      expect(firstCommunity.updatedCount).toBe(1);
      expect(firstCommunity.unchangedCount).toBe(0);
      expect(firstCommunity.coordConvertedCount).toBe(1);
      expect(firstCommunity.errors).toEqual([]);

      const communityCountAfterFirst = countRows(sqlite, "communities");
      const secondCommunity = importCommunityFixture(db, communityTable);
      expect(secondCommunity.createdCount).toBe(0);
      expect(secondCommunity.updatedCount).toBe(0);
      expect(secondCommunity.unchangedCount).toBe(2);
      expect(secondCommunity.errors).toEqual([]);
      expect(countRows(sqlite, "communities")).toBe(communityCountAfterFirst);
    } finally {
      close();
    }
  });

  it("WGS-84 坐标入库 GCJ-02", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      importPlateFixture(db);
      importCommunityFixture(db);

      const expected = normalizeToBeijingGcj02(
        WGS84_BEIJING.lng,
        WGS84_BEIJING.lat,
        "wgs84",
      );

      const afterImport = rongkeRow(db);
      expect(afterImport.coordSystem).toBe("gcj02");
      expect(afterImport.lng).not.toBeNull();
      expect(afterImport.lat).not.toBeNull();
      expect(Math.abs((afterImport.lng as number) - expected.lng)).toBeLessThanOrEqual(1e-6);
      expect(Math.abs((afterImport.lat as number) - expected.lat)).toBeLessThanOrEqual(1e-6);

      const second = importCommunityFixture(db);
      expect(second.createdCount).toBe(0);
      expect(second.updatedCount).toBe(0);
      expect(second.unchangedCount).toBe(2);
      expect(second.errors).toEqual([]);

      const afterSecond = rongkeRow(db);
      expect(afterSecond.coordSystem).toBe("gcj02");
      expect(afterSecond.lng).toBe(afterImport.lng);
      expect(afterSecond.lat).toBe(afterImport.lat);
    } finally {
      close();
    }
  });

  it("空单元格不覆盖既有嵌套字段", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const before = rongkeRow(db);
      expect(before.avgPriceSqm).toBe(RONGKE_BEFORE_IMPORT_AVG_PRICE);

      const table = parseCsvTable(
        serializeCsv(
          [
            "name",
            "plate_name",
            "avg_price_sqm",
            "built_year",
            "community_rationale",
          ],
          [[RONGKE_NAME, "望京", "", "", "更新后的依据"]],
        ),
      );

      const preview = previewImport("communities", table, db);
      expect(preview.createdCount).toBe(0);
      expect(preview.updatedCount).toBe(1);
      expect(preview.unchangedCount).toBe(0);
      expect(preview.errors).toEqual([]);

      const committed = commitImport("communities", table, db);
      expect(committed.updatedCount).toBe(1);
      expect(committed.errors).toEqual([]);

      const after = rongkeRow(db);

      // 空单元格（均价、建成年份）保留旧值：均价从既有行回填，年份不被清空。
      expect(after.avgPriceSqm).toBe(before.avgPriceSqm);
      expect(after.builtYear).toBe(before.builtYear);

      // 只更新 qualityScores 中的 communityRationale，其余嵌套子字段保持原值。
      expect(after.qualityScores?.plotRatio).toBe(before.qualityScores?.plotRatio);
      expect(after.qualityScores?.parkingRatio).toBe(
        before.qualityScores?.parkingRatio,
      );
      expect(after.qualityScores?.propertyFee).toBe(
        before.qualityScores?.propertyFee,
      );
      expect(after.qualityScores?.heatingType).toBe(
        before.qualityScores?.heatingType,
      );
      expect(after.qualityScores?.communityStars).toBe(
        before.qualityScores?.communityStars,
      );
      expect(after.qualityScores?.communityRationale).toBe("更新后的依据");

      // 完全未提供的 schoolCard 子字段不被空行覆盖。
      expect(after.schoolCard).toEqual(before.schoolCard);
    } finally {
      close();
    }
  });

  it("pitfall_tags 无硬伤显式清空", () => {
    const { db, sqlite, close } = createTestDb({ seed: true });
    try {
      // 先写入一个非空硬伤标签，验证 fixture 的“无硬伤”会显式清空而非保留旧值。
      sqlite
        .prepare("UPDATE communities SET pitfall_tags = ? WHERE name = ?")
        .run(JSON.stringify(["临街噪音"]), RONGKE_NAME);

      importPlateFixture(db);
      importCommunityFixture(db);

      const row = rongkeRow(db);
      expect(row.pitfallTags).not.toBeNull();
      expect(row.pitfallTags).toEqual([]);
    } finally {
      close();
    }
  });

  it("导入不触碰地理缓存与看房笔记", () => {
    const { db, sqlite, close } = createTestDb({ seed: true });
    try {
      sqlite.exec(`
        INSERT INTO listings
          (id, community_id, layout, area_sqm, ask_price_wan, status, created_at, updated_at)
        VALUES
          ('test-listing-1', '${SEED_COMMUNITY_ID}', '两居', 80, 500, 'active', 1, 1);

        INSERT INTO viewing_notes
          (id, listing_id, profile_id, rating, pros, cons, visited_at, created_at, updated_at)
        VALUES
          ('test-note-1', 'test-listing-1', 'default', 4, '采光好', '车位紧张', 1, 1, 1);
      `);

      const geoCacheBefore = countRows(sqlite, "geo_enrichment_cache");
      const listingsBefore = countRows(sqlite, "listings");
      const viewingNotesBefore = countRows(sqlite, "viewing_notes");

      importPlateFixture(db);
      importCommunityFixture(db);

      expect(countRows(sqlite, "geo_enrichment_cache")).toBe(geoCacheBefore);
      expect(countRows(sqlite, "listings")).toBe(listingsBefore);
      expect(countRows(sqlite, "viewing_notes")).toBe(viewingNotesBefore);
    } finally {
      close();
    }
  });

  it("重复导入不产生重复行", () => {
    const { db, sqlite, close } = createTestDb({ seed: true });
    try {
      // 小区 fixture 引用了 fixture 新建的管庄板块，先导入板块。
      importPlateFixture(db);

      const platesBefore = countRows(sqlite, "plates");
      const communitiesBefore = countRows(sqlite, "communities");

      const communityTable = parseCsvTable(COMMUNITY_CSV_SAMPLE);

      const first = commitImport("communities", communityTable, db);
      expect(first.createdCount).toBe(1);
      expect(first.updatedCount).toBe(1);
      expect(first.unchangedCount).toBe(0);
      expect(first.errors).toEqual([]);

      const communitiesAfterFirst = countRows(sqlite, "communities");

      const second = commitImport("communities", communityTable, db);
      expect(second.createdCount).toBe(0);
      expect(second.updatedCount).toBe(0);
      expect(second.unchangedCount).toBe(2);
      expect(second.errors).toEqual([]);

      const communitiesAfterSecond = countRows(sqlite, "communities");
      expect(communitiesAfterSecond).toBe(communitiesAfterFirst);
      expect(communitiesAfterFirst).toBe(communitiesBefore + first.createdCount);
      expect(countRows(sqlite, "plates")).toBe(platesBefore);
    } finally {
      close();
    }
  });
});
