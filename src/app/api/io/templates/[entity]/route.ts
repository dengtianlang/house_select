import { handleGetTemplate } from "@/server/http/handlers/io";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ entity: string }> },
): Promise<Response> {
  const { entity } = await context.params;
  return handleGetTemplate(request, entity);
}
