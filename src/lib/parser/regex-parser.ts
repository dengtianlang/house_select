import { extractBasicFields } from "./basic-fields";
import { normalizeText } from "./normalize";
import { extractPrice } from "./price";
import { extractNearestMetro, extractSchoolCard } from "./school-metro";
import { extractPitfallTags } from "./tags";
import type {
  ParsedCommunityFields,
  ParseEvidence,
  ParseRegexResult,
} from "./types";

export const NO_KEYWORD_WARNING =
  "未能从文本中识别出小区或价格信息，可手动补充或改用 AI 深度提取";

interface QualityExtraction {
  qualityScores?: NonNullable<ParsedCommunityFields["qualityScores"]>;
  evidence: ParseEvidence;
}

function extractQualityFields(text: string): QualityExtraction {
  const qualityScores: NonNullable<ParsedCommunityFields["qualityScores"]> = {};
  const evidence: ParseEvidence = {};

  const plotRatio =
    /容积率\s*[：:]?\s*(?:约为?|约|为)?\s*(\d+(?:\.\d+)?)/.exec(text);
  if (plotRatio !== null) {
    const value = Number(plotRatio[1]);
    if (value > 0 && value <= 20) {
      qualityScores.plotRatio = value;
      evidence["qualityScores.plotRatio"] = plotRatio[0];
    }
  }

  const parkingRatio =
    /车位(?:比|配比)\s*[：:]?\s*(?:1\s*[:：]\s*)?(\d+(?:\.\d+)?)/.exec(text);
  if (parkingRatio !== null) {
    const value = Number(parkingRatio[1]);
    if (value > 0 && value <= 10) {
      qualityScores.parkingRatio = value;
      evidence["qualityScores.parkingRatio"] = parkingRatio[0];
    }
  }

  const propertyFee =
    /(?:物业费|物业收费)\s*[：:]?\s*(\d+(?:\.\d+)?)\s*元\s*\/\s*㎡(?:\s*\/\s*月)?/.exec(
      text,
    ) ?? /(\d+(?:\.\d+)?)\s*元\s*\/\s*㎡\s*\/\s*月/.exec(text);
  if (propertyFee !== null) {
    const value = Number(propertyFee[1]);
    if (value > 0 && value <= 30) {
      qualityScores.propertyFee = value;
      evidence["qualityScores.propertyFee"] = propertyFee[0];
    }
  }

  const heating = /(?<!非)(集中供暖|市政供暖|自采暖|分户采暖)/.exec(text);
  if (heating !== null) {
    qualityScores.heatingType =
      heating[1] === "集中供暖" || heating[1] === "市政供暖"
        ? "集中供暖"
        : "自采暖";
    evidence["qualityScores.heatingType"] = heating[0];
  }

  if (Object.keys(qualityScores).length === 0) return { evidence: {} };
  return { qualityScores, evidence };
}

/**
 * 本地离线正则解析入口：零网络请求、零环境变量、零数据库依赖。
 * 所有路径均不生成 `qualityScores.communityStars` / `schoolCard.comboRating`。
 */
export function parseRegexText(rawText: string): ParseRegexResult {
  const text = normalizeText(rawText);

  if (text.length === 0) {
    return {
      parsed: {},
      listingHints: {},
      evidence: {},
      warnings: [NO_KEYWORD_WARNING],
    };
  }

  const price = extractPrice(text);
  const basic = extractBasicFields(text);
  const pitfalls = extractPitfallTags(text);
  const school = extractSchoolCard(text);
  const metro = extractNearestMetro(text);
  const quality = extractQualityFields(text);

  const parsed: ParsedCommunityFields = { ...basic.fields };
  if (price.avgPriceSqm !== undefined) parsed.avgPriceSqm = price.avgPriceSqm;
  if (quality.qualityScores !== undefined) parsed.qualityScores = quality.qualityScores;
  if (school.schoolCard !== undefined) parsed.schoolCard = school.schoolCard;
  if (pitfalls.tags.length > 0) parsed.pitfallTags = pitfalls.tags;
  if (metro.nearestMetro !== undefined) parsed.nearestMetro = metro.nearestMetro;

  const evidence: ParseEvidence = {
    ...price.evidence,
    ...basic.evidence,
    ...quality.evidence,
    ...school.evidence,
    ...pitfalls.evidence,
    ...metro.evidence,
  };

  const warnings = [...price.warnings];
  const hasSignal =
    Object.keys(parsed).length > 0 || Object.keys(price.listingHints).length > 0;

  if (!hasSignal) {
    return {
      parsed: {},
      listingHints: {},
      evidence: {},
      warnings: [NO_KEYWORD_WARNING],
    };
  }

  return {
    parsed,
    listingHints: price.listingHints,
    evidence,
    warnings,
  };
}
