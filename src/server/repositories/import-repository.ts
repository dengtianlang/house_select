import { eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  communities,
  districts,
  plates,
  type CommunityRow,
  type DistrictRow,
  type PlateRow,
} from "../../lib/db/schema";
import { listDistrictRows } from "./plate-repository";

/** 板块解析候选：板块行 + 所属行政区名称，供导入时消歧展示。 */
export interface PlateCandidate {
  plate: PlateRow;
  districtName: string;
}

/** 判断字符串是否为纯 ASCII（不含任何码点大于 127 的字符）。 */
function isPureAscii(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 127) {
      return false;
    }
  }
  return true;
}

/**
 * 名称匹配规则：先 trim；若两侧 trim 后都是纯 ASCII，则大小写不敏感；
 * 否则（如中文名称）在 trim 后精确比较。
 */
export function namesEqual(a: string, b: string): boolean {
  const left = a.trim();
  const right = b.trim();
  if (isPureAscii(left) && isPureAscii(right)) {
    return left.toLowerCase() === right.toLowerCase();
  }
  return left === right;
}

/** 按名称查找行政区，返回首个匹配项（按行政区名称升序保证确定性）。 */
export function findDistrictByName(
  db: HouseDb,
  name: string,
): DistrictRow | undefined {
  return listDistrictRows(db).find((row) => namesEqual(row.name, name));
}

/** 按板块名称查找候选板块，inner join 行政区并附带行政区名称。 */
export function listPlateCandidatesByName(
  db: HouseDb,
  name: string,
): PlateCandidate[] {
  return db
    .select({ plate: plates, districtName: districts.name })
    .from(plates)
    .innerJoin(districts, eq(plates.districtId, districts.id))
    .all()
    .filter((item) => namesEqual(item.plate.name, name))
    .sort((a, b) => {
      // 纯码点比较与 SQLite BINARY 排序一致，避免依赖运行环境 locale。
      if (a.districtName !== b.districtName) {
        return a.districtName < b.districtName ? -1 : 1;
      }
      if (a.plate.name !== b.plate.name) {
        return a.plate.name < b.plate.name ? -1 : 1;
      }
      return 0;
    });
}

/** 在指定行政区内按名称查找板块（用于跨区重名时按 district_name 消歧）。 */
export function findPlateByDistrictAndName(
  db: HouseDb,
  districtId: string,
  name: string,
): PlateRow | undefined {
  return db
    .select()
    .from(plates)
    .where(eq(plates.districtId, districtId))
    .all()
    .find((row) => namesEqual(row.name, name));
}

/** 在指定板块内按名称查找小区（导入按 plate_name + name 唯一键匹配）。 */
export function findCommunityForImport(
  db: HouseDb,
  plateId: string,
  name: string,
): CommunityRow | undefined {
  return db
    .select()
    .from(communities)
    .where(eq(communities.plateId, plateId))
    .all()
    .find((row) => namesEqual(row.name, name));
}

/** 新建板块行。 */
export function insertPlateRow(
  db: HouseDb,
  values: typeof plates.$inferInsert,
): PlateRow {
  return db.insert(plates).values(values).returning().all()[0];
}

/** 更新板块行，自动刷新 updated_at。 */
export function updatePlateRow(
  db: HouseDb,
  id: string,
  values: Partial<typeof plates.$inferInsert>,
): PlateRow | undefined {
  return db
    .update(plates)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(plates.id, id))
    .returning()
    .all()[0];
}
