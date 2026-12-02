/**
 * 全库导出服务：JSON 七表快照与可回导 CSV。
 *
 * 本模块只读数据库，不读取任何环境变量；JSON 载荷按 schema 原样输出。
 * CSV 复用导入列定义（`src/lib/io/columns.ts`），保证导出文件可直接回导。
 */

import { eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  communities,
  districts,
  geoEnrichmentCache,
  listings,
  plates,
  userProfiles,
  viewingNotes,
  type CommunityRow,
  type PlateRow,
} from "../../lib/db/schema";
import { getColumns } from "../../lib/io/columns";
import type {
  FileDownload,
  ImportEntity,
  JsonExportPayload,
  TableCell,
} from "../../lib/io/contracts";
import { serializeCsv } from "../io/csv";

const JSON_CONTENT_TYPE = "application/json; charset=utf-8";
const CSV_CONTENT_TYPE = "text/csv; charset=utf-8";

/** 导出时间戳：YYYYMMDD-HHmmss（本地时区）。 */
export function formatExportTimestamp(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/** 读取全部 7 张表并附带 schemaVersion / exportedAt。 */
export function buildJsonExport(
  db: HouseDb,
  now: Date = new Date(),
): JsonExportPayload {
  return {
    schemaVersion: "1.0",
    exportedAt: now.toISOString(),
    districts: db.select().from(districts).all(),
    plates: db.select().from(plates).all(),
    communities: db.select().from(communities).all(),
    userProfiles: db.select().from(userProfiles).all(),
    geoEnrichmentCache: db.select().from(geoEnrichmentCache).all(),
    listings: db.select().from(listings).all(),
    viewingNotes: db.select().from(viewingNotes).all(),
  };
}

/** JSON 文件下载描述。 */
export function exportJson(
  db: HouseDb,
  now: Date = new Date(),
): FileDownload {
  const payload = buildJsonExport(db, now);
  return {
    filename: `house-backup-${formatExportTimestamp(now)}.json`,
    contentType: JSON_CONTENT_TYPE,
    content: JSON.stringify(payload, null, 2),
  };
}

/** 标签数组 → 单元格：缺失空串；空数组导出为“无硬伤”，回导时显式清空。 */
function serializeTags(tags: string[] | undefined | null): TableCell {
  if (tags == null) return "";
  if (tags.length === 0) return "无硬伤";
  return tags.join("|");
}

function valueOrEmpty(value: string | number | boolean | null | undefined): TableCell {
  return value ?? "";
}

/** 单行板块 → CSV 单元格（按 columns.ts 稳定列序）。 */
function plateCsvRecord(
  plate: PlateRow,
  districtName: string,
): Record<string, TableCell> {
  const potential = plate.potentialScores ?? {};
  const school = plate.schoolCardDefault;
  return {
    name: plate.name,
    district_name: districtName,
    center_lng: plate.centerLng,
    center_lat: plate.centerLat,
    coord_system: plate.coordSystem,
    avg_price_sqm: plate.avgPriceSqm,
    industry_transit_stars: valueOrEmpty(potential.industryTransitStars),
    industry_transit_rationale: valueOrEmpty(potential.industryTransitRationale),
    liquidity_supply_stars: valueOrEmpty(potential.liquiditySupplyStars),
    liquidity_supply_rationale: valueOrEmpty(potential.liquiditySupplyRationale),
    school_zone_name: valueOrEmpty(school?.zoneName),
    school_combo_rating: valueOrEmpty(school?.comboRating),
    school_risk_tags: serializeTags(school?.riskTags),
    school_schools_summary: valueOrEmpty(school?.schoolsSummary),
    school_policy_notes: valueOrEmpty(school?.policyNotes),
    tags: serializeTags(plate.tags),
  };
}

/** 单行小区 → CSV 单元格（按 columns.ts 稳定列序）。 */
function communityCsvRecord(
  community: CommunityRow,
  plateName: string,
  districtName: string,
): Record<string, TableCell> {
  const quality = community.qualityScores ?? {};
  const school = community.schoolCard;
  return {
    name: community.name,
    plate_name: plateName,
    district_name: districtName,
    is_benchmark: community.isBenchmark,
    lng: valueOrEmpty(community.lng),
    lat: valueOrEmpty(community.lat),
    coord_system: community.coordSystem,
    avg_price_sqm: community.avgPriceSqm,
    built_year: valueOrEmpty(community.builtYear),
    building_type: valueOrEmpty(community.buildingType),
    property_type: valueOrEmpty(community.propertyType),
    community_stars: valueOrEmpty(quality.communityStars),
    community_rationale: valueOrEmpty(quality.communityRationale),
    plot_ratio: valueOrEmpty(quality.plotRatio),
    parking_ratio: valueOrEmpty(quality.parkingRatio),
    property_fee: valueOrEmpty(quality.propertyFee),
    heating_type: valueOrEmpty(quality.heatingType),
    school_zone_name: valueOrEmpty(school?.zoneName),
    school_combo_rating: valueOrEmpty(school?.comboRating),
    school_risk_tags: serializeTags(school?.riskTags),
    school_schools_summary: valueOrEmpty(school?.schoolsSummary),
    school_policy_notes: valueOrEmpty(school?.policyNotes),
    pitfall_tags: serializeTags(community.pitfallTags),
  };
}

/** CSV 列头 + 行（复用导入列定义）。 */
function buildCsvTable(
  db: HouseDb,
  entity: ImportEntity,
): { headers: string[]; rows: TableCell[][] } {
  const columns = getColumns(entity);
  const headers = columns.map((column) => column.key);

  if (entity === "plates") {
    const rows = db
      .select({ plate: plates, districtName: districts.name })
      .from(plates)
      .innerJoin(districts, eq(plates.districtId, districts.id))
      .orderBy(plates.name)
      .all()
      .map(({ plate, districtName }) => {
        const record = plateCsvRecord(plate, districtName);
        return headers.map((key) => record[key] ?? "");
      });

    return { headers, rows };
  }

  const rows = db
    .select({
      community: communities,
      plateName: plates.name,
      districtName: districts.name,
    })
    .from(communities)
    .innerJoin(plates, eq(communities.plateId, plates.id))
    .innerJoin(districts, eq(plates.districtId, districts.id))
    .orderBy(communities.name)
    .all()
    .map(({ community, plateName, districtName }) => {
      const record = communityCsvRecord(community, plateName, districtName);
      return headers.map((key) => record[key] ?? "");
    });

  return { headers, rows };
}

/** CSV 文件下载描述：UTF-8 BOM、与导入模板同列。 */
export function exportCsv(
  entity: ImportEntity,
  db: HouseDb,
  now: Date = new Date(),
): FileDownload {
  const { headers, rows } = buildCsvTable(db, entity);
  return {
    filename: `house-${entity}-${formatExportTimestamp(now)}.csv`,
    contentType: CSV_CONTENT_TYPE,
    content: serializeCsv(headers, rows),
  };
}
