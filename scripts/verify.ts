import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDatabase, runMigrations } from "../src/lib/db/client";
import { seedDatabase } from "../src/lib/seed/seed";
import { validateSeed } from "../src/lib/seed/validate";
import { DEFAULT_PROFILE_SEED } from "../src/lib/seed/profile-and-geo";
import {
  evaluateAll,
  evaluateCommunity,
} from "../src/server/services/evaluation-service";
import {
  createCommunity,
  updateCommunity,
} from "../src/server/services/community-service";
import { updateProfile } from "../src/server/services/profile-service";

interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

const checks: CheckResult[] = [];

function check(name: string, ok: boolean, detail: string): void {
  checks.push({ name, ok, detail });
}

function p50(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * 0.5)];
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "house-verify-"));
const dbPath = path.join(tempDir, "verify.db");
const handle = openDatabase(dbPath);

try {
  runMigrations(handle.db);

  const firstCounts = seedDatabase(handle.db);
  check(
    "无 Key 初始化计数",
    firstCounts.districts === 6 &&
      firstCounts.plates === 18 &&
      firstCounts.communities === 51 &&
      firstCounts.profiles === 1 &&
      firstCounts.geoCaches === 69,
    JSON.stringify(firstCounts),
  );

  const report = validateSeed(handle.db);
  check(
    "种子完整性/坐标/引用校验",
    report.ok,
    report.checks
      .filter((item) => !item.ok)
      .map((item) => `${item.name}: ${item.detail}`)
      .join("; ") || "全部通过",
  );

  const secondCounts = seedDatabase(handle.db);
  check(
    "重复初始化幂等",
    JSON.stringify(secondCounts) === JSON.stringify(firstCounts),
    JSON.stringify(secondCounts),
  );

  const all = evaluateAll({}, handle.db);
  const metricCount = all.plates[0].representative.dimensions.reduce(
    (total, dimension) => total + dimension.metrics.length,
    0,
  );
  check(
    "18 板块全量评估 + 12 指标下钻",
    all.plates.length === 18 && metricCount === 12,
    `plates=${all.plates.length}, metrics=${metricCount}`,
  );
  check(
    "全淘汰板块保留淘汰原因",
    all.plates.some(
      (plate) =>
        plate.allBenchmarksRejected &&
        plate.representative.rejectionReasons.length > 0,
    ),
    all.plates
      .filter((plate) => plate.allBenchmarksRejected)
      .map((plate) => plate.plate.id)
      .join(", ") || "无",
  );

  const commuterOrder = evaluateAll({ preset: "commuter" }, handle.db).plates.map(
    (plate) => plate.plate.id,
  );
  const schoolOrder = evaluateAll({ preset: "school" }, handle.db).plates.map(
    (plate) => plate.plate.id,
  );
  check(
    "预设调权改变排序",
    commuterOrder.join(",") !== schoolOrder.join(","),
    `commuter=${commuterOrder.slice(0, 3).join(",")} | school=${schoolOrder.slice(0, 3).join(",")}`,
  );

  updateProfile(
    {
      budgetMaxWan: 600,
      targetAreaSqm: 65,
      workplaces: [],
    },
    handle.db,
  );
  const budgetResult = evaluateCommunity("community-taiyangong-03", {}, handle.db);
  check(
    "预算硬门槛淘汰（715 vs 660 同类场景）",
    budgetResult.passedHardFilters === false &&
      budgetResult.rejectionReasons.some(
        (reason) => reason.includes("预算") && reason.includes("660"),
      ),
    budgetResult.rejectionReasons.join(" | ") || "未触发",
  );

  updateProfile(
    {
      budgetMaxWan: DEFAULT_PROFILE_SEED.budgetMaxWan,
      targetAreaSqm: DEFAULT_PROFILE_SEED.targetAreaSqm,
      workplaces: DEFAULT_PROFILE_SEED.workplaces,
      hardFilters: { maxCommuteMinutes: 55 },
    },
    handle.db,
  );
  const commuteResult = evaluateCommunity("community-changying-02", {}, handle.db);
  check(
    "通勤硬门槛淘汰并指出工作地",
    commuteResult.passedHardFilters === false &&
      commuteResult.rejectionReasons.some(
        (reason) => reason.includes("望京") && reason.includes("55"),
      ),
    commuteResult.rejectionReasons.join(" | ") || "未触发",
  );

  const minimal = createCommunity(
    {
      name: `验证极简小区-${Date.now()}`,
      plateId: "plate-wangjing",
      avgPriceSqm: 95000,
    },
    handle.db,
  );
  const minimalEvaluation = evaluateCommunity(minimal.id, {}, handle.db);
  check(
    "极简新增立即评分且置信度降级",
    minimal.dataSource === "manual" &&
      minimalEvaluation.totalScore !== null &&
      minimalEvaluation.confidence < 1 &&
      minimalEvaluation.lowConfidenceWarning,
    `confidence=${minimalEvaluation.confidence}, score=${minimalEvaluation.totalScore}`,
  );

  const updated = updateCommunity(
    minimal.id,
    {
      builtYear: 2010,
      buildingType: "板楼",
      propertyType: "商品房",
      qualityScores: {
        communityStars: 4,
        communityRationale: "验证用物业依据",
      },
      schoolCard: {
        zoneName: "望京片区",
        comboRating: 4,
        riskTags: ["稳健多校派位"],
        schoolsSummary: "验证代表校",
        policyNotes: "验证政策",
      },
      pitfallTags: [],
    },
    handle.db,
  );
  const afterUpdate = evaluateCommunity(updated.id, {}, handle.db);
  check(
    "补充学区/质量/避坑后置信度提升",
    afterUpdate.confidence > minimalEvaluation.confidence,
    `${minimalEvaluation.confidence} → ${afterUpdate.confidence}`,
  );

  for (let index = 0; index < 5; index += 1) {
    evaluateAll({}, handle.db);
  }
  const timings: number[] = [];
  for (let index = 0; index < 20; index += 1) {
    const start = performance.now();
    evaluateAll({}, handle.db);
    timings.push(performance.now() - start);
  }
  const measuredP50 = p50(timings);
  check(
    "全量重算 p50 ≤ 50 ms",
    measuredP50 <= 50,
    `p50=${measuredP50.toFixed(2)} ms`,
  );
} catch (error) {
  check(
    "验证脚本异常",
    false,
    error instanceof Error ? error.message : String(error),
  );
} finally {
  handle.sqlite.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log("[verify] 001 foundation / seed / scoring 无 Key 验收");
for (const item of checks) {
  console.log(`[verify] ${item.ok ? "PASS" : "FAIL"} ${item.name}: ${item.detail}`);
}

if (checks.some((item) => !item.ok)) {
  process.exitCode = 1;
}
