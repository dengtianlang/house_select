import * as XLSX from "xlsx";

/** UTF-8 BOM 字符。 */
export const BOM = "﻿";

export const WGS84_BEIJING = { lng: 116.397428, lat: 39.90923 }; // 天安门 WGS-84
export const GCJ02_BEIJING = { lng: 116.403662, lat: 39.915239 }; // 对应 GCJ-02 参考值
export const BD09_BEIJING = { lng: 116.410244, lat: 39.916244 }; // 粗参考值，仅作样例
export const OUT_OF_BOUNDS = { lng: 121.47, lat: 31.23 }; // 上海

/** 合法板块 CSV：BOM + 中文列名 + 2 行数据（CRLF 换行）。 */
export const PLATE_CSV_SAMPLE =
  BOM +
  [
    [
      "名称",
      "行政区",
      "中心经度",
      "中心纬度",
      "坐标系",
      "均价",
      "产业轨道星级",
      "产业依据",
      "流动性星级",
      "流动性依据",
      "学区片区",
      "小升初组合星级",
      "学区风险标签",
      "代表学校",
      "学区政策备注",
      "板块标签",
    ].join(","),
    [
      "望京",
      "朝阳",
      "116.472",
      "39.998",
      "gcj02",
      "95000",
      "4",
      "望京商圈产业与多条地铁线路支撑",
      "4",
      "次新供应有限，流动性稳健",
      "望京片区",
      "4",
      "稳健多校派位",
      "北京二中朝阳学校",
      "多校划片以当年政策为准",
      "产业强|地铁多",
    ].join(","),
    [
      "管庄",
      "朝阳",
      "116.6",
      "39.92",
      "",
      "52000",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ].join(","),
  ].join("\r\n");

/** 合法小区 CSV：BOM + 规范列名；1 行 wgs84 坐标 + 1 行仅极简必填。 */
export const COMMUNITY_CSV_SAMPLE =
  BOM +
  [
    [
      "name",
      "plate_name",
      "district_name",
      "is_benchmark",
      "lng",
      "lat",
      "coord_system",
      "avg_price_sqm",
      "built_year",
      "building_type",
      "property_type",
      "community_stars",
      "community_rationale",
      "plot_ratio",
      "parking_ratio",
      "property_fee",
      "heating_type",
      "school_zone_name",
      "school_combo_rating",
      "school_risk_tags",
      "school_schools_summary",
      "school_policy_notes",
      "pitfall_tags",
    ].join(","),
    [
      "融科橄榄城",
      "望京",
      "朝阳",
      "true",
      String(WGS84_BEIJING.lng),
      String(WGS84_BEIJING.lat),
      "wgs84",
      "96000",
      "2006",
      "板楼",
      "商品房",
      "5",
      "社区品质良好，物业管理规范",
      "2.5",
      "1.2",
      "4.5",
      "集中供暖",
      "望京片区",
      "4",
      "稳健多校派位",
      "北京二中朝阳学校",
      "多校划片以当年政策为准",
      "无硬伤",
    ].join(","),
    [
      "极简小区",
      "管庄",
      "",
      "",
      "",
      "",
      "",
      "75000",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ].join(","),
  ].join("\n");

/** 含错误的小区 CSV：均价 <= 0、星级无依据、越界坐标。 */
export const COMMUNITY_CSV_WITH_ERRORS =
  BOM +
  [
    [
      "name",
      "plate_name",
      "district_name",
      "is_benchmark",
      "lng",
      "lat",
      "coord_system",
      "avg_price_sqm",
      "built_year",
      "building_type",
      "property_type",
      "community_stars",
      "community_rationale",
      "plot_ratio",
      "parking_ratio",
      "property_fee",
      "heating_type",
      "school_zone_name",
      "school_combo_rating",
      "school_risk_tags",
      "school_schools_summary",
      "school_policy_notes",
      "pitfall_tags",
    ].join(","),
    [
      "错误均价小区",
      "望京",
      "",
      "",
      "",
      "",
      "",
      "0",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ].join(","),
    [
      "星级无依据小区",
      "望京",
      "",
      "",
      "",
      "",
      "",
      "80000",
      "",
      "",
      "",
      "5",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ].join(","),
    [
      "越界坐标小区",
      "望京",
      "",
      "",
      String(OUT_OF_BOUNDS.lng),
      String(OUT_OF_BOUNDS.lat),
      "gcj02",
      "80000",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ].join(","),
  ].join("\n");

/** 文本 → 上传用字节（UTF-8）。 */
export function textToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * 生成 .xlsx 字节（首个工作表名为“数据”）。
 * headers 为列名，rows 为二维数组；返回普通 Uint8Array（非仅 Buffer 类型）。
 */
export function buildXlsxBytes(
  headers: string[],
  rows: Array<Array<string | number | boolean | null>>,
): Uint8Array {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  XLSX.utils.book_append_sheet(workbook, worksheet, "数据");

  const output = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Uint8Array;

  return new Uint8Array(output);
}
