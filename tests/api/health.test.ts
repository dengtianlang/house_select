import { describe, expect, it } from "vitest";
import { openDatabase } from "@/lib/db/client";
import { handleHealth } from "@/server/http/handlers/health";
import type { HealthResponse } from "@/client/types";
import { createTestDb } from "../helpers/db";
import { apiRequest, responseJson } from "./helpers";

describe("GET /api/health", () => {
  it("已 seed 数据库返回 ok + counts", async () => {
    const { db, close } = createTestDb({ seed: true });
    try {
      const response = handleHealth(apiRequest("/api/health"), db);
      expect(response.status).toBe(200);
      const body = await responseJson<HealthResponse>(response);
      expect(body.ok).toBe(true);
      expect(body.seeded).toBe(true);
      expect(body.counts?.plates).toBe(18);
      expect(body.counts?.communities).toBe(51);
      expect(body.version).toBe("002");
    } finally {
      close();
    }
  });

  it("表存在但未 seed 返回 503 + hint", async () => {
    const { db, close } = createTestDb({ seed: false });
    try {
      const response = handleHealth(apiRequest("/api/health"), db);
      expect(response.status).toBe(503);
      const body = await responseJson<HealthResponse>(response);
      expect(body.ok).toBe(false);
      expect(body.seeded).toBe(false);
      expect(body.hint).toContain("npm run db:seed");
    } finally {
      close();
    }
  });

  it("缺表返回 503 而不是 500", async () => {
    const handle = openDatabase(":memory:");
    try {
      const response = handleHealth(apiRequest("/api/health"), handle.db);
      expect(response.status).toBe(503);
      const body = await responseJson<HealthResponse>(response);
      expect(body.seeded).toBe(false);
      expect(body.hint).toContain("npm run db:migrate");
    } finally {
      handle.sqlite.close();
    }
  });
});
