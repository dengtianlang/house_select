"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiClientError } from "@/client/api";
import type { PlateDetailResponse } from "@/client/types";

export interface UsePlateDetailResult {
  data: PlateDetailResponse | null;
  loading: boolean;
  error: ApiClientError | null;
  refresh: () => Promise<void>;
}

export function usePlateDetail(plateId: string): UsePlateDetailResult {
  const [data, setData] = useState<PlateDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);

  const refresh = useCallback(async () => {
    const response = await api.getPlate(plateId);
    setData(response);
    setError(null);
  }, [plateId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .getPlate(plateId, controller.signal)
      .then((response) => {
        setData(response);
        setError(null);
      })
      .catch((caught) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught as ApiClientError);
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [plateId]);

  return { data, loading, error, refresh };
}
