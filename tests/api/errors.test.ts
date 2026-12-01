import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/errors";
import { errorResponse } from "@/server/http/respond";

describe("API 错误映射", () => {
  it.each([
    ["VALIDATION_ERROR", 400],
    ["NOT_FOUND", 404],
    ["DUPLICATE_COMMUNITY", 409],
    ["INVALID_REFERENCE", 400],
  ] as const)("%s -> %s", async (code, status) => {
    const response = errorResponse(new AppError(code, "测试错误"));
    expect(response.status).toBe(status);
    const body = (await response.json()) as {
      error: { code: string; message: string };
    };
    expect(body.error.code).toBe(code);
    expect(body.error.message).toBe("测试错误");
  });

  it("未知异常返回 500 且不泄漏堆栈", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = errorResponse(new Error("内部秘密"));
      expect(response.status).toBe(500);
      const body = (await response.json()) as {
        error: { code: string; message: string };
      };
      expect(body.error.code).toBe("INTERNAL_ERROR");
      expect(body.error.message).not.toContain("内部秘密");
    } finally {
      spy.mockRestore();
    }
  });
});
