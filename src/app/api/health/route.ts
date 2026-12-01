import { getDb } from "@/lib/db/client";
import { handleHealth } from "@/server/http/handlers/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return handleHealth(request, getDb());
}
