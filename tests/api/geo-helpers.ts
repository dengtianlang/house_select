/**
 * 003 地理补全 API 测试共享工具（不含 describe/it）。
 */

import { createAmapClient, type AmapClient } from "@/server/amap/client";
import {
  createFakeAmapClient,
  createFakeAmapTransport,
  createNoWaitRateLimiter,
  defaultAmapHandlers,
} from "../fixtures/amap";

const AMAP_ENV_KEY = "AMAP_WEB_SERVICE_KEY";

/**
 * 记录当前 `AMAP_WEB_SERVICE_KEY` 并在返回函数中恢复。
 * 未设置时恢复为“删除”，避免测试把假 Key 泄漏给后续用例。
 */
export function saveAmapEnv(): () => void {
  const original = process.env[AMAP_ENV_KEY];

  return () => {
    if (original === undefined) {
      delete process.env[AMAP_ENV_KEY];
    } else {
      process.env[AMAP_ENV_KEY] = original;
    }
  };
}

/**
 * 构造无 Key 的高德客户端：调用时必然抛错，但由于 `hasKey === false`，
 * 服务层不会发起任何请求，`calls` 应始终为空。
 */
export function createNoKeyAmapClient(): {
  client: AmapClient;
  calls: string[];
} {
  const { transport, calls } = createFakeAmapTransport(defaultAmapHandlers());
  const client = createAmapClient({
    key: null,
    transport,
    rateLimiter: createNoWaitRateLimiter(),
  });

  return { client, calls };
}

export interface DeferredAmapClient {
  client: AmapClient;
  /** 放行首个挂起请求；之后所有请求直接委托给假客户端。 */
  release: () => void;
  /** 首个请求真正到达客户端时结算，证明运行锁已被持有。 */
  started: Promise<void>;
  calls: string[];
}

/**
 * 构造“首个请求可挂起”的假客户端，用于验证并发运行锁：
 * 在 `release()` 前，首个高德调用一直等待；期间可安全触发第二个请求。
 */
export function createDeferredAmapClient(): DeferredAmapClient {
  const { client: inner, calls } = createFakeAmapClient();

  let releaseResolve!: () => void;
  const released = new Promise<void>((resolve) => {
    releaseResolve = resolve;
  });

  let startedResolve!: () => void;
  const started = new Promise<void>((resolve) => {
    startedResolve = resolve;
  });
  let firstRequest = true;

  const gate = async <T>(run: () => Promise<T>): Promise<T> => {
    if (firstRequest) {
      firstRequest = false;
      startedResolve();
    }
    await released;
    return run();
  };

  const client: AmapClient = {
    hasKey: inner.hasKey,
    transitRoute: (from, to, options) =>
      gate(() => inner.transitRoute(from, to, options)),
    drivingRoute: (from, to) => gate(() => inner.drivingRoute(from, to)),
    walkingRoute: (from, to) => gate(() => inner.walkingRoute(from, to)),
    placeAround: (center, params) =>
      gate(() => inner.placeAround(center, params)),
    placeText: (keywords, options) =>
      gate(() => inner.placeText(keywords, options)),
  };

  return {
    client,
    release: () => releaseResolve(),
    started,
    calls,
  };
}
