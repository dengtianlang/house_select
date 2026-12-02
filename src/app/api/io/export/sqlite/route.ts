import { after } from "next/server";
import { getDbHandle } from "@/lib/db/client";
import {
  errorResponse,
  sqliteFileResponse,
} from "@/server/http/respond";
import { createSqliteSnapshot } from "@/server/services/sqlite-snapshot-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/io/export/sqlite：WAL 一致性快照流式下载。 */
export function GET(): Response {
  try {
    const snapshot = createSqliteSnapshot(getDbHandle().sqlite);
    // 响应结束或客户端断开后兜底清理；流关闭时也会清理，二者幂等。
    after(() => snapshot.cleanup());
    return sqliteFileResponse(snapshot);
  } catch (error) {
    return errorResponse(error);
  }
}
