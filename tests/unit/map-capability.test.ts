import { describe, expect, it } from "vitest";
import {
  fallbackCapability,
  mapBadgeText,
  resolveMapCapability,
} from "@/client/map-capability";

describe("地图能力判定", () => {
  it("无 Key 直接降级", () => {
    expect(resolveMapCapability({ key: "", securityCode: "" })).toEqual({
      mode: "fallback",
      reason: "no-key",
    });
    expect(mapBadgeText(fallbackCapability("no-key"))).toContain("免 Key");
  });

  it("有 Key 但缺安全密钥时降级", () => {
    expect(
      resolveMapCapability({ key: "abc", securityCode: "  " }),
    ).toEqual({ mode: "fallback", reason: "missing-security" });
  });

  it("Key + 安全密钥或 _AMapService 代理配置完整时启用高德", () => {
    expect(
      resolveMapCapability({ key: "abc", securityCode: "xyz" }),
    ).toEqual({ mode: "amap", reason: "configured" });
    expect(
      resolveMapCapability({
        key: "abc",
        securityCode: "",
        serviceHost: "/_AMapService",
      }),
    ).toEqual({ mode: "amap", reason: "configured" });
    expect(mapBadgeText({ mode: "amap", reason: "configured" })).toBe(
      "高德增强视图",
    );
  });

  it("加载失败/超时降级文案", () => {
    expect(mapBadgeText(fallbackCapability("load-failed"))).toContain(
      "高德加载失败",
    );
    expect(mapBadgeText(fallbackCapability("timeout"))).toContain(
      "高德加载超时",
    );
  });
});
