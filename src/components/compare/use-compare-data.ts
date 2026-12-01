"use client";

import { useEffect, useState } from "react";
import { api, ApiClientError } from "@/client/api";
import { targetKey } from "@/client/compare-store";
import type { CompareItem, CompareTarget } from "@/client/types";

export interface CompareFailure {
  key: string;
  message: string;
}

export interface UseCompareDataResult {
  items: CompareItem[];
  failed: CompareFailure[];
  loading: boolean;
  error: ApiClientError | null;
}

async function fetchCompareItem(
  target: CompareTarget,
  signal: AbortSignal,
): Promise<CompareItem> {
  if (target.type === "plate") {
    const response = await api.getPlate(target.id, signal);
    const representative = response.evaluation.representative;
    return {
      key: targetKey(target),
      type: "plate",
      id: target.id,
      label: response.evaluation.plate.name,
      sublabel: representative.targetType === "community"
        ? `代表小区：${representative.targetName}`
        : "板块中心点估算",
      evaluation: representative,
      community: null,
      avgPriceSqm: response.evaluation.plate.avgPriceSqm,
      score: representative.totalScore,
      confidence: representative.confidence,
    };
  }

  const response = await api.getCommunity(target.id, signal);
  return {
    key: targetKey(target),
    type: "community",
    id: target.id,
    label: response.community.name,
    sublabel: `所属板块：${response.evaluation.plateName}`,
    evaluation: response.evaluation,
    community: response.community,
    avgPriceSqm: response.community.avgPriceSqm,
    score: response.evaluation.totalScore,
    confidence: response.evaluation.confidence,
  };
}

export function useCompareData(targets: readonly CompareTarget[]): UseCompareDataResult {
  const [items, setItems] = useState<CompareItem[]>([]);
  const [failed, setFailed] = useState<CompareFailure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const key = targets.map(targetKey).join(",");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    if (targets.length === 0) {
      setItems([]);
      setFailed([]);
      setLoading(false);
      return () => controller.abort();
    }

    void Promise.allSettled(
      targets.map((target) => fetchCompareItem(target, controller.signal)),
    )
      .then((results) => {
        const nextItems: CompareItem[] = [];
        const nextFailed: CompareFailure[] = [];
        results.forEach((result, index) => {
          if (result.status === "fulfilled") {
            nextItems.push(result.value);
          } else {
            const target = targets[index];
            const message =
              result.reason instanceof ApiClientError
                ? result.reason.message
                : "加载失败";
            nextFailed.push({ key: targetKey(target), message });
          }
        });
        setItems(nextItems);
        setFailed(nextFailed);
        setLoading(false);
      })
      .catch((caught) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(caught as ApiClientError);
        setLoading(false);
      });

    return () => controller.abort();
    // key is a stable serialization of targets
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { items, failed, loading, error };
}
