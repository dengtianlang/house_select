import type { PlateEvaluation } from "@/lib/scoring/types";
import type { ViewMode } from "./types";

export interface DashboardFilterInput {
  districtId: string;
  keyword: string;
  viewMode: ViewMode;
}

export function filterPlateEvaluations(
  plates: readonly PlateEvaluation[],
  filter: DashboardFilterInput,
): PlateEvaluation[] {
  const normalizedKeyword = filter.keyword.trim().toLowerCase();
  return plates.filter((plate) => {
    if (filter.viewMode === "pass" && !plate.representative.passedHardFilters) {
      return false;
    }
    if (filter.districtId !== "all" && plate.plate.districtId !== filter.districtId) {
      return false;
    }
    if (!normalizedKeyword) return true;
    const haystack = [
      plate.plate.name,
      ...plate.communities.map((community) => community.targetName),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedKeyword);
  });
}
