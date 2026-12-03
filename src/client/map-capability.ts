import type { MapCapability, MapFallbackReason } from "./types";

export interface MapEnvironment {
  key?: string | null;
  securityCode?: string | null;
  serviceHost?: string | null;
}

export function resolveMapCapability({
  key,
  securityCode,
  serviceHost,
}: MapEnvironment): MapCapability {
  const normalizedKey = key?.trim() ?? "";
  const normalizedSecurityCode = securityCode?.trim() ?? "";
  const normalizedServiceHost = serviceHost?.trim() ?? "";

  if (!normalizedKey) {
    return { mode: "fallback", reason: "no-key" };
  }
  if (!normalizedSecurityCode && !normalizedServiceHost) {
    return { mode: "fallback", reason: "missing-security" };
  }
  return { mode: "amap", reason: "configured" };
}

export function fallbackCapability(
  reason: MapFallbackReason,
): MapCapability {
  return { mode: "fallback", reason };
}

export function readMapEnvironment(): MapEnvironment {
  return {
    key: process.env.NEXT_PUBLIC_AMAP_KEY,
    securityCode: process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE,
    serviceHost: process.env.NEXT_PUBLIC_AMAP_SERVICE_HOST,
  };
}

export function mapBadgeText(capability: MapCapability): string {
  if (capability.mode === "amap") return "高德增强视图";
  if (capability.reason === "missing-security") {
    return "免 Key 降级视图 · 安全密钥缺失";
  }
  if (capability.reason === "load-failed") {
    return "免 Key 降级视图 · 高德加载失败";
  }
  if (capability.reason === "timeout") {
    return "免 Key 降级视图 · 高德加载超时";
  }
  return "免 Key 降级视图 · GCJ-02 坐标画布";
}
