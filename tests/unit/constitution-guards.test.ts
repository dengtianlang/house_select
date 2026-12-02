import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SCAN_DIRS = ["src/lib", "src/server", "src/app/api", "scripts"];
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs"]);

/**
 * 003 白名单：唯一允许外网 fetch 与高德服务端 Key 的边界。
 */
const AMAP_DIR = "src/server/amap/";
/** 003 白名单：唯一允许引入 CSV/Excel 解析库的边界。 */
const IO_DIR = "src/server/io/";
/** 004 白名单：唯一允许外网 fetch 与 `LLM_*` 密钥配置的服务端边界。 */
const LLM_DIR = "src/server/llm/";
/** 004 纯解析层：不得含网络、环境变量或数据库依赖。 */
const PARSER_LIB_DIR = "src/lib/parser/";

interface ForbiddenRule {
  name: string;
  pattern: RegExp;
  /** 命中这些相对路径前缀的文件豁免本条规则。 */
  allowedPrefixes?: string[];
}

const FORBIDDEN_PATTERNS: ForbiddenRule[] = [
  {
    name: "网络 fetch 调用",
    pattern: /\bfetch\s*\(/,
    allowedPrefixes: [AMAP_DIR, LLM_DIR],
  },
  {
    name: "服务端高德 Key 变量",
    pattern: /AMAP_WEB_SERVICE_KEY/,
    allowedPrefixes: [AMAP_DIR],
  },
  { name: "前端高德 Key 泄漏到服务端", pattern: /NEXT_PUBLIC_AMAP/ },
  {
    name: "LLM Key/Base URL 变量",
    pattern: /LLM_(API_KEY|BASE_URL|MODEL)/,
    allowedPrefixes: [LLM_DIR],
  },
  {
    name: "CSV/Excel 依赖",
    pattern: /from\s+["'](xlsx|papaparse)["']/,
    allowedPrefixes: [IO_DIR],
  },
  { name: "二手房税费精算", pattern: /taxCalculator|二手房税费/ },
  { name: "疑似硬编码密钥", pattern: /sk-[A-Za-z0-9]{20,}/ },
];

const PARSER_PURITY_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "外网 fetch", pattern: /\bfetch\s*\(/ },
  { name: "环境变量", pattern: /process\.env/ },
  { name: "服务端模块导入", pattern: /from\s+["'][^"']*(?:@\/server\/|\/server\/)/ },
  { name: "数据库模块导入", pattern: /from\s+["'][^"']*(?:@\/lib\/db\/|\/db\/)/ },
  { name: "LLM Key 变量", pattern: /LLM_/ },
];

function collectFiles(directory: string): string[] {
  const absolute = path.resolve(directory);
  if (!fs.existsSync(absolute)) return [];
  const files: string[] = [];
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    const fullPath = path.join(absolute, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath));
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }
  return files;
}

function toRelative(file: string): string {
  return path.relative(process.cwd(), file).split(path.sep).join("/");
}

describe("服务端范围与 Local-First 守卫", () => {
  it("除 003 白名单目录外，服务端/API 不包含外网请求、解析依赖、004 或 Phase 3 功能", () => {
    const files = SCAN_DIRS.flatMap(collectFiles);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const relative = toRelative(file);
      const content = fs.readFileSync(file, "utf8");
      for (const { name, pattern, allowedPrefixes } of FORBIDDEN_PATTERNS) {
        if (!pattern.test(content)) continue;
        if (allowedPrefixes?.some((prefix) => relative.startsWith(prefix))) {
          continue;
        }
        violations.push(`${relative}: ${name}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it("003/004 白名单只放行目录本身，不放行其父目录", () => {
    // 防止将来有人把白名单前缀写成 "src/server" 而整体失守。
    expect(AMAP_DIR.endsWith("/")).toBe(true);
    expect(IO_DIR.endsWith("/")).toBe(true);
    expect(LLM_DIR.endsWith("/")).toBe(true);
    expect("src/server/services/geo-enrichment-service.ts".startsWith(AMAP_DIR)).toBe(
      false,
    );
    expect("src/lib/io/columns.ts".startsWith(IO_DIR)).toBe(false);
    expect("src/server/services/parser-preview-service.ts".startsWith(LLM_DIR)).toBe(
      false,
    );
  });

  it("src/lib/parser 保持纯函数边界：无网络、无 env、无 server/db 依赖、无 LLM_", () => {
    const files = collectFiles(PARSER_LIB_DIR);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const relative = toRelative(file);
      const content = fs.readFileSync(file, "utf8");
      for (const { name, pattern } of PARSER_PURITY_PATTERNS) {
        if (pattern.test(content)) violations.push(`${relative}: ${name}`);
      }
      if (/communityStars|comboRating/.test(content)) {
        // 仅 types/merge 的注释与防星级说明可能出现该词，不得实际赋值。
        if (/communityStars\s*[:=]|comboRating\s*[:=]/.test(content)) {
          violations.push(`${relative}: 生成主观星级`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
