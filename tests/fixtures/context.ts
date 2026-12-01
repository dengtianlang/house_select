import type { EvaluationContext } from "../../src/lib/scoring/types";
import { makeCommunity } from "./communities";
import { makeGeo } from "./geo";
import { makePlate } from "./plates";
import { makeProfile } from "./profile";

export function makeContext(
  overrides: Partial<EvaluationContext> = {},
): EvaluationContext {
  return {
    profile: makeProfile(),
    plate: makePlate(),
    community: makeCommunity(),
    geo: makeGeo(),
    districtName: "朝阳",
    ...overrides,
  };
}
