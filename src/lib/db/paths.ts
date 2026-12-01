import fs from "node:fs";
import path from "node:path";

export const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "house.db");

export function resolveDbPath(override?: string): string {
  return override ?? process.env.HOUSE_DB_PATH ?? DEFAULT_DB_PATH;
}

export function ensureDbDirectory(dbPath: string): void {
  if (dbPath === ":memory:" || dbPath.startsWith("file::memory:")) {
    return;
  }
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}
