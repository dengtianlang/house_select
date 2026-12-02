import type { LngLat } from "../../lib/geo/contracts";
import {
  AMAP_WEB_SERVICE_BASE,
  getAmapWebServiceKey,
  redactAmapUrl,
} from "./config";
import { AmapError, createAmapResponseError } from "./errors";
import { amapRateLimiter } from "./rate-limiter";

export type AmapTransport = (
  url: string,
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export interface AmapClientOptions {
  /** 默认 getAmapWebServiceKey()。 */
  key?: string | null;
  /** 默认内置 fetch + 8s AbortSignal.timeout。 */
  transport?: AmapTransport;
  /** 默认 amapRateLimiter。 */
  rateLimiter?: { schedule<T>(task: () => Promise<T>): Promise<T> };
  /** 默认 8000。 */
  timeoutMs?: number;
}

export interface AmapClient {
  readonly hasKey: boolean;
  transitRoute(
    from: LngLat,
    to: LngLat,
    options?: { date?: string; time?: string },
  ): Promise<unknown>;
  drivingRoute(from: LngLat, to: LngLat): Promise<unknown>;
  walkingRoute(from: LngLat, to: LngLat): Promise<unknown>;
  placeAround(
    center: LngLat,
    params: { keywords: string; radius: number; types?: string },
  ): Promise<unknown>;
  placeText(
    keywords: string,
    options?: { city?: string; limit?: number },
  ): Promise<unknown>;
}

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_CITY = "北京";

type QueryValue = string | number | boolean;

function formatLngLat(point: LngLat): string {
  return `${point.lng},${point.lat}`;
}

function buildUrl(
  path: string,
  params: Record<string, QueryValue | undefined>,
): string {
  const query = Object.entries(params)
    .filter(
      (entry): entry is [string, QueryValue] => entry[1] !== undefined,
    )
    .map(
      ([name, value]) =>
        `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`,
    )
    .join("&");

  return `${AMAP_WEB_SERVICE_BASE}${path}?${query}`;
}

function isTimeoutError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("name" in error)) {
    return false;
  }

  const name = (error as { name?: unknown }).name;
  return name === "TimeoutError" || name === "AbortError";
}

function normalizeKey(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function createAmapClient(options?: AmapClientOptions): AmapClient {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutLabel = `${timeoutMs / 1000}s`;
  const key = normalizeKey(
    options?.key === undefined ? getAmapWebServiceKey() : options.key,
  );
  const rateLimiter = options?.rateLimiter ?? amapRateLimiter;
  const transport: AmapTransport =
    options?.transport ??
    ((url) => fetch(url, { signal: AbortSignal.timeout(timeoutMs) }));

  function requireKey(): string {
    if (key === null) {
      throw new AmapError("未配置 AMAP_WEB_SERVICE_KEY", { kind: "item" });
    }
    return key;
  }

  async function execute(url: string): Promise<unknown> {
    return rateLimiter.schedule(async () => {
      let response: Awaited<ReturnType<AmapTransport>>;

      try {
        response = await transport(url);
      } catch (error) {
        if (error instanceof AmapError) throw error;
        if (isTimeoutError(error)) {
          throw new AmapError(`高德请求超时（${timeoutLabel}）`, {
            kind: "item",
          });
        }
        throw new AmapError(`高德请求失败（${redactAmapUrl(url)}）`, {
          kind: "item",
        });
      }

      if (!response.ok) {
        throw new AmapError(
          `高德请求失败：HTTP ${response.status}（${redactAmapUrl(url)}）`,
          { kind: "item" },
        );
      }

      let text: string;
      try {
        text = await response.text();
      } catch (error) {
        if (error instanceof AmapError) throw error;
        if (isTimeoutError(error)) {
          throw new AmapError(`高德请求超时（${timeoutLabel}）`, {
            kind: "item",
          });
        }
        throw new AmapError(`高德响应读取失败（${redactAmapUrl(url)}）`, {
          kind: "item",
        });
      }

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new AmapError("高德响应 JSON 解析失败", { kind: "item" });
      }

      if (typeof payload !== "object" || payload === null) {
        throw new AmapError("高德响应格式无效", { kind: "item" });
      }

      const record = payload as {
        status?: unknown;
        info?: unknown;
        infocode?: unknown;
      };

      if (record.status !== "1") {
        throw createAmapResponseError({
          status: typeof record.status === "string" ? record.status : undefined,
          info: typeof record.info === "string" ? record.info : undefined,
          infocode:
            typeof record.infocode === "string" ? record.infocode : undefined,
        });
      }

      return payload;
    });
  }

  return {
    hasKey: key !== null,

    async transitRoute(from, to, transitOptions) {
      const serviceKey = requireKey();
      const params: Record<string, QueryValue | undefined> = {
        key: serviceKey,
        origin: formatLngLat(from),
        destination: formatLngLat(to),
        city: DEFAULT_CITY,
        cityd: DEFAULT_CITY,
        strategy: 0,
        nightflag: 0,
      };

      if (transitOptions?.date) params.date = transitOptions.date;
      if (transitOptions?.time) params.time = transitOptions.time;

      return execute(
        buildUrl("/v3/direction/transit/integrated", params),
      );
    },

    async drivingRoute(from, to) {
      const serviceKey = requireKey();
      return execute(
        buildUrl("/v3/direction/driving", {
          key: serviceKey,
          origin: formatLngLat(from),
          destination: formatLngLat(to),
        }),
      );
    },

    async walkingRoute(from, to) {
      const serviceKey = requireKey();
      return execute(
        buildUrl("/v3/direction/walking", {
          key: serviceKey,
          origin: formatLngLat(from),
          destination: formatLngLat(to),
        }),
      );
    },

    async placeAround(center, params) {
      const serviceKey = requireKey();
      const query: Record<string, QueryValue | undefined> = {
        key: serviceKey,
        location: formatLngLat(center),
        keywords: params.keywords,
        radius: params.radius,
        offset: 25,
        page: 1,
      };

      if (params.types) query.types = params.types;

      return execute(buildUrl("/v3/place/around", query));
    },

    async placeText(keywords, placeOptions) {
      const serviceKey = requireKey();
      const query: Record<string, QueryValue | undefined> = {
        key: serviceKey,
        keywords,
        city: placeOptions?.city ?? DEFAULT_CITY,
        citylimit: true,
        offset: placeOptions?.limit ?? 5,
        page: 1,
      };

      return execute(buildUrl("/v3/place/text", query));
    },
  };
}

let defaultClient: AmapClient | null = null;

/** 模块级单例（惰性创建）。 */
export function getDefaultAmapClient(): AmapClient {
  if (defaultClient === null) {
    defaultClient = createAmapClient();
  }

  return defaultClient;
}
