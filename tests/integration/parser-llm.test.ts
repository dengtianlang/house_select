import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ParsePreviewResponse,
  ParserStatusResponse,
} from "@/client/types";
import {
  handleParserPreview,
  handleParserStatus,
} from "@/server/http/handlers/parser";
import { createTestDb } from "../helpers/db";
import { jsonRequest, responseJson } from "../api/helpers";

const LLM_ENV_KEYS = ["LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL"] as const;
const SECRET = "sk-integration-secret-should-never-leak";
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

function configureLlm(): void {
  process.env.LLM_BASE_URL = "https://api.example.com/v1";
  process.env.LLM_API_KEY = SECRET;
  process.env.LLM_MODEL = "test-model";
}

function mockChat(content: string): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ),
  );
}

describe("US3 预览集成：状态检测、增强与无缝降级", () => {
  it("status 三种配置组合：未配置 / 部分配置 / 完整配置", async () => {
    const none = await responseJson<ParserStatusResponse>(handleParserStatus());
    expect(none.llmConfigured).toBe(false);
    expect(none.model).toBeNull();

    process.env.LLM_API_KEY = SECRET;
    const partial = await responseJson<ParserStatusResponse>(handleParserStatus());
    expect(partial.llmConfigured).toBe(false);

    configureLlm();
    const fullText = await handleParserStatus().text();
    const full = JSON.parse(fullText) as ParserStatusResponse;
    expect(full.llmConfigured).toBe(true);
    expect(full.model).toBe("test-model");
    expect(full.baseUrlHost).toBe("api.example.com");
    expect(fullText).not.toContain(SECRET);
    expect(fullText).not.toContain("LLM_API_KEY");
  });

  it("mode=llm 合规返回：进入 Diff 预览，价格以 regex 为准、LLM 补名称", async () => {
    configureLlm();
    mockChat(
      JSON.stringify({
        name: "融科橄榄城",
        avgPriceSqm: 70000,
        builtYear: 2008,
        pitfallTags: ["临高架"],
        schoolCard: { riskTags: ["稳健多校派位"], comboRating: 5 },
        qualityScores: { propertyFee: 3.2, communityStars: 5 },
      }),
    );

    const testDb = createTestDb({ seed: true });
    try {
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: "望京 8.5万/㎡，临主干道",
          mode: "llm",
        }),
        testDb.db,
      );
      expect(response.status).toBe(200);
      const text = await response.clone().text();
      const body = await responseJson<ParsePreviewResponse>(response);

      expect(body.engineUsed).toBe("llm");
      expect(body.degradedFromLlm).toBe(false);
      expect(body.degradeReason).toBeNull();
      expect(body.parsed.name).toBe("融科橄榄城");
      expect(body.parsed.avgPriceSqm).toBe(85000);
      expect(body.parsed.qualityScores ?? {}).not.toHaveProperty("communityStars");
      expect(body.parsed.schoolCard ?? {}).not.toHaveProperty("comboRating");
      expect(body.parsed.pitfallTags).toEqual(["临高架", "临主干道"]);
      expect(body.targetMode).toBe("update");
      expect(body.matchedCommunity?.name).toBe("融科橄榄城");
      expect(body.diffFields.length).toBeGreaterThan(0);

      expect(text).not.toContain(SECRET);
      expect(text).not.toContain("Bearer");
      expect(text).not.toContain("authorization");
    } finally {
      testDb.close();
    }
  });

  it("mode=llm 上游 429：平滑降级为 regex 并保留原文预览流程", async () => {
    configureLlm();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("rate-limited-body", { status: 429 })),
    );

    const testDb = createTestDb({ seed: true });
    try {
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: "望京 8.5万/㎡，临主干道",
          mode: "llm",
        }),
        testDb.db,
      );
      expect(response.status).toBe(200);
      const text = await response.clone().text();
      const body = await responseJson<ParsePreviewResponse>(response);

      expect(body.engineUsed).toBe("regex");
      expect(body.degradedFromLlm).toBe(true);
      expect(body.degradeReason).toContain("HTTP 429");
      expect(body.parsed.avgPriceSqm).toBe(85000);
      expect(body.parsed.pitfallTags).toEqual(["临主干道"]);
      expect(body.warnings.join("")).toContain("AI 深度提取不可用");

      expect(text).not.toContain(SECRET);
      expect(text).not.toContain("rate-limited-body");
      expect(text).not.toContain("Bearer");
    } finally {
      testDb.close();
    }
  });

  it("未配置 LLM 时 mode=llm 直接降级，不发起网络请求", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const testDb = createTestDb({ seed: true });
    try {
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: "望京 8.5万/㎡",
          mode: "llm",
        }),
        testDb.db,
      );
      const body = await responseJson<ParsePreviewResponse>(response);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(body.engineUsed).toBe("regex");
      expect(body.degradedFromLlm).toBe(true);
      expect(body.degradeReason).toContain("未配置");
    } finally {
      testDb.close();
    }
  });
});
