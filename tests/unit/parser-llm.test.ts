import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseRegexText } from "@/lib/parser";
import { mergeRegexAndLlm } from "@/lib/parser/merge";
import {
  LlmDegradeError,
  extractWithLlm,
} from "@/server/llm/client";

const LLM_ENV_KEYS = ["LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL"] as const;
const SECRET = "sk-unit-test-secret-should-never-leak";
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = {};
  for (const key of LLM_ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  process.env.LLM_BASE_URL = "https://api.example.com/v1/";
  process.env.LLM_API_KEY = SECRET;
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of LLM_ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function chatResponse(content: string): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }] }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function mockFetchOk(content: string) {
  const spy = vi.fn(async () => chatResponse(content));
  vi.stubGlobal("fetch", spy);
  return spy;
}

async function expectDegrade(run: () => Promise<unknown>): Promise<LlmDegradeError> {
  try {
    await run();
    throw new Error("expected LlmDegradeError");
  } catch (error) {
    expect(error).toBeInstanceOf(LlmDegradeError);
    return error as LlmDegradeError;
  }
}

describe("US3 LLM 客户端：正常增强与严格降级", () => {
  it("合规 JSON 通过校验并映射规范字段；请求带超时与模型名", async () => {
    const spy = mockFetchOk(
      JSON.stringify({
        name: "融科橄榄城",
        avgPriceSqm: 96000,
        builtYear: 2008,
        buildingType: "板式住宅",
        qualityScores: { plotRatio: 2.4, communityStars: 5 },
        schoolCard: {
          zoneName: "望京片区",
          riskTags: ["稳健多校派位"],
          comboRating: 4,
        },
        pitfallTags: ["临高架", "不存在的标签"],
      }),
    );

    const parsed = await extractWithLlm("一些长文");
    expect(parsed.name).toBe("融科橄榄城");
    expect(parsed.avgPriceSqm).toBe(96000);
    expect(parsed.buildingType).toBe("板楼");
    expect(parsed.qualityScores?.plotRatio).toBe(2.4);
    expect(parsed.qualityScores ?? {}).not.toHaveProperty("communityStars");
    expect(parsed.schoolCard?.riskTags).toEqual(["稳健多校派位"]);
    expect(parsed.schoolCard ?? {}).not.toHaveProperty("comboRating");
    expect(parsed.pitfallTags).toEqual(["临高架"]);

    const [url, init] = spy.mock.calls[0]! as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.example.com/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toContain(SECRET);
    const body = JSON.parse(String(init.body)) as { model: string };
    expect(body.model).toBe("deepseek-chat");
  });

  it("Markdown 代码围栏可安全剥离后通过校验", async () => {
    const spy = mockFetchOk(
      "```json\n" + JSON.stringify({ name: "望京新城", avgPriceSqm: 70000 }) + "\n```",
    );
    const parsed = await extractWithLlm("长文");
    expect(parsed.name).toBe("望京新城");
    expect(parsed.avgPriceSqm).toBe(70000);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("未配置返回可读降级原因", async () => {
    delete process.env.LLM_API_KEY;
    const error = await expectDegrade(() => extractWithLlm("长文"));
    expect(error.reason).toContain("未配置");
  });

  it("超时 / 401 / 429 / 5xx 均抛出不含密钥的降级原因", async () => {
    const timeoutSpy = vi.fn(() =>
      Promise.reject(Object.assign(new Error("The operation timed out"), {
        name: "TimeoutError",
      })),
    );
    vi.stubGlobal("fetch", timeoutSpy);
    const timeout = await expectDegrade(() => extractWithLlm("长文"));
    expect(timeout.reason).toContain("超时");
    expect(timeout.message).not.toContain(SECRET);
    expect(timeout.message).not.toContain("Bearer");

    for (const status of [401, 429, 500]) {
      const spy = vi.fn(async () =>
        new Response("upstream-secret-body", { status }),
      );
      vi.stubGlobal("fetch", spy);
      const error = await expectDegrade(() => extractWithLlm("长文"));
      expect(error.reason).toContain(`HTTP ${status}`);
      expect(error.message).not.toContain(SECRET);
      expect(error.message).not.toContain("upstream-secret-body");
      expect(error.message).not.toContain("Bearer");
    }
  });

  it("非 JSON 内容 / 非 JSON 响应 / Schema 越界均降级", async () => {
    mockFetchOk("这不是 JSON");
    const badJson = await expectDegrade(() => extractWithLlm("长文"));
    expect(badJson.reason).toContain("合法 JSON");

    const badEnvelope = vi.fn(async () => new Response("not-json", { status: 200 }));
    vi.stubGlobal("fetch", badEnvelope);
    const badResponse = await expectDegrade(() => extractWithLlm("长文"));
    expect(badResponse.reason).toContain("响应");

    mockFetchOk(JSON.stringify({ avgPriceSqm: 0 }));
    const badSchema = await expectDegrade(() => extractWithLlm("长文"));
    expect(badSchema.reason).toContain("结构校验失败");

    mockFetchOk(JSON.stringify({ builtYear: 1800 }));
    const badYear = await expectDegrade(() => extractWithLlm("长文"));
    expect(badYear.reason).toContain("结构校验失败");
  });

  it("合并：确定性数值以 regex 为准，LLM 只补缺失文本字段，标签取规范并集", () => {
    const regex = parseRegexText("望京 8.5万/㎡ 临主干道");
    expect(regex.parsed.name).toBeUndefined();
    expect(regex.parsed.avgPriceSqm).toBe(85000);

    const merged = mergeRegexAndLlm(regex, {
      name: "融科橄榄城",
      avgPriceSqm: 70000,
      pitfallTags: ["临高架", "无电梯"],
      schoolCard: { riskTags: ["六年一学位已占用"], comboRating: 5 },
      qualityScores: { propertyFee: 3.2, communityStars: 5 },
    } as never);

    expect(merged.parsed.name).toBe("融科橄榄城");
    expect(merged.parsed.avgPriceSqm).toBe(85000);
    expect(merged.parsed.pitfallTags).toEqual([
      "无电梯",
      "临高架",
      "临主干道",
    ]);
    expect(merged.parsed.schoolCard?.riskTags).toEqual([
      "六年一学位已占用",
    ]);
    expect(merged.parsed.schoolCard ?? {}).not.toHaveProperty("comboRating");
    expect(merged.parsed.qualityScores ?? {}).not.toHaveProperty("communityStars");
    expect(merged.parsed.qualityScores?.propertyFee).toBe(3.2);
  });

  it("容错规范化：兼容真实模型输出的 null、车位比 1:1.1、带单位物业费与地铁线路数组", async () => {
    mockFetchOk(
      JSON.stringify({
        name: "望京融科橄榄城三期",
        plateNameHint: "望京",
        avgPriceSqm: 98000.4,
        builtYear: "2010年",
        buildingType: "纯板楼",
        propertyType: null,
        qualityScores: {
          plotRatio: "2.3",
          parkingRatio: "1:1.1",
          propertyFee: "3.5元/平/月",
          heatingType: "集中供暖",
          communityStars: 5,
        },
        schoolCard: {
          zoneName: "望京片区",
          riskTags: ["多校划片"],
          schoolsSummary: "对口望京实验学校",
          policyNotes: null,
          comboRating: 4,
        },
        pitfallTags: ["北侧略临主干道，有车流声"],
        nearestMetro: {
          stationName: "望京站",
          distanceMeters: "550米",
          lines: ["14号线", "15号线"],
        },
      }),
    );

    const parsed = await extractWithLlm("真实长文");
    expect(parsed.name).toBe("望京融科橄榄城三期");
    expect(parsed.avgPriceSqm).toBe(98000);
    expect(parsed.builtYear).toBe(2010);
    expect(parsed.buildingType).toBe("板楼");
    expect(parsed.propertyType).toBeUndefined();
    expect(parsed.qualityScores).toEqual({
      plotRatio: 2.3,
      parkingRatio: 1.1,
      propertyFee: 3.5,
      heatingType: "集中供暖",
    });
    expect(parsed.schoolCard).toEqual({
      zoneName: "望京片区",
      riskTags: ["稳健多校派位"],
      schoolsSummary: "对口望京实验学校",
    });
    expect(parsed.pitfallTags).toEqual(["临主干道"]);
    expect(parsed.nearestMetro).toEqual({
      stationName: "望京站",
      distanceMeters: 550,
      lines: 2,
    });
  });
});
