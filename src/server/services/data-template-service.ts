import { getColumns } from "../../lib/io/columns";
import type {
  ImportEntity,
  TableCell,
  TemplateDescriptor,
  TemplateFormat,
} from "../../lib/io/contracts";
import { serializeCsv } from "../io/csv";
import { serializeXlsx } from "../io/xlsx";

/** 各规范列的字段说明（XLSX 第二个 sheet 使用）。 */
const FIELD_NOTES: Record<string, string> = {
  name: "板块/小区名称；小区按“所属板块 + 名称”识别唯一键",
  district_name: "行政区名称，如 朝阳；板块唯一键为“行政区 + 名称”",
  center_lng: "板块中心经度（默认 GCJ-02）",
  center_lat: "板块中心纬度（默认 GCJ-02）",
  coord_system: "坐标系：gcj02 / wgs84 / bd09；导入时统一转换为 GCJ-02",
  avg_price_sqm: "挂牌均价（元/平方米，正整数）",
  industry_transit_stars: "产业吸附与轨道星级 1–5（需同时填写产业依据）",
  industry_transit_rationale: "产业与轨道的文字依据",
  liquidity_supply_stars: "二手流动性与新房分流星级 1–5（需同时填写依据）",
  liquidity_supply_rationale: "流动性与供应的文字依据",
  school_zone_name: "学区片区名称",
  school_combo_rating: "小升初组合星级 1–5",
  school_risk_tags: "学区风险标签；填“无硬伤”表示显式清空",
  school_schools_summary: "代表学校备忘",
  school_policy_notes: "学区政策备注",
  tags: "板块标签，多个用 | 分隔；填“无硬伤”表示显式清空",
  plate_name: "小区所属板块名称；跨区重名时需补充 district_name",
  is_benchmark: "是否标杆小区：是/否、true/false",
  lng: "小区经度（可选；缺省时补全回退板块中心）",
  lat: "小区纬度（可选；缺省时补全回退板块中心）",
  built_year: "建成年份，如 2010",
  building_type: "建筑类型，如 板楼/塔楼",
  property_type: "产权类型，如 商品房/公房",
  community_stars: "社区品质星级 1–5（需同时填写社区品质依据）",
  community_rationale: "社区品质的文字依据",
  plot_ratio: "容积率",
  parking_ratio: "车位比",
  property_fee: "物业费（元/㎡·月）",
  heating_type: "供暖方式，如 集中供暖",
  pitfall_tags: "避坑硬伤标签；留空保留原值，填“无硬伤”表示显式清空",
};

/** 模板示例行：满足校验要求，可直接作为格式参考。 */
const SAMPLE_ROWS: Record<ImportEntity, Record<string, TableCell>> = {
  plates: {
    name: "示例板块",
    district_name: "朝阳",
    center_lng: 116.48,
    center_lat: 39.99,
    coord_system: "gcj02",
    avg_price_sqm: 80000,
    industry_transit_stars: 4,
    industry_transit_rationale: "示例：产业园与地铁线路支撑",
    liquidity_supply_stars: 4,
    liquidity_supply_rationale: "示例：次新供应有限，流动性稳健",
    school_zone_name: "示例片区",
    school_combo_rating: 4,
    school_risk_tags: "稳健多校派位",
    school_schools_summary: "示例学校",
    school_policy_notes: "以当年政策为准",
    tags: "示例标签",
  },
  communities: {
    name: "示例小区",
    plate_name: "望京",
    district_name: "朝阳",
    is_benchmark: true,
    lng: 116.47,
    lat: 39.99,
    coord_system: "gcj02",
    avg_price_sqm: 90000,
    built_year: 2010,
    building_type: "板楼",
    property_type: "商品房",
    community_stars: 4,
    community_rationale: "示例：社区成熟，物业维护良好",
    plot_ratio: 2.5,
    parking_ratio: 1.2,
    property_fee: 4.5,
    heating_type: "集中供暖",
    school_zone_name: "望京片区",
    school_combo_rating: 4,
    school_risk_tags: "稳健多校派位",
    school_schools_summary: "示例学校",
    school_policy_notes: "以当年政策为准",
    pitfall_tags: "无硬伤",
  },
};

const CSV_CONTENT_TYPE = "text/csv; charset=utf-8";
const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function templateFilename(
  entity: ImportEntity,
  format: TemplateFormat,
): string {
  return `house-${entity}-template.${format}`;
}

/**
 * 生成导入模板：
 * - CSV：UTF-8 BOM + 规范列名 + 一条示例行；
 * - XLSX：`数据` sheet（规范列名 + 示例行）+ `字段说明` sheet。
 */
export function getImportTemplate(
  entity: ImportEntity,
  format: TemplateFormat,
): TemplateDescriptor {
  const columns = getColumns(entity);
  const headers = columns.map((column) => column.key);
  const sample = SAMPLE_ROWS[entity];
  const row = headers.map((header) => sample[header] ?? "");

  if (format === "xlsx") {
    const content = serializeXlsx({
      headers,
      rows: [row],
      sheetName: "数据",
      fieldNotes: columns.map((column) => ({
        field: column.key,
        note: FIELD_NOTES[column.key] ?? column.header,
      })),
    });

    return {
      entity,
      format,
      filename: templateFilename(entity, format),
      contentType: XLSX_CONTENT_TYPE,
      content,
    };
  }

  return {
    entity,
    format,
    filename: templateFilename(entity, format),
    contentType: CSV_CONTENT_TYPE,
    content: serializeCsv(headers, [row]),
  };
}
