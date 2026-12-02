export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "DUPLICATE_COMMUNITY"
  | "INVALID_REFERENCE"
  | "ENRICHMENT_IN_PROGRESS"
  | "AMAP_UPSTREAM_ERROR"
  | "IMPORT_HAS_ERRORS";

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly details?: unknown;

  constructor(code: AppErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }
}
