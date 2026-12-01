import { describe, expect, it } from "vitest";
import { evaluateAll } from "@/server/services/evaluation-service";
import { createTestDb } from "../helpers/db";

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[index];
}

describe("全量评估性能", () => {
  it("种子库全量评估 p50 ≤ 50 ms", () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      for (let index = 0; index < 5; index += 1) {
        evaluateAll({}, db);
      }

      const timings: number[] = [];
      for (let index = 0; index < 20; index += 1) {
        const start = performance.now();
        evaluateAll({}, db);
        timings.push(performance.now() - start);
      }

      const p50 = percentile(timings, 0.5);
      console.log(`[perf] evaluateAll p50 = ${p50.toFixed(2)} ms`);
      expect(p50).toBeLessThanOrEqual(50);
    } finally {
      close();
    }
  });
});
