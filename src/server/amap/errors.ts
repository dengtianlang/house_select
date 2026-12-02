/**
 * 高德 Web 服务错误分类。
 *
 * 全局错误（配额耗尽、Key 无效、服务不可用等）意味着整批外网调用都应中止；
 * 单项错误仅影响当前目标，可继续处理其余目标。本模块不读取环境变量，也不拼装任何 URL。
 */

/** 高德错误影响范围：整批（global）或单个请求（item）。 */
export type AmapErrorKind = "global" | "item";

/** 高德服务错误；消息仅包含 info/infocode，绝不包含 Key 或请求 URL。 */
export class AmapError extends Error {
  /** 错误影响范围，默认按单项错误处理。 */
  readonly kind: AmapErrorKind;
  /** 高德返回的 infocode（可脱敏记录）。 */
  readonly infoCode?: string;

  constructor(
    message: string,
    options?: { kind?: AmapErrorKind; infoCode?: string; cause?: unknown },
  ) {
    super(
      message,
      options?.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = "AmapError";
    this.kind = options?.kind ?? "item";
    this.infoCode = options?.infoCode;
  }
}

/**
 * 需要中止整批调用的高德 infocode：
 * 10001 INVALID_USER_KEY、10003 DAILY_QUERY_OVER_LIMIT、
 * 10004 CUQPS_HAS_EXCEEDED_THE_LIMIT、10009 SERVICE_NOT_AVAILABLE、
 * 10044 USERKEY_PLAT_NOMATCH。
 */
export const GLOBAL_AMAP_INFOCODES: readonly string[] = [
  "10001",
  "10003",
  "10004",
  "10009",
  "10044",
];

/** 与全局 infocode 等价的错误名称（大小写不敏感）。 */
export const GLOBAL_AMAP_INFO_NAMES: readonly string[] = [
  "DAILY_QUERY_OVER_LIMIT",
  "CUQPS_HAS_EXCEEDED_THE_LIMIT",
  "INVALID_USER_KEY",
  "USERKEY_PLAT_NOMATCH",
  "SERVICE_NOT_AVAILABLE",
];

/**
 * 根据高德 infocode（或错误名称）判断影响范围。
 *
 * 数字 infocode 命中全局列表，或非数字名称（大小写不敏感）命中全局名称时返回
 * "global"，其余（含缺失值）均返回 "item"。
 */
export function classifyAmapInfoCode(
  infocode: string | undefined,
): AmapErrorKind {
  if (typeof infocode !== "string") return "item";

  const normalized = infocode.trim();
  if (normalized === "") return "item";

  if (GLOBAL_AMAP_INFOCODES.includes(normalized)) return "global";

  const upperName = normalized.toUpperCase();
  if (GLOBAL_AMAP_INFO_NAMES.some((name) => name.toUpperCase() === upperName)) {
    return "global";
  }

  return "item";
}

/**
 * 由高德失败响应（status/info/infocode）构造脱敏的 AmapError。
 *
 * 消息形如 `高德服务错误: INVALID_USER_KEY (10001)`，只使用 info/infocode，
 * 不包含任何 Key 或请求 URL；错误范围由 infocode（缺失时回退 info）判定。
 */
export function createAmapResponseError(payload: {
  status?: string;
  info?: string;
  infocode?: string;
}): AmapError {
  const info = payload.info?.trim() ?? "";
  const infocode = payload.infocode?.trim() ?? "";

  const detail =
    info !== "" && infocode !== ""
      ? `${info} (${infocode})`
      : info !== ""
        ? info
        : infocode !== ""
          ? infocode
          : "未知错误";

  const kind = classifyAmapInfoCode(
    infocode !== "" ? infocode : info !== "" ? info : undefined,
  );

  return new AmapError(`高德服务错误: ${detail}`, {
    kind,
    infoCode: infocode !== "" ? infocode : undefined,
  });
}

/** 是否为需要中止整批调用的全局高德错误。 */
export function isGlobalAmapError(error: unknown): boolean {
  return error instanceof AmapError && error.kind === "global";
}
