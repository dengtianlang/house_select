import { handleParserStatus } from "@/server/http/handlers/parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): Response {
  return handleParserStatus();
}
