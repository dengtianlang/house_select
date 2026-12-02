import { describe, expect, it } from "vitest";
import { getColumns } from "@/lib/io/columns";
import type { ImportEntity } from "@/lib/io/contracts";
import { parseCsvTable } from "@/server/io/csv";
import { exportCsv } from "@/server/services/data-export-service";
import {
  commitImport,
  previewImport,
} from "@/server/services/data-import-service";
import { BOM } from "../fixtures/geo-io";
import { createTestDb } from "../helpers/db";

const ENTITIES: ImportEntity[] = ["plates", "communities"];

describe("CSV 导出可直接回导", () => {
  it.each(ENTITIES)("%s 导出列与导入模板一致且带 BOM", (entity) => {
    const testDb = createTestDb({ seed: true });
    try {
      const file = exportCsv(entity, testDb.db, new Date("2026-12-01T09:30:00"));
      expect(file.contentType).toBe("text/csv; charset=utf-8");
      expect(file.filename).toMatch(
        new RegExp(`^house-${entity}-\\d{8}-\\d{6}\\.csv$`),
      );

      const text = file.content as string;
      expect(text.startsWith(BOM)).toBe(true);
      const table = parseCsvTable(text);
      expect(table.headers).toEqual(
        getColumns(entity).map((column) => column.key),
      );
      expect(table.rows.length).toBeGreaterThan(0);
    } finally {
      testDb.close();
    }
  });

  it.each(ENTITIES)("%s 导出的当前库可 dryRun 通过且完全幂等", (entity) => {
    const testDb = createTestDb({ seed: true });
    try {
      const file = exportCsv(entity, testDb.db);
      const table = parseCsvTable(file.content as string);

      const preview = previewImport(entity, table, testDb.db);
      expect(preview.errors).toEqual([]);
      expect(preview.createdCount).toBe(0);
      expect(preview.updatedCount).toBe(0);
      expect(preview.unchangedCount).toBe(preview.totalRows);
      expect(preview.coordConvertedCount).toBe(0);

      const committed = commitImport(entity, table, testDb.db);
      expect(committed.createdCount).toBe(0);
      expect(committed.updatedCount).toBe(0);
      expect(committed.unchangedCount).toBe(preview.totalRows);
    } finally {
      testDb.close();
    }
  });
});
