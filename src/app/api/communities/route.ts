import { getDb } from "@/lib/db/client";
import { handleCreateCommunity } from "@/server/http/handlers/communities";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request): Promise<Response> {
  return handleCreateCommunity(request, getDb());
}
