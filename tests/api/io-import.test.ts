import {
  Blob as NodeBlob,
  Buffer,
  File as NodeFile,
} from "node:buffer";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { communities, plates } from "@/lib/db/schema";
import {
  handleGetTemplate,
  handleImport,
} from "@/server/http/handlers/io";
import { parseXlsxTable } from "@/server/io/xlsx";
import { BOM } from "../fixtures/geo-io";
import { createTestDb, type TestDatabase } from "../helpers/db";

/**
 * jsdom 会用自身的 File / Blob / FormData 覆盖 Node 全局，而 Request 仍是 Node 实现，
 * 导致 multipart 序列化与解析互不兼容。把 File / Blob 恢复为 Node 原生实现，
 * 并从 Node 原生 Response.formData() 取回原生 FormData 构造器，
 * 确保 multipart 请求能被 Request.formData() 正确解析。
 */
globalThis.File = NodeFile as unknown as typeof File;
globalThis.Blob = NodeBlob as unknown as typeof Blob;

const NATIVE_PROBE = await new Response("probe=1", {
  headers: { "content-type": "application/x-www-form-urlencoded" },
}).formData();
const NativeFormData = NATIVE_PROBE.constructor as unknown as {
  new (): FormData;
};

const IMPORT_URL = "http://localhost/api/io/import";

const MINIMAL_COMMUNITY_CSV =
  "name,plate_name,avg_price_sqm\n测试小区,望京,90000";

const INVALID_PRICE_CSV =
  "name,plate_name,avg_price_sqm\n错误小区,望京,0";

interface ImportRowErrorBody {
  row: number;
  field: string;
  message: string;
}

interface ImportPreviewBody {
  totalRows: number;
  validRows: number;
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  coordConvertedCount: number;
  errors: ImportRowErrorBody[];
}

interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ImportPreviewBody;
  };
}

function templateRequest(entity: string, format: string): Request {
  return new Request(
    `http://localhost/api/io/templates/${entity}?format=${format}`,
  );
}

function contentTypeFor(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  if (lower.endsWith(".csv")) {
    return "text/csv";
  }
  return "text/plain";
}

/**
 * 构造 multipart 导入请求。
 * entity 传 null 时不写 entity 字段（用于缺少 entity 的校验用例）。
 */
function multipartRequest(
  entity: string | null,
  dryRun: boolean | string,
  filename: string,
  content: string | Uint8Array,
): Request {
  const form = new NativeFormData();
  if (entity !== null) {
    form.append("entity", entity);
  }
  form.append("dryRun", String(dryRun));
  form.append(
    "file",
    new NodeFile([content], filename, {
      type: contentTypeFor(filename),
    }) as unknown as Blob,
  );

  return new Request(IMPORT_URL, { method: "POST", body: form });
}

function metaOnlyRequest(
  entity: string | null,
  dryRun: string,
): Request {
  const form = new NativeFormData();
  if (entity !== null) {
    form.append("entity", entity);
  }
  form.append("dryRun", dryRun);
  return new Request(IMPORT_URL, { method: "POST", body: form });
}

async function responseBytes(response: Response): Promise<Uint8Array> {
  return new Uint8Array(await response.arrayBuffer());
}

/** 保留 BOM 的 UTF-8 解码（Response.text() 会吞掉 BOM）。 */
function decodePreservingBom(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
}

async function responseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function communityCount(testDb: TestDatabase): number {
  return testDb.db.select().from(communities).all().length;
}

describe("IO 导入 API", () => {
  describe("GET /api/io/templates/[entity]", () => {
    it("板块 CSV 模板返回 BOM、CSV 头与附件名，首列为 name", async () => {
      const response = handleGetTemplate(
        templateRequest("plates", "csv"),
        "plates",
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "text/csv; charset=utf-8",
      );
      expect(response.headers.get("content-disposition")).toContain(
        "house-plates-template.csv",
      );

      const text = decodePreservingBom(await responseBytes(response));
      expect(text.startsWith(BOM)).toBe(true);
      const firstLine = text.slice(BOM.length).split("\n")[0] ?? "";
      expect(firstLine.split(",")[0]).toBe("name");
    });

    it("小区 XLSX 模板返回 PK 字节与 name,plate_name 表头", async () => {
      const response = handleGetTemplate(
        templateRequest("communities", "xlsx"),
        "communities",
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      expect(response.headers.get("content-disposition")).toContain(
        "house-communities-template.xlsx",
      );

      const bytes = await responseBytes(response);
      expect(bytes[0]).toBe(0x50); // 'P'
      expect(bytes[1]).toBe(0x4b); // 'K'

      const table = parseXlsxTable(bytes);
      expect(table.headers.slice(0, 2)).toEqual(["name", "plate_name"]);
    });

    it("非法实体或格式返回 400 VALIDATION_ERROR", async () => {
      const badEntity = handleGetTemplate(
        templateRequest("nope", "csv"),
        "nope",
      );
      expect(badEntity.status).toBe(400);
      const entityBody = await responseJson<ApiErrorBody>(badEntity);
      expect(entityBody.error.code).toBe("VALIDATION_ERROR");

      const badFormat = handleGetTemplate(
        templateRequest("plates", "pdf"),
        "plates",
      );
      expect(badFormat.status).toBe(400);
      const formatBody = await responseJson<ApiErrorBody>(badFormat);
      expect(formatBody.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("POST /api/io/import", () => {
    it("dryRun=true 返回预览统计且不写库", async () => {
      const testDb = createTestDb({ seed: true });
      try {
        const before = communityCount(testDb);

        const response = await handleImport(
          multipartRequest(
            "communities",
            true,
            "minimal.csv",
            MINIMAL_COMMUNITY_CSV,
          ),
          testDb.db,
        );

        expect(response.status).toBe(200);
        const body = await responseJson<ImportPreviewBody>(response);
        expect(body.totalRows).toBe(1);
        expect(body.validRows).toBe(1);
        expect(body.createdCount).toBe(1);
        expect(body.errors).toEqual([]);

        expect(communityCount(testDb)).toBe(before);
      } finally {
        testDb.close();
      }
    });

    it("dryRun=false 提交写入，重复提交按唯一键 unchanged", async () => {
      const testDb = createTestDb({ seed: true });
      try {
        const before = communityCount(testDb);

        const first = await handleImport(
          multipartRequest(
            "communities",
            false,
            "minimal.csv",
            MINIMAL_COMMUNITY_CSV,
          ),
          testDb.db,
        );
        expect(first.status).toBe(200);
        const firstBody = await responseJson<ImportPreviewBody>(first);
        expect(firstBody.createdCount).toBe(1);
        expect(communityCount(testDb)).toBe(before + 1);

        const found = testDb.db
          .select({ name: communities.name, plateName: plates.name })
          .from(communities)
          .innerJoin(plates, eq(communities.plateId, plates.id))
          .where(eq(communities.name, "测试小区"))
          .all();
        expect(found).toHaveLength(1);
        expect(found[0]?.plateName).toBe("望京");

        // 复用同一文件重新上传：唯一键命中且字段一致 → unchanged。
        const second = await handleImport(
          multipartRequest(
            "communities",
            false,
            "minimal.csv",
            MINIMAL_COMMUNITY_CSV,
          ),
          testDb.db,
        );
        expect(second.status).toBe(200);
        const secondBody = await responseJson<ImportPreviewBody>(second);
        expect(secondBody.createdCount).toBe(0);
        expect(secondBody.updatedCount).toBe(0);
        expect(secondBody.unchangedCount).toBe(1);
        expect(communityCount(testDb)).toBe(before + 1);
      } finally {
        testDb.close();
      }
    });

    it("存在错误行时返回 400 IMPORT_HAS_ERRORS 且零写入", async () => {
      const testDb = createTestDb({ seed: true });
      try {
        const before = communityCount(testDb);

        const response = await handleImport(
          multipartRequest("communities", false, "bad.csv", INVALID_PRICE_CSV),
          testDb.db,
        );

        expect(response.status).toBe(400);
        const body = await responseJson<ApiErrorBody>(response);
        expect(body.error.code).toBe("IMPORT_HAS_ERRORS");

        const errors = body.error.details?.errors ?? [];
        expect(
          errors.some(
            (error) =>
              error.row === 1 && error.field === "avg_price_sqm",
          ),
        ).toBe(true);

        expect(communityCount(testDb)).toBe(before);
      } finally {
        testDb.close();
      }
    });

    it("文件防护：扩展名/缺文件/超大文件/非 multipart 均 400", async () => {
      const testDb = createTestDb({ seed: true });
      try {
        const txtResponse = await handleImport(
          multipartRequest("communities", true, "notes.txt", "not a table"),
          testDb.db,
        );
        expect(txtResponse.status).toBe(400);
        const txtBody = await responseJson<ApiErrorBody>(txtResponse);
        expect(txtBody.error.code).toBe("VALIDATION_ERROR");
        expect(txtBody.error.message).toContain("仅支持");

        const missingFileResponse = await handleImport(
          metaOnlyRequest("communities", "true"),
          testDb.db,
        );
        expect(missingFileResponse.status).toBe(400);
        const missingFileBody =
          await responseJson<ApiErrorBody>(missingFileResponse);
        expect(missingFileBody.error.code).toBe("VALIDATION_ERROR");

        const oversizedResponse = await handleImport(
          multipartRequest(
            "communities",
            true,
            "oversized.csv",
            new Uint8Array(5 * 1024 * 1024 + 1),
          ),
          testDb.db,
        );
        expect(oversizedResponse.status).toBe(400);
        const oversizedBody =
          await responseJson<ApiErrorBody>(oversizedResponse);
        expect(oversizedBody.error.code).toBe("VALIDATION_ERROR");
        expect(oversizedBody.error.message).toContain("5MB");

        const jsonRequest = new Request(IMPORT_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ entity: "communities", dryRun: true }),
        });
        const jsonResponse = await handleImport(jsonRequest, testDb.db);
        expect(jsonResponse.status).toBe(400);
        const jsonBody = await responseJson<ApiErrorBody>(jsonResponse);
        expect(jsonBody.error.code).toBe("VALIDATION_ERROR");
      } finally {
        testDb.close();
      }
    });

    it("缺少 entity 或非法 dryRun 返回 400 VALIDATION_ERROR", async () => {
      const testDb = createTestDb({ seed: true });
      try {
        const missingEntityResponse = await handleImport(
          multipartRequest(
            null,
            true,
            "minimal.csv",
            MINIMAL_COMMUNITY_CSV,
          ),
          testDb.db,
        );
        expect(missingEntityResponse.status).toBe(400);
        const missingEntityBody =
          await responseJson<ApiErrorBody>(missingEntityResponse);
        expect(missingEntityBody.error.code).toBe("VALIDATION_ERROR");

        const badDryRunResponse = await handleImport(
          multipartRequest(
            "communities",
            "maybe",
            "minimal.csv",
            MINIMAL_COMMUNITY_CSV,
          ),
          testDb.db,
        );
        expect(badDryRunResponse.status).toBe(400);
        const badDryRunBody =
          await responseJson<ApiErrorBody>(badDryRunResponse);
        expect(badDryRunBody.error.code).toBe("VALIDATION_ERROR");
      } finally {
        testDb.close();
      }
    });
  });

  describe("环境 Key 泄漏防护", () => {
    it("模板响应头与正文均不包含 AMAP_WEB_SERVICE_KEY", async () => {
      const previous = process.env.AMAP_WEB_SERVICE_KEY;
      process.env.AMAP_WEB_SERVICE_KEY = "secret-leak-check-key";
      try {
        const csvResponse = handleGetTemplate(
          templateRequest("plates", "csv"),
          "plates",
        );
        const csvDisposition =
          csvResponse.headers.get("content-disposition") ?? "";
        const csvText = decodePreservingBom(
          await responseBytes(csvResponse),
        );
        expect(csvDisposition).not.toContain("AMAP_WEB_SERVICE_KEY");
        expect(csvText).not.toContain("AMAP_WEB_SERVICE_KEY");
        expect(csvText).not.toContain("secret-leak-check-key");

        const xlsxResponse = handleGetTemplate(
          templateRequest("communities", "xlsx"),
          "communities",
        );
        const xlsxDisposition =
          xlsxResponse.headers.get("content-disposition") ?? "";
        const xlsxText = Buffer.from(
          await responseBytes(xlsxResponse),
        ).toString("latin1");
        expect(xlsxDisposition).not.toContain("AMAP_WEB_SERVICE_KEY");
        expect(xlsxText).not.toContain("AMAP_WEB_SERVICE_KEY");
        expect(xlsxText).not.toContain("secret-leak-check-key");
      } finally {
        if (previous === undefined) {
          delete process.env.AMAP_WEB_SERVICE_KEY;
        } else {
          process.env.AMAP_WEB_SERVICE_KEY = previous;
        }
      }
    });
  });
});
