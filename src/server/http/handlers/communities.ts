import type { HouseDb } from "@/lib/db/client";
import type { CommunityDetailResponse, CommunityMutationResponse } from "@/client/types";
import {
  communityCreateSchema,
  communityUpdateSchema,
} from "@/lib/validation/community";
import { AppError } from "../../errors";
import {
  findCommunity,
} from "../../repositories/community-repository";
import {
  createCommunity,
  updateCommunity,
} from "../../services/community-service";
import { evaluateCommunity } from "../../services/evaluation-service";
import { parseJsonBody } from "../parse";
import { errorResponse, jsonResponse } from "../respond";

export function handleGetCommunity(
  _request: Request,
  communityId: string,
  db: HouseDb,
): Response {
  try {
    const community = findCommunity(db, communityId);
    if (!community) {
      throw new AppError("NOT_FOUND", `小区不存在：${communityId}`);
    }
    const evaluation = evaluateCommunity(communityId, {}, db);
    const body: CommunityDetailResponse = { community, evaluation };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleCreateCommunity(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const input = await parseJsonBody(request, communityCreateSchema);
    const community = createCommunity(input, db);
    const evaluation = evaluateCommunity(community.id, {}, db);
    const body: CommunityMutationResponse = { community, evaluation };
    return jsonResponse(body, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleUpdateCommunity(
  request: Request,
  communityId: string,
  db: HouseDb,
): Promise<Response> {
  try {
    const patch = await parseJsonBody(request, communityUpdateSchema);
    const community = updateCommunity(communityId, patch, db);
    const evaluation = evaluateCommunity(communityId, {}, db);
    const body: CommunityMutationResponse = { community, evaluation };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
