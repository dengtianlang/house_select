import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  CommuteResult,
  DimensionWeights,
  HardFilters,
  NearestMetro,
  PoiSummary,
  PotentialScores,
  QualityScores,
  SchoolCard,
  Workplace,
} from "../scoring/types";

const timestamps = {
  createdAt: integer("created_at", { mode: "number" })
    .notNull()
    .$defaultFn(() => Date.now()),
  updatedAt: integer("updated_at", { mode: "number" })
    .notNull()
    .$defaultFn(() => Date.now()),
};

export const districts = sqliteTable("districts", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  schoolPolicySummary: text("school_policy_summary"),
  ...timestamps,
});

export const userProfiles = sqliteTable("user_profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  budgetMinWan: integer("budget_min_wan"),
  budgetMaxWan: integer("budget_max_wan").notNull(),
  targetAreaSqm: real("target_area_sqm").notNull(),
  downPaymentRatio: real("down_payment_ratio").notNull().default(0.3),
  downPaymentWan: real("down_payment_wan"),
  loanYears: integer("loan_years").notNull().default(30),
  interestRate: real("interest_rate").notNull().default(3.5),
  maxMonthlyPay: real("max_monthly_pay").notNull(),
  preferredMinYear: integer("preferred_min_year").notNull().default(2010),
  workplaces: text("workplaces", { mode: "json" })
    .$type<Workplace[]>()
    .notNull()
    .default([]),
  weights: text("weights", { mode: "json" })
    .$type<DimensionWeights>()
    .notNull(),
  hardFilters: text("hard_filters", { mode: "json" })
    .$type<HardFilters>()
    .notNull(),
  ...timestamps,
});

export const plates = sqliteTable(
  "plates",
  {
    id: text("id").primaryKey(),
    districtId: text("district_id")
      .notNull()
      .references(() => districts.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    centerLng: real("center_lng").notNull(),
    centerLat: real("center_lat").notNull(),
    coordSystem: text("coord_system").notNull().default("gcj02"),
    avgPriceSqm: integer("avg_price_sqm").notNull(),
    potentialScores: text("potential_scores", { mode: "json" })
      .$type<PotentialScores>()
      .notNull(),
    schoolCardDefault: text("school_card_default", { mode: "json" }).$type<
      SchoolCard | null
    >(),
    tags: text("tags", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default([]),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("plates_district_name_uq").on(table.districtId, table.name),
    index("plates_district_idx").on(table.districtId),
    check(
      "plates_lng_range",
      sql`${table.centerLng} BETWEEN 115.4 AND 117.6`,
    ),
    check(
      "plates_lat_range",
      sql`${table.centerLat} BETWEEN 39.4 AND 41.1`,
    ),
    check("plates_coord_system", sql`${table.coordSystem} = 'gcj02'`),
    check("plates_price_positive", sql`${table.avgPriceSqm} > 0`),
  ],
);

export const communities = sqliteTable(
  "communities",
  {
    id: text("id").primaryKey(),
    plateId: text("plate_id")
      .notNull()
      .references(() => plates.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    isBenchmark: integer("is_benchmark", { mode: "boolean" })
      .notNull()
      .default(true),
    lng: real("lng"),
    lat: real("lat"),
    coordSystem: text("coord_system").notNull().default("gcj02"),
    avgPriceSqm: integer("avg_price_sqm").notNull(),
    builtYear: integer("built_year"),
    buildingType: text("building_type"),
    propertyType: text("property_type"),
    qualityScores: text("quality_scores", { mode: "json" }).$type<
      QualityScores | null
    >(),
    schoolCard: text("school_card", { mode: "json" }).$type<SchoolCard | null>(),
    // null = 未采集；[] = 已确认没有硬伤
    pitfallTags: text("pitfall_tags", { mode: "json" }).$type<string[] | null>(),
    dataSource: text("data_source").notNull().default("manual"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("communities_plate_name_uq").on(table.plateId, table.name),
    index("communities_plate_benchmark_idx").on(
      table.plateId,
      table.isBenchmark,
    ),
    check(
      "communities_lng_range",
      sql`${table.lng} IS NULL OR ${table.lng} BETWEEN 115.4 AND 117.6`,
    ),
    check(
      "communities_lat_range",
      sql`${table.lat} IS NULL OR ${table.lat} BETWEEN 39.4 AND 41.1`,
    ),
    check("communities_coord_system", sql`${table.coordSystem} = 'gcj02'`),
    check("communities_price_positive", sql`${table.avgPriceSqm} > 0`),
    check(
      "communities_built_year_range",
      sql`${table.builtYear} IS NULL OR ${table.builtYear} BETWEEN 1900 AND 2100`,
    ),
    check(
      "communities_data_source",
      sql`${table.dataSource} IN ('seed', 'manual', 'import')`,
    ),
  ],
);

export const geoEnrichmentCache = sqliteTable(
  "geo_enrichment_cache",
  {
    id: text("id").primaryKey(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    workplaceHash: text("workplace_hash").notNull(),
    source: text("source").notNull(),
    commuteResult: text("commute_result", { mode: "json" }).$type<
      CommuteResult | null
    >(),
    nearestMetro: text("nearest_metro", { mode: "json" }).$type<
      NearestMetro | null
    >(),
    poiSummary: text("poi_summary", { mode: "json" }).$type<PoiSummary | null>(),
    fetchedAt: integer("fetched_at", { mode: "number" })
      .notNull()
      .$defaultFn(() => Date.now()),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("geo_cache_target_workplace_uq").on(
      table.targetType,
      table.targetId,
      table.workplaceHash,
    ),
    index("geo_cache_workplace_idx").on(table.workplaceHash),
    check(
      "geo_cache_target_type",
      sql`${table.targetType} IN ('plate', 'community')`,
    ),
    check(
      "geo_cache_source",
      sql`${table.source} IN ('amap', 'fallback', 'manual')`,
    ),
  ],
);

// Phase 3 预留结构：仅建表，001 不写业务。
export const listings = sqliteTable(
  "listings",
  {
    id: text("id").primaryKey(),
    communityId: text("community_id")
      .notNull()
      .references(() => communities.id, { onDelete: "restrict" }),
    layout: text("layout"),
    areaSqm: real("area_sqm"),
    askPriceWan: integer("ask_price_wan"),
    priceHistory: text("price_history", { mode: "json" }).$type<unknown[] | null>(),
    status: text("status"),
    ...timestamps,
  },
  (table) => [index("listings_community_idx").on(table.communityId)],
);

export const viewingNotes = sqliteTable(
  "viewing_notes",
  {
    id: text("id").primaryKey(),
    listingId: text("listing_id").references(() => listings.id, {
      onDelete: "set null",
    }),
    profileId: text("profile_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "restrict" }),
    rating: integer("rating"),
    pros: text("pros"),
    cons: text("cons"),
    visitedAt: integer("visited_at", { mode: "number" }),
    ...timestamps,
  },
  (table) => [
    index("viewing_notes_listing_idx").on(table.listingId),
    index("viewing_notes_profile_idx").on(table.profileId),
  ],
);

export type UserProfileRow = typeof userProfiles.$inferSelect;
export type DistrictRow = typeof districts.$inferSelect;
export type PlateRow = typeof plates.$inferSelect;
export type CommunityRow = typeof communities.$inferSelect;
export type GeoCacheRow = typeof geoEnrichmentCache.$inferSelect;
