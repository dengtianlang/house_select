import { getDb } from "@/lib/db/client";
import { handleGeoGeocode } from "@/server/http/handlers/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return handleGeoGeocode(request, getDb());
}
