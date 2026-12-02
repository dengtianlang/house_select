import { getDb } from "@/lib/db/client";
import { handleExportCsv } from "@/server/http/handlers/io";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ entity: string }> },
): Promise<Response> {
  const { entity } = await context.params;
  return handleExportCsv(entity, getDb());
}
