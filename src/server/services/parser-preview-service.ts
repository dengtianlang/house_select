import type { HouseDb } from "../../lib/db/client";
import type { CommunityRow, PlateRow } from "../../lib/db/schema";
import type {
  MetroCacheSnapshot,
  ParsePreviewResponse,
  ParseRegexResult,
} from "../../lib/parser/types";
import { parseRegexText } from "../../lib/parser/regex-parser";
import { mergeRegexAndLlm } from "../../lib/parser/merge";
import { buildDiffFields } from "../../lib/parser/diff-engine";
import type { PreviewRequestInput } from "../../lib/validation/parser";
import { LlmDegradeError, extractWithLlm } from "../llm/client";
import { findPlateRow } from "../repositories/plate-repository";
import { findCommunityRow } from "../repositories/community-repository";
import {
  findCommunityByPlateAndName,
  findCommunityRowsByName,
  findGeoCacheRowForCommunity,
  findPlateRowsByHint,
  getDefaultWorkplaceHash,
  toExistingCommunitySnapshot,
} from "../repositories/parser-repository";

function toResolvedPlate(
  row: PlateRow | undefined,
): ParsePreviewResponse["resolvedPlate"] {
  return row === undefined
    ? null
    : { id: row.id, name: row.name, districtId: row.districtId };
}

function toMatchedCommunity(
  row: CommunityRow | undefined,
): ParsePreviewResponse["matchedCommunity"] {
  return row === undefined
    ? null
    : { id: row.id, name: row.name, dataSource: row.dataSource };
}

function metroSnapshotFor(
  db: HouseDb,
  communityId: string | undefined,
): MetroCacheSnapshot | null {
  if (communityId === undefined) return null;
  const hash = getDefaultWorkplaceHash(db);
  if (hash === null) return null;
  const row = findGeoCacheRowForCommunity(db, communityId, hash);
  if (row === undefined) return null;
  const source =
    row.source === "amap" || row.source === "manual" ? row.source : "fallback";
  return { nearestMetro: row.nearestMetro, source };
}

/**
 * 只读预览：解析 → 板块/小区匹配 → 字段级 Diff。
 * 本服务只执行查询，任何情况下都不写库。
 */
export async function buildParsePreview(
  input: PreviewRequestInput,
  db: HouseDb,
): Promise<ParsePreviewResponse> {
  const regex = parseRegexText(input.rawText);
  let extraction: ParseRegexResult = regex;
  let engineUsed: "regex" | "llm" = "regex";
  let degradedFromLlm = false;
  let degradeReason: string | null = null;
  const warnings = [...regex.warnings];

  if (input.mode === "llm") {
    try {
      const llm = await extractWithLlm(input.rawText);
      extraction = mergeRegexAndLlm(regex, llm);
      engineUsed = "llm";
    } catch (error) {
      degradedFromLlm = true;
      degradeReason =
        error instanceof LlmDegradeError
          ? error.reason
          : "AI 深度提取失败，已降级为本地正则解析";
      warnings.push(`AI 深度提取不可用：${degradeReason}`);
    }
  }

  const name = (input.nameOverride?.trim() || extraction.parsed.name || "").trim();
  const resolvedName = name.length > 0 ? name : undefined;

  let resolvedPlateRow: PlateRow | undefined;
  let matchedCommunityRow: CommunityRow | undefined;

  const plateIdHint = input.plateIdHint?.trim();
  const hasPlateIdHint = plateIdHint !== undefined && plateIdHint.length > 0;
  if (hasPlateIdHint) {
    resolvedPlateRow = findPlateRow(db, plateIdHint);
    if (resolvedPlateRow === undefined) {
      warnings.push("指定的目标板块不存在，请重新选择");
    }
  } else if (extraction.parsed.plateNameHint !== undefined) {
    const candidates = findPlateRowsByHint(
      db,
      extraction.parsed.plateNameHint,
    );
    if (candidates.length === 1) {
      resolvedPlateRow = candidates[0];
    } else if (candidates.length > 1) {
      warnings.push(
        `板块名称“${extraction.parsed.plateNameHint}”存在歧义（匹配 ${candidates.length} 个），请手动选择板块`,
      );
    } else {
      warnings.push(
        `未能匹配板块“${extraction.parsed.plateNameHint}”，请手动选择板块`,
      );
    }
  }

  if (!hasPlateIdHint && resolvedPlateRow === undefined && resolvedName !== undefined) {
    const sameName = findCommunityRowsByName(db, resolvedName);
    if (sameName.length === 1) {
      matchedCommunityRow = sameName[0];
      resolvedPlateRow = findPlateRow(db, sameName[0]!.plateId);
      warnings.push("已按全库唯一同名小区预选所属板块，请确认");
    } else if (sameName.length > 1) {
      warnings.push("全库存在多个同名小区，请手动选择目标板块");
    }
  }

  if (
    matchedCommunityRow === undefined &&
    resolvedPlateRow !== undefined &&
    resolvedName !== undefined
  ) {
    matchedCommunityRow = findCommunityByPlateAndName(
      db,
      resolvedPlateRow.id,
      resolvedName,
    );
  }

  // 跨板块直接命中既有小区（例如用户切换板块后仍有同名记录）时，也保持更新语义。
  if (
    !hasPlateIdHint &&
    matchedCommunityRow === undefined &&
    resolvedName !== undefined
  ) {
    const candidates = findCommunityRowsByName(db, resolvedName);
    if (candidates.length === 1 && resolvedPlateRow === undefined) {
      matchedCommunityRow = candidates[0];
      resolvedPlateRow = findPlateRow(db, candidates[0]!.plateId);
    }
  }

  const snapshot =
    matchedCommunityRow === undefined
      ? null
      : toExistingCommunitySnapshot(matchedCommunityRow);
  const metroSnapshot = metroSnapshotFor(
    db,
    matchedCommunityRow === undefined ? undefined : matchedCommunityRow.id,
  );
  const diffFields = buildDiffFields(extraction.parsed, snapshot, metroSnapshot);

  if (resolvedName === undefined) {
    warnings.push("未识别出小区名称，请在预览中手动补充");
  }
  if (resolvedPlateRow === undefined) {
    warnings.push("未能确定所属板块，请在预览中选择目标板块");
  }
  if (extraction.parsed.avgPriceSqm === undefined) {
    warnings.push("未识别出小区均价；新建小区必须补充均价后才能提交");
  }

  return {
    engineUsed,
    degradedFromLlm,
    degradeReason,
    resolvedPlate: toResolvedPlate(resolvedPlateRow),
    matchedCommunity: toMatchedCommunity(matchedCommunityRow),
    targetMode: matchedCommunityRow === undefined ? "create" : "update",
    parsed: {
      ...extraction.parsed,
      ...(resolvedPlateRow === undefined
        ? {}
        : { plateIdHint: resolvedPlateRow.id }),
    },
    listingHints: extraction.listingHints,
    evidence: extraction.evidence,
    diffFields,
    warnings,
  };
}
