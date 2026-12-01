import type { MetricKey } from "@/lib/scoring/types";

const numberFormatter = new Intl.NumberFormat("zh-CN");

export function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined) return "待补全";
  return score.toFixed(1);
}

export function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

export function isLowConfidence(confidence: number): boolean {
  return confidence < 0.7;
}

export function formatPricePerSqm(value: number): string {
  return `${(value / 10_000).toFixed(1)}万/㎡`;
}

export function formatWan(value: number): string {
  return `${numberFormatter.format(Math.round(value))}万`;
}

export function formatArea(value: number): string {
  return `${value.toFixed(1)}㎡`;
}

export function formatMonthly(value: number): string {
  return `${numberFormatter.format(Math.round(value))}元/月`;
}

export function formatMonthlyRatio(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function formatRatio(value: number): string {
  return `${value.toFixed(2)}x`;
}

export function formatDistance(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}km` : `${Math.round(value)}m`;
}

export function formatTags(tags: readonly string[] | null | undefined): string {
  if (tags === null || tags === undefined) return "未采集";
  if (tags.length === 0) return "无";
  return tags.join("、");
}

export function formatSource(source: string | null | undefined): string {
  switch (source) {
    case "amap":
      return "高德实测";
    case "fallback":
      return "预置估算";
    case "manual":
      return "人工修正";
    case "computed":
      return "计算值";
    default:
      return "未标注";
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string {
  return value === null || value === undefined ? "—" : String(value);
}

function stars(textValue: unknown): string {
  return textValue === null || textValue === undefined
    ? "—"
    : `${textValue} 星`;
}

export function formatMetricRaw(
  key: MetricKey,
  rawValue: unknown,
): string {
  const raw = asRecord(rawValue);

  switch (key) {
    case "potential.industry_transit":
    case "potential.liquidity_supply":
      return [
        stars(raw.stars),
        raw.rationale ? String(raw.rationale) : null,
      ]
        .filter(Boolean)
        .join(" · ");

    case "school.combo_quality":
      return `${stars(raw.comboRating)}${raw.zoneName ? ` · ${String(raw.zoneName)}` : ""}`;

    case "school.policy_certainty": {
      const tags = Array.isArray(raw.riskTags) ? raw.riskTags : null;
      return formatTags(tags as string[] | null);
    }

    case "quality.building_age":
      return `建成年份 ${text(raw.builtYear)} · ${text(raw.buildingType)} / ${text(raw.propertyType)}`;

    case "quality.community_quality":
      return [stars(raw.stars), raw.rationale ? String(raw.rationale) : null]
        .filter(Boolean)
        .join(" · ");

    case "quality.pitfall_hardship": {
      const pitfall = raw.pitfallTags;
      if (pitfall === null || pitfall === undefined) return "未采集";
      const tags = Array.isArray(pitfall) ? (pitfall as string[]) : [];
      return tags.length === 0 ? "确认无硬伤" : tags.join("、");
    }

    case "amenities.commute": {
      const workplaces = Array.isArray(raw.workplaces)
        ? (raw.workplaces as Array<Record<string, unknown>>)
        : [];
      if (workplaces.length === 0) return "缺失";
      const detail = workplaces
        .map(
          (workplace) =>
            `${text(workplace.name)} ${text(workplace.minutes)} 分钟`,
        )
        .join(" / ");
      return `${detail}（上限 ${text(raw.maxCommuteMinutes)} 分钟）`;
    }

    case "amenities.metro_distance":
      return `${text(raw.stationName)} ${formatDistance(Number(raw.distanceMeters ?? 0))}${
        raw.lines ? ` · ${text(raw.lines)} 条线` : ""
      }`;

    case "amenities.poi_convenience":
      return stars(raw.convenienceStars);

    case "finance.buyable_area_fit":
      return `可买 ${formatArea(Number(raw.buyableAreaSqm ?? 0))} · ${formatRatio(Number(raw.areaRatio ?? 0))} 目标面积`;

    case "finance.monthly_payment_fit":
      return `月供 ${formatMonthly(Number(raw.monthlyPaymentYuan ?? 0))} · 承受比 ${formatMonthlyRatio(
        Number(raw.monthlyRatio ?? 0),
      )}`;

    default:
      return JSON.stringify(rawValue);
  }
}
