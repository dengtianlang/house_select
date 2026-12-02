import fs from "node:fs";
import { Readable } from "node:stream";
import { AppError, type AppErrorCode } from "../errors";
import type { FileDownload } from "../../lib/io/contracts";
import type { SqliteSnapshot } from "../services/sqlite-snapshot-service";

const STATUS_BY_CODE: Record<AppErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  DUPLICATE_COMMUNITY: 409,
  INVALID_REFERENCE: 400,
  ENRICHMENT_IN_PROGRESS: 409,
  AMAP_UPSTREAM_ERROR: 502,
  IMPORT_HAS_ERRORS: 400,
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

/** 附件下载响应：统一 Content-Disposition 与 no-store。 */
export function fileResponse(file: FileDownload): Response {
  return new Response(file.content as unknown as BodyInit, {
    status: 200,
    headers: {
      "content-type": file.contentType,
      "content-disposition": `attachment; filename="${file.filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

/**
 * SQLite 快照流式下载响应：读取临时文件并在流关闭时清理；
 * 调用方可额外通过 `after()` 兜底清理。
 */
export function sqliteFileResponse(snapshot: SqliteSnapshot): Response {
  const stream = fs.createReadStream(snapshot.path);
  // close 在正常结束与客户端中断时都会触发，确保临时文件不残留。
  stream.once("close", snapshot.cleanup);
  stream.once("error", snapshot.cleanup);

  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
    status: 200,
    headers: {
      "content-type": "application/x-sqlite3",
      "content-disposition": `attachment; filename="${snapshot.filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return jsonResponse(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      STATUS_BY_CODE[error.code],
    );
  }

  console.error("[api] unexpected error", error);
  return jsonResponse(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "本地服务异常，请查看终端日志",
      },
    },
    500,
  );
}
