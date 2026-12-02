import { getDb } from "@/lib/db/client";
import { handleGeoStatus } from "@/server/http/handlers/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return handleGeoStatus(request, getDb());
}
