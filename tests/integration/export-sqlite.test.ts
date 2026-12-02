import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { openDatabase, runMigrations } from "@/lib/db/client";
import { seedDatabase } from "@/lib/seed/seed";
import { createSqliteSnapshot } from "@/server/services/sqlite-snapshot-service";

const TABLE_PAIRS: Array<[string, string]> = [
  ["districts", "districts"],
  ["plates", "plates"],
  ["communities", "communities"],
  ["user_profiles", "user_profiles"],
  ["geo_enrichment_cache", "geo_enrichment_cache"],
  ["listings", "listings"],
  ["viewing_notes", "viewing_notes"],
];

function countRows(db: Database.Database, table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
    n: number;
  };
  return row.n;
}

describe("SQLite 全库快照", () => {
  it("WAL 写入后的快照可独立打开、integrity_check=ok 且行数一致", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "house-test-snapshot-"));
    const dbPath = path.join(tempDir, "source.db");
    const handle = openDatabase(dbPath);

    let snapshot: ReturnType<typeof createSqliteSnapshot> | null = null;
    let opened: Database.Database | null = null;

    try {
      runMigrations(handle.db);
      seedDatabase(handle.db);
      // 显式写一笔，确认 WAL 中存在未 checkpoint 的数据同样进入快照。
      const ts = Date.now();
      handle.sqlite
        .prepare(
          "INSERT INTO viewing_notes (id, profile_id, rating, pros, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run("note-snapshot-test", "default", 4, "快照一致性验证", ts, ts);

      snapshot = createSqliteSnapshot(handle.sqlite, {
        now: new Date("2026-12-01T09:30:00"),
      });
      expect(snapshot.filename).toMatch(
        /^house-backup-\d{8}-\d{6}\.db$/,
      );
      expect(fs.existsSync(snapshot.path)).toBe(true);

      opened = new Database(snapshot.path, { readonly: true });
      const integrity = opened.pragma("integrity_check", { simple: true });
      expect(integrity).toBe("ok");

      for (const [table] of TABLE_PAIRS) {
        expect(countRows(opened, table)).toBe(countRows(handle.sqlite, table));
      }
      expect(countRows(opened, "plates")).toBe(18);
      expect(countRows(opened, "communities")).toBe(51);
      expect(countRows(opened, "viewing_notes")).toBe(1);

      // 快照期间运行库仍可写入，说明未长期锁库。
      handle.sqlite
        .prepare(
          "INSERT INTO viewing_notes (id, profile_id, rating, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
        )
        .run("note-after-snapshot", "default", 3, ts, ts);
    } finally {
      opened?.close();
      snapshot?.cleanup();
      if (snapshot) {
        expect(fs.existsSync(snapshot.path)).toBe(false);
      }
      handle.sqlite.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("清理函数可重复调用且不抛 ENOENT", () => {
    const handle = openDatabase(":memory:");
    try {
      runMigrations(handle.db);
      seedDatabase(handle.db);
      const snapshot = createSqliteSnapshot(handle.sqlite);
      snapshot.cleanup();
      expect(() => snapshot.cleanup()).not.toThrow();
      expect(fs.existsSync(snapshot.path)).toBe(false);
    } finally {
      handle.sqlite.close();
    }
  });
});
