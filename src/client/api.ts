import type {
  PlatesResponse,
} from "./types";
import type {
  CommunityDetailResponse,
  CommunityMutationResponse,
  DashboardEvaluationResponse,
  DownloadedFile,
  EnrichmentRequest,
  EnrichmentRunResult,
  EvaluationQuery,
  EvaluationRequestBody,
  ExportKind,
  GeocodeResponse,
  GeoStatusResponse,
  HealthResponse,
  ImportEntity,
  ImportPreviewResult,
  ManualGeoPatch,
  ManualGeoResponse,
  ParseCommitRequest,
  ParseCommitResponse,
  ParsePreviewRequest,
  ParsePreviewResponse,
  ParserStatusResponse,
  PlateDetailResponse,
  ProfileResponse,
  TemplateFormat,
} from "./types";
import type {
  CommunityCreateInput,
  CommunityUpdateInput,
} from "@/lib/validation/community";
import type { ProfilePatchInput } from "@/lib/validation/profile";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: unknown };
}

function parseJsonText(text: string): unknown {
  if (!text) return null;
  return JSON.parse(text) as unknown;
}

function throwResponseError(response: Response, text: string): never {
  let payload: ErrorEnvelope | null = null;
  if (text) {
    try {
      payload = JSON.parse(text) as ErrorEnvelope;
    } catch {
      payload = null;
    }
  }
  throw new ApiClientError(
    response.status,
    payload?.error?.code ?? "INTERNAL_ERROR",
    payload?.error?.message ?? `请求失败（${response.status}）`,
    payload?.error?.details,
  );
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });

  const text = await response.text();
  if (!response.ok) throwResponseError(response, text);

  try {
    return parseJsonText(text) as T;
  } catch {
    throw new ApiClientError(
      response.status,
      "INVALID_RESPONSE",
      "服务端返回了无法解析的响应",
    );
  }
}

/** multipart 导入：不得手动设置 Content-Type，浏览器需自行生成 boundary。 */
async function requestImport(
  entity: ImportEntity,
  file: File,
  dryRun: boolean,
): Promise<ImportPreviewResult> {
  const form = new FormData();
  form.append("entity", entity);
  form.append("dryRun", String(dryRun));
  form.append("file", file, file.name);

  const response = await fetch("/api/io/import", {
    method: "POST",
    cache: "no-store",
    body: form,
  });
  const text = await response.text();
  if (!response.ok) throwResponseError(response, text);

  try {
    return parseJsonText(text) as ImportPreviewResult;
  } catch {
    throw new ApiClientError(
      response.status,
      "INVALID_RESPONSE",
      "导入响应无法解析",
    );
  }
}

function filenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const quoted = /filename="([^"]+)"/i.exec(disposition);
  if (quoted?.[1]) return quoted[1];
  const plain = /filename=([^;]+)/i.exec(disposition);
  return plain?.[1]?.trim() ?? null;
}

async function download(path: string, fallback: string): Promise<DownloadedFile> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throwResponseError(response, await response.text());
  }

  return {
    filename: filenameFromDisposition(
      response.headers.get("content-disposition"),
    ) ?? fallback,
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
    blob: await response.blob(),
  };
}

function evaluationsPath(query: EvaluationQuery = {}): string {
  const params = new URLSearchParams();
  if (query.profileId) params.set("profileId", query.profileId);
  if (query.preset) params.set("preset", query.preset);
  if (query.includeRejected !== undefined) {
    params.set("includeRejected", String(query.includeRejected));
  }
  const suffix = params.toString();
  return suffix ? `/api/evaluations?${suffix}` : "/api/evaluations";
}

export const api = {
  async health(): Promise<HealthResponse> {
    const response = await fetch("/api/health", { cache: "no-store" });
    const payload = (await response.json().catch(() => null)) as
      | HealthResponse
      | null;
    if (payload && typeof payload.ok === "boolean") {
      return payload;
    }
    throw new ApiClientError(
      response.status,
      "INTERNAL_ERROR",
      "健康检查失败",
    );
  },

  getProfile(signal?: AbortSignal): Promise<ProfileResponse> {
    return request<ProfileResponse>("/api/profile", { signal });
  },

  updateProfile(
    patch: ProfilePatchInput,
    signal?: AbortSignal,
  ): Promise<ProfileResponse> {
    return request<ProfileResponse>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(patch),
      signal,
    });
  },

  getEvaluations(
    query?: EvaluationQuery,
    signal?: AbortSignal,
  ): Promise<DashboardEvaluationResponse> {
    return request<DashboardEvaluationResponse>(evaluationsPath(query), {
      signal,
    });
  },

  previewEvaluations(
    body: EvaluationRequestBody,
    signal?: AbortSignal,
  ): Promise<DashboardEvaluationResponse> {
    return request<DashboardEvaluationResponse>("/api/evaluations", {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    });
  },

  getPlates(signal?: AbortSignal): Promise<PlatesResponse> {
    return request<PlatesResponse>("/api/plates", { signal });
  },

  getPlate(id: string, signal?: AbortSignal): Promise<PlateDetailResponse> {
    return request<PlateDetailResponse>(`/api/plates/${encodeURIComponent(id)}`, {
      signal,
    });
  },

  getCommunity(
    id: string,
    signal?: AbortSignal,
  ): Promise<CommunityDetailResponse> {
    return request<CommunityDetailResponse>(
      `/api/communities/${encodeURIComponent(id)}`,
      { signal },
    );
  },

  createCommunity(
    input: CommunityCreateInput,
    signal?: AbortSignal,
  ): Promise<CommunityMutationResponse> {
    return request<CommunityMutationResponse>("/api/communities", {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    });
  },

  updateCommunity(
    id: string,
    input: CommunityUpdateInput,
    signal?: AbortSignal,
  ): Promise<CommunityMutationResponse> {
    return request<CommunityMutationResponse>(
      `/api/communities/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
        signal,
      },
    );
  },

  getParserStatus(signal?: AbortSignal): Promise<ParserStatusResponse> {
    return request<ParserStatusResponse>("/api/parser/status", { signal });
  },

  previewParse(
    body: ParsePreviewRequest,
    signal?: AbortSignal,
  ): Promise<ParsePreviewResponse> {
    return request<ParsePreviewResponse>("/api/parser/preview", {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    });
  },

  commitParse(
    body: ParseCommitRequest,
    signal?: AbortSignal,
  ): Promise<ParseCommitResponse> {
    return request<ParseCommitResponse>("/api/parser/commit", {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    });
  },

  getGeoStatus(
    includeTargets = false,
    signal?: AbortSignal,
  ): Promise<GeoStatusResponse> {
    const suffix = includeTargets ? "?includeTargets=1" : "";
    return request<GeoStatusResponse>(`/api/geo/status${suffix}`, { signal });
  },

  enrichGeo(
    input: EnrichmentRequest,
    signal?: AbortSignal,
  ): Promise<EnrichmentRunResult> {
    return request<EnrichmentRunResult>("/api/geo/enrich", {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    });
  },

  updateManualGeo(
    patch: ManualGeoPatch,
    signal?: AbortSignal,
  ): Promise<ManualGeoResponse> {
    return request<ManualGeoResponse>("/api/geo/manual", {
      method: "PATCH",
      body: JSON.stringify(patch),
      signal,
    });
  },

  geocode(q: string, signal?: AbortSignal): Promise<GeocodeResponse> {
    return request<GeocodeResponse>(
      `/api/geo/geocode?q=${encodeURIComponent(q)}`,
      { signal },
    );
  },

  previewImport(entity: ImportEntity, file: File): Promise<ImportPreviewResult> {
    return requestImport(entity, file, true);
  },

  commitImport(entity: ImportEntity, file: File): Promise<ImportPreviewResult> {
    return requestImport(entity, file, false);
  },

  downloadTemplate(
    entity: ImportEntity,
    format: TemplateFormat,
  ): Promise<DownloadedFile> {
    return download(
      `/api/io/templates/${entity}?format=${format}`,
      `house-${entity}-template.${format}`,
    );
  },

  downloadExport(
    kind: ExportKind,
    entity?: ImportEntity,
  ): Promise<DownloadedFile> {
    if (kind === "json") {
      return download("/api/io/export/json", "house-backup.json");
    }
    if (kind === "sqlite") {
      return download("/api/io/export/sqlite", "house-backup.db");
    }
    if (entity === undefined) {
      throw new ApiClientError(400, "VALIDATION_ERROR", "CSV 导出需要指定实体");
    }
    return download(
      `/api/io/export/csv/${entity}`,
      `house-${entity}.csv`,
    );
  },
};

export type { PlatesResponse };
