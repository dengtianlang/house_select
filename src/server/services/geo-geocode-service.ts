/**
 * 地理编码服务：关键词 → 北京范围内候选地址。
 *
 * 无 Key 时直接降级为本地商圈快选，不发起任何网络请求；
 * 上游异常一律转为 fallback 结果，绝不向上抛出。
 */

import type { GeocodeResponse } from "../../lib/geo/contracts";
import { geocodeQuerySchema } from "../../lib/validation/geo-enrichment";
import { getDefaultAmapClient, type AmapClient } from "../amap/client";
import { AmapError } from "../amap/errors";
import { normalizeGeocodeResults } from "../amap/normalizers";
import { parseInput } from "../parse";

/** 未配置 Key 时的降级提示。 */
const NO_KEY_WARNING = "未配置高德 Web 服务 Key，已保留商圈快选";
/** 在线模式无候选时的提示。 */
const EMPTY_RESULTS_WARNING = "未找到北京范围内的候选地址，可手动填写";
/** 非高德错误导致的降级提示。 */
const GENERIC_FAILURE_WARNING = "地理编码暂不可用，请手动填写地址";

/**
 * 按关键词进行北京范围地址地理编码。
 *
 * 输入先经 `geocodeQuerySchema` 校验（非法输入抛出 VALIDATION_ERROR）；
 * 未配置 Key 时返回 fallback 且不发请求；在线调用失败时降级返回，
 * 高德错误提示采用 `地理编码暂不可用：${message}`（消息本身已脱敏）。
 */
export async function geocodeAddress(
  query: string,
  options?: { client?: AmapClient; hasKey?: boolean },
): Promise<GeocodeResponse> {
  const parsed = parseInput(geocodeQuerySchema, { q: query });
  const client = options?.client ?? getDefaultAmapClient();
  const keyAvailable = options?.hasKey ?? client.hasKey;

  if (!keyAvailable) {
    return {
      mode: "fallback",
      results: [],
      warning: NO_KEY_WARNING,
    };
  }

  try {
    const raw = await client.placeText(parsed.q, { city: "北京", limit: 5 });
    const results = normalizeGeocodeResults(raw, 5);

    return {
      mode: "amap",
      results,
      warning: results.length === 0 ? EMPTY_RESULTS_WARNING : null,
    };
  } catch (error) {
    if (error instanceof AmapError) {
      return {
        mode: "fallback",
        results: [],
        warning: `地理编码暂不可用：${error.message}`,
      };
    }

    return {
      mode: "fallback",
      results: [],
      warning: GENERIC_FAILURE_WARNING,
    };
  }
}
