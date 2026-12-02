# Tasks: 004 粘贴文本双模解析器与 Diff 预览确认入库

**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md)

**调度规则**：`[P]` 任务前置依赖已满足且文件互不重叠，可启动子 Agent 并行；`src/server/http/handlers/parser.ts`、`src/server/services/parser-preview-service.ts`、`src/client/types.ts`、`src/components/data/data-center-page.tsx` 为单写者文件，同一时刻只允许一个执行者。**子 Agent 不得编辑本文件；主 Agent 验收通过后立即打勾。**

---

## Phase 0 — 基础契约与守卫解冻（Foundation）

- [x] **T001** 定义解析/预览/提交共享类型：`src/lib/parser/types.ts`（`ParsedCommunityFields`、`ListingHints`、`ParseEvidence`、`DiffFieldItem`、`ParsePreviewResponse`、`CommitFieldValues`、`ExistingCommunitySnapshot`、可写叶子字段白名单）。不依赖其他任务。
- [x] **T002** 定义 Zod 契约：`src/lib/validation/parser.ts`（preview `rawText` 1–10,000、`mode`、`plateIdHint`、`nameOverride`；commit `targetMode`/`targetCommunityId` 交叉校验、`selectedFields` 枚举、`fields` 名义复用 `ParsedCommunityFields` 但仅保留可写叶子并丢弃 identity/星级）。依赖 T001。
- [x] **T003** [P] 新增客户端 DTO：`src/client/types.ts` 中 `ParserStatusResponse`、`ParsePreviewResponse`、`ParseCommitRequest/Response`。依赖 T001。
- [x] **T004** [P] 新增北京测试样本夹具：`tests/fixtures/parser-samples.ts`（贝壳详情、微信总价反推、学区风险、否定语境、极简、噪声 6 类）。无依赖。
- [x] **T005** [P] 新增 LLM 配置读取：`src/server/llm/config.ts`（`LLM_BASE_URL`/`LLM_API_KEY`/`LLM_MODEL`、默认 `deepseek-chat`、末尾 `/` 规范化、仅 hostname 暴露）。无依赖；本目录是唯一允许 `LLM_*` 与 `fetch` 的服务端边界。
- [x] **T006** [P] `tests/unit/constitution-guards.test.ts` 最小解冻：删除“粘贴解析实现”禁止规则；新增 `src/server/llm/` 对 `fetch` 与 `LLM_(API_KEY|BASE_URL|MODEL)` 的白名单；保留税费/硬编码密钥/前端 Key 拦截与父目录前缀断言。无依赖。
- [x] **T007** 新增客户端 API 方法：`src/client/api.ts` 的 `getParserStatus()`、`previewParse()`、`commitParse()`，复用既有 `request()`。依赖 T003。
- [x] **T008** Phase 0 门禁：`npm run typecheck` + `vitest run tests/unit/constitution-guards.test.ts`；确认 T005 已能被守卫放行、`src/lib/parser` 尚不存在不报错。

---

## Phase 1 — US1 本地离线正则解析器（零 Key 默认可用）

> T011–T014 只允许依赖 `types.ts`、`normalize.ts` 与 `@/lib/scoring/constants`，不得互相导入抽取模块；组合由 T015 统一完成，确保 `[P]` 安全。

- [x] **T010** 文本归一化纯函数：`src/lib/parser/normalize.ts`（全角→半角、零宽字符、空白/单位统一）。依赖 T001。
- [x] **T011** [P] 价格与房源摘要：`src/lib/parser/price.ts`（直接单价优先、唯一总价+面积反推、`derivedAvgPriceFormula`、排除号线/米/户型/物业费/年份）。依赖 T010；文件独立。
- [x] **T012** [P] 标签与否定语境：`src/lib/parser/tags.ts`（`VETO_TAGS ∪ MINOR_PITFALL_TAGS`、`SCHOOL_RISK_TAGS` 规范映射、正负向窗口）。依赖 T010；文件独立。
- [x] **T013** [P] 基础字段抽取：`src/lib/parser/basic-fields.ts`（`name`、`plateNameHint`、`builtYear`、`buildingType` 规范值、`propertyType` 归一）。依赖 T010；文件独立。
- [x] **T014** [P] 学区与地铁抽取：`src/lib/parser/school-metro.ts`（`schoolCard` 客观字段、`nearestMetro` 站名/距离/线路）。依赖 T010；文件独立。
- [x] **T015** 聚合入口：`src/lib/parser/regex-parser.ts` + `src/lib/parser/index.ts`（`parseRegexText` 组装 `parsed`/`listingHints`/`evidence`/`warnings`；无关键词返回空结果与温和提示；绝不生成星级）。依赖 T011–T014。
- [x] **T016** US1 单测：`tests/unit/parser-regex.test.ts`，覆盖 6 类样本、价格歧义、否定语境、`pitfallTags=[]` 输入、零星级、零外网/零 env。依赖 T015、T004。
- [x] **T017** Phase 1 门禁：`npm run typecheck` + `vitest run tests/unit/parser-regex.test.ts`；逐条验证 spec US1 Acceptance 1–5。

---

## Phase 2 — US2 结构化 Diff 与安全预览/提交 API

- [x] **T020** [P] 纯 Diff 引擎：`src/lib/parser/diff-engine.ts`（叶子字段、add/overwrite/unchanged、manual 保护、标签并集/显式空数组、地铁缓存保护；输入纯 snapshot，零 DB 导入）。依赖 T001。
- [x] **T021** [P] 解析匹配与缓存仓库：`src/server/repositories/parser-repository.ts`（plateId/板块名/全库同名/板块+名称匹配、当前 workplaceHash 缓存读取、局部更新 `nearestMetro` 的列级 set）。依赖 T001。
- [x] **T022** Diff 单测：`tests/unit/parser-diff.test.ts`，覆盖 spec US2 场景 2–4 与 FR-005。依赖 T020。
- [x] **T023** 只读预览服务：`src/server/services/parser-preview-service.ts`（调 `parseRegexText`、`buildDiffFields`、解析 `plateNameHint`/`nameOverride`、零写库、warnings、resolvedPlate/matchedCommunity）。依赖 T015、T020、T021、T002。
- [x] **T024** [P] 安全提交服务：`src/server/services/parser-commit-service.ts`（单事务 create/update、3 项必填、409 重名、JSON 子字段局部合并、标签并集防御、`nearestMetro` 同事务局部缓存更新、保护 `viewing_notes` 与既有缓存）。依赖 T021、T002；与 T023 文件不重叠。
- [x] **T025** API 编排：`src/server/http/handlers/parser.ts` + `src/app/api/parser/{status,preview,commit}/route.ts`（`nodejs`/`force-dynamic`、JSON 解析、`parseInput`、`errorResponse`；status 复用 T005）。依赖 T005、T023、T024。
- [x] **T026** [P] API 测试：`tests/api/parser.test.ts`（status 未配置/已配置、preview 200/400、零写库全表快照、commit 400/404/409、错误消息无密钥）。依赖 T025。
- [x] **T027** [P] 集成测试：`tests/integration/parser-commit.test.ts`（create 必填、update 局部、manual/空数组保护、缓存通勤/POI 与 `viewing_notes` 不变、metro 保留字段）。依赖 T024、T025。
- [x] **T028** Phase 2 门禁：`npm run typecheck` + `vitest run tests/unit/parser-diff.test.ts tests/api/parser.test.ts tests/integration/parser-commit.test.ts`；验证 preview 前后全表变更数为 0。

---

## Phase 3 — US3 可选 LLM 深度提取与无缝降级

- [x] **T030** [P] 引擎合并纯函数：`src/lib/parser/merge.ts`（regex 数值优先、LLM 只补缺失文本字段、标签规范并集、丢弃星级）。依赖 T001。
- [x] **T031** [P] LLM 输出 Schema：`src/server/llm/schema.ts`（`.strip()` 接受客观字段并丢弃未知/星级；`avgPriceSqm>0`、`builtYear 1900–2100`）。依赖 T001。
- [x] **T032** LLM 客户端：`src/server/llm/client.ts`（`{base}/chat/completions`、`AbortSignal.timeout(15s)`、剥离 Markdown 围栏、Zod、内部 `LlmDegradeError` 只含状态与中文原因）。依赖 T005、T031。
- [x] **T033** 接入预览降级：修改 `src/server/services/parser-preview-service.ts`（`mode="llm"` 调用 T032 + T030 合并；未配置/异常/畸形返回 regex + `degradedFromLlm`/`degradeReason`；原文零丢失）。依赖 T032、T030。
- [x] **T034** LLM 单测：`tests/unit/parser-llm.test.ts`，Mock fetch 覆盖正常/代码围栏/超时/401/429/5xx/非 JSON/Schema 越界/合并优先级/密钥零泄露。依赖 T032、T033。
- [x] **T035** [P] LLM 集成测试：`tests/integration/parser-llm.test.ts`（status 三种配置、preview 成功增强、失败降级、日志与响应脱敏）。依赖 T033、T025；与 T034 文件不同。
- [x] **T036** Phase 3 门禁：`npm run typecheck` + `vitest run tests/unit/parser-llm.test.ts tests/integration/parser-llm.test.ts`；`grep` 确认 `LLM_API_KEY` 未出现在 API 响应/错误字符串。

---

## Phase 4 — US4 双端响应式双入口 UI

- [x] **T040** 状态机 Hook：`src/components/parser/use-paste-parser.ts`（status/text/plate/mode/edits/diff/selected/commit；名称或板块变化重跑 preview 并保留本地编辑）。依赖 T003、T007。
- [x] **T041** [P] 引擎徽章与示例：`src/components/parser/parser-status-badge.tsx` + `sample-texts.ts`（离线/AI 可用、降级原因、2 条北京示例）。依赖 T003；文件独立。
- [x] **T042** 工作台：`src/components/parser/paste-parser-workspace.tsx`（文本框、板块下拉、AI 开关未配置禁用、示例填充、解析、错误/成功反馈、移动端 `min-w-0`/`break-words`）。依赖 T040、T041。
- [x] **T043** [P] Diff 预览：`src/components/parser/parse-diff-preview.tsx`（分组勾选、可编辑 newValue、old/new、manual 与空数组保护徽章、房源摘要/反推公式、地铁缓存提示）。依赖 T040、T003；文件独立。
- [x] **T044** 入口容器：`src/components/parser/parser-entry-dialog.tsx`（≥1024px Dialog / 移动端 Vaul Drawer，默认 `plateIdHint`，提交后回调）。依赖 T042、T043。
- [x] **T045** [P] `/data` 集成：修改 `src/components/data/data-center-page.tsx`（第四 Tab“粘贴解析”、移除占位卡）、删除 `src/components/data/paste-parser-placeholder.tsx`、更新 `tests/components/data-center.test.tsx`。依赖 T042、T043。
- [x] **T046** [P] `/plates/[id]` 集成：修改 `src/components/plate/plate-detail-page.tsx`（工具栏“粘贴文本快速导入”、打开 T044、成功后 `refresh()` + 提示）。依赖 T044；与 T045 文件不重叠。
- [x] **T047** 组件测试：`tests/components/paste-parser.test.tsx`（AI 开关禁用、Diff 默认勾选、编辑重匹配、提交成功/失败反馈、无横向溢出类断言）。依赖 T042–T046。
- [x] **T048** Phase 4 门禁：`npm run typecheck` + 组件测试 + `npm run build`；手工检查 `/data` 与 `/plates/[id]` 在 `1440×900`、`375×667`、`390×844` 下 `scrollWidth <= innerWidth`。

---

## Phase 5 — 守卫硬化与全量验收

- [x] **T050** 守卫硬化：在 `tests/unit/constitution-guards.test.ts` 增加 `src/lib/parser/**` 纯度断言（无 `fetch(`、`process.env`、`@/server/`、`@/lib/db/`、`LLM_`）与 `src/server/llm/` 白名单边界断言。依赖 T006、T015、T030。
- [x] **T051** [P] 安全契约测试：`tests/unit/parser-security.test.ts`（status/preview/commit 响应与错误消息无 `LLM_API_KEY`/Authorization/`sk-...`；预览错误不携带上游正文）。依赖 T025、T033。
- [x] **T052** 全量门禁：`npm run typecheck` + `npm run test`（001–004 全部）+ `npm run build`（`next build --webpack`）100% 通过。
- [x] **T053** 手工验收：无 Key 离线全流程、Mock/真实可选 LLM 降级、`/data` 与 `/plates/[id]` 双端视口、预览零写库、`manual` 与 `pitfallTags=[]` 保护、`geo_enrichment_cache` 通勤/POI 与 `viewing_notes` 零丢失。
- [x] **T054** 收尾：逐项回勾 spec Acceptance/SC-001–SC-007，更新本文件完成状态并报告断点位置。
