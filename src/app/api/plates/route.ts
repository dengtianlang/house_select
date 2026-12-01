import { getDb } from "@/lib/db/client";
import { handleGetPlates } from "@/server/http/handlers/plates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return handleGetPlates(request, getDb());
}
