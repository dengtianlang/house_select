import { canonicalizePitfallTags, canonicalizeSchoolRiskTags } from "./tags";
import type {
  ParsedCommunityFields,
  ParseEvidence,
  ParseRegexResult,
} from "./types";

const AI_EVIDENCE = "AI 深度提取（请核对原文）";

function take<T>(
  regexValue: T | undefined,
  llmValue: T | undefined,
  evidence: ParseEvidence,
  field: string,
): T | undefined {
  if (regexValue !== undefined) return regexValue;
  if (llmValue !== undefined) evidence[field] = AI_EVIDENCE;
  return llmValue;
}

/**
 * 正则结果与 LLM 结果互补合并：
 * - 确定性数值（价格、年份、容积率等）以 regex 为准；
 * - LLM 只补缺失文本字段；
 * - 标签映射回规范词表并取并集；
 * - 永不引入 `communityStars` / `comboRating`。
 */
export function mergeRegexAndLlm(
  regex: ParseRegexResult,
  llm: ParsedCommunityFields,
): ParseRegexResult {
  const evidence: ParseEvidence = { ...regex.evidence };
  const parsed: ParsedCommunityFields = {};

  parsed.name = take(regex.parsed.name, llm.name, evidence, "name");
  parsed.plateNameHint = take(
    regex.parsed.plateNameHint,
    llm.plateNameHint,
    evidence,
    "plateNameHint",
  );
  parsed.avgPriceSqm = take(
    regex.parsed.avgPriceSqm,
    llm.avgPriceSqm,
    evidence,
    "avgPriceSqm",
  );
  parsed.builtYear = take(
    regex.parsed.builtYear,
    llm.builtYear,
    evidence,
    "builtYear",
  );
  parsed.buildingType = take(
    regex.parsed.buildingType,
    llm.buildingType,
    evidence,
    "buildingType",
  );
  parsed.propertyType = take(
    regex.parsed.propertyType,
    llm.propertyType,
    evidence,
    "propertyType",
  );

  const qualityKeys = [
    "plotRatio",
    "parkingRatio",
    "propertyFee",
    "heatingType",
  ] as const;
  const mergedQuality: NonNullable<ParsedCommunityFields["qualityScores"]> = {};
  for (const key of qualityKeys) {
    const value = take(
      regex.parsed.qualityScores?.[key],
      llm.qualityScores?.[key],
      evidence,
      `qualityScores.${key}`,
    );
    if (value !== undefined) mergedQuality[key] = value as never;
  }
  if (Object.keys(mergedQuality).length > 0) {
    parsed.qualityScores = mergedQuality;
  }

  const schoolKeys = [
    "zoneName",
    "schoolsSummary",
    "policyNotes",
  ] as const;
  const mergedSchool: NonNullable<ParsedCommunityFields["schoolCard"]> = {};
  for (const key of schoolKeys) {
    const value = take(
      regex.parsed.schoolCard?.[key],
      llm.schoolCard?.[key],
      evidence,
      `schoolCard.${key}`,
    );
    if (value !== undefined) mergedSchool[key] = value;
  }

  const riskTags = canonicalizeSchoolRiskTags([
    ...(regex.parsed.schoolCard?.riskTags ?? []),
    ...(llm.schoolCard?.riskTags ?? []),
  ]);
  if (riskTags.length > 0) mergedSchool.riskTags = riskTags;
  if (Object.keys(mergedSchool).length > 0) parsed.schoolCard = mergedSchool;

  const pitfallTags = canonicalizePitfallTags([
    ...(regex.parsed.pitfallTags ?? []),
    ...(llm.pitfallTags ?? []),
  ]);
  if (pitfallTags.length > 0) parsed.pitfallTags = pitfallTags;

  parsed.nearestMetro = take(
    regex.parsed.nearestMetro,
    llm.nearestMetro,
    evidence,
    "nearestMetro",
  );

  const llmFilled = Object.keys(parsed).some(
    (key) => !(key in regex.parsed) && evidence[key] === AI_EVIDENCE,
  );

  return {
    parsed,
    listingHints: regex.listingHints,
    evidence,
    warnings: [
      ...regex.warnings,
      ...(llmFilled
        ? ["AI 深度提取已补全部分文本字段；价格等确定性数值以本地正则为准，请核对原文"]
        : []),
    ],
  };
}
