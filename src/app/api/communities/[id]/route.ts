import { getDb } from "@/lib/db/client";
import {
  handleGetCommunity,
  handleUpdateCommunity,
} from "@/server/http/handlers/communities";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return handleGetCommunity(request, id, getDb());
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return handleUpdateCommunity(request, id, getDb());
}
