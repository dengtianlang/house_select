import { createAmapClient, type AmapClient, type AmapTransport } from "@/server/amap/client";
import { RateLimiter } from "@/server/amap/rate-limiter";

/** 明确假值，绝不使用真实 Key。 */
export const FAKE_AMAP_KEY = "fake-test-key";

/** 稳定基准时间，避免测试依赖真实时钟。 */
export const FAKE_BASE_TIME = { date: "20261201", time: "0830" };

/** 高德 v3 成功响应外壳。 */
export function amapOk(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  return { status: "1", info: "OK", infocode: "10000", ...payload };
}

/** 高德 v3 失败响应。 */
export function amapFail(
  infocode: string,
  info: string,
): Record<string, unknown> {
  return { status: "0", info, infocode };
}

/** 公交综合路径响应体（仅 body，需用 amapOk 包壳）。 */
export function transitPayload(
  durationSeconds: number,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    route: {
      origin: "116.472,39.998",
      destination: "116.403,39.915",
      transits: [{ duration: String(durationSeconds) }],
    },
    ...extra,
  };
}

/** 驾车路径响应体（仅 body，需用 amapOk 包壳）。 */
export function drivingPayload(durationSeconds: number): Record<string, unknown> {
  return {
    route: {
      paths: [
        {
          duration: String(durationSeconds),
          distance: "12000",
          steps: [],
        },
      ],
    },
  };
}

/** 步行路径响应体（仅 body，需用 amapOk 包壳）。 */
export function walkingPayload(params: {
  durationSeconds: number;
  steps?: Array<{ distance: number }>;
}): Record<string, unknown> {
  const steps = params.steps ?? [{ distance: 800 }];
  const distance = steps.reduce((sum, step) => sum + step.distance, 0);

  return {
    route: {
      paths: [
        {
          duration: String(params.durationSeconds),
          distance: String(distance),
          steps: steps.map((step) => ({ distance: String(step.distance) })),
        },
      ],
    },
  };
}

/** 周边检索 POI 原始字段。 */
export interface FakePoi {
  name: string;
  typecode?: string;
  location: string;
  distance: number;
  address?: string;
  buslines?: unknown[];
}

function toRawPoi(poi: FakePoi): Record<string, unknown> {
  const raw: Record<string, unknown> = {
    name: poi.name,
    location: poi.location,
    distance: String(poi.distance),
  };

  if (poi.typecode !== undefined) raw.typecode = poi.typecode;
  if (poi.address !== undefined) raw.address = poi.address;
  if (poi.buslines !== undefined) raw.buslines = poi.buslines;

  return raw;
}

/** 周边检索响应体（仅 body，需用 amapOk 包壳）。 */
export function placeAroundPayload(
  count: number,
  pois: FakePoi[],
): Record<string, unknown> {
  return { count: String(count), pois: pois.map(toRawPoi) };
}

/** 文本检索响应体（仅 body，需用 amapOk 包壳）。 */
export function placeTextPayload(
  pois: Array<{ name: string; location: string; address?: string }>,
): Record<string, unknown> {
  return {
    count: String(pois.length),
    pois: pois.map((poi) => {
      const raw: Record<string, unknown> = {
        name: poi.name,
        location: poi.location,
      };
      if (poi.address !== undefined) raw.address = poi.address;
      return raw;
    }),
  };
}

export const SAMPLE_TRANSIT_SECONDS = 3620; // → 61 分钟
export const SAMPLE_DRIVING_SECONDS = 1850; // → 31 分钟
export const SAMPLE_WALKING_SECONDS = 600; // → 10 分钟

/**
 * 按 URL path 关键字分发的假 transport，记录所有请求 URL。
 * 未匹配的 path 返回 amapFail("10000","USER_REQUEST_FAIL")。
 * 不产生任何网络请求，也不读取环境变量。
 */
export function createFakeAmapTransport(
  handlers: Record<string, (url: string) => Record<string, unknown>>,
): {
  transport: AmapTransport;
  calls: string[];
} {
  const calls: string[] = [];

  const transport: AmapTransport = async (url) => {
    calls.push(url);

    const matchedPath = Object.keys(handlers).find((path) =>
      url.includes(path),
    );
    const handler = matchedPath === undefined ? undefined : handlers[matchedPath];
    const payload =
      handler === undefined
        ? amapFail("10000", "USER_REQUEST_FAIL")
        : handler(url);

    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(payload),
    };
  };

  return { transport, calls };
}

function searchKeyword(url: string): string {
  try {
    return new URL(url).searchParams.get("keywords") ?? "";
  } catch {
    return "";
  }
}

/** 覆盖通勤 / 地铁 / 三类 POI / 文本检索的默认成功响应。 */
export function defaultAmapHandlers(): Record<
  string,
  (url: string) => Record<string, unknown>
> {
  return {
    "/v3/direction/transit/integrated": () =>
      amapOk(transitPayload(SAMPLE_TRANSIT_SECONDS)),
    "/v3/direction/driving": () =>
      amapOk(drivingPayload(SAMPLE_DRIVING_SECONDS)),
    "/v3/direction/walking": () =>
      amapOk(
        walkingPayload({
          durationSeconds: SAMPLE_WALKING_SECONDS,
          steps: [{ distance: 600 }],
        }),
      ),
    "/v3/place/around": (url) => {
      const keyword = searchKeyword(url);
      if (keyword.includes("地铁")) {
        return amapOk(
          placeAroundPayload(1, [
            {
              name: "望京站",
              typecode: "150500",
              location: "116.472,39.996",
              distance: 520,
              buslines: [{}, {}],
            },
          ]),
        );
      }
      if (keyword.includes("医院")) {
        return amapOk(placeAroundPayload(2, []));
      }
      if (keyword.includes("公园")) {
        return amapOk(placeAroundPayload(3, []));
      }
      return amapOk(placeAroundPayload(6, []));
    },
    "/v3/place/text": () =>
      amapOk(
        placeTextPayload([
          {
            name: "望京 SOHO",
            address: "朝阳区望京街10号",
            location: "116.481,39.996",
          },
          {
            name: "国贸三期",
            address: "朝阳区建国门外大街1号",
            location: "116.461,39.908",
          },
        ]),
      ),
  };
}

/** 测试用零等待限流器（不真实 sleep）。 */
export function createNoWaitRateLimiter(): RateLimiter {
  return new RateLimiter({ minIntervalMs: 0 });
}

/**
 * 构造带假 Key 的 Mock 高德客户端；calls 记录全部出站 URL，便于断言零外呼。
 * 未匹配 path 时返回失败响应，绝不产生真实网络请求。
 */
export function createFakeAmapClient(options?: {
  handlers?: Record<string, (url: string) => Record<string, unknown>>;
}): { client: AmapClient; calls: string[] } {
  const { transport, calls } = createFakeAmapTransport(
    options?.handlers ?? defaultAmapHandlers(),
  );
  const client = createAmapClient({
    key: FAKE_AMAP_KEY,
    transport,
    rateLimiter: createNoWaitRateLimiter(),
  });
  return { client, calls };
}
