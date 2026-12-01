import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    setupFiles: ["tests/setup.ts", "tests/setup-dom.ts"],
    testTimeout: 10_000,
    // 001/002 的性能测试对并行 CPU 竞争敏感；顺序跑文件保证 p50 门禁稳定。
    fileParallelism: false,
  },
});
