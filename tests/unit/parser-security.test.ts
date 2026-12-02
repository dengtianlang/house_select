import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleParserCommit,
  handleParserPreview,
  handleParserStatus,
} from "@/server/http/handlers/parser";
import { createTestDb } from "../helpers/db";
import { jsonRequest } from "../api/helpers";

const LLM_ENV_KEYS = ["LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL"] as const;
const SECRET = "sk-security-secret-value-must-not-leak-123456";
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = {};
  for (const key of LLM_ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of LLM_ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function assertNoSecrets(text: string, upstreamBody?: string): void {
  expect(text).not.toContain(SECRET);
  expect(text).not.toContain("LLM_API_KEY");
  expect(text).not.toContain("Authorization");
  expect(text).not.toContain("authorization");
  expect(text).not.toMatch(/sk-[A-Za-z0-9]{20,}/);
  if (upstreamBody !== undefined) expect(text).not.toContain(upstreamBody);
}

describe("004 密钥与上游错误零泄漏", () => {
  it("status 响应不包含 Key/Authorization", () => {
    process.env.LLM_BASE_URL = "https://api.example.com/v1";
    process.env.LLM_API_KEY = SECRET;
    const response = handleParserStatus();
    return response.text().then((text) => {
      assertNoSecrets(text);
      expect(text).toContain("api.example.com");
    });
  });

  it("LLM 5xx 降级响应不包含 Key、请求头或上游正文", async () => {
    process.env.LLM_BASE_URL = "https://api.example.com/v1";
    process.env.LLM_API_KEY = SECRET;
    const upstreamBody = "upstream internal stack trace with secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(upstreamBody, { status: 500 })),
    );

    const testDb = createTestDb({ seed: true });
    try {
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: "望京 8.5万/㎡",
          mode: "llm",
        }),
        testDb.db,
      );
      const text = await response.text();
      assertNoSecrets(text, upstreamBody);
      expect(text).toContain("HTTP 500");
    } finally {
      testDb.close();
    }
  });

  it("commit 业务错误不包含任何密钥", async () => {
    process.env.LLM_BASE_URL = "https://api.example.com/v1";
    process.env.LLM_API_KEY = SECRET;
    const testDb = createTestDb({ seed: true });
    try {
      const duplicate = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "create",
          plateId: "plate-wangjing",
          name: "融科橄榄城",
          fields: { avgPriceSqm: 90000 },
          selectedFields: ["avgPriceSqm"],
        }),
        testDb.db,
      );
      const text = await duplicate.text();
      assertNoSecrets(text);
    } finally {
      testDb.close();
    }
  });
});
