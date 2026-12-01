"use client";

export type AmapNamespace = any;

declare global {
  interface Window {
    AMap?: AmapNamespace;
    _AMapSecurityConfig?: { securityJsCode?: string };
  }
}

let loaderPromise: Promise<AmapNamespace> | null = null;

export function loadAmap(
  key: string,
  securityCode: string,
  timeoutMs = 8000,
): Promise<AmapNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("AMap loader is browser-only"));
  }
  if (window.AMap) {
    return Promise.resolve(window.AMap);
  }
  if (loaderPromise) {
    return loaderPromise;
  }

  window._AMapSecurityConfig = { securityJsCode: securityCode };

  loaderPromise = new Promise<AmapNamespace>((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
    script.dataset.houseAmap = "true";

    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      loaderPromise = null;
      reject(error);
    };
    const succeed = () => {
      if (settled) return;
      if (!window.AMap) {
        fail(new Error("AMap script loaded but namespace is missing"));
        return;
      }
      settled = true;
      cleanup();
      resolve(window.AMap);
    };

    const timer = window.setTimeout(
      () => fail(new Error("AMap script load timed out")),
      timeoutMs,
    );
    script.onload = succeed;
    script.onerror = () => fail(new Error("AMap script load failed"));
    document.head.appendChild(script);
  });

  return loaderPromise;
}
