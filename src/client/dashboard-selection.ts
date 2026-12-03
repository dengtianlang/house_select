import type {
  EvaluationResult,
  PlateEvaluation,
} from "@/lib/scoring/types";

const COMMUNITY_MARKER_PREFIX = "community:";
const PLATE_MARKER_PREFIX = "plate:";

// 地图 marker id 形如 `community:<id>`，仅小区 marker 可解析出小区 id。
export function communityIdFromMarker(markerId: string): string | null {
  if (!markerId.startsWith(COMMUNITY_MARKER_PREFIX)) return null;
  const id = markerId.slice(COMMUNITY_MARKER_PREFIX.length);
  return id ? id : null;
}

// 选中态优先映射小区，其次板块；无选中时返回 null。
export function resolveSelectedMarkerId(
  selectedCommunityId: string | null | undefined,
  selectedPlateId: string | null | undefined,
): string | null {
  if (selectedCommunityId) {
    return `${COMMUNITY_MARKER_PREFIX}${selectedCommunityId}`;
  }
  if (selectedPlateId) {
    return `${PLATE_MARKER_PREFIX}${selectedPlateId}`;
  }
  return null;
}

// 跨板块查找小区评分，忽略 targetType 非小区的条目。
export function findCommunityEvaluation(
  plates: readonly PlateEvaluation[],
  communityId: string | null | undefined,
): EvaluationResult | null {
  if (!communityId) return null;
  for (const plate of plates) {
    const match = plate.communities.find(
      (community) =>
        community.targetType === "community" &&
        community.targetId === communityId,
    );
    if (match) return match;
  }
  return null;
}

// 选中小区消失或所属板块被筛掉时，应清空选中态。
export function shouldClearCommunitySelection(
  community: EvaluationResult | null,
  visiblePlateIds: ReadonlySet<string>,
): boolean {
  if (!community) return true;
  return !visiblePlateIds.has(community.plateId);
}
