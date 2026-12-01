import { openDatabase, runMigrations } from "../src/lib/db/client";
import { resolveDbPath } from "../src/lib/db/paths";
import { seedDatabase } from "../src/lib/seed/seed";
import { validateSeed } from "../src/lib/seed/validate";

const dbPath = resolveDbPath();
const handle = openDatabase(dbPath);

try {
  runMigrations(handle.db);
  const counts = seedDatabase(handle.db);
  const report = validateSeed(handle.db);

  console.log(`[seed] database: ${dbPath}`);
  console.log(`[seed] counts: ${JSON.stringify(counts)}`);
  for (const check of report.checks) {
    console.log(`[seed] ${check.ok ? "PASS" : "FAIL"} ${check.name}: ${check.detail}`);
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
} finally {
  handle.sqlite.close();
}
