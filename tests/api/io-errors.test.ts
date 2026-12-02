import { describe, expect, it } from "vitest";
import type { ImportPreviewResult, TemplateFormat } from "@/lib/io/contracts";
import { AppError } from "@/server/errors";
import {
  handleExportCsv,
  handleExportJson,
  handleGetTemplate,
} from "@/server/http/handlers/io";
import { errorResponse } from "@/server/http/respond";
import { createTestDb } from "../helpers/db";
import { apiRequest } from "./helpers";

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function templateRequest(entity: string, format: string): Request {
  return apiRequest(`/api/io/templates/${entity}?format=${format}`);
}

describe("IO 错误映射与脱敏", () => {
  it("非法 entity / format 返回 400 VALIDATION_ERROR", async () => {
    const badEntity = handleGetTemplate(
      templateRequest("nope", "csv"),
      "nope",
    );
    expect(badEntity.status).toBe(400);
    expect(((await badEntity.json()) as ErrorBody).error.code).toBe(
      "VALIDATION_ERROR",
    );

    const badFormat = handleGetTemplate(
      templateRequest("plates", "pdf"),
      "plates",
    );
    expect(badFormat.status).toBe(400);
    expect(((await badFormat.json()) as ErrorBody).error.code).toBe(
      "VALIDATION_ERROR",
    );
  });

  it("CSV 导出非法 entity 返回 400，JSON 导出无需参数", () => {
    const testDb = createTestDb({ seed: true });
    try {
      const bad = handleExportCsv("nope", testDb.db);
      expect(bad.status).toBe(400);

      const good = handleExportJson(testDb.db);
      expect(good.status).toBe(200);
    } finally {
      testDb.close();
    }
  });

  it("IMPORT_HAS_ERRORS 返回 400 且 details 保留行级错误", async () => {
    const details: ImportPreviewResult = {
      totalRows: 1,
      validRows: 0,
      createdCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      coordConvertedCount: 0,
      errors: [{ row: 1, field: "avg_price_sqm", message: "必须为正整数" }],
    };
    const response = errorResponse(
      new AppError("IMPORT_HAS_ERRORS", "导入包含错误，未写入任何数据", details),
    );
    expect(response.status).toBe(400);

    const body = (await response.json()) as ErrorBody;
    expect(body.error.code).toBe("IMPORT_HAS_ERRORS");
    expect(
      (body.error.details as ImportPreviewResult).errors[0]?.field,
    ).toBe("avg_price_sqm");
  });

  it("高德上游错误映射 502 且消息不含 Key 或完整 URL", async () => {
    process.env.AMAP_WEB_SERVICE_KEY = "secret-error-key";
    try {
      const response = errorResponse(
        new AppError(
          "AMAP_UPSTREAM_ERROR",
          "高德服务错误: INVALID_USER_KEY (10001)（key=***）",
        ),
      );
      expect(response.status).toBe(502);

      const text = await response.text();
      expect(text).not.toContain("secret-error-key");
      expect(text).not.toMatch(/[?&]key=(?!\*\*\*)/);
      expect((JSON.parse(text) as ErrorBody).error.code).toBe(
        "AMAP_UPSTREAM_ERROR",
      );
    } finally {
      delete process.env.AMAP_WEB_SERVICE_KEY;
    }
  });

  it("模板格式参数缺省为 csv，非法实体即使缺省格式也 400", () => {
    const defaultFormat = handleGetTemplate(
      apiRequest("/api/io/templates/communities"),
      "communities",
    );
    expect(defaultFormat.status).toBe(200);
    const contentType = defaultFormat.headers.get("content-type");
    expect(contentType).toBe("text/csv; charset=utf-8");

    const badEntity = handleGetTemplate(
      apiRequest("/api/io/templates/nope"),
      "nope",
    );
    expect(badEntity.status).toBe(400);
  });

  it("支持的模板格式 csv/xlsx 均返回附件下载头", () => {
    const testDb = createTestDb({ seed: true });
    try {
      for (const entity of ["plates", "communities"] as const) {
        for (const format of ["csv", "xlsx"] as TemplateFormat[]) {
          const response = handleGetTemplate(
            templateRequest(entity, format),
            entity,
          );
          expect(response.status).toBe(200);
          expect(response.headers.get("content-disposition")).toContain(
            `house-${entity}-template.${format}`,
          );
        }
      }
    } finally {
      testDb.close();
    }
  });
});
