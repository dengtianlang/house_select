import { afterEach, describe, expect, it } from "vitest";
import {
  communities,
  districts,
  geoEnrichmentCache,
  listings,
  plates,
  userProfiles,
  viewingNotes,
} from "@/lib/db/schema";
import {
  buildJsonExport,
  exportJson,
} from "@/server/services/data-export-service";
import { createTestDb, type TestDatabase } from "../helpers/db";

const FIXED_NOW = new Date("2026-12-01T09:30:00.000Z");

function tableCounts(testDb: TestDatabase) {
  return {
    districts: testDb.db.select().from(districts).all().length,
    plates: testDb.db.select().from(plates).all().length,
    communities: testDb.db.select().from(communities).all().length,
    userProfiles: testDb.db.select().from(userProfiles).all().length,
    geoEnrichmentCache: testDb.db.select().from(geoEnrichmentCache).all().length,
    listings: testDb.db.select().from(listings).all().length,
    viewingNotes: testDb.db.select().from(viewingNotes).all().length,
  };
}

describe("JSON 全库导出", () => {
  const databases: TestDatabase[] = [];

  afterEach(() => {
    while (databases.length > 0) databases.pop()?.close();
    delete process.env.AMAP_WEB_SERVICE_KEY;
  });

  it("输出 7 张表且行数与运行库一致", () => {
    const testDb = createTestDb({ seed: true });
    databases.push(testDb);

    const payload = buildJsonExport(testDb.db, FIXED_NOW);
    const counts = tableCounts(testDb);

    expect(payload.schemaVersion).toBe("1.0");
    expect(payload.exportedAt).toBe(FIXED_NOW.toISOString());
    expect(payload.districts).toHaveLength(counts.districts);
    expect(payload.plates).toHaveLength(counts.plates);
    expect(payload.communities).toHaveLength(counts.communities);
    expect(payload.userProfiles).toHaveLength(counts.userProfiles);
    expect(payload.geoEnrichmentCache).toHaveLength(counts.geoEnrichmentCache);
    expect(payload.listings).toHaveLength(counts.listings);
    expect(payload.viewingNotes).toHaveLength(counts.viewingNotes);
    expect(counts.plates).toBe(18);
    expect(counts.communities).toBe(51);
  });

  it("下载文件名带时间戳、正文为可解析 JSON 且不含环境变量", () => {
    const testDb = createTestDb({ seed: true });
    databases.push(testDb);

    process.env.AMAP_WEB_SERVICE_KEY = "secret-json-export-key";

    const file = exportJson(testDb.db, FIXED_NOW);
    expect(file.filename).toMatch(/^house-backup-\d{8}-\d{6}\.json$/);
    expect(file.contentType).toBe("application/json; charset=utf-8");

    const text = file.content as string;
    expect(text).not.toContain("AMAP_WEB_SERVICE_KEY");
    expect(text).not.toContain("secret-json-export-key");

    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(
      [
        "communities",
        "districts",
        "exportedAt",
        "geoEnrichmentCache",
        "listings",
        "plates",
        "schemaVersion",
        "userProfiles",
        "viewingNotes",
      ].sort(),
    );
  });
});
