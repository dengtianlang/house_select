import { getDb } from "@/lib/db/client";
import { handleImport } from "@/server/http/handlers/io";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 5MB / 2000 行解析在本地可快速完成，留足余量。 */
export const maxDuration = 60;

export function POST(request: Request): Promise<Response> {
  return handleImport(request, getDb());
}
