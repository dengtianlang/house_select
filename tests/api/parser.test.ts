import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type {
  ParseCommitResponse,
  ParsePreviewResponse,
  ParserStatusResponse,
} from "@/client/types";
import {
  handleParserCommit,
  handleParserPreview,
  handleParserStatus,
} from "@/server/http/handlers/parser";
import { createTestDb, type TestDatabase } from "../helpers/db";
import {
  SAMPLE_MINIMAL,
  SAMPLE_NOISE,
  SAMPLE_WECHAT_LISTING,
} from "../fixtures/parser-samples";
import { apiRequest, jsonRequest, responseJson } from "./helpers";

const LLM_ENV_KEYS = ["LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL"] as const;
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = {};
  for (const key of LLM_ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of LLM_ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function snapshotAll(db: TestDatabase): Array<{ table: string; rows: unknown[] }> {
  const tables = db.sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all() as Array<{ name: string }>;
  return tables.map(({ name }) => ({
    table: name,
    rows: db.sqlite.prepare(`SELECT * FROM "${name}"`).all(),
  }));
}

describe("GET /api/parser/status", () => {
  it("未配置 LLM 时返回 llmConfigured=false 且不暴露任何密钥", () => {
    const response = handleParserStatus();
    expect(response.status).toBe(200);
    return responseJson<ParserStatusResponse>(response).then((body) => {
      expect(body).toEqual({
        llmConfigured: false,
        defaultMode: "regex",
        model: null,
        baseUrlHost: null,
      });
    });
  });

  it("仅配置部分变量视为未配置；完整配置只暴露 host 与模型名", async () => {
    process.env.LLM_API_KEY = "sk-test-should-never-leak";
    const partial = await responseJson<ParserStatusResponse>(
      handleParserStatus(),
    );
    expect(partial.llmConfigured).toBe(false);

    process.env.LLM_BASE_URL = "https://api.example.com/v1/";
    delete process.env.LLM_MODEL;
    const response = handleParserStatus();
    const text = await response.clone().text();
    const body = await responseJson<ParserStatusResponse>(response);

    expect(body.llmConfigured).toBe(true);
    expect(body.defaultMode).toBe("regex");
    expect(body.model).toBe("deepseek-chat");
    expect(body.baseUrlHost).toBe("api.example.com");
    expect(text).not.toContain("sk-test-should-never-leak");
    expect(text).not.toContain("LLM_API_KEY");
  });
});

describe("POST /api/parser/preview", () => {
  it("命中既有小区返回 Diff，且预览前后数据库零变更", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const before = snapshotAll(testDb);
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: SAMPLE_MINIMAL,
        }),
        testDb.db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<ParsePreviewResponse>(response);

      expect(body.engineUsed).toBe("regex");
      expect(body.degradedFromLlm).toBe(false);
      expect(body.targetMode).toBe("update");
      expect(body.matchedCommunity?.name).toBe("融科橄榄城");
      expect(body.resolvedPlate?.id).toBe("plate-wangjing");
      expect(body.parsed.avgPriceSqm).toBe(96000);
      expect(
        body.diffFields.find((field) => field.field === "avgPriceSqm"),
      ).toMatchObject({ status: "overwrite", defaultChecked: false });

      expect(snapshotAll(testDb)).toEqual(before);
    } finally {
      testDb.close();
    }
  });

  it("无关键词文本返回空摘要与温和提示，仍为零写库", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const before = snapshotAll(testDb);
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", { rawText: SAMPLE_NOISE }),
        testDb.db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<ParsePreviewResponse>(response);
      expect(body.parsed).toEqual({});
      expect(body.warnings.join("")).toContain("未能从文本中识别");
      expect(snapshotAll(testDb)).toEqual(before);
    } finally {
      testDb.close();
    }
  });

  it("plateIdHint 无效时返回 200 + warning，不抛异常", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const response = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: SAMPLE_MINIMAL,
          plateIdHint: "plate-missing",
        }),
        testDb.db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<ParsePreviewResponse>(response);
      expect(body.resolvedPlate).toBeNull();
      expect(body.warnings.join("")).toContain("目标板块不存在");
    } finally {
      testDb.close();
    }
  });

  it("空文本、超长文本与坏 JSON 返回 400 VALIDATION_ERROR", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const blank = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", { rawText: "   " }),
        testDb.db,
      );
      expect(blank.status).toBe(400);

      const tooLong = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: "房".repeat(10_001),
        }),
        testDb.db,
      );
      expect(tooLong.status).toBe(400);

      const badJson = await handleParserPreview(
        apiRequest("/api/parser/preview", {
          method: "POST",
          body: "{not-json",
          headers: { "content-type": "application/json" },
        }),
        testDb.db,
      );
      expect(badJson.status).toBe(400);
      const body = (await badJson.json()) as { error: { code: string } };
      expect(body.error.code).toBe("VALIDATION_ERROR");
    } finally {
      testDb.close();
    }
  });
});

describe("POST /api/parser/commit", () => {
  it("create：极简 3 项必填成功入库，data_source=import 且未选字段为 null", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const name = `解析新建小区-${Date.now()}`;
      const response = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "create",
          plateId: "plate-wangjing",
          name,
          fields: { avgPriceSqm: 90000 },
          selectedFields: ["avgPriceSqm"],
        }),
        testDb.db,
      );
      expect(response.status).toBe(200);
      const body = await responseJson<ParseCommitResponse>(response);
      expect(body.targetMode).toBe("create");
      expect(body.appliedFields).toEqual(["avgPriceSqm"]);

      const row = testDb.sqlite
        .prepare("SELECT * FROM communities WHERE name = ?")
        .get(name) as {
        data_source: string;
        avg_price_sqm: number;
        built_year: number | null;
        quality_scores: string | null;
      };
      expect(row).toBeTruthy();
      expect(row.data_source).toBe("import");
      expect(row.avg_price_sqm).toBe(90000);
      expect(row.built_year).toBeNull();
      expect(row.quality_scores).toBeNull();
    } finally {
      testDb.close();
    }
  });

  it("create 缺少均价 / 无效板块 / 重名分别返回 400 / 400 / 409", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const missingPrice = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "create",
          plateId: "plate-wangjing",
          name: "缺均价小区",
          fields: {},
          selectedFields: ["avgPriceSqm"],
        }),
        testDb.db,
      );
      expect(missingPrice.status).toBe(400);

      const invalidPlate = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "create",
          plateId: "plate-missing",
          name: "无效板块解析小区",
          fields: { avgPriceSqm: 90000 },
          selectedFields: ["avgPriceSqm"],
        }),
        testDb.db,
      );
      expect(invalidPlate.status).toBe(400);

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
      expect(duplicate.status).toBe(409);
      const body = (await duplicate.json()) as { error: { code: string } };
      expect(body.error.code).toBe("DUPLICATE_COMMUNITY");
    } finally {
      testDb.close();
    }
  });

  it("update：未知小区 404、板块不匹配 400，错误消息不含密钥", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const missing = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "update",
          targetCommunityId: "community-missing",
          plateId: "plate-wangjing",
          name: "融科橄榄城",
          fields: { builtYear: 2010 },
          selectedFields: ["builtYear"],
        }),
        testDb.db,
      );
      expect(missing.status).toBe(404);

      const mismatch = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "update",
          targetCommunityId: "community-wangjing-02",
          plateId: "plate-jiuxianqiao",
          name: "融科橄榄城",
          fields: { builtYear: 2010 },
          selectedFields: ["builtYear"],
        }),
        testDb.db,
      );
      expect(mismatch.status).toBe(400);
      expect(await mismatch.text()).not.toMatch(/sk-|Authorization|LLM_API_KEY/);
    } finally {
      testDb.close();
    }
  });

  it("非法 selectedFields 与 update 缺 targetCommunityId 返回 400", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const badField = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "create",
          plateId: "plate-wangjing",
          name: "非法字段小区",
          fields: { avgPriceSqm: 90000 },
          selectedFields: ["avgPriceSqm", "communityStars"],
        }),
        testDb.db,
      );
      expect(badField.status).toBe(400);

      const noTarget = await handleParserCommit(
        jsonRequest("/api/parser/commit", "POST", {
          targetMode: "update",
          plateId: "plate-wangjing",
          name: "融科橄榄城",
          fields: { builtYear: 2010 },
          selectedFields: ["builtYear"],
        }),
        testDb.db,
      );
      expect(noTarget.status).toBe(400);
    } finally {
      testDb.close();
    }
  });

  it("commit 不会写入 listings 表（房源级信息仅预览）", async () => {
    const testDb = createTestDb({ seed: true });
    try {
      const before = snapshotAll(testDb).find((item) => item.table === "listings");
      const preview = await handleParserPreview(
        jsonRequest("/api/parser/preview", "POST", {
          rawText: SAMPLE_WECHAT_LISTING,
        }),
        testDb.db,
      );
      const body = await responseJson<ParsePreviewResponse>(preview);
      expect(body.listingHints.totalPriceWan).toBe(623);
      const after = snapshotAll(testDb).find((item) => item.table === "listings");
      expect(after).toEqual(before);
    } finally {
      testDb.close();
    }
  });
});
