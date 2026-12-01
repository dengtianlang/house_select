import { getDb, type HouseDb } from "../../lib/db/client";
import { DEFAULT_PROFILE_ID, PRESET_WEIGHTS, TOTAL_METRIC_COUNT } from "../../lib/scoring/constants";
import { aggregateMetrics } from "../../lib/scoring/aggregate";
import { computeFinance } from "../../lib/scoring/finance";
import { evaluateHardFilters } from "../../lib/scoring/hard-filters";
import { computeMetricResults } from "../../lib/scoring/metrics";
import {
  aggregatePlate,
  comparePlateEvaluations,
} from "../../lib/scoring/plate-aggregation";
import { resolveSchoolCard } from "../../lib/scoring/school-card";
import { createWorkplaceHash } from "../../lib/scoring/workplace-hash";
import { resolveWeights } from "../../lib/scoring/weights";
import type {
  CommunityDTO,
  CommunitySummary,
  DimensionWeights,
  EvaluationContext,
  EvaluationOptions,
  EvaluationResult,
  EvaluateAllResult,
  PlateDTO,
  PlateEvaluation,
  PlateSummary,
  UserProfileDTO,
} from "../../lib/scoring/types";
import { dimensionWeightsSchema } from "../../lib/validation/profile";
import { AppError } from "../errors";
import { parseInput } from "../parse";
import {
  findCommunityRow,
  listCommunityRowsByPlate,
  listCommunitySummariesByPlate,
  toCommunityDTO,
} from "../repositories/community-repository";
import {
  getGeoPayload,
} from "../repositories/geo-repository";
import {
  findDistrictRow,
  findPlateRow,
  listPlateRows,
  toPlateDTO,
} from "../repositories/plate-repository";
import { getProfile } from "./profile-service";

function resolveEvaluationWeights(
  profile: UserProfileDTO,
  options: EvaluationOptions,
): DimensionWeights {
  if (options.weights !== undefined) {
    return resolveWeights(profile, {
      weights: parseInput(dimensionWeightsSchema, options.weights),
    });
  }
  if (options.preset !== undefined) {
    if (!(options.preset in PRESET_WEIGHTS)) {
      throw new AppError(
        "VALIDATION_ERROR",
        `未知权重预设：${options.preset}`,
      );
    }
    return resolveWeights(profile, { preset: options.preset });
  }
  return resolveWeights(profile);
}

function buildContext(
  db: HouseDb,
  profile: UserProfileDTO,
  plate: PlateDTO,
  community: CommunityDTO | null,
): EvaluationContext {
  const district = findDistrictRow(db, plate.districtId);
  const workplaceHash = createWorkplaceHash(profile.workplaces);
  const geo = community === null
    ? getGeoPayload(db, "plate", plate.id, workplaceHash)
    : getGeoPayload(db, "community", community.id, workplaceHash);

  return {
    profile,
    plate,
    community,
    geo,
    districtName: district?.name,
  };
}

function evaluateContext(
  context: EvaluationContext,
  weights: DimensionWeights,
  isFallbackFromPlateCenter: boolean,
): EvaluationResult {
  const hardFilter = evaluateHardFilters(context);
  const metrics = computeMetricResults(context);
  const aggregate = aggregateMetrics(metrics, weights);
  const avgPriceSqm = context.community?.avgPriceSqm ?? context.plate.avgPriceSqm;
  const finance = computeFinance(context.profile, avgPriceSqm);
  const schoolCard = resolveSchoolCard(context.community, context.plate);

  return {
    targetType: context.community === null ? "plate" : "community",
    targetId: context.community?.id ?? context.plate.id,
    targetName: context.community?.name ?? context.plate.name,
    plateId: context.plate.id,
    plateName: context.plate.name,
    districtId: context.plate.districtId,
    passedHardFilters: hardFilter.passed,
    rejectionReasons: hardFilter.rejectionReasons,
    skippedChecks: hardFilter.skippedChecks,
    hardFilterChecks: hardFilter.checks,
    totalScore: aggregate.totalScore,
    confidence: aggregate.confidence,
    lowConfidenceWarning: aggregate.lowConfidenceWarning,
    dimensions: aggregate.dimensions,
    missingMetrics: aggregate.missingMetrics,
    finance,
    isFallbackFromPlateCenter,
    fallbackNote: isFallbackFromPlateCenter
      ? "板块暂无标杆小区，使用板块中心点与参考均价估算"
      : null,
    schoolCardInheritedFromPlate: schoolCard.inheritedFromPlate,
    dataCoverage: {
      validMetrics: aggregate.validMetrics,
      totalMetrics: TOTAL_METRIC_COUNT,
    },
    weightsUsed: weights,
  };
}

function evaluatePlateWithProfile(
  db: HouseDb,
  profile: UserProfileDTO,
  plate: PlateDTO,
  weights: DimensionWeights,
  includeRejected: boolean,
): PlateEvaluation {
  const benchmarkRows = listCommunityRowsByPlate(db, plate.id, true);
  if (benchmarkRows.length === 0) {
    const fallbackContext = buildContext(db, profile, plate, null);
    const fallbackEvaluation = evaluateContext(fallbackContext, weights, true);
    return aggregatePlate(plate, [], fallbackEvaluation);
  }

  const evaluations = benchmarkRows.map((row) => {
    const community = toCommunityDTO(row);
    const context = buildContext(db, profile, plate, community);
    return evaluateContext(context, weights, false);
  });

  const plateEvaluation = aggregatePlate(plate, evaluations, null);
  if (!includeRejected) {
    plateEvaluation.communities = plateEvaluation.communities.filter(
      (evaluation) => evaluation.passedHardFilters,
    );
  }
  return plateEvaluation;
}

export function listPlates(db: HouseDb = getDb()): PlateSummary[] {
  return listPlateRows(db).map((row) => ({
    id: row.id,
    name: row.name,
    districtId: row.districtId,
    avgPriceSqm: row.avgPriceSqm,
    center: { lng: row.centerLng, lat: row.centerLat },
    benchmarkCount: listCommunityRowsByPlate(db, row.id, true).length,
  }));
}

export function listBenchmarkCommunities(
  plateId: string,
  db: HouseDb = getDb(),
): CommunitySummary[] {
  if (findPlateRow(db, plateId) === undefined) {
    throw new AppError("NOT_FOUND", `板块不存在：${plateId}`);
  }
  return listCommunitySummariesByPlate(db, plateId);
}

export function evaluateCommunity(
  communityId: string,
  options: EvaluationOptions = {},
  db: HouseDb = getDb(),
): EvaluationResult {
  const profile = getProfile(options.profileId ?? DEFAULT_PROFILE_ID, db);
  const row = findCommunityRow(db, communityId);
  if (row === undefined) {
    throw new AppError("NOT_FOUND", `小区不存在：${communityId}`);
  }
  const community = toCommunityDTO(row);
  const plateRow = findPlateRow(db, community.plateId);
  if (plateRow === undefined) {
    throw new AppError(
      "INVALID_REFERENCE",
      `小区所属板块不存在：${community.plateId}`,
    );
  }
  const plate = toPlateDTO(plateRow);
  const weights = resolveEvaluationWeights(profile, options);
  const context = buildContext(db, profile, plate, community);
  return evaluateContext(context, weights, false);
}

export function evaluatePlate(
  plateId: string,
  options: EvaluationOptions = {},
  db: HouseDb = getDb(),
): PlateEvaluation {
  const profile = getProfile(options.profileId ?? DEFAULT_PROFILE_ID, db);
  const plateRow = findPlateRow(db, plateId);
  if (plateRow === undefined) {
    throw new AppError("NOT_FOUND", `板块不存在：${plateId}`);
  }
  const plate = toPlateDTO(plateRow);
  const weights = resolveEvaluationWeights(profile, options);
  return evaluatePlateWithProfile(
    db,
    profile,
    plate,
    weights,
    options.includeRejected ?? true,
  );
}

export function evaluateAll(
  options: EvaluationOptions = {},
  db: HouseDb = getDb(),
): EvaluateAllResult {
  const profile = getProfile(options.profileId ?? DEFAULT_PROFILE_ID, db);
  const weights = resolveEvaluationWeights(profile, options);
  const includeRejected = options.includeRejected ?? true;

  const plates = listPlateRows(db).map((row) =>
    evaluatePlateWithProfile(
      db,
      profile,
      toPlateDTO(row),
      weights,
      includeRejected,
    ),
  );

  plates.sort(comparePlateEvaluations);

  // includeRejected = false 时，不只清空淘汰小区，还要移除全员淘汰的空壳板块。
  const visiblePlates = includeRejected
    ? plates
    : plates.filter((plate) => plate.representative.passedHardFilters);

  return {
    profile,
    weightsUsed: weights,
    plates: visiblePlates,
    generatedAt: new Date().toISOString(),
  };
}
