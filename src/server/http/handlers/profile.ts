import type { HouseDb } from "@/lib/db/client";
import { DEFAULT_PROFILE_ID } from "@/lib/scoring/constants";
import type { ProfileResponse } from "@/client/types";
import { profilePatchSchema } from "@/lib/validation/profile";
import { getProfile, updateProfile } from "../../services/profile-service";
import { getCommuteCacheStatus } from "../commute-status";
import { parseJsonBody } from "../parse";
import { errorResponse, jsonResponse } from "../respond";

function profileResponse(
  db: HouseDb,
  profileId: string = DEFAULT_PROFILE_ID,
): Response {
  const profile = getProfile(profileId, db);
  const commuteCache = getCommuteCacheStatus(db, profile.workplaces);
  const body: ProfileResponse = { profile, commuteCache };
  return jsonResponse(body);
}

export function handleGetProfile(
  _request: Request,
  db: HouseDb,
): Response {
  try {
    return profileResponse(db);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handlePatchProfile(
  request: Request,
  db: HouseDb,
): Promise<Response> {
  try {
    const patch = await parseJsonBody(request, profilePatchSchema);
    updateProfile(patch, db, DEFAULT_PROFILE_ID);
    return profileResponse(db);
  } catch (error) {
    return errorResponse(error);
  }
}
