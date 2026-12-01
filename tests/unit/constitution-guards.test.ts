import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SCAN_DIRS = ["src/lib", "src/server", "src/app/api", "scripts"];
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs"]);

const FORBIDDEN_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "网络 fetch 调用", pattern: /\bfetch\s*\(/ },
  { name: "高德 Key 变量", pattern: /AMAP_(WEB_SERVICE_KEY|KEY)|NEXT_PUBLIC_AMAP/ },
  { name: "LLM Key/Base URL 变量", pattern: /LLM_(API_KEY|BASE_URL)/ },
  { name: "CSV/Excel 依赖", pattern: /from\s+["'](xlsx|papaparse)["']/ },
  { name: "粘贴解析实现", pattern: /paste[-_ ]?parser|parsePastedText/i },
  { name: "二手房税费精算", pattern: /taxCalculator|二手房税费/ },
  { name: "疑似硬编码密钥", pattern: /sk-[A-Za-z0-9]{20,}/ },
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

describe("服务端范围与 Local-First 守卫", () => {
  it("服务端/API 不包含 003/004 功能或外部请求；浏览器 fetch 仅限 src/client", () => {
    const files = SCAN_DIRS.flatMap(collectFiles);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const { name, pattern } of FORBIDDEN_PATTERNS) {
        if (pattern.test(content)) {
          violations.push(`${path.relative(process.cwd(), file)}: ${name}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
