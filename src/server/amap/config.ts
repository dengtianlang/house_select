/** 服务端高德 Web 服务 Key；空白/未配置 → null。每次调用时读取 process.env，便于测试注入。 */
export function getAmapWebServiceKey(): string | null {
  const raw = process.env.AMAP_WEB_SERVICE_KEY;
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function hasAmapWebServiceKey(): boolean {
  return getAmapWebServiceKey() !== null;
}

/** "amap" | "fallback" */
export function getAmapMode(): "amap" | "fallback" {
  return hasAmapWebServiceKey() ? "amap" : "fallback";
}

export const AMAP_WEB_SERVICE_BASE = "https://restapi.amap.com";

/** 把 URL 中的 key=... 参数替换为 key=***（用于错误/日志）。 */
export function redactAmapUrl(url: string): string {
  return url.replace(/([?&]key=)([^&#]*)/gi, "$1***");
}
