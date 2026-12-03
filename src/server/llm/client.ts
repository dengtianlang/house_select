import {
  MINOR_PITFALL_TAGS,
  SCHOOL_RISK_TAGS,
  VETO_TAGS,
} from "../../lib/scoring/constants";
import {
  canonicalizePitfallTags,
  canonicalizeSchoolRiskTags,
} from "../../lib/parser/tags";
import type { ParsedCommunityFields } from "../../lib/parser/types";
import { readLlmConfig } from "./config";
import { llmExtractionSchema, toParsedFields } from "./schema";

const TIMEOUT_MS = 30_000;

const PITFALL_VOCAB = [...VETO_TAGS, ...MINOR_PITFALL_TAGS].join("、");
const SCHOOL_RISK_VOCAB = Object.values(SCHOOL_RISK_TAGS).join("、");

const SYSTEM_PROMPT = `你是北京二手房信息结构化抽取器。仅输出一个 JSON 对象，不要 Markdown 代码围栏、不要解释。
只抽取文本中明确出现的客观信息，未出现字段直接省略，禁止输出 null 或编造数值。
禁止输出任何主观星级字段（如 communityStars、comboRating）。
pitfallTags 只能从以下规范词表选择：${PITFALL_VOCAB}
schoolCard.riskTags 只能从以下规范词表选择：${SCHOOL_RISK_VOCAB}
buildingType 只能是 板楼、塔楼、板塔结合 之一。
propertyType 使用 商品房、公房、央产房、回迁房、经济适用房、两限房 等规范简称。
字段类型要求：
- avgPriceSqm: 整数（单位元/㎡，如 98000）
- builtYear: 4位整数年份（如 2010）
- qualityScores.plotRatio: 纯小数或整数（如 2.3）
- qualityScores.parkingRatio: 纯数字车位配比，如 1:1.1 写为 1.1
- qualityScores.propertyFee: 纯数字元/㎡/月，如 3.5元/平/月 写为 3.5
- nearestMetro: {"stationName":"望京站","distanceMeters":550,"lines":1}（lines 为线路条数整数，不要写线路名数组）
完整参考结构：name, plateNameHint, avgPriceSqm, builtYear, buildingType, propertyType, qualityScores{plotRatio,parkingRatio,propertyFee,heatingType}, schoolCard{zoneName,riskTags,schoolsSummary,policyNotes}, pitfallTags, nearestMetro{stationName,distanceMeters,lines}。`;

/** 内部降级信号：只携带中文原因与 HTTP 状态，不含 Key、请求头或上游响应正文。 */
export class LlmDegradeError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.name = "LlmDegradeError";
    this.reason = reason;
  }
}

function stripMarkdownFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^([\s\S]*?)```(?:json|JSON)?\s*\n?([\s\S]*?)\n?```/.exec(trimmed);
  if (fenced !== null && fenced[2]?.trim()) {
    return fenced[2].trim();
  }
  return trimmed;
}

function statusReason(status: number): string {
  if (status === 401 || status === 403) {
    return `大模型接口鉴权失败（HTTP ${status}）`;
  }
  if (status === 429) {
    return `大模型接口限流（HTTP 429）`;
  }
  if (status >= 500) {
    return `大模型接口暂不可用（HTTP ${status}）`;
  }
  return `大模型接口返回异常状态（HTTP ${status}）`;
}

function isTimeout(error: unknown): boolean {
  const candidate = error as { name?: string; message?: string };
  return /TimeoutError|AbortError|aborted|timeout/i.test(
    `${candidate?.name ?? ""} ${candidate?.message ?? ""}`,
  );
}

function normalizeVocabFields(parsed: ParsedCommunityFields): ParsedCommunityFields {
  const result: ParsedCommunityFields = { ...parsed };

  if (result.buildingType !== undefined) {
    if (result.buildingType.includes("板塔")) result.buildingType = "板塔结合";
    else if (result.buildingType.includes("板")) result.buildingType = "板楼";
    else if (result.buildingType.includes("塔")) result.buildingType = "塔楼";
  }

  if (result.propertyType !== undefined) {
    if (/公房|房改房/.test(result.propertyType)) result.propertyType = "公房";
    else if (/经适|经济适用/.test(result.propertyType)) {
      result.propertyType = "经济适用房";
    }
  }

  if (result.pitfallTags !== undefined) {
    const tags = canonicalizePitfallTags(result.pitfallTags);
    if (tags.length > 0) result.pitfallTags = tags;
    else delete result.pitfallTags;
  }

  if (result.schoolCard?.riskTags !== undefined) {
    const tags = canonicalizeSchoolRiskTags(result.schoolCard.riskTags);
    if (tags.length > 0) {
      result.schoolCard = { ...result.schoolCard, riskTags: tags };
    } else {
      const { riskTags: _riskTags, ...rest } = result.schoolCard;
      result.schoolCard =
        Object.keys(rest).length > 0 ? rest : undefined;
    }
  }

  return result;
}

/**
 * 可选 OpenAI 兼容 LLM 提取：带超时控制与严格 Zod 校验；任何异常均抛出可读 `LlmDegradeError`，
 * 由预览服务捕获并平滑降级为离线正则结果。
 */
export async function extractWithLlm(rawText: string): Promise<ParsedCommunityFields> {
  const config = readLlmConfig();
  if (!config.configured || config.baseUrl === null || config.apiKey === null) {
    throw new LlmDegradeError("未配置 LLM_BASE_URL 或 LLM_API_KEY");
  }

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        max_tokens: 2048,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: rawText },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (isTimeout(error)) {
      throw new LlmDegradeError("大模型请求超时，已降级为本地正则解析");
    }
    throw new LlmDegradeError("大模型网络请求失败，已降级为本地正则解析");
  }

  if (!response.ok) {
    throw new LlmDegradeError(statusReason(response.status));
  }

  let content: unknown;
  try {
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    content = payload.choices?.[0]?.message?.content;
  } catch {
    throw new LlmDegradeError("大模型响应不是合法 JSON，已降级为本地正则解析");
  }

  if (typeof content !== "string" || content.trim().length === 0) {
    throw new LlmDegradeError("大模型响应缺少结构化内容，已降级为本地正则解析");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripMarkdownFence(content));
  } catch {
    throw new LlmDegradeError("大模型返回内容不是合法 JSON，已降级为本地正则解析");
  }

  const validated = llmExtractionSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new LlmDegradeError("大模型返回结构校验失败，已降级为本地正则解析");
  }

  return normalizeVocabFields(toParsedFields(validated.data));
}
