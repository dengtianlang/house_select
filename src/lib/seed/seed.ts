import { sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import type { HouseDb } from "../db/client";
import {
  communities,
  districts,
  geoEnrichmentCache,
  plates,
  userProfiles,
} from "../db/schema";
import { SEED_COMMUNITIES } from "./communities";
import { SEED_DISTRICTS, SEED_PLATES } from "./plates";
import {
  buildSeedGeoRows,
  DEFAULT_PROFILE_SEED,
} from "./profile-and-geo";

export interface SeedCounts {
  districts: number;
  plates: number;
  communities: number;
  profiles: number;
  geoCaches: number;
}

function countRows(db: HouseDb, table: SQLiteTable): number {
  const row = db
    .select({ value: sql<number>`count(*)` })
    .from(table)
    .all()[0];
  return Number(row?.value ?? 0);
}

export function getSeedCounts(db: HouseDb): SeedCounts {
  return {
    districts: countRows(db, districts),
    plates: countRows(db, plates),
    communities: countRows(db, communities),
    profiles: countRows(db, userProfiles),
    geoCaches: countRows(db, geoEnrichmentCache),
  };
}

/**
 * 幂等种子：只插入缺失项，绝不 update/delete/覆盖用户数据。
 */
export function seedDatabase(db: HouseDb): SeedCounts {
  db.transaction((tx) => {
    tx.insert(districts)
      .values(
        SEED_DISTRICTS.map((district) => ({
          id: district.id,
          name: district.name,
          schoolPolicySummary: district.schoolPolicySummary,
        })),
      )
      .onConflictDoNothing()
      .run();

    tx.insert(plates)
      .values(
        SEED_PLATES.map((plate) => ({
          id: plate.id,
          districtId: plate.districtId,
          name: plate.name,
          centerLng: plate.centerLng,
          centerLat: plate.centerLat,
          coordSystem: "gcj02",
          avgPriceSqm: plate.avgPriceSqm,
          potentialScores: plate.potentialScores,
          schoolCardDefault: plate.schoolCardDefault,
          tags: plate.tags,
        })),
      )
      .onConflictDoNothing()
      .run();

    tx.insert(communities)
      .values(
        SEED_COMMUNITIES.map((community) => ({
          id: community.id,
          plateId: community.plateId,
          name: community.name,
          isBenchmark: true,
          lng: community.lng,
          lat: community.lat,
          coordSystem: "gcj02",
          avgPriceSqm: community.avgPriceSqm,
          builtYear: community.builtYear,
          buildingType: community.buildingType,
          propertyType: community.propertyType,
          qualityScores: community.qualityScores,
          schoolCard: community.schoolCard,
          pitfallTags: community.pitfallTags,
          dataSource: "seed",
        })),
      )
      .onConflictDoNothing()
      .run();

    tx.insert(userProfiles)
      .values({
        id: DEFAULT_PROFILE_SEED.id,
        name: DEFAULT_PROFILE_SEED.name,
        budgetMinWan: DEFAULT_PROFILE_SEED.budgetMinWan,
        budgetMaxWan: DEFAULT_PROFILE_SEED.budgetMaxWan,
        targetAreaSqm: DEFAULT_PROFILE_SEED.targetAreaSqm,
        downPaymentRatio: DEFAULT_PROFILE_SEED.downPaymentRatio,
        downPaymentWan: DEFAULT_PROFILE_SEED.downPaymentWan,
        loanYears: DEFAULT_PROFILE_SEED.loanYears,
        interestRate: DEFAULT_PROFILE_SEED.interestRate,
        maxMonthlyPay: DEFAULT_PROFILE_SEED.maxMonthlyPay,
        preferredMinYear: DEFAULT_PROFILE_SEED.preferredMinYear,
        workplaces: DEFAULT_PROFILE_SEED.workplaces,
        weights: DEFAULT_PROFILE_SEED.weights,
        hardFilters: DEFAULT_PROFILE_SEED.hardFilters,
      })
      .onConflictDoNothing()
      .run();

    tx.insert(geoEnrichmentCache)
      .values(buildSeedGeoRows())
      .onConflictDoNothing()
      .run();
  });

  return getSeedCounts(db);
}
