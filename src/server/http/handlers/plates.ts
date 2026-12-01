import type { HouseDb } from "@/lib/db/client";
import type { DistrictSummary, PlateDetailResponse } from "@/client/types";
import {
  listCommunityRowsByPlate,
  toCommunityDTO,
} from "../../repositories/community-repository";
import {
  findDistrictRow,
  listDistrictRows,
} from "../../repositories/plate-repository";
import {
  evaluatePlate,
  listPlates,
} from "../../services/evaluation-service";
import { errorResponse, jsonResponse } from "../respond";

export function handleGetPlates(
  _request: Request,
  db: HouseDb,
): Response {
  try {
    const districts: DistrictSummary[] = listDistrictRows(db).map((row) => ({
      id: row.id,
      name: row.name,
    }));
    return jsonResponse({
      plates: listPlates(db),
      districts,
      districtNames: districts.reduce<Record<string, string>>(
        (record, district) => {
          record[district.id] = district.name;
          return record;
        },
        {},
      ),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export function handleGetPlate(
  _request: Request,
  plateId: string,
  db: HouseDb,
): Response {
  try {
    const evaluation = evaluatePlate(
      plateId,
      { includeRejected: true },
      db,
    );
    const communities = listCommunityRowsByPlate(db, plateId, false).map(
      toCommunityDTO,
    );
    const districtName = findDistrictRow(
      db,
      evaluation.plate.districtId,
    )?.name;
    const body: PlateDetailResponse = { evaluation, communities, districtName };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
