import { getDb } from "@/lib/db/client";
import { handleExportJson } from "@/server/http/handlers/io";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): Response {
  return handleExportJson(getDb());
}
