import type { ParserStatusResponse } from "../../lib/parser/types";

/**
 * 004 LLM 白名单边界：本目录是唯一允许读取 `LLM_*` 与发起外网 `fetch` 的服务端目录。
 * 严禁在日志或响应中暴露 API Key。
 */

export const DEFAULT_LLM_MODEL = "deepseek-chat";

export interface LlmConfig {
  configured: boolean;
  baseUrl: string | null;
  apiKey: string | null;
  model: string | null;
  baseUrlHost: string | null;
}

function normalizeBaseUrl(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed.replace(/\/+$/, "");
}

function hostOf(baseUrl: string): string | null {
  try {
    return new URL(baseUrl).host;
  } catch {
    return null;
  }
}

export function readLlmConfig(): LlmConfig {
  const baseUrl = normalizeBaseUrl(process.env.LLM_BASE_URL);
  const apiKey = process.env.LLM_API_KEY?.trim() || null;
  const model = process.env.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL;
  const baseUrlHost = baseUrl === null ? null : hostOf(baseUrl);
  const configured = baseUrl !== null && apiKey !== null && baseUrlHost !== null;

  return {
    configured,
    baseUrl,
    apiKey,
    model: configured ? model : null,
    baseUrlHost,
  };
}

/** 对外状态：只暴露是否可用、模型名与 host，绝不返回 API Key。 */
export function getParserStatusResponse(): ParserStatusResponse {
  const config = readLlmConfig();
  return {
    llmConfigured: config.configured,
    defaultMode: "regex",
    model: config.model,
    baseUrlHost: config.configured ? config.baseUrlHost : null,
  };
}
