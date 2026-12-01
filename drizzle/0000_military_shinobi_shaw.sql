CREATE TABLE `communities` (
	`id` text PRIMARY KEY NOT NULL,
	`plate_id` text NOT NULL,
	`name` text NOT NULL,
	`is_benchmark` integer DEFAULT true NOT NULL,
	`lng` real,
	`lat` real,
	`coord_system` text DEFAULT 'gcj02' NOT NULL,
	`avg_price_sqm` integer NOT NULL,
	`built_year` integer,
	`building_type` text,
	`property_type` text,
	`quality_scores` text,
	`school_card` text,
	`pitfall_tags` text,
	`data_source` text DEFAULT 'manual' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`plate_id`) REFERENCES `plates`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "communities_lng_range" CHECK("communities"."lng" IS NULL OR "communities"."lng" BETWEEN 115.4 AND 117.6),
	CONSTRAINT "communities_lat_range" CHECK("communities"."lat" IS NULL OR "communities"."lat" BETWEEN 39.4 AND 41.1),
	CONSTRAINT "communities_coord_system" CHECK("communities"."coord_system" = 'gcj02'),
	CONSTRAINT "communities_price_positive" CHECK("communities"."avg_price_sqm" > 0),
	CONSTRAINT "communities_built_year_range" CHECK("communities"."built_year" IS NULL OR "communities"."built_year" BETWEEN 1900 AND 2100),
	CONSTRAINT "communities_data_source" CHECK("communities"."data_source" IN ('seed', 'manual', 'import'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `communities_plate_name_uq` ON `communities` (`plate_id`,`name`);--> statement-breakpoint
CREATE INDEX `communities_plate_benchmark_idx` ON `communities` (`plate_id`,`is_benchmark`);--> statement-breakpoint
CREATE TABLE `districts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`school_policy_summary` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `districts_name_unique` ON `districts` (`name`);--> statement-breakpoint
CREATE TABLE `geo_enrichment_cache` (
	`id` text PRIMARY KEY NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`workplace_hash` text NOT NULL,
	`source` text NOT NULL,
	`commute_result` text,
	`nearest_metro` text,
	`poi_summary` text,
	`fetched_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "geo_cache_target_type" CHECK("geo_enrichment_cache"."target_type" IN ('plate', 'community')),
	CONSTRAINT "geo_cache_source" CHECK("geo_enrichment_cache"."source" IN ('amap', 'fallback', 'manual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `geo_cache_target_workplace_uq` ON `geo_enrichment_cache` (`target_type`,`target_id`,`workplace_hash`);--> statement-breakpoint
CREATE INDEX `geo_cache_workplace_idx` ON `geo_enrichment_cache` (`workplace_hash`);--> statement-breakpoint
CREATE TABLE `listings` (
	`id` text PRIMARY KEY NOT NULL,
	`community_id` text NOT NULL,
	`layout` text,
	`area_sqm` real,
	`ask_price_wan` integer,
	`price_history` text,
	`status` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `listings_community_idx` ON `listings` (`community_id`);--> statement-breakpoint
CREATE TABLE `plates` (
	`id` text PRIMARY KEY NOT NULL,
	`district_id` text NOT NULL,
	`name` text NOT NULL,
	`center_lng` real NOT NULL,
	`center_lat` real NOT NULL,
	`coord_system` text DEFAULT 'gcj02' NOT NULL,
	`avg_price_sqm` integer NOT NULL,
	`potential_scores` text NOT NULL,
	`school_card_default` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`district_id`) REFERENCES `districts`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "plates_lng_range" CHECK("plates"."center_lng" BETWEEN 115.4 AND 117.6),
	CONSTRAINT "plates_lat_range" CHECK("plates"."center_lat" BETWEEN 39.4 AND 41.1),
	CONSTRAINT "plates_coord_system" CHECK("plates"."coord_system" = 'gcj02'),
	CONSTRAINT "plates_price_positive" CHECK("plates"."avg_price_sqm" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plates_district_name_uq` ON `plates` (`district_id`,`name`);--> statement-breakpoint
CREATE INDEX `plates_district_idx` ON `plates` (`district_id`);--> statement-breakpoint
CREATE TABLE `user_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`budget_min_wan` integer,
	`budget_max_wan` integer NOT NULL,
	`target_area_sqm` real NOT NULL,
	`down_payment_ratio` real DEFAULT 0.3 NOT NULL,
	`down_payment_wan` real,
	`loan_years` integer DEFAULT 30 NOT NULL,
	`interest_rate` real DEFAULT 3.5 NOT NULL,
	`max_monthly_pay` real NOT NULL,
	`preferred_min_year` integer DEFAULT 2010 NOT NULL,
	`workplaces` text DEFAULT '[]' NOT NULL,
	`weights` text NOT NULL,
	`hard_filters` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `viewing_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`listing_id` text,
	`profile_id` text NOT NULL,
	`rating` integer,
	`pros` text,
	`cons` text,
	`visited_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`profile_id`) REFERENCES `user_profiles`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `viewing_notes_listing_idx` ON `viewing_notes` (`listing_id`);--> statement-breakpoint
CREATE INDEX `viewing_notes_profile_idx` ON `viewing_notes` (`profile_id`);