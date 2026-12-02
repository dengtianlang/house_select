import type { ListingHints, ParseEvidence } from "./types";

export interface PriceExtraction {
  avgPriceSqm?: number;
  derivedFromListing: boolean;
  listingHints: ListingHints;
  evidence: ParseEvidence;
  warnings: string[];
}

interface NumericMatch {
  value: number;
  text: string;
  index: number;
}

/** 直接单价：`8.5万/㎡`、`8.5w/平`、`85000元/㎡`、`均价9.2万`。 */
const DIRECT_WAN = /(\d+(?:\.\d+)?)\s*万\s*\/\s*(?:㎡|平)/g;
const DIRECT_YUAN = /(\d{4,6})\s*元\s*\/\s*(?:㎡|平)/g;
const AVG_WAN = /(?:均价|单价|每平)\s*(?:约为?|约)?\s*(\d+(?:\.\d+)?)\s*万(?!\s*\/)/g;

/** 总价：`623万`、`620万元`；排除 `8.5万/㎡` 与 `均价9.2万`。 */
const TOTAL_WAN = /(\d{2,5}(?:\.\d+)?)\s*万(?:元)?(?!\s*\/)/g;

/** 面积：`89㎡`、`89平米`（归一化后为 ㎡）；排除 `2室1厅`、`600米`。 */
const AREA = /(\d{1,3}(?:\.\d+)?)\s*(?:㎡|平)(?!米)/g;

const LAYOUT = /(\d{1,2}室\d{1,2}厅(?:\d{1,2}卫)?)/;

/** 房源交易税费标签：规范输出，仅用于预览摘要；更具体的标签优先，避免重复。 */
function extractTradeTags(text: string): string[] {
  const tags: string[] = [];
  if (/满五唯一|满5唯一/.test(text)) tags.push("满五唯一");
  else if (/满五|满5年/.test(text)) tags.push("满五");

  if (/满二唯一|满2唯一/.test(text)) tags.push("满二唯一");
  else if (/不满二|不满2年/.test(text)) tags.push("不满二");
  else if (/满二|满2年/.test(text)) tags.push("满二");

  if (/唯一住房/.test(text)) tags.push("唯一住房");
  return tags;
}

function collect(pattern: RegExp, text: string, mapper: (raw: string) => number) {
  const matches: NumericMatch[] = [];
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const value = mapper(match[1] ?? "");
    if (Number.isFinite(value)) {
      matches.push({ value, text: match[0], index: match.index });
    }
  }
  return matches;
}

function distinctValues(matches: NumericMatch[]): number[] {
  return [...new Set(matches.map((item) => item.value))];
}

function formatWan(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

/** 抽取直接单价、总价/面积反推与房源参考摘要。 */
export function extractPrice(text: string): PriceExtraction {
  const evidence: ParseEvidence = {};
  const warnings: string[] = [];
  const listingHints: ListingHints = {};

  const wanMatches = collect(DIRECT_WAN, text, (raw) => Math.round(Number(raw) * 10000));
  const yuanMatches = collect(DIRECT_YUAN, text, (raw) => Number(raw));
  const avgWanMatches = collect(AVG_WAN, text, (raw) => Math.round(Number(raw) * 10000));

  // 直接单价优先：按出现位置选取第一个，多值仅提示不自动决策。
  const directAll = [...wanMatches, ...yuanMatches, ...avgWanMatches]
    .filter((item) => item.value > 0)
    .sort((a, b) => a.index - b.index);
  const directValues = distinctValues(directAll);
  let avgPriceSqm: number | undefined;
  if (directAll.length > 0) {
    avgPriceSqm = directAll[0]!.value;
    evidence.avgPriceSqm = directAll[0]!.text;
    if (directValues.length > 1) {
      warnings.push("文本包含多个单价，已采用第一个，请核对");
    }
  }

  // 总价与面积仅进入 listingHints，用来反推参考均价。
  const totalMatches = collect(TOTAL_WAN, text, (raw) => Number(raw)).filter((item) => {
    const left = text.slice(Math.max(0, item.index - 8), item.index);
    return !/(?:均价|单价|每平)/.test(left);
  });
  const areaMatches = collect(AREA, text, (raw) => Number(raw)).filter(
    (item) => item.value >= 10 && item.value <= 5000,
  );

  const totalValues = distinctValues(totalMatches);
  const areaValues = distinctValues(areaMatches);
  if (totalMatches.length > 0) {
    listingHints.totalPriceWan = totalMatches[0]!.value;
    evidence["listingHints.totalPriceWan"] = totalMatches[0]!.text;
  }
  if (areaMatches.length > 0) {
    listingHints.areaSqm = areaMatches[0]!.value;
    evidence["listingHints.areaSqm"] = areaMatches[0]!.text;
  }

  const layout = LAYOUT.exec(text);
  if (layout !== null) {
    listingHints.layout = layout[1];
    evidence["listingHints.layout"] = layout[0];
  }

  const tradeTags = extractTradeTags(text);
  if (tradeTags.length > 0) {
    listingHints.tradeTags = tradeTags;
    evidence["listingHints.tradeTags"] = tradeTags.join("、");
  }

  let derivedFromListing = false;
  if (avgPriceSqm === undefined) {
    if (
      totalValues.length === 1 &&
      areaValues.length === 1 &&
      totalValues[0]! > 0 &&
      areaValues[0]! > 0
    ) {
      const totalWan = totalValues[0]!;
      const areaSqm = areaValues[0]!;
      avgPriceSqm = Math.round((totalWan * 10000) / areaSqm);
      derivedFromListing = true;
      listingHints.derivedAvgPriceFormula = `${formatWan(totalWan)}万 ÷ ${formatWan(
        areaSqm,
      )}㎡ ≈ ${avgPriceSqm.toLocaleString("en-US")}元/㎡`;
      evidence["listingHints.derivedAvgPriceFormula"] =
        listingHints.derivedAvgPriceFormula;
    } else if (
      totalValues.length > 1 ||
      (totalValues.length === 1 && areaValues.length > 1)
    ) {
      warnings.push("文本包含多组总价/面积，未自动反推均价，请手动补充或核对");
    }
  }

  return { avgPriceSqm, derivedFromListing, listingHints, evidence, warnings };
}
