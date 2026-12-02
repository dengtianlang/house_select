import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiClientError } from "@/client/api";
import type { GeoStatusResponse } from "@/client/types";
import { useDataCenter } from "@/components/data/use-data-center";

function statusResponse(inProgress = false): GeoStatusResponse {
  return {
    mode: "fallback",
    hasWebServiceKey: false,
    workplaceHash: "hash-abcdef1234567890",
    counts: { total: 69, amap: 0, fallback: 69, manual: 0, missing: 0 },
    inProgress,
    lastFetchedAt: 1760000000000,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useDataCenter", () => {
  it("加载 status、轮询运行中状态并能刷新", async () => {
    const inProgress = statusResponse(true);
    const idle = statusResponse(false);
    const getStatus = vi
      .spyOn(api, "getGeoStatus")
      .mockResolvedValueOnce(inProgress)
      .mockResolvedValue(idle);

    const { result } = renderHook(() => useDataCenter());

    await waitFor(() => expect(result.current.status).not.toBeNull());
    expect(result.current.status?.inProgress).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(getStatus).toHaveBeenCalledWith(true);

    // 运行中轮询间隔 3s：等待一次轮询把 inProgress 刷新为 false。
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 3200));
    });
    await waitFor(() => expect(result.current.status?.inProgress).toBe(false));
    expect(getStatus.mock.calls.length).toBeGreaterThanOrEqual(2);

    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.status?.inProgress).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("409 补全进行中不崩溃并展示错误，finally 恢复按钮状态", async () => {
    vi.spyOn(api, "getGeoStatus").mockResolvedValue(statusResponse(false));
    vi.spyOn(api, "enrichGeo").mockRejectedValue(
      new ApiClientError(
        409,
        "ENRICHMENT_IN_PROGRESS",
        "地理补全正在进行中，请稍后再试",
      ),
    );

    const { result } = renderHook(() => useDataCenter());
    await waitFor(() => expect(result.current.status).not.toBeNull());

    await act(async () => {
      await result.current.enrich({
        scope: "missing_or_fallback",
        forceRefresh: false,
        overwriteManual: false,
        fallbackOnly: true,
      });
    });

    expect(result.current.error).toContain("正在进行中");
    expect(result.current.enriching).toBe(false);
    expect(result.current.enrichmentResult).toBeNull();
  });

  it("status 加载失败只记录错误，刷新后恢复", async () => {
    vi.spyOn(api, "getGeoStatus")
      .mockRejectedValueOnce(new ApiClientError(500, "INTERNAL_ERROR", "加载失败"))
      .mockResolvedValue(statusResponse(false));

    const { result } = renderHook(() => useDataCenter());

    await waitFor(() => expect(result.current.error).toBe("加载失败"));
    expect(result.current.status).toBeNull();

    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.status?.counts.total).toBe(69);
  });
});
