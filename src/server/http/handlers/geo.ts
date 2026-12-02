import type { HouseDb } from "@/lib/db/client";
import type { AmapClient } from "../../amap/client";
import {
  enrichmentRequestSchema,
  geocodeQuerySchema,
  geoStatusQuerySchema,
  manualGeoPatchSchema,
} from "../../../lib/validation/geo-enrichment";
import {
  getGeoStatus,
  runGeoEnrichment,
} from "../../services/geo-enrichment-service";
import { geocodeAddress } from "../../services/geo-geocode-service";
import { applyManualGeoPatch } from "../../services/geo-manual-service";
import { parseJsonBody, parseQuery } from "../parse";
import { errorResponse, jsonResponse } from "../respond";

export interface GeoHandlerOptions {
  /** 测试注入的 Mock 高德客户端；生产环境缺省。 */
  client?: AmapClient;
}

export function handleGeoStatus(
  request: Request,
  db: HouseDb,
): Response {
  try {
    const query = parseQuery(request, geoStatusQuerySchema);
    const status = getGeoStatus(db, {
      includeTargets: query.includeTargets === "1",
    });
    return jsonResponse(status);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleGeoEnrich(
  request: Request,
  db: HouseDb,
  options?: GeoHandlerOptions,
): Promise<Response> {
  try {
    const input = await parseJsonBody(request, enrichmentRequestSchema);
    const result = await runGeoEnrichment(input, db, {
      client: options?.client,
    });
    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleGeoManual(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const input = await parseJsonBody(request, manualGeoPatchSchema);
    const result = applyManualGeoPatch(input, db);
    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleGeoGeocode(
  request: Request,
  db: HouseDb,
  options?: GeoHandlerOptions,
): Promise<Response> {
  try {
    const query = parseQuery(request, geocodeQuerySchema);
    const result = await geocodeAddress(query.q, {
      client: options?.client,
    });
    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
