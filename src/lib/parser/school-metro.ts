import type { NearestMetro } from "../scoring/types";
import type { ParsedCommunityFields, ParseEvidence } from "./types";
import { extractSchoolRiskTags } from "./tags";

const ZONE_PATTERN =
  /(?:所属学区|学区|划片|对口片区|所在片区)[：:为是]?\s*([^\s，,。；;\n]{2,20})/;

const SCHOOLS_PATTERN =
  /(?:对口学校|代表学校|学校配套|学校)[：:]\s*([^。；;\n]{2,60})/;

const POLICY_PATTERN =
  /(?:入学政策|升学政策|招生政策|政策)[：:]\s*([^。；;\n]{2,80})/;

/** 站名出现在“地铁/号线/距离”之后，或直接位于文本开头。 */
const STATION_AFTER_PATTERN =
  /(?:地铁|号线|距离|距|靠近|临近|到|在)\s*([一-龥]{2,8}站)/g;
const STATION_START_PATTERN = /^([一-龥]{2,8}站)/;
const DISTANCE_PATTERN = /(?<!\d)(\d{1,4}(?:\.\d+)?)\s*(米|公里|km|KM)/g;
const LINE_PATTERN = /(\d{1,2})\s*号线/g;
const METRO_CONTEXT = /地铁|号线|站/;

interface Located {
  text: string;
  index: number;
  value: number;
}

function isMetroContext(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 12), index + 12);
  return METRO_CONTEXT.test(window);
}

interface SchoolExtraction {
  schoolCard?: ParsedCommunityFields["schoolCard"];
  evidence: ParseEvidence;
}

/** 抽取轻量学区卡片客观字段；不生成 `comboRating` 主观星级。 */
export function extractSchoolCard(text: string): SchoolExtraction {
  const zone = ZONE_PATTERN.exec(text)?.[1]?.trim();
  const schools = SCHOOLS_PATTERN.exec(text)?.[1]?.trim();
  const policy = POLICY_PATTERN.exec(text)?.[1]?.trim();
  const risk = extractSchoolRiskTags(text);

  if (
    zone === undefined &&
    schools === undefined &&
    policy === undefined &&
    risk.tags.length === 0
  ) {
    return { evidence: {} };
  }

  const schoolCard: NonNullable<ParsedCommunityFields["schoolCard"]> = {};
  const evidence: ParseEvidence = { ...risk.evidence };
  if (zone !== undefined && zone.length >= 2) {
    schoolCard.zoneName = zone;
    evidence["schoolCard.zoneName"] = zone;
  }
  if (risk.tags.length > 0) schoolCard.riskTags = risk.tags;
  if (schools !== undefined && schools.length >= 2) {
    schoolCard.schoolsSummary = schools;
    evidence["schoolCard.schoolsSummary"] = schools;
  }
  if (policy !== undefined && policy.length >= 2) {
    schoolCard.policyNotes = policy;
    evidence["schoolCard.policyNotes"] = policy;
  }

  return { schoolCard, evidence };
}

interface MetroExtraction {
  nearestMetro?: NearestMetro;
  evidence: ParseEvidence;
}

function toMeters(text: string, value: number): number {
  return /公里|km|KM/i.test(text) ? Math.round(value * 1000) : Math.round(value);
}

/** 抽取最近地铁站：站名必须邻近“地铁/号线/站”，距离必须带米/公里单位。 */
export function extractNearestMetro(text: string): MetroExtraction {
  const stations: Located[] = [];
  STATION_AFTER_PATTERN.lastIndex = 0;
  let stationMatch: RegExpExecArray | null;
  while ((stationMatch = STATION_AFTER_PATTERN.exec(text)) !== null) {
    stations.push({
      text: stationMatch[1]!,
      index: stationMatch.index,
      value: stationMatch.index,
    });
  }
  const startMatch = STATION_START_PATTERN.exec(text);
  if (startMatch !== null && stations.length === 0) {
    stations.push({ text: startMatch[1]!, index: 0, value: 0 });
  }

  const distances: Located[] = [];
  DISTANCE_PATTERN.lastIndex = 0;
  let distanceMatch: RegExpExecArray | null;
  while ((distanceMatch = DISTANCE_PATTERN.exec(text)) !== null) {
    distances.push({
      text: distanceMatch[0],
      index: distanceMatch.index,
      value: toMeters(distanceMatch[2]!, Number(distanceMatch[1])),
    });
  }

  if (stations.length === 0 || distances.length === 0) return { evidence: {} };

  let best: { station: Located; distance: Located; gap: number } | null = null;
  for (const station of stations) {
    for (const distance of distances) {
      const gap = Math.abs(station.index - distance.index);
      if (gap > 25) continue;
      const context = text.slice(
        Math.max(0, Math.min(station.index, distance.index) - 6),
        Math.max(station.index, distance.index) + 12,
      );
      if (!METRO_CONTEXT.test(context)) continue;
      if (best === null || gap < best.gap) {
        best = { station, distance, gap };
      }
    }
  }

  if (best === null) return { evidence: {} };

  const metro: NearestMetro = {
    stationName: best.station.text,
    distanceMeters: best.distance.value,
  };
  const lineNumbers = new Set<number>();
  LINE_PATTERN.lastIndex = 0;
  const lineText = text.slice(
    Math.max(0, best.station.index - 20),
    best.station.index + best.station.text.length,
  );
  let lineMatch: RegExpExecArray | null;
  while ((lineMatch = LINE_PATTERN.exec(lineText)) !== null) {
    lineNumbers.add(Number(lineMatch[1]));
  }
  if (lineNumbers.size > 0) metro.lines = lineNumbers.size;

  const evidenceText = text.slice(
    Math.max(0, Math.min(best.station.index, best.distance.index) - 4),
    Math.max(best.station.index + best.station.text.length, best.distance.index + best.distance.text.length) + 2,
  );
  return {
    nearestMetro: metro,
    evidence: { nearestMetro: evidenceText.trim() },
  };
}
