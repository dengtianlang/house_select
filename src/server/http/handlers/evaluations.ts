import type { HouseDb } from "@/lib/db/client";
import {
  evaluationBodySchema,
  evaluationQuerySchema,
} from "@/lib/validation/api";
import { evaluateAll } from "../../services/evaluation-service";
import { buildDashboardData } from "../dashboard-data";
import { parseJsonBody, parseQuery } from "../parse";
import { errorResponse, jsonResponse } from "../respond";

export function handleGetEvaluations(
  request: Request,
  db: HouseDb,
): Response {
  try {
    const query = parseQuery(request, evaluationQuerySchema);
    const result = evaluateAll(
      {
        profileId: query.profileId,
        preset: query.preset,
        includeRejected: query.includeRejected,
      },
      db,
    );
    return jsonResponse(buildDashboardData(db, result));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handlePostEvaluations(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const body = await parseJsonBody(request, evaluationBodySchema);
    const result = evaluateAll(
      {
        profileId: body.profileId,
        preset: body.preset,
        weights: body.weights,
        includeRejected: body.includeRejected,
      },
      db,
    );
    return jsonResponse(buildDashboardData(db, result));
  } catch (error) {
    return errorResponse(error);
  }
}
