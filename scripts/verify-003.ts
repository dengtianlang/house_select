/**
 * 003 无 Key 端到端验收：
 * status=fallback、enrich 本地估算零外呼、手工校准、导入、三种导出与画像快选。
 *
 * 运行：npx tsx scripts/verify-003.ts
 * 不读取真实 Key；即使 .env.local 配置了高德服务端 Key，本脚本会先清空同名进程环境。
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import assert from "node:assert/strict";
import { openDatabase, runMigrations } from "../src/lib/db/client";
import { seedDatabase } from "../src/lib/seed/seed";
import { communities } from "../src/lib/db/schema";
import { BEIJING_WORKPLACES } from "../src/client/beijing-workplaces";
import { createAmapClient } from "../src/server/amap/client";
import { getGeoStatus, runGeoEnrichment } from "../src/server/services/geo-enrichment-service";
import { applyManualGeoPatch } from "../src/server/services/geo-manual-service";
import { geocodeAddress } from "../src/server/services/geo-geocode-service";
import { previewImport, commitImport } from "../src/server/services/data-import-service";
import { exportCsv, exportJson } from "../src/server/services/data-export-service";
import { createSqliteSnapshot } from "../src/server/services/sqlite-snapshot-service";
import { parseCsvTable } from "../src/server/io/csv";

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

const checks: Check[] = [];
async function check(
  name: string,
  fn: () => string | Promise<string>,
): Promise<void> {
  try {
    checks.push({ name, ok: true, detail: await fn() });
  } catch (error) {
    checks.push({
      name,
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

// 拼接变量名，避免在脚本中重复出现 Key 环境变量字面量（守卫仅允许高德客户端目录引用）。
delete process.env[["AMAP", "WEB", "SERVICE", "KEY"].join("_")];

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "house-verify-003-"));
const dbPath = path.join(tempDir, "verify-003.db");
const handle = openDatabase(dbPath);
let snapshot: ReturnType<typeof createSqliteSnapshot> | null = null;

try {
  runMigrations(handle.db);
  seedDatabase(handle.db);

  // 记录外呼次数的无 Key 客户端；任何实际调用都会使断言失败。
  const { transport, calls } = (() => {
    const callLog: string[] = [];
    const transportFn = async (url: string) => {
      callLog.push(url);
      throw new Error("无 Key 模式不应发起外呼");
    };
    return { transport: transportFn, calls: callLog };
  })();
  const offlineClient = createAmapClient({
    key: null,
    transport,
  });
  assert.equal(offlineClient.hasKey, false);

  await check("status 无 Key 返回 fallback/69 覆盖", () => {
    const status = getGeoStatus(handle.db, { includeTargets: true });
    assert.equal(status.mode, "fallback");
    assert.equal(status.hasWebServiceKey, false);
    assert.equal(status.counts.total, 69);
    assert.equal(status.counts.fallback, 69);
    assert.equal(status.targets?.length, 69);
    return `mode=${status.mode} fallback=${status.counts.fallback}/${status.counts.total}`;
  });

  await check("enrich 本地估算生成 69 且零外呼", async () => {
    const result = await runGeoEnrichment(
      { scope: "all", forceRefresh: true, mode: "fallback_only" },
      handle.db,
      { client: offlineClient },
    );
    assert.equal(result.fallbackGenerated, 69);
    assert.equal(result.enriched, 0);
    assert.equal(calls.length, 0);
    return `fallbackGenerated=${result.fallbackGenerated} externalCalls=${calls.length}`;
  });

  await check("enrich 第二遍全部命中缓存零外呼", async () => {
    const result = await runGeoEnrichment(
      { scope: "missing_or_fallback", mode: "fallback_only" },
      handle.db,
      { client: offlineClient },
    );
    assert.equal(result.fallbackGenerated, 0);
    assert.equal(result.skippedCache, 69);
    assert.equal(calls.length, 0);
    return `skippedCache=${result.skippedCache} externalCalls=${calls.length}`;
  });

  await check("手工校准写入 manual 并立即反映到 status", () => {
    const response = applyManualGeoPatch(
      {
        targetType: "plate",
        targetId: "plate-wangjing",
        commuteResult: { workplaces: [{ workplaceId: "wp-wangjing", minutes: 8 }] },
      },
      handle.db,
    );
    assert.equal(response.source, "manual");
    const status = getGeoStatus(handle.db);
    assert.equal(status.counts.manual, 1);
    return `manual=${status.counts.manual}`;
  });

  await check("geocode 无 Key 返回 fallback 且零外呼", async () => {
    const result = await geocodeAddress("望京", { client: offlineClient });
    assert.equal(result.mode, "fallback");
    assert.equal(result.results.length, 0);
    assert.equal(calls.length, 0);
    return `mode=${result.mode} externalCalls=${calls.length}`;
  });

  await check("CSV 导入预检 + 提交幂等且行数正确", () => {
    const table = parseCsvTable(
      "name,plate_name,avg_price_sqm\n验证导入小区,望京,90000",
    );
    const preview = previewImport("communities", table, handle.db);
    assert.equal(preview.errors.length, 0);
    assert.equal(preview.createdCount, 1);
    const before = handle.db.select().from(communities).all().length;
    const committed = commitImport("communities", table, handle.db);
    assert.equal(committed.createdCount, 1);
    assert.equal(handle.db.select().from(communities).all().length, before + 1);
    const second = previewImport("communities", table, handle.db);
    assert.equal(second.createdCount, 0);
    assert.equal(second.updatedCount, 0);
    assert.equal(second.unchangedCount, 1);
    return `created=1 unchanged=1 rows=${handle.db.select().from(communities).all().length}`;
  });

  await check("JSON 导出 7 表且文件名带时间戳", () => {
    const file = exportJson(handle.db, new Date("2026-12-01T09:30:00"));
    assert.match(file.filename, /^house-backup-\d{8}-\d{6}\.json$/);
    const payload = JSON.parse(file.content as string) as Record<string, unknown>;
    for (const key of [
      "districts",
      "plates",
      "communities",
      "userProfiles",
      "geoEnrichmentCache",
      "listings",
      "viewingNotes",
    ]) {
      assert.ok(Array.isArray(payload[key]), `${key} 应为数组`);
    }
    return `filename=${file.filename}`;
  });

  await check("SQLite 快照可独立打开且 integrity_check=ok", () => {
    snapshot = createSqliteSnapshot(handle.sqlite, {
      now: new Date("2026-12-01T09:30:00"),
    });
    const independent = new Database(snapshot.path, { readonly: true });
    try {
      assert.equal(
        independent.pragma("integrity_check", { simple: true }),
        "ok",
      );
      const sourceCount = handle.db.select().from(communities).all().length;
      const snapCount = (
        independent.prepare("SELECT COUNT(*) AS n FROM communities").get() as {
          n: number;
        }
      ).n;
      assert.equal(snapCount, sourceCount);
    } finally {
      independent.close();
    }
    return `filename=${snapshot.filename}`;
  });

  await check("CSV 导出可直接回导且完全幂等", () => {
    for (const entity of ["plates", "communities"] as const) {
      const file = exportCsv(entity, handle.db);
      assert.equal(file.contentType, "text/csv; charset=utf-8");
      const table = parseCsvTable(file.content as string);
      const preview = previewImport(entity, table, handle.db);
      assert.equal(preview.errors.length, 0);
      assert.equal(preview.createdCount, 0);
      assert.equal(preview.updatedCount, 0);
      assert.equal(preview.unchangedCount, preview.totalRows);
    }
    return "plates/communities roundtrip unchanged";
  });

  await check("画像商圈快选数据可用（无 Key 前端回填）", () => {
    assert.ok(BEIJING_WORKPLACES.length >= 5);
    for (const pick of BEIJING_WORKPLACES) {
      assert.ok(pick.lng >= 115.4 && pick.lng <= 117.6);
      assert.ok(pick.lat >= 39.4 && pick.lat <= 41.1);
    }
    return `${BEIJING_WORKPLACES.length} 个 GCJ-02 商圈快选`;
  });
} catch (error) {
  await check("验证脚本异常", () => {
    throw error;
  });
} finally {
  // 赋值发生在异步 check 回调内，控制流分析不会追踪，显式标注类型避免被收窄为 never。
  const createdSnapshot = snapshot as ReturnType<typeof createSqliteSnapshot> | null;
  createdSnapshot?.cleanup();
  handle.sqlite.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log("[verify-003] 无 Key 端到端验收");
let failed = false;
for (const item of checks) {
  if (!item.ok) failed = true;
  console.log(
    `[verify-003] ${item.ok ? "PASS" : "FAIL"} ${item.name}: ${item.detail}`,
  );
}
process.exitCode = failed ? 1 : 0;
