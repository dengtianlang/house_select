import {
  openDatabase,
  runMigrations,
  type HouseDb,
  type SqliteDatabase,
} from "../../src/lib/db/client";
import { seedDatabase } from "../../src/lib/seed/seed";

export interface TestDatabase {
  db: HouseDb;
  sqlite: SqliteDatabase;
  close: () => void;
}

export function createTestDb(options: { seed?: boolean } = {}): TestDatabase {
  const handle = openDatabase(":memory:");
  runMigrations(handle.db);
  if (options.seed ?? true) {
    seedDatabase(handle.db);
  }
  return {
    db: handle.db,
    sqlite: handle.sqlite,
    close: () => handle.sqlite.close(),
  };
}
