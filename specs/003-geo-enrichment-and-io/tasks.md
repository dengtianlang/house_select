# 003 任务清单：高德地理增强、缓存队列与导入导出

**Branch**: `003-geo-enrichment-and-io` | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)
**基线**: 001+002 已提交于 `e0d347e`；现有 37 测试文件 / 156 条测试全绿。

## 执行规则

- `[P]` = 前置任务完成后，可由子 Agent 并行；同一 `[P]` 批次内**不得修改同一文件**。
- 每个任务完成后立即验收并在此文件打 `- [x]`；禁止多个 Agent 同时编辑本文件。
- 每个 Phase 结束必须跑本节“Phase Gate”，通过后按宪章清理上下文，再进入下一 Phase。
- 仅允许在 `src/server/amap/**` 使用 `fetch` / `AMAP_WEB_SERVICE_KEY`，仅允许在 `src/server/io/**` 引入 `xlsx` / `papaparse`。
- 严禁实现 004（LLM/粘贴解析/Diff）或 Phase 3（房源税费）；严禁硬编码或打印任何 Key。

---

## Phase 0 — 前置准备与纯逻辑基础

**目标**：完成分支、依赖、共享契约、坐标/估算/POI/限流模块与守卫白名单；US1/US2/US3 均可在此基础上并行。

- [x] T001 创建 `003-geo-enrichment-and-io` 分支（自 `002` / `e0d347e` 切出，确认含 001+002 代码）。
- [x] T002 更新 `.specify/feature.json` 为 `{"feature_directory":"specs/003-geo-enrichment-and-io"}`。
- [x] T003 安装 `papaparse`、`xlsx`、`@types/papaparse`；更新 `package.json`、`package-lock.json`、`.env.example`（仅空值 `AMAP_WEB_SERVICE_KEY=`）。
- [x] T004 增量扩展 `src/lib/scoring/types.ts`：`PoiSummary.counts?`、`CommuteResult.origin?`（向后兼容，不改既有字段）。
- [x] T005 [P] 新建 `src/lib/geo/contracts.ts`：状态、补全、手工校准、地理编码 DTO 与目标来源类型。依赖 T004。
- [x] T006 [P] 新建 `src/lib/io/contracts.ts`：导入预览/提交、模板、JSON 导出、下载响应 DTO。依赖 T004。
- [x] T007 [P] 新建 `src/lib/geo/coord-transform.ts`：WGS-84/BD-09 → GCJ-02、北京边界校验、非法输入抛纯错误。依赖 T005。
- [x] T008 [P] 新建 `src/lib/geo/haversine.ts` 与 `src/lib/geo/fallback-estimator.ts`：距离与公交/驾车基线估算。依赖 T005。
- [x] T009 [P] 新建 `src/lib/geo/poi-rating.ts`：透明 POI 计数 → 1–5 星与 notes。依赖 T005。
- [x] T010 [P] 新建 `src/lib/io/columns.ts`：plates/communities 规范列、中文别名、空值/布尔/标签解析规则。依赖 T006。
- [x] T011 [P] 新建 `src/lib/validation/geo-enrichment.ts`：enrich/manual/geocode Zod 入参。依赖 T005。
- [x] T012 [P] 新建 `src/lib/validation/io.ts`：multipart 字段、列值、坐标/星级/引用校验。依赖 T006。
- [x] T013 更新 `tests/unit/constitution-guards.test.ts`：`fetch`/`AMAP_*` 仅白名单 `src/server/amap/**`，`xlsx`/`papaparse` 仅白名单 `src/server/io/**`；继续拦截 004/Phase 3/硬编码密钥。**必须先于 T014。**
- [x] T014 [P] 新建 `src/server/amap/rate-limiter.ts`：全局 500ms 最小间隔、可注入时钟与 sleep。依赖 T013。
- [x] T015 [P] 新建 `src/server/amap/config.ts`、`src/server/amap/client.ts`：Key 判定、8s 超时、公交/驾车/步行/POI/Place 调用、URL 脱敏。依赖 T013、T005。
- [x] T016 [P] 新建 `src/server/amap/normalizers.ts`、`src/server/amap/errors.ts`：响应归一、分钟取整、全局/单项错误分类。依赖 T005、T015。
- [x] T017 [P] 新建 `tests/fixtures/amap.ts`、`tests/fixtures/geo-io.ts`：稳定 Mock 响应、CSV/XLSX 样例、坐标样例。依赖 T005、T006。
- [x] T018 [P] 新建 `tests/unit/coord-transform.test.ts`：WGS/BD 转换、往返误差、北京边界、非法坐标。依赖 T007。
- [x] T019 [P] 新建 `tests/unit/fallback-poi.test.ts`：Haversine、通勤基线、POI 阈值边界。依赖 T008、T009。
- [x] T020 [P] 新建 `tests/unit/rate-limiter.test.ts`：QPS ≤ 2、串行、错误后继续。依赖 T014。
- [x] T021 [P] 新建 `tests/unit/amap-normalizers.test.ts`：公交/驾车/步行/POI 响应解析与错误脱敏。依赖 T016。
- [x] T022 [P] 新建 `tests/unit/io-columns.test.ts`：BOM/别名/空值/标签 `NONE`/无硬伤/非法行。依赖 T010、T012。

**Phase 0 Gate**
- `npm run typecheck` 通过；`npx vitest run tests/unit/coord-transform.test.ts tests/unit/fallback-poi.test.ts tests/unit/rate-limiter.test.ts tests/unit/amap-normalizers.test.ts tests/unit/io-columns.test.ts tests/unit/constitution-guards.test.ts` 全绿。
- 守卫测试证明 `src/lib`/`src/app/api` 仍无 `fetch`、`xlsx`、`papaparse`、Key、LLM/税费模式。

---

## Phase 1 — US1：高德限流补全、缓存复用、无 Key 降级与手工校准（P1）

**目标**：完成 `/api/geo/*` 四端点与缓存/降级/手调闭环，不依赖 UI。

- [x] T023 [P] 扩展 `src/server/repositories/geo-repository.ts`：`listGeoCacheRows`、按 `workplaceHash` 覆盖统计、目标状态查询、`upsertGeoCacheRow`（唯一键冲突更新）、手工载荷合并。依赖 T004、T005。
- [x] T024 [P] 新建 `src/server/services/geo-enrichment-service.ts`：目标展开（板块+小区）、`scope`、缓存跳过、`manual` 保护、fallback、运行锁、逐项汇总。依赖 T023。
- [x] T025 [P] 新建 `src/server/services/geo-manual-service.ts`：PATCH 校验、按 `workplaceId` 合并、写 `manual`。依赖 T023。
- [x] T026 [P] 新建 `src/server/services/geo-geocode-service.ts`：北京 Place 检索、最多 5 候选、无 Key/失败降级。依赖 T015、T023。
- [x] T027 扩展 `src/server/http/respond.ts`（或 `errors.ts`）：`ENRICHMENT_IN_PROGRESS → 409`、`AMAP_UPSTREAM_ERROR → 502`、错误消息脱敏。依赖 T023。
- [x] T028 新建 `src/server/http/handlers/geo.ts`：status / enrich / manual / geocode，支持注入 Mock 客户端；复用 002 响应与解析工具。依赖 T024、T025、T026、T027。
- [x] T029 [P] 新建 `src/app/api/geo/status/route.ts`。依赖 T028。
- [x] T030 [P] 新建 `src/app/api/geo/enrich/route.ts`（`maxDuration = 300`）。依赖 T028。
- [x] T031 [P] 新建 `src/app/api/geo/manual/route.ts`。依赖 T028。
- [x] T032 [P] 新建 `src/app/api/geo/geocode/route.ts`。依赖 T028。
- [x] T033 [P] 新建 `tests/integration/geo-enrichment.test.ts`：缓存命中 0 外呼、QPS、manual 保护、force/overwrite、409、全局错误中止、小区回退板心。依赖 T024、T028。
- [x] T034 [P] 新建 `tests/api/geo.test.ts` + `tests/api/geo-helpers.ts`：四端点、无 Key 降级、参数/404/409/502、响应无 Key。依赖 T028–T032。
- [x] T035 [P] 新建 `tests/integration/geo-manual.test.ts`：部分合并、workplaceId 校验、立即影响评估。依赖 T025、T028。

**Phase 1 Gate**
- 定向测试全绿；Mock 模式下第二遍补全外呼为 0；无 Key 全端点 200 且零外呼；409/404/400/502 映射正确；任何响应/错误不含 Key 或完整上游 URL。

---

## Phase 2 — US2：CSV / Excel 模板、预检与幂等 Upsert（P1）

**目标**：完成导入后端；任何预检错误零写入，重复导入完全幂等。

- [x] T036 [P] 新建 `src/server/io/csv.ts`：PapaParse、UTF-8 BOM、CRLF/LF、引号内逗号、空尾行、模板/导出序列化。依赖 T010、T012。
- [x] T037 [P] 新建 `src/server/io/xlsx.ts`：SheetJS 读取首个工作表、空尾行、模板（数据+字段说明）生成。依赖 T010、T012。
- [x] T038 [P] 新建 `src/server/io/merge.ts`：空单元格保留、嵌套 JSON 合并、`pitfall_tags` NONE 语义、变更判定（unchanged）。依赖 T010。
- [x] T039 新建 `src/server/repositories/import-repository.ts`：按名称解析行政区/板块（含跨区重名）、事务内按唯一键查询/创建/更新。依赖 T004。
- [x] T040 新建 `src/server/services/data-import-service.ts`（预检半）：文件表头/行数/引用/坐标/星级校验，`ImportPreviewResult`，同文件重复键拦截。依赖 T036、T037、T038、T039。
- [x] T041 扩展 `src/server/services/data-import-service.ts`（提交半）：全部通过后单事务 Upsert、新建 `data_source=import`、更新空列不覆盖、统计 created/updated/unchanged/coordConverted。依赖 T040。
- [x] T042 [P] 新建 `src/server/services/data-template-service.ts`：CSV BOM 与 XLSX 模板、示例行、字段说明。依赖 T036、T037。
- [x] T043 新建 `src/server/http/handlers/io.ts`（模板/导入）：multipart 5MB/2000 行防护、`dryRun` 解析、AppError 映射。依赖 T041、T042。
- [x] T044 [P] 新建 `src/app/api/io/templates/[entity]/route.ts`。依赖 T043。
- [x] T045 [P] 新建 `src/app/api/io/import/route.ts`。依赖 T043。
- [x] T046 [P] 新建 `tests/unit/io-parsers.test.ts`：CSV BOM/换行/引号、XLSX 空行、模板列、错误行号。依赖 T036、T037。
- [x] T047 [P] 新建 `tests/integration/import-idempotency.test.ts`：同文件两遍、行数不变、geo/notes/school/quality 保留、空列不覆盖、NONE 清空、坐标纠偏。依赖 T041、T043。
- [x] T048 [P] 新建 `tests/api/io-import.test.ts`：模板下载、dryRun 错误、errors 阻断、409?（无）、400 文件防护、成功提交。依赖 T043–T045。
- [x] T049 [P] 新建 `tests/integration/import-errors.test.ts`：缺列、未知板块/行政区、均价、越界/非法坐标、星级无 rationale、跨区重名、同文件重复。依赖 T040。

**Phase 2 Gate**
- 定向测试全绿；重复导入行数与内容幂等；既有 `geo_enrichment_cache`、`viewing_notes`、`school_card`、`quality_scores` 零丢失；WGS/BD 入库 `coord_system=gcj02`；任一错误行零写入。

---

## Phase 3 — US3：JSON / SQLite / CSV 全库备份导出（P2）

**目标**：7 表 JSON、WAL 一致性 `.db`、可回导 CSV。

- [x] T050 新建 `src/server/services/data-export-service.ts` + `src/app/api/io/export/json/route.ts`：7 表 JSON、`schemaVersion`/`exportedAt`、时间戳文件名。依赖 T004。
- [x] T051 [P] 新建 `src/server/services/sqlite-snapshot-service.ts`：`VACUUM INTO` 临时快照、随机路径、清理。依赖 T004。
- [x] T052 [P] 新建 `src/app/api/io/export/sqlite/route.ts`：`Readable.toWeb` 流式下载、`after()` 清理、`application/x-sqlite3`。依赖 T051。
- [x] T053 扩展 `src/server/services/data-export-service.ts` + `src/app/api/io/export/csv/[entity]/route.ts`：复用导入列与 BOM，导出 plates/communities。依赖 T050、T010、T036。
- [x] T054 [P] 新建 `tests/integration/export-json.test.ts`：7 表行数一致、元信息、无环境变量/Key。依赖 T050。
- [x] T055 [P] 新建 `tests/integration/export-sqlite.test.ts`：WAL 写入后快照可独立打开、`integrity_check=ok`、行数一致、临时文件清理。依赖 T051、T052。
- [x] T056 [P] 新建 `tests/api/io-export.test.ts` + `tests/integration/export-csv-roundtrip.test.ts`：下载头/文件名、CSV 回导成功、幂等。依赖 T053。
- [x] T057 [P] 新建 `tests/api/io-errors.test.ts`：非法 entity/format、未找到、上游错误脱敏（与 US1 交叉）。依赖 T043、T050、T053。

**Phase 3 Gate**
- JSON 含 7 表且计数一致；`.db` 可独立打开且 `integrity_check=ok`；CSV 导出的文件可直接 dryRun 通过并回导。

---

## Phase 4 — US4：双端 `/data` 数据中心与画像地理编码（P2）

**目标**：单栈完成 PC/移动端 UI；无 Key 全流程可用；无整页横向溢出。

- [x] T058 扩展 `src/client/types.ts`、`src/client/api.ts`：geo/io DTO 与 fetch 函数（浏览器 fetch 仅限 `src/client`）。依赖 T005、T006、T028、T043、T050、T053。
- [x] T059 新建 `src/components/data/use-data-center.ts`：加载 status、运行中轮询、错误/刷新、导入/导出动作状态。依赖 T058。
- [x] T060 [P] 新建 `src/components/data/capability-card.tsx`：模式徽章、覆盖率、hash 短码、最后更新时间。依赖 T059。
- [x] T061 [P] 新建 `src/components/data/geo-enrichment-panel.tsx` + `geo-target-list.tsx`：范围/强制/覆盖 manual、结果摘要、逐目标来源与 `plate_center` 提示。依赖 T059。
- [x] T062 [P] 新建 `src/components/data/manual-geo-drawer.tsx`：Vaul 抽屉，编辑通勤/地铁/POI，Zod 错误展示。依赖 T059。
- [x] T063 [P] 新建 `src/components/data/import-panel.tsx`：entity/format、模板下载、文件选择、dryRun、确认入库、5MB 提示。依赖 T059。
- [x] T064 [P] 新建 `src/components/data/import-preview.tsx`：新增/更新/未变/纠偏统计、行级错误表、容器内横滑 + 首列 sticky。依赖 T059。
- [x] T065 [P] 新建 `src/components/data/export-panel.tsx`：JSON/.db/CSV 下载、文件名与说明。依赖 T059。
- [x] T066 [P] 新建 `src/components/data/paste-parser-placeholder.tsx`：仅 004 预告，无解析控件。依赖 T059。
- [x] T067 新建 `src/components/data/data-center-page.tsx` 并替换 `src/app/data/page.tsx`：能力卡 + 三功能区 + 004 占位；PC 分栏/移动堆叠。依赖 T060–T066。
- [x] T068 新建 `src/components/profile/geocode-picker.tsx` 并增量修改 `workplace-editor.tsx`：地址检索、5 候选、回填；无 Key 保留商圈快选。依赖 T058、T032。
- [x] T069 [P] 新建 `tests/components/data-center.test.tsx`：能力卡、无 Key、补全按钮、导入预览、导出区、004 卡片。依赖 T067。
- [x] T070 [P] 新建 `tests/components/manual-geo-drawer.test.tsx`：字段、校验、提交载荷、移动交互。依赖 T062。
- [x] T071 [P] 新建 `tests/components/import-preview.test.tsx`：错误行号/字段、统计、sticky/滚动类。依赖 T064。
- [x] T072 [P] 新建 `tests/components/profile-geocode.test.tsx`：候选回填、无 Key 提示、现有输入不清空。依赖 T068。
- [x] T073 [P] 新建 `tests/components/use-data-center.test.tsx`：轮询/409/刷新/错误不崩溃。依赖 T059。

**Phase 4 Gate**
- `npm run typecheck`、定向组件测试全绿；`npm run build` 通过。
- 浏览器（或 RTL + agent-browser）验证 1440×900、390×844、375×667：`/data` 与 `/profile` 无整页横向溢出；手调抽屉、导入预览、三导出可用；无 Key 模式徽章准确；页面无 error。

---

## Phase 5 — 全量验收与文档收口

- [x] T074 跑 `npm run test`，修复全部失败；确认 001/002 既有 156 条无回归、003 新增全绿。
- [x] T075 跑 `npm run typecheck` 与 `npm run build`（`next build --webpack`）。
- [x] T076 无 Key 端到端：清空 `AMAP_WEB_SERVICE_KEY` 启动，验证 status=fallback、enrich fallback、manual、导入、三种导出、`/profile` 商圈快选；零外呼。
- [x] T077 有 Key/Mock 端到端：注入 Mock 客户端验证限流、缓存命中 0 外呼、README 提示；**不输出真实 Key**；如有本地 Key 仅人工点验，不写入文档/日志。
- [x] T078 视口验收：1440×900 / 390×844 / 375×667，记录 `scrollWidth`、抽屉、表格容器、导出/导入全流程截图（临时文件）。
- [x] T079 更新 `README.md`（依赖、环境变量、`/data` 功能、测试数）与 `.env.example`；新建 `specs/003-geo-enrichment-and-io/verification.md`。
- [x] T080 守卫与密钥审计：`rg` 确认无 `AMAP_WEB_SERVICE_KEY` 明文值、无 `LLM_*`、无 `xlsx`/`papaparse` 越界导入、JSON/DB 导出不含 env；更新 spec 状态为 Implemented。
- [x] T081 回填本文件全部 `[x]`，确认无未完成项；按宪章提交前清理上下文。

**Phase 5 Gate**
- `npm run verify`、`npm run test`、`npm run typecheck`、`npm run build` 全绿。
- 无 Key 全功能可运行；有 Key Mock 限流与缓存命中通过；双端零溢出；导出文件可独立校验；无 004/Phase 3 偷渡；无密钥泄露。

---

## 依赖与并行摘要

- **串行骨架**：T003→T004→（T005/T006）→T013→T014/T015→T016→T023→T024/25/26→T028→T029–T032→T039→T040→T041→T043→T044/T045→T050→T051→T052→T053→T058→T059→T060–T066→T067→T068→T074–T081。
- **可并行批次**：
  - P0-A：T005、T006（T004 后）。
  - P0-B：T007、T008、T009、T010、T011、T012（契约后）。
  - P0-C：T014、T015、T016（T013 后；T015→T016）。
  - P0-D：T018、T019、T020、T021、T022（模块完成后）。
  - US1-A：T023 后 T024、T025、T026 可并行（文件互斥）；US1-B：T029–T032 路由可并行。
  - US2-A：T036、T037、T038 可并行；US2-B：T044/T045 路由、T046–T049 测试文件互斥。
  - US3-A：T050/T051 可并行（服务文件互斥）；T052 后；T054/T055 测试互斥。
  - US4-A：T060–T066 面板文件互斥；T069–T073 测试文件互斥。
- **禁止并行**：T040/T041（同一 `data-import-service.ts`）、T050/T053（同一 `data-export-service.ts`）、T067（唯一组合页）、T068（唯一画像编辑器改动）、T081（唯一 tasks 编辑者）。
- **跨切片**：US1/US2/US3 在 Phase 0 后原则上可独立并行，但推荐按 Phase 顺序推进，UI（Phase 4）必须等待三个后端 Phase 完成。
