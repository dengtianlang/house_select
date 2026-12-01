import { getDb } from "@/lib/db/client";
import {
  handleGetProfile,
  handlePatchProfile,
} from "@/server/http/handlers/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return handleGetProfile(request, getDb());
}

export function PATCH(request: Request): Promise<Response> {
  return handlePatchProfile(request, getDb());
}
