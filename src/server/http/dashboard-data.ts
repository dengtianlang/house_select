import type { HouseDb } from "@/lib/db/client";
import type {
  EvaluateAllResult,
  EvaluationResult,
} from "@/lib/scoring/types";
import type {
  DashboardEvaluationResponse,
  DistrictSummary,
  MapPoint,
} from "@/client/types";
import { listCommunityRows } from "../repositories/community-repository";
import {
  listDistrictRows,
  listPlateRows,
} from "../repositories/plate-repository";

export function buildDashboardData(
  db: HouseDb,
  result: EvaluateAllResult,
): DashboardEvaluationResponse {
  const districts: DistrictSummary[] = listDistrictRows(db).map((row) => ({
    id: row.id,
    name: row.name,
  }));
  const districtsById = Object.fromEntries(
    districts.map((district) => [district.id, district.name]),
  );

  const plateRows = listPlateRows(db);
  const communityRows = listCommunityRows(db);

  const plateEvaluationById = new Map(
    result.plates.map((plate) => [plate.plate.id, plate]),
  );
  const communityEvaluationById = new Map<string, EvaluationResult>();
  for (const plate of result.plates) {
    for (const evaluation of plate.communities) {
      if (evaluation.targetType === "community") {
        communityEvaluationById.set(evaluation.targetId, evaluation);
      }
    }
  }

  const mapPoints: MapPoint[] = [];

  for (const row of plateRows) {
    const evaluation = plateEvaluationById.get(row.id);
    if (!evaluation) continue;
    mapPoints.push({
      kind: "plate",
      id: row.id,
      plateId: row.id,
      name: row.name,
      lng: row.centerLng,
      lat: row.centerLat,
      avgPriceSqm: row.avgPriceSqm,
      score: evaluation.representative.totalScore,
      confidence: evaluation.representative.confidence,
      passedHardFilters: evaluation.representative.passedHardFilters,
      isFallbackFromPlateCenter: evaluation.isFallbackFromPlateCenter,
    });
  }

  for (const row of communityRows) {
    if (row.lng === null || row.lat === null) continue;
    const evaluation = communityEvaluationById.get(row.id);
    if (!evaluation) continue;
    mapPoints.push({
      kind: "community",
      id: row.id,
      plateId: row.plateId,
      name: row.name,
      lng: row.lng,
      lat: row.lat,
      avgPriceSqm: row.avgPriceSqm,
      score: evaluation.totalScore,
      confidence: evaluation.confidence,
      passedHardFilters: evaluation.passedHardFilters,
      isFallbackFromPlateCenter: false,
    });
  }

  return {
    ...result,
    districts,
    districtsById,
    mapPoints,
  };
}
