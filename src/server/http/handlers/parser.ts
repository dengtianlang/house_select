import type { HouseDb } from "../../../lib/db/client";
import {
  commitRequestSchema,
  previewRequestSchema,
} from "../../../lib/validation/parser";
import { getParserStatusResponse } from "../../llm/config";
import { commitParse } from "../../services/parser-commit-service";
import { buildParsePreview } from "../../services/parser-preview-service";
import { parseJsonBody } from "../parse";
import { errorResponse, jsonResponse } from "../respond";

export function handleParserStatus(): Response {
  try {
    return jsonResponse(getParserStatusResponse());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleParserPreview(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const input = await parseJsonBody(request, previewRequestSchema);
    const preview = await buildParsePreview(input, db);
    return jsonResponse(preview);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleParserCommit(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const input = await parseJsonBody(request, commitRequestSchema);
    const result = commitParse(input, db);
    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
