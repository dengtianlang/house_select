import { AppError, type AppErrorCode } from "../errors";

const STATUS_BY_CODE: Record<AppErrorCode, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  DUPLICATE_COMMUNITY: 409,
  INVALID_REFERENCE: 400,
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
