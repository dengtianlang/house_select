import type {
  PlatesResponse,
} from "./types";
import type {
  CommunityDetailResponse,
  CommunityMutationResponse,
  DashboardEvaluationResponse,
  EvaluationQuery,
  EvaluationRequestBody,
  HealthResponse,
  PlateDetailResponse,
  ProfileResponse,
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
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errorPayload = payload as
      | { error?: { code?: string; message?: string; details?: unknown } }
      | null;
    throw new ApiClientError(
      response.status,
      errorPayload?.error?.code ?? "INTERNAL_ERROR",
      errorPayload?.error?.message ?? `请求失败（${response.status}）`,
      errorPayload?.error?.details,
    );
  }

  return payload as T;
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
};

export type { PlatesResponse };
