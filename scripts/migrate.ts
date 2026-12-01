import { openDatabase, runMigrations } from "../src/lib/db/client";
import { resolveDbPath } from "../src/lib/db/paths";

const dbPath = resolveDbPath();
const handle = openDatabase(dbPath);

try {
  runMigrations(handle.db);
  console.log(`[migrate] done: ${dbPath}`);
} finally {
  handle.sqlite.close();
}
