import type { CommunityDTO, PlateDTO, SchoolCard, StarRating } from "./types";

export interface ResolvedSchoolCard {
  comboRating: StarRating | null;
  riskTags: string[] | null;
  schoolsSummary: string | null;
  policyNotes: string | null;
  zoneName: string | null;
  inheritedFromPlate: boolean;
}

/**
 * 小区学区卡片优先；缺失字段独立继承板块默认卡片。
 * null 表示未知；[] 表示已确认没有该字段内容。
 */
export function resolveSchoolCard(
  community: CommunityDTO | null,
  plate: PlateDTO,
): ResolvedSchoolCard {
  const local: SchoolCard | null = community?.schoolCard ?? null;
  const inherited: SchoolCard | null = plate.schoolCardDefault;

  const comboRating = local?.comboRating ?? inherited?.comboRating ?? null;
  const riskTags = local?.riskTags ?? inherited?.riskTags ?? null;
  const schoolsSummary =
    local?.schoolsSummary ?? inherited?.schoolsSummary ?? null;
  const policyNotes = local?.policyNotes ?? inherited?.policyNotes ?? null;
  const zoneName = local?.zoneName ?? inherited?.zoneName ?? null;

  const inheritedFromPlate =
    (local?.comboRating === undefined && inherited?.comboRating !== undefined) ||
    (local?.riskTags === undefined && inherited?.riskTags !== undefined) ||
    (local?.schoolsSummary === undefined &&
      inherited?.schoolsSummary !== undefined) ||
    (local?.policyNotes === undefined && inherited?.policyNotes !== undefined) ||
    (local?.zoneName === undefined && inherited?.zoneName !== undefined);

  return {
    comboRating,
    riskTags,
    schoolsSummary,
    policyNotes,
    zoneName,
    inheritedFromPlate,
  };
}
