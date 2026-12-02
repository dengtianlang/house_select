import { getDb } from "@/lib/db/client";
import { handleGeoManual } from "@/server/http/handlers/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function PATCH(request: Request): Promise<Response> {
  return handleGeoManual(request, getDb());
}
