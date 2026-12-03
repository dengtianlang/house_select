import { z } from "zod";
import type { ParsedCommunityFields } from "../../lib/parser/types";

function nullishToUndefined(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

function preprocessOptionalString(maxLen: number) {
  return z.preprocess(
    nullishToUndefined,
    z.string().trim().min(1).max(maxLen).optional(),
  );
}

function preprocessAvgPrice(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "number") {
    return Number.isFinite(cleaned) ? Math.round(cleaned) : cleaned;
  }
  if (typeof cleaned === "string") {
    const text = cleaned.replace(/,/g, "").trim();
    const wanMatch = /(\d+(?:\.\d+)?)\s*[万wW]/.exec(text);
    if (wanMatch !== null) {
      return Math.round(Number(wanMatch[1]) * 10_000);
    }
    const yuanMatch = /^(\d+(?:\.\d+)?)\s*(?:元.*)?$/.exec(text);
    if (yuanMatch !== null) {
      return Math.round(Number(yuanMatch[1]));
    }
    return undefined;
  }
  return cleaned;
}

function preprocessBuiltYear(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "number") {
    return Number.isFinite(cleaned) ? Math.trunc(cleaned) : cleaned;
  }
  if (typeof cleaned === "string") {
    const match = /(\d{4})/.exec(cleaned);
    return match !== null ? Number(match[1]) : undefined;
  }
  return cleaned;
}

function preprocessOptionalFloat(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "number") {
    return Number.isFinite(cleaned) && cleaned >= 0 ? cleaned : undefined;
  }
  if (typeof cleaned === "string") {
    const match = /(\d+(?:\.\d+)?)/.exec(cleaned.replace(/,/g, ""));
    if (match === null) return undefined;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  }
  return undefined;
}

function preprocessParkingRatio(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "number") {
    return Number.isFinite(cleaned) && cleaned >= 0 ? cleaned : undefined;
  }
  if (typeof cleaned === "string") {
    const text = cleaned.trim();
    const ratioMatch = /\d+(?:\.\d+)?\s*[:：]\s*(\d+(?:\.\d+)?)/.exec(text);
    if (ratioMatch !== null) {
      const parsed = Number(ratioMatch[1]);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
    }
    return preprocessOptionalFloat(text);
  }
  return undefined;
}

function preprocessStringArray(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "string") {
    const trimmed = cleaned.trim();
    return trimmed.length > 0 ? [trimmed] : undefined;
  }
  if (Array.isArray(cleaned)) {
    const items = cleaned
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && item.length <= 50);
    return items.length > 0 ? items : undefined;
  }
  return undefined;
}

function preprocessDistanceMeters(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "number") {
    return Number.isFinite(cleaned) && cleaned >= 0 && cleaned <= 50_000
      ? Math.round(cleaned)
      : undefined;
  }
  if (typeof cleaned === "string") {
    const match = /(\d+(?:\.\d+)?)\s*(公里|km|KM|米|m)?/.exec(cleaned.trim());
    if (match === null) return undefined;
    const rawNum = Number(match[1]);
    if (!Number.isFinite(rawNum) || rawNum < 0) return undefined;
    const meters = /公里|km/i.test(match[2] ?? "")
      ? Math.round(rawNum * 1000)
      : Math.round(rawNum);
    return meters <= 50_000 ? meters : undefined;
  }
  return undefined;
}

function preprocessMetroLines(value: unknown): unknown {
  const cleaned = nullishToUndefined(value);
  if (cleaned === undefined) return undefined;
  if (typeof cleaned === "number") {
    if (!Number.isFinite(cleaned) || cleaned <= 0) return undefined;
    const count = Math.trunc(cleaned);
    return count >= 1 && count <= 10 ? count : undefined;
  }
  if (Array.isArray(cleaned)) {
    const unique = new Set(
      cleaned
        .map((item) => (typeof item === "string" ? item.trim() : String(item)))
        .filter((item) => item.length > 0),
    );
    if (unique.size === 0) return undefined;
    return Math.min(10, unique.size);
  }
  if (typeof cleaned === "string") {
    const text = cleaned.trim();
    const countMatch = /^(\d{1,2})\s*条?$/.exec(text);
    if (countMatch !== null) {
      const n = Number(countMatch[1]);
      return n >= 1 && n <= 10 ? n : undefined;
    }
    const lines = [...text.matchAll(/\d{1,2}\s*号线/g)].map((m) => m[0]);
    if (lines.length > 0) return Math.min(10, new Set(lines).size);
    return 1;
  }
  return undefined;
}

function preprocessNearestMetro(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== "object") {
    return undefined;
  }
  const candidate = value as Record<string, unknown>;
  const station = nullishToUndefined(candidate.stationName);
  const meters = preprocessDistanceMeters(candidate.distanceMeters);
  if (typeof station !== "string" || typeof meters !== "number") {
    return undefined;
  }
  const lines = preprocessMetroLines(candidate.lines);
  return {
    stationName: station,
    distanceMeters: meters,
    ...(typeof lines === "number" ? { lines } : {}),
  };
}

/**
 * 上游 LLM JSON Schema：只接受客观字段，未知字段（含任何主观星级）由 `.strip()` 丢弃。
 * 对真实模型常见变体（null、“1:1.1”、“3.5元/平/月”、线路名数组）做容错规范化，同时严格拦截越界主字段。
 */
export const llmExtractionSchema = z
  .object({
    name: preprocessOptionalString(100),
    plateNameHint: preprocessOptionalString(100),
    avgPriceSqm: z.preprocess(
      preprocessAvgPrice,
      z.number().int().positive().optional(),
    ),
    builtYear: z.preprocess(
      preprocessBuiltYear,
      z.number().int().min(1900).max(2100).optional(),
    ),
    buildingType: preprocessOptionalString(50),
    propertyType: preprocessOptionalString(50),
    qualityScores: z.preprocess(
      (value) => (value === null ? undefined : value),
      z
        .object({
          plotRatio: z.preprocess(
            preprocessOptionalFloat,
            z.number().finite().nonnegative().optional(),
          ),
          parkingRatio: z.preprocess(
            preprocessParkingRatio,
            z.number().finite().nonnegative().optional(),
          ),
          propertyFee: z.preprocess(
            preprocessOptionalFloat,
            z.number().finite().nonnegative().optional(),
          ),
          heatingType: preprocessOptionalString(50),
        })
        .strip()
        .optional(),
    ),
    schoolCard: z.preprocess(
      (value) => (value === null ? undefined : value),
      z
        .object({
          zoneName: preprocessOptionalString(100),
          riskTags: z.preprocess(
            preprocessStringArray,
            z.array(z.string().trim().min(1).max(50)).optional(),
          ),
          schoolsSummary: preprocessOptionalString(300),
          policyNotes: preprocessOptionalString(300),
        })
        .strip()
        .optional(),
    ),
    pitfallTags: z.preprocess(
      preprocessStringArray,
      z.array(z.string().trim().min(1).max(50)).optional(),
    ),
    nearestMetro: z.preprocess(
      preprocessNearestMetro,
      z
        .object({
          stationName: z.string().trim().min(1).max(50),
          distanceMeters: z.number().finite().nonnegative().max(50_000),
          lines: z.number().int().positive().max(10).optional(),
        })
        .strip()
        .optional(),
    ),
  })
  .strip();

export type LlmExtractionOutput = z.infer<typeof llmExtractionSchema>;

export function toParsedFields(output: LlmExtractionOutput): ParsedCommunityFields {
  // 显式重建对象，确保任何上游星级字段与空嵌套对象都不会混入。
  const parsed: ParsedCommunityFields = {};
  if (output.name !== undefined) parsed.name = output.name;
  if (output.plateNameHint !== undefined) parsed.plateNameHint = output.plateNameHint;
  if (output.avgPriceSqm !== undefined) parsed.avgPriceSqm = output.avgPriceSqm;
  if (output.builtYear !== undefined) parsed.builtYear = output.builtYear;
  if (output.buildingType !== undefined) parsed.buildingType = output.buildingType;
  if (output.propertyType !== undefined) parsed.propertyType = output.propertyType;

  if (output.qualityScores !== undefined) {
    const quality: NonNullable<ParsedCommunityFields["qualityScores"]> = {};
    if (output.qualityScores.plotRatio !== undefined) {
      quality.plotRatio = output.qualityScores.plotRatio;
    }
    if (output.qualityScores.parkingRatio !== undefined) {
      quality.parkingRatio = output.qualityScores.parkingRatio;
    }
    if (output.qualityScores.propertyFee !== undefined) {
      quality.propertyFee = output.qualityScores.propertyFee;
    }
    if (output.qualityScores.heatingType !== undefined) {
      quality.heatingType = output.qualityScores.heatingType;
    }
    if (Object.keys(quality).length > 0) parsed.qualityScores = quality;
  }

  if (output.schoolCard !== undefined) {
    const school: NonNullable<ParsedCommunityFields["schoolCard"]> = {};
    if (output.schoolCard.zoneName !== undefined) {
      school.zoneName = output.schoolCard.zoneName;
    }
    if (output.schoolCard.riskTags !== undefined) {
      school.riskTags = output.schoolCard.riskTags;
    }
    if (output.schoolCard.schoolsSummary !== undefined) {
      school.schoolsSummary = output.schoolCard.schoolsSummary;
    }
    if (output.schoolCard.policyNotes !== undefined) {
      school.policyNotes = output.schoolCard.policyNotes;
    }
    if (Object.keys(school).length > 0) parsed.schoolCard = school;
  }

  if (output.pitfallTags !== undefined) parsed.pitfallTags = output.pitfallTags;
  if (output.nearestMetro !== undefined) parsed.nearestMetro = output.nearestMetro;
  return parsed;
}
