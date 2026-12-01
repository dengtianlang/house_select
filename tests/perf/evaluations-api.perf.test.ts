import { describe, expect, it } from "vitest";
import { handlePostEvaluations } from "@/server/http/handlers/evaluations";
import { createTestDb } from "../helpers/db";
import { jsonRequest } from "../api/helpers";

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[index];
}

describe("评估 API 性能", () => {
  it("POST /api/evaluations p50 ≤ 300ms（含看板 mapPoints 装配）", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      for (let index = 0; index < 5; index += 1) {
        await handlePostEvaluations(
          jsonRequest("/api/evaluations", "POST", { includeRejected: true }),
          db,
        );
      }

      const timings: number[] = [];
      for (let index = 0; index < 20; index += 1) {
        const start = performance.now();
        await handlePostEvaluations(
          jsonRequest("/api/evaluations", "POST", { includeRejected: true }),
          db,
        );
        timings.push(performance.now() - start);
      }

      const p50 = percentile(timings, 0.5);
      console.log(`[perf] POST /api/evaluations p50 = ${p50.toFixed(2)} ms`);
      expect(p50).toBeLessThanOrEqual(300);
    } finally {
      close();
    }
  });
});
