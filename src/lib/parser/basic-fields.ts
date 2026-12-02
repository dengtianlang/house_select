import type { ParsedCommunityFields, ParseEvidence } from "./types";

/** 内置北京常见板块别名：仅用于文本提示，最终板块解析由服务端按库内名称匹配。 */
const PLATE_ALIASES = [
  "运河核心区",
  "新华大街",
  "物资学院",
  "酒仙桥",
  "太阳宫",
  "青年路",
  "来广营",
  "百子湾",
  "亚运村",
  "和平里",
  "崇文门",
  "广渠门",
  "东直门",
  "北新桥",
  "九棵树",
  "望京",
  "将台",
  "朝青",
  "北苑",
  "常营",
  "管庄",
  "双井",
  "安贞",
  "草房",
  "梨园",
  "清河",
  "上地",
  "丽泽",
  "亦庄",
] as const;

const NEGATIVE_PREFIX = /(?:非|不是|不算|无|没有|避免|远离)/;

const NAME_SUFFIX = /(?:小区详情|详情页|详情|简介|页面|信息)$/;
const NAME_NOISE = /(?:明天|今天|开会|注意|提醒|通知|微信|朋友圈|转发|详情)/;
const NAME_BLOCKLIST =
  /^(?:纯板楼|板楼|塔楼|板塔结合|商品房|公房|经济适用房|均价|总价|面积|学区|地铁|小区|房源|详情)$/;

function isNegatedAt(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 6), index);
  return NEGATIVE_PREFIX.test(window);
}

function hasPositiveKeyword(text: string, keyword: string): boolean {
  const pattern = new RegExp(keyword, "g");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (!isNegatedAt(text, match.index)) return true;
  }
  return false;
}

export function detectPlateAlias(text: string): string | undefined {
  for (const alias of PLATE_ALIASES) {
    if (text.includes(alias)) return alias;
  }
  return undefined;
}

function looksLikeName(candidate: string): boolean {
  if (candidate.length < 2 || candidate.length > 30) return false;
  if (/[0-9０-９]/.test(candidate)) return false;
  if (/万|元|㎡|号线|室|厅|年|米|满五|满二/.test(candidate)) return false;
  if (NAME_NOISE.test(candidate)) return false;
  if (NAME_BLOCKLIST.test(candidate)) return false;
  return true;
}

function cleanCandidate(raw: string): string | undefined {
  const cleaned = raw
    .replace(/^(?:[·•\-—\s]{0,6})(?:【|\[|「)?/, "")
    .replace(/(?:】|\]|」)$/, "")
    .replace(/（[^）]{0,20}）$|\([^)]{0,20}\)$/, "")
    .replace(NAME_SUFFIX, "")
    .trim();
  return looksLikeName(cleaned) ? cleaned : undefined;
}

function hasNameContext(text: string): boolean {
  return (
    detectPlateAlias(text) !== undefined ||
    /\d+(?:\.\d+)?\s*万|元\s*\/\s*㎡|㎡|建成|竣工|交房/.test(text) ||
    /板楼|塔楼|板塔结合|商品房|公房|经济适用房|经适房|回迁房|央产房|两限房/.test(text)
  );
}

function extractName(text: string): string | undefined {
  const labeled =
    /(?:小区名称|楼盘名称|社区名称|项目名称|小区名)[：:]\s*([^，,。；;\n]{2,30})/.exec(
      text,
    ) ?? /(?:小区|楼盘|社区)[：:]\s*([^，,。；;\n]{2,30})/.exec(text);
  if (labeled !== null) {
    const candidate = cleanCandidate(labeled[1]!);
    if (candidate !== undefined) return candidate;
  }

  const bracketed = /^(?:【|\[|「)([^】\]」]{2,30})(?:】|\]|」)/.exec(text.trim());
  if (bracketed !== null) {
    const candidate = cleanCandidate(bracketed[1]!);
    if (candidate !== undefined) return candidate;
  }

  if (!hasNameContext(text)) return undefined;

  const head = text.split("\n")[0]!.trim().replace(/^[·•\-—*\s【\[（(]+/, "");
  const firstToken = /^([^\s，,。；;、：:|/（(【\[「]{2,30})/.exec(head)?.[1];
  if (firstToken === undefined) return undefined;

  const cleaned = cleanCandidate(firstToken);
  if (cleaned === undefined) return undefined;

  // 若首词只是板块别名（如“望京 融科橄榄城 9.6万/平”），取下一个词作为小区名。
  if (PLATE_ALIASES.includes(cleaned as (typeof PLATE_ALIASES)[number])) {
    const rest = head.slice(firstToken.length).trim();
    const secondToken = /^([^\s，,。；;、：:|/（(【\[「]{2,30})/.exec(rest)?.[1];
    if (secondToken !== undefined) {
      const second = cleanCandidate(secondToken);
      if (second !== undefined) return second;
    }
    return undefined;
  }

  return cleaned;
}

function extractBuiltYear(text: string): { value?: number; evidence?: string } {
  const explicitPatterns = [
    /(?:建成|竣工|交房|建于|建成年份|竣工年份|落成|入住)[^0-9]{0,6}(\d{4})/,
    /(\d{4})\s*年\s*(?:建成|竣工|交房|入住|落成|建的|建)/,
  ];
  for (const pattern of explicitPatterns) {
    const match = pattern.exec(text);
    if (match !== null) {
      const year = Number(match[1]);
      if (year >= 1900 && year <= 2100) {
        return { value: year, evidence: match[0] };
      }
    }
  }

  const fallback = /(?:19[5-9]\d|20[0-2]\d)\s*年(?![0-9号月日])/g;
  const match = fallback.exec(text);
  if (match !== null) {
    return { value: Number(match[0].replace(/\s*年.*/, "")), evidence: match[0] };
  }
  return {};
}

function extractBuildingType(text: string): { value?: string; evidence?: string } {
  if (text.includes("板塔结合")) {
    return { value: "板塔结合", evidence: "板塔结合" };
  }
  const hasBan = hasPositiveKeyword(text, "板楼");
  const hasTa = hasPositiveKeyword(text, "塔楼");
  if (hasBan && hasTa) return { value: "板塔结合", evidence: "板楼/塔楼" };
  if (hasBan) return { value: "板楼", evidence: "板楼" };
  if (hasTa) return { value: "塔楼", evidence: "塔楼" };
  return {};
}

function extractPropertyType(text: string): { value?: string; evidence?: string } {
  const match =
    /(?:已购公房|房改房|央产房|公房|商品房|经济适用房|经适房|回迁房|两限房)/.exec(
      text,
    );
  if (match === null) return {};
  const raw = match[0];
  let value = "公房";
  if (raw === "商品房") value = "商品房";
  else if (raw === "经济适用房" || raw === "经适房") value = "经济适用房";
  else if (raw === "央产房") value = "央产房";
  else if (raw === "回迁房") value = "回迁房";
  else if (raw === "两限房") value = "两限房";
  return { value, evidence: raw };
}

export interface BasicFieldsExtraction {
  fields: Pick<
    ParsedCommunityFields,
    | "name"
    | "plateNameHint"
    | "builtYear"
    | "buildingType"
    | "propertyType"
  >;
  evidence: ParseEvidence;
}

/** 抽取基础标识与建筑品质字段；未提及的字段保持 undefined，不填假默认值。 */
export function extractBasicFields(text: string): BasicFieldsExtraction {
  const fields: BasicFieldsExtraction["fields"] = {};
  const evidence: ParseEvidence = {};

  const name = extractName(text);
  if (name !== undefined) {
    fields.name = name;
    evidence.name = name;
  }

  const plateNameHint = detectPlateAlias(text);
  if (plateNameHint !== undefined) {
    fields.plateNameHint = plateNameHint;
    evidence.plateNameHint = plateNameHint;
  }

  const builtYear = extractBuiltYear(text);
  if (builtYear.value !== undefined) {
    fields.builtYear = builtYear.value;
    evidence.builtYear = builtYear.evidence ?? String(builtYear.value);
  }

  const buildingType = extractBuildingType(text);
  if (buildingType.value !== undefined) {
    fields.buildingType = buildingType.value;
    evidence.buildingType = buildingType.evidence ?? buildingType.value;
  }

  const propertyType = extractPropertyType(text);
  if (propertyType.value !== undefined) {
    fields.propertyType = propertyType.value;
    evidence.propertyType = propertyType.evidence ?? propertyType.value;
  }

  return { fields, evidence };
}
