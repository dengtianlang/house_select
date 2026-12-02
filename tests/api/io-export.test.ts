import { describe, expect, it } from "vitest";
import type { ImportEntity } from "@/lib/io/contracts";
import { getColumns } from "@/lib/io/columns";
import { parseCsvTable } from "@/server/io/csv";
import {
  handleExportCsv,
  handleExportJson,
} from "@/server/http/handlers/io";
import { sqliteFileResponse } from "@/server/http/respond";
import { createSqliteSnapshot } from "@/server/services/sqlite-snapshot-service";
import { BOM } from "../fixtures/geo-io";
import { createTestDb } from "../helpers/db";

function decodePreservingBom(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
}

const ENTITIES: ImportEntity[] = ["plates", "communities"];

describe("IO 导出 API", () => {
  it("JSON 下载头、文件名与正文结构正确", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const response = handleExportJson(testDb.db);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/json; charset=utf-8",
      );
      expect(response.headers.get("content-disposition")).toMatch(
        /attachment; filename="house-backup-\d{8}-\d{6}\.json"/,
      );
      expect(response.headers.get("cache-control")).toBe("no-store");

      const body = (await response.json()) as {
        schemaVersion: string;
        plates: unknown[];
        communities: unknown[];
      };
      expect(body.schemaVersion).toBe("1.0");
      expect(body.plates).toHaveLength(18);
      expect(body.communities).toHaveLength(51);
    } finally {
      testDb.close();
    }
  });

  it.each(ENTITIES)("%s CSV 下载头、BOM 与列头正确", async (entity) => {
    const testDb = createTestDb({ seed: true });
    try {
      const response = handleExportCsv(entity, testDb.db);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "text/csv; charset=utf-8",
      );
      expect(response.headers.get("content-disposition")).toMatch(
        new RegExp(`filename="house-${entity}-\\d{8}-\\d{6}\\.csv"`),
      );

      const buffer = await response.arrayBuffer();
      const text = decodePreservingBom(new Uint8Array(buffer));
      expect(text.startsWith(BOM)).toBe(true);
      const table = parseCsvTable(text);
      expect(table.headers).toEqual(
        getColumns(entity).map((column) => column.key),
      );
    } finally {
      testDb.close();
    }
  });

  it("SQLite 下载头为 application/x-sqlite3 且正文为合法 DB 文件", async () => {
    const testDb = createTestDb({ seed: true });
    let cleanup: (() => void) | null = null;
    try {
      const snapshot = createSqliteSnapshot(testDb.sqlite);
      cleanup = snapshot.cleanup;

      const response = sqliteFileResponse(snapshot);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/x-sqlite3",
      );
      expect(response.headers.get("content-disposition")).toMatch(
        /attachment; filename="house-backup-\d{8}-\d{6}\.db"/,
      );

      const bytes = new Uint8Array(await response.arrayBuffer());
      expect(bytes.length).toBeGreaterThan(0);
      const signature = bytes.slice(0, 16);
      expect(Array.from(signature)).toEqual(
        Array.from(new TextEncoder().encode("SQLite format 3\u0000")),
      );
    } finally {
      cleanup?.();
      testDb.close();
    }
  });
});
