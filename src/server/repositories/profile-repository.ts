import { eq } from "drizzle-orm";
import type { HouseDb } from "../../lib/db/client";
import {
  userProfiles,
  type UserProfileRow,
} from "../../lib/db/schema";
import type { UserProfileDTO } from "../../lib/scoring/types";

export function toUserProfileDTO(row: UserProfileRow): UserProfileDTO {
  return {
    id: row.id,
    name: row.name,
    budgetMinWan: row.budgetMinWan,
    budgetMaxWan: row.budgetMaxWan,
    targetAreaSqm: row.targetAreaSqm,
    downPaymentRatio: row.downPaymentRatio,
    downPaymentWan: row.downPaymentWan,
    loanYears: row.loanYears,
    interestRate: row.interestRate,
    maxMonthlyPay: row.maxMonthlyPay,
    preferredMinYear: row.preferredMinYear,
    workplaces: row.workplaces,
    weights: row.weights,
    hardFilters: row.hardFilters,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function findProfileRow(
  db: HouseDb,
  id: string,
): UserProfileRow | undefined {
  return db.select().from(userProfiles).where(eq(userProfiles.id, id)).all()[0];
}

export function findProfile(
  db: HouseDb,
  id: string,
): UserProfileDTO | undefined {
  const row = findProfileRow(db, id);
  return row === undefined ? undefined : toUserProfileDTO(row);
}

export function insertProfileRow(
  db: HouseDb,
  values: typeof userProfiles.$inferInsert,
): UserProfileRow {
  return db.insert(userProfiles).values(values).returning().all()[0];
}

export function updateProfileRow(
  db: HouseDb,
  id: string,
  values: Partial<typeof userProfiles.$inferInsert>,
): UserProfileRow | undefined {
  return db
    .update(userProfiles)
    .set({ ...values, updatedAt: Date.now() })
    .where(eq(userProfiles.id, id))
    .returning()
    .all()[0];
}
