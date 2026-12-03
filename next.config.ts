import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // 避免 next dev 自动生成/改写 AGENTS.md（本项目无需该自动文件）
  agentRules: false,
};

export default nextConfig;
