"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiClientError } from "@/client/api";
import type {
  DownloadedFile,
  EnrichmentRequest,
  EnrichmentRunResult,
  EnrichmentScope,
  ExportKind,
  GeoStatusResponse,
  GeoTargetStatus,
  ImportEntity,
  ImportPreviewResult,
  ManualGeoPatch,
  ManualGeoResponse,
  TemplateFormat,
} from "@/client/types";

/** 面板上的补全选项。 */
export interface EnrichmentRunOptions {
  scope: EnrichmentScope;
  forceRefresh: boolean;
  overwriteManual: boolean;
  fallbackOnly: boolean;
  plateId?: string;
}

export interface ImportPreviewState {
  entity: ImportEntity;
  file: File;
  result: ImportPreviewResult;
}

export interface DataCenterState {
  status: GeoStatusResponse | null;
  targets: GeoTargetStatus[];
  loading: boolean;
  error: string | null;
  notice: string | null;
  enriching: boolean;
  enrichmentResult: EnrichmentRunResult | null;
  savingManual: boolean;
  preview: ImportPreviewState | null;
  previewLoading: boolean;
  importing: boolean;
  downloading: string | null;
  reload: () => Promise<void>;
  enrich: (options: EnrichmentRunOptions) => Promise<EnrichmentRunResult | null>;
  saveManual: (patch: ManualGeoPatch) => Promise<ManualGeoResponse | null>;
  previewImport: (entity: ImportEntity, file: File) => Promise<ImportPreviewResult | null>;
  commitPreview: () => Promise<ImportPreviewResult | null>;
  resetPreview: () => void;
  downloadTemplate: (
    entity: ImportEntity,
    format: TemplateFormat,
  ) => Promise<DownloadedFile | null>;
  exportFile: (
    kind: ExportKind,
    entity?: ImportEntity,
  ) => Promise<DownloadedFile | null>;
}

const POLL_INTERVAL_MS = 3000;

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }
  return fallback;
}

/** 触发浏览器下载；无 DOM 环境（组件测试）时返回 false 并由调用方拿返回值断言。 */
function saveDownloadedFile(file: DownloadedFile): boolean {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const url = URL.createObjectURL(file.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}

/** `/data` 数据中心状态与动作。 */
export function useDataCenter(): DataCenterState {
  const [status, setStatus] = useState<GeoStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichmentResult, setEnrichmentResult] =
    useState<EnrichmentRunResult | null>(null);
  const [savingManual, setSavingManual] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewState | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadStatus = useCallback(
    async (options?: { withLoading?: boolean }) => {
      if (options?.withLoading !== false) setLoading(true);
      try {
        const response = await api.getGeoStatus(true);
        if (!mountedRef.current) return;
        setStatus(response);
        setError(null);
      } catch (caught) {
        if (!mountedRef.current) return;
        setError(errorMessage(caught, "地理数据状态加载失败"));
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  // 补全进行中时轮询 status，直到后端释放运行锁。
  useEffect(() => {
    if (status?.inProgress !== true) return;
    const timer = window.setInterval(() => {
      void loadStatus({ withLoading: false });
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [status?.inProgress, loadStatus]);

  const reload = useCallback(async () => {
    setNotice(null);
    await loadStatus();
  }, [loadStatus]);

  const enrich = useCallback(
    async (options: EnrichmentRunOptions) => {
      setEnriching(true);
      setError(null);
      setNotice(null);
      try {
        const input: EnrichmentRequest = {
          scope: options.scope,
          forceRefresh: options.forceRefresh,
          overwriteManual: options.overwriteManual,
          mode: options.fallbackOnly ? "fallback_only" : "auto",
          ...(options.plateId ? { plateId: options.plateId } : {}),
        };
        const result = await api.enrichGeo(input);
        if (!mountedRef.current) return result;
        setEnrichmentResult(result);
        setNotice(
          `补全完成：高德 ${result.enriched} · 本地估算 ${result.fallbackGenerated} · 跳过 ${result.skippedCache + result.skippedManual} · 失败 ${result.failed}` +
            (result.globalError ? ` · ${result.globalError}` : ""),
        );
        await loadStatus({ withLoading: false });
        return result;
      } catch (caught) {
        if (!mountedRef.current) return null;
        setError(errorMessage(caught, "地理补全失败"));
        return null;
      } finally {
        if (mountedRef.current) setEnriching(false);
      }
    },
    [loadStatus],
  );

  const saveManual = useCallback(
    async (patch: ManualGeoPatch) => {
      setSavingManual(true);
      setError(null);
      try {
        const response = await api.updateManualGeo(patch);
        if (!mountedRef.current) return response;
        setNotice(`已保存手工校准：${response.targetName}`);
        await loadStatus({ withLoading: false });
        return response;
      } catch (caught) {
        if (!mountedRef.current) return null;
        setError(errorMessage(caught, "手工校准保存失败"));
        return null;
      } finally {
        if (mountedRef.current) setSavingManual(false);
      }
    },
    [loadStatus],
  );

  const previewImport = useCallback(
    async (entity: ImportEntity, file: File) => {
      setPreviewLoading(true);
      setError(null);
      setNotice(null);
      try {
        const result = await api.previewImport(entity, file);
        if (!mountedRef.current) return result;
        setPreview({ entity, file, result });
        return result;
      } catch (caught) {
        if (!mountedRef.current) return null;
        setError(errorMessage(caught, "导入预检失败"));
        return null;
      } finally {
        if (mountedRef.current) setPreviewLoading(false);
      }
    },
    [],
  );

  const commitPreview = useCallback(async () => {
    if (preview === null) return null;
    setImporting(true);
    setError(null);
    try {
      const result = await api.commitImport(preview.entity, preview.file);
      if (!mountedRef.current) return result;
      setPreview({ ...preview, result });
      setNotice(
        `导入完成：新增 ${result.createdCount} · 更新 ${result.updatedCount} · 未变 ${result.unchangedCount}`,
      );
      return result;
    } catch (caught) {
      if (!mountedRef.current) return null;
      setError(errorMessage(caught, "导入提交失败"));
      return null;
    } finally {
      if (mountedRef.current) setImporting(false);
    }
  }, [preview]);

  const resetPreview = useCallback(() => {
    setPreview(null);
  }, []);

  const downloadTemplate = useCallback(
    async (entity: ImportEntity, format: TemplateFormat) => {
      const key = `template:${entity}:${format}`;
      setDownloading(key);
      setError(null);
      try {
        const file = await api.downloadTemplate(entity, format);
        if (!mountedRef.current) return file;
        saveDownloadedFile(file);
        return file;
      } catch (caught) {
        if (mountedRef.current) {
          setError(errorMessage(caught, "模板下载失败"));
        }
        return null;
      } finally {
        if (mountedRef.current) setDownloading(null);
      }
    },
    [],
  );

  const exportFile = useCallback(
    async (kind: ExportKind, entity?: ImportEntity) => {
      const key = `export:${kind}:${entity ?? ""}`;
      setDownloading(key);
      setError(null);
      try {
        const file = await api.downloadExport(kind, entity);
        if (!mountedRef.current) return file;
        saveDownloadedFile(file);
        return file;
      } catch (caught) {
        if (mountedRef.current) {
          setError(errorMessage(caught, "导出下载失败"));
        }
        return null;
      } finally {
        if (mountedRef.current) setDownloading(null);
      }
    },
    [],
  );

  return {
    status,
    targets: status?.targets ?? [],
    loading,
    error,
    notice,
    enriching,
    enrichmentResult,
    savingManual,
    preview,
    previewLoading,
    importing,
    downloading,
    reload,
    enrich,
    saveManual,
    previewImport,
    commitPreview,
    resetPreview,
    downloadTemplate,
    exportFile,
  };
}
