import { getDb } from "@/lib/db/client";
import { handleGetPlate } from "@/server/http/handlers/plates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return handleGetPlate(request, id, getDb());
}
