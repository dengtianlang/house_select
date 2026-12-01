import type { HouseDb } from "@/lib/db/client";
import { createWorkplaceHash } from "@/lib/scoring/workplace-hash";
import type { Workplace } from "@/lib/scoring/types";
import type { CommuteCacheStatus } from "@/client/types";
import { getGeoCacheSummaryByHash } from "../repositories/geo-repository";

export function getCommuteCacheStatus(
  db: HouseDb,
  workplaces: readonly Workplace[],
): CommuteCacheStatus {
  const workplaceHash = createWorkplaceHash(workplaces);
  const summary = getGeoCacheSummaryByHash(db, workplaceHash);
  return {
    workplaceHash,
    available: summary.rowCount > 0,
    rowCount: summary.rowCount,
    source: summary.source,
  };
}
