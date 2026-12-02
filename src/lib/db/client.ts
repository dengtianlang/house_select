import path from "node:path";
import Database from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { ensureDbDirectory, resolveDbPath } from "./paths";
import * as schema from "./schema";

export type HouseDb = BetterSQLite3Database<typeof schema>;
export type SqliteDatabase = InstanceType<typeof Database>;

export interface DatabaseHandle {
  db: HouseDb;
  sqlite: SqliteDatabase;
}

export function openDatabase(dbPath: string = resolveDbPath()): DatabaseHandle {
  ensureDbDirectory(dbPath);
  const sqlite = new Database(dbPath);
  sqlite.pragma("foreign_keys = ON");
  if (dbPath !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}

export function runMigrations(
  db: HouseDb,
  migrationsFolder: string = path.join(process.cwd(), "drizzle"),
): void {
  migrate(db, { migrationsFolder });
}

let singleton: DatabaseHandle | null = null;

function getDatabaseHandle(): DatabaseHandle {
  if (singleton === null) {
    singleton = openDatabase();
  }
  return singleton;
}

export function getDb(): HouseDb {
  return getDatabaseHandle().db;
}

/** 供一致性快照等需要底层 better-sqlite3 句柄的服务使用。 */
export function getDbHandle(): DatabaseHandle {
  return getDatabaseHandle();
}

export function closeDb(): void {
  if (singleton !== null) {
    singleton.sqlite.close();
    singleton = null;
  }
}
