import { getDb } from "@/lib/db/client";
import { handleParserPreview } from "@/server/http/handlers/parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request): Promise<Response> {
  return handleParserPreview(request, getDb());
}
