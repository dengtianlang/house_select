# 003 验收记录：高德地理增强、缓存队列与 CSV/Excel/全库导入导出

**Branch**: `003-geo-enrichment-and-io` | **Date**: 2026-12-01 | **Node**: v24.16.0

## 1. 自动化门禁

| 命令 | 结果 |
| :--- | :--- |
| `npm run test` | **60 文件 / 355 条测试全绿**（含 001/002 既有 156 条无回归） |
| `npm run typecheck` | 通过（`tsc --noEmit` 无输出） |
| `npm run build` | 通过（`next build --webpack`；`/data` 静态、geo/io API 动态） |
| `npx tsx scripts/verify-003.ts` | 10 项无 Key 端到端检查全部 PASS |
| `tests/unit/constitution-guards.test.ts` | 通过：`fetch`/`AMAP_*` 仅 `src/server/amap/**`，`xlsx`/`papaparse` 仅 `src/server/io/**` |

定向 Mock/限流验证：`tests/integration/geo-enrichment.test.ts`、`tests/api/geo.test.ts`、
`tests/unit/rate-limiter.test.ts` 共 **28 条通过**（QPS ≤ 2、缓存命中 0 外呼、`manual` 保护、
409/404/400/502 映射、Key 脱敏）。

## 2. 无 Key 端到端（`scripts/verify-003.ts`）

环境：显式清空高德服务端 Key 后启动/运行，所有高德调用注入“记录调用并抛错”的 transport。

| 检查 | 结果 |
| :--- | :--- |
| `GET /api/geo/status` | `mode=fallback`，`fallback=69/69`，69 个目标明细 |
| `POST /api/geo/enrich`（强制刷新） | `fallbackGenerated=69`，外部调用 `0` |
| 再次 enrich | `skippedCache=69`，`fallbackGenerated=0`，外部调用 `0` |
| `PATCH /api/geo/manual` | 写入 `source=manual`，status `manual=1` |
| `GET /api/geo/geocode` | `mode=fallback`、空候选、外部调用 `0` |
| CSV 导入 | 预检 `created=1`；提交后行数 +1；再次预检 `unchanged=1` |
| JSON 导出 | 7 表齐全，`house-backup-YYYYMMDD-HHmmss.json` |
| SQLite 快照 | 独立打开 `PRAGMA integrity_check=ok`，行数一致 |
| CSV 回导 | `plates`/`communities` 预检零错误、`created=updated=0`、`unchanged=totalRows` |
| 画像快选 | 8 个 GCJ-02 商圈快选坐标均在北京边界内 |

## 3. 浏览器双端视口（生产构建，无 Key 启动）

工具：`agent-browser`（Chrome/CDP）。判定 `max(docScrollWidth, bodyScrollWidth) <= max(docClientWidth, bodyClientWidth)`。

| 页面 | 1440×900 | 390×844 | 375×667 |
| :--- | :--- | :--- | :--- |
| `/data` | 1440/1440 ✅ | 390/390 ✅ | 375/375 ✅ |
| `/profile` | 1440/1440 ✅ | 390/390 ✅ | 375/375 ✅ |

补充检查：

- `/data` 移动端手工校准抽屉宽度 390px、`left=0/right=390`，页面无整页横向溢出；
  抽屉层级高于底部导航，`保存手工校准` 按钮可命中（修复共享 `Drawer` 的层级覆盖问题）。
- 导入预检：上传 CSV 后展示统计与行级错误表，表格容器 `overflow-x-auto`、首列 `sticky`。
- 三导出经 UI 点击下载成功：JSON 7 表（`plates=18`、`communities=51`）、
  `.db` `integrity_check=ok`（18/51）、CSV 带 UTF-8 BOM 且表头与导入模板一致。
- 无 Key 能力卡与补全面板均显示“无 Key 降级模式”；`开始补全` 禁用，`生成本地估算` 可用。
- `/profile` 两个工作地均渲染地址关键词输入与商圈快选；浏览器控制台无 error/uncaught。
- 截图（临时文件，未入库）：`/tmp/house-003-shots/final-data-*.png`、
  `/tmp/house-003-shots/final-profile-*.png`、`data-manual-drawer-bottom-fixed-390x844.png`、
  `data-import-preview-390x844.png`。

## 4. 范围与密钥审计

- `rg -l AMAP_WEB_SERVICE_KEY src scripts`：仅 `src/server/amap/config.ts`、`client.ts`。
- `rg -n "LLM_(API_KEY|BASE_URL)" src scripts`：无命中（004 未偷渡）。
- `rg -n "from \"(xlsx|papaparse)\"" src`：仅 `src/server/io/csv.ts`、`xlsx.ts`。
- `rg -n "sk-[A-Za-z0-9]{20,}|taxCalculator|二手房税费|parsePastedText" src scripts`：无命中。
- JSON/SQLite/CSV 导出正文与响应头均不包含环境变量或 Key；测试已断言。
- 未提交 `.env.local` 或 `data/*.db`。
