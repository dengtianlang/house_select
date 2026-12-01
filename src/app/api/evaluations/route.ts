import { getDb } from "@/lib/db/client";
import {
  handleGetEvaluations,
  handlePostEvaluations,
} from "@/server/http/handlers/evaluations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return handleGetEvaluations(request, getDb());
}

export function POST(request: Request): Promise<Response> {
  return handlePostEvaluations(request, getDb());
}
