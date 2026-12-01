import type { HouseDb } from "@/lib/db/client";
import { getSeedCounts } from "@/lib/seed/seed";
import type { HealthResponse } from "@/client/types";
import { jsonResponse } from "../respond";

const HINT =
  "本地数据库尚未初始化或缺少种子数据。请先执行 `npm run db:migrate` 与 `npm run db:seed`。";

export function handleHealth(_request: Request, db: HouseDb): Response {
  try {
    const counts = getSeedCounts(db);
    const seeded = counts.plates > 0 && counts.profiles > 0;
    const body: HealthResponse = {
      ok: seeded,
      mode: "local-first",
      seeded,
      counts,
      version: "002",
      ...(seeded ? {} : { hint: HINT }),
    };
    return jsonResponse(body, seeded ? 200 : 503);
  } catch {
    return jsonResponse(
      {
        ok: false,
        mode: "local-first",
        seeded: false,
        version: "002",
        hint: HINT,
      } satisfies HealthResponse,
      503,
    );
  }
}
