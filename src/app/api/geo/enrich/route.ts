import { getDb } from "@/lib/db/client";
import { handleGeoEnrich } from "@/server/http/handlers/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 69 目标在 QPS ≤ 2 下预计 3–4 分钟，放宽单次请求时限。 */
export const maxDuration = 300;

export function POST(request: Request): Promise<Response> {
  return handleGeoEnrich(request, getDb());
}
