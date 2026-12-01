"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiClientError } from "@/client/api";
import type { DashboardEvaluationResponse } from "@/client/types";
import { PRESET_WEIGHTS } from "@/lib/scoring/constants";
import type { DimensionKey, DimensionWeights, PresetKey } from "@/lib/scoring/types";

const DEFAULT_WEIGHTS: DimensionWeights = {
  ...PRESET_WEIGHTS.commuter.weights,
};

export interface DashboardDataState {
  data: DashboardEvaluationResponse | null;
  loading: boolean;
  previewLoading: boolean;
  saving: boolean;
  error: ApiClientError | null;
  setupHint: string | null;
  weights: DimensionWeights;
  weightsUsed: DimensionWeights;
  preset: PresetKey | undefined;
  setWeight: (key: DimensionKey, value: number) => void;
  applyPreset: (preset: PresetKey) => void;
  saveWeights: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function useDashboardData(): DashboardDataState {
  const [data, setData] = useState<DashboardEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [setupHint, setSetupHint] = useState<string | null>(null);
  const [weights, setWeightsState] = useState<DimensionWeights>(DEFAULT_WEIGHTS);
  const [preset, setPreset] = useState<PresetKey | undefined>(undefined);
  const [weightsTouched, setWeightsTouched] = useState(false);

  const dataRef = useRef<DashboardEvaluationResponse | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSetupHint(null);
    const controller = new AbortController();
    try {
      const response = await api.getEvaluations(
        { includeRejected: true },
        controller.signal,
      );
      setData(response);
      setWeightsState(response.weightsUsed);
      setWeightsTouched(false);
      setPreset(undefined);
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") return;
      const health = await api.health().catch(() => null);
      if (health && !health.seeded) {
        setSetupHint(health.hint ?? "本地数据库尚未初始化，请先执行 npm run db:seed。");
      } else {
        setError(caught as ApiClientError);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!dataRef.current || !weightsTouched) return;
    const timer = window.setTimeout(() => {
      const sequence = sequenceRef.current + 1;
      sequenceRef.current = sequence;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setPreviewLoading(true);

      api
        .previewEvaluations(
          {
            includeRejected: true,
            ...(preset ? { preset } : { weights }),
          },
          controller.signal,
        )
        .then((response) => {
          if (sequence !== sequenceRef.current) return;
          setData(response);
          setError(null);
        })
        .catch((caught) => {
          if (caught instanceof DOMException && caught.name === "AbortError") {
            return;
          }
          if (sequence === sequenceRef.current) {
            setError(caught as ApiClientError);
          }
        })
        .finally(() => {
          if (sequence === sequenceRef.current) {
            setPreviewLoading(false);
          }
        });
    }, 200);

    return () => window.clearTimeout(timer);
  }, [weights, preset, weightsTouched]);

  const setWeight = useCallback((key: DimensionKey, value: number) => {
    setWeightsState((current) => ({ ...current, [key]: value }));
    setPreset(undefined);
    setWeightsTouched(true);
  }, []);

  const applyPreset = useCallback((nextPreset: PresetKey) => {
    setWeightsState({ ...PRESET_WEIGHTS[nextPreset].weights });
    setPreset(nextPreset);
    setWeightsTouched(true);
  }, []);

  const saveWeights = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await api.updateProfile({
        weights: dataRef.current?.weightsUsed ?? weights,
      });
      setWeightsState(response.profile.weights);
      setWeightsTouched(false);
      setPreset(undefined);
      setData((current) =>
        current
          ? {
              ...current,
              profile: response.profile,
              weightsUsed: response.profile.weights,
            }
          : current,
      );
    } catch (caught) {
      setError(caught as ApiClientError);
    } finally {
      setSaving(false);
    }
  }, [weights]);

  const refresh = useCallback(async () => {
    await loadInitial();
  }, [loadInitial]);

  return {
    data,
    loading,
    previewLoading,
    saving,
    error,
    setupHint,
    weights,
    weightsUsed: data?.weightsUsed ?? weights,
    preset,
    setWeight,
    applyPreset,
    saveWeights,
    refresh,
  };
}
