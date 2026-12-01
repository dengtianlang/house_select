# Tasks: 数据基座、精耕种子库与精简评分引擎

**Input**: Design documents from `specs/001-foundation-seed-scoring/`

**Prerequisites**: [plan.md](./plan.md)（含数据模型、服务契约、算分规则、种子规划）、[spec.md](./spec.md)（用户故事与验收场景）

**Tests**: 本切片按宪章 VI 强制要求 TDD；核心算分、硬门槛、财务、置信度、种子幂等、极简录入均先写失败测试再实现。

**Organization**: 任务按用户故事分组，保证每个故事可独立实现与验证。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 可并行（不同文件、无未完成依赖）
- **[Story]**: 对应 spec.md 的用户故事（US1–US4）
- 所有任务均带精确文件路径；字段约束以 `plan.md` 的章节/实体字段为 canonical 引用

## Path Conventions

单项目 Next.js：源码 `src/`，脚本 `scripts/`，迁移 `drizzle/`，测试 `tests/`，根配置在仓库根。

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 最小可构建的 Next.js + TypeScript + 测试/迁移工具链，不创建任何业务 UI。

- [x] T001 初始化可构建的 Next.js 最小骨架：创建 `src/app/layout.tsx`、`src/app/page.tsx`（仅静态占位，不读 DB、不渲染看板）、`src/app/globals.css`、`postcss.config.mjs`、`tsconfig.json`（strict + `@/*` 指向 `src/*`）、`next.config.ts`（`serverExternalPackages: ["better-sqlite3"]`），并执行 `npm install` 验证 `npm run build` 可编译。依据 plan.md §Technical Context 与 §16 范围纪律。
- [x] T002 [P] 配置测试工具链：创建 `vitest.config.ts`（node 环境、`tests/**/*.test.ts`、`@/*` alias 指向 `src/*`）与 `tests/setup.ts`；核对 `package.json` 的 `test` / `test:watch` / `typecheck` 脚本可执行。
- [x] T003 [P] 配置本地路径与环境：创建 `src/lib/db/paths.ts`（解析 `HOUSE_DB_PATH`，默认 `data/house.db`，确保 `data/` 目录存在）与 `.env.example`（占位 `HOUSE_DB_PATH`；如保留高德/LLM 变量说明，值必须全部留空且不含真实 Key）、`data/.gitkeep`。
- [x] T004 [P] 配置 Drizzle Kit：创建 `drizzle.config.ts`（dialect sqlite、schema 指向 `src/lib/db/schema.ts`、out 指向 `drizzle/`），确认 `npm run db:generate` 可运行。

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 所有用户故事共享的 Schema、DB 连接、校验、类型、哈希与测试夹具。

**⚠️ CRITICAL**: 本阶段完成前不得开始任何用户故事。

- [x] T005 在 `src/lib/db/schema.ts` 定义 7 张表及约束，字段严格遵循 plan.md §11.1–§11.5：`user_profiles`（`budget_max_wan` / `target_area_sqm` / `workplaces` / `weights` / `hard_filters`）、`districts`、`plates`（`center_lng` / `center_lat` / `coord_system` / `avg_price_sqm` / `potential_scores` / `school_card_default`）、`communities`（`pitfall_tags` 可空语义、`data_source`、`plate_id + name` 唯一键）、`geo_enrichment_cache`（`workplace_hash` / `source` / 唯一键三元组）、Phase 3 预留的 `listings` / `viewing_notes` 空表。必须包含 GCJ-02 坐标 CHECK、`coord_system = "gcj02"` CHECK、正整数/非空约束与索引。
- [x] T006 实现 DB 连接与迁移入口：创建 `src/lib/db/client.ts`（文件库启用 WAL 与外键、`:memory:` 支持、`getDb()` 单例）、`scripts/migrate.ts`；用 `drizzle-kit generate` 产出并提交 `drizzle/0000_initial.sql`。依据 plan.md §R-01、§11。
- [x] T007 [P] 创建 Zod 校验层：`src/lib/validation/common.ts`（GCJ-02 边界 `lng 115.4–117.6` / `lat 39.4–41.1`、正数、ID）、`profile.ts`（`UserProfile` 全字段、`Workplace`、`DimensionWeights`、`HardFilters`，含 `excludedSchoolRiskTags`）、`plate.ts`（`PotentialScores` / `school_card_default`）、`community.ts`（极简新增/更新、`SchoolCard`、`QualityScores`、`pitfall_tags` 三态）、`geo.ts`（通勤/地铁/POI 载荷）。字段语义引用 plan.md §11.1–§11.10。
- [x] T008 [P] 创建评分类型与常量：`src/lib/scoring/types.ts`（`DimensionKey`、`MetricKey`、`MetricResult`、`DimensionResult`、`EvaluationResult`、`PlateEvaluation`，遵循 plan.md §12.1）、`src/lib/scoring/constants.ts`（5 维、12 指标键、4 套预设权重、`VETO_TAGS`、`MINOR_PITFALL_TAGS`、学区风险标签映射、`LOW_CONFIDENCE_THRESHOLD = 0.70`）。
- [x] T009 [P] 实现工作地缓存键：`src/lib/scoring/workplace-hash.ts`，严格按 plan.md §11.11 的 v1 规则（排序、坐标 5 位、排除权重与 id、sha256）。
- [x] T010 创建测试基础设施：`tests/helpers/db.ts`（`:memory:` + 迁移 + 可选 seed）、`tests/fixtures/profile.ts`（完整/双人/无工作地/自定义权重）、`tests/fixtures/plates.ts`（完整板块/空潜力/降级板块）、`tests/fixtures/communities.ts`（完整/极简/null 与 `[]` 标签/极端数值）、`tests/fixtures/geo.ts`（fallback/amap、双人耗时、缺失）。

**Checkpoint**: 数据库、校验、类型、哈希、夹具就绪，用户故事可开始。

---

## Phase 3: User Story 1 - 零配置初始化本地数据库与精耕种子库 (Priority: P1) 🎯

**Goal**: 无 Key 一键建库并幂等载入 6 行政区 / 18 板块 / 51 标杆小区 / 默认画像 / 69 条 fallback 缓存。

**Independent Test**: 新建/清空临时 DB 后跑迁移 + seed，断言计数、覆盖、坐标与引用；再跑一次断言数量不变，且人工修改过的字段不被重置。

### Tests for User Story 1

- [x] T011 [P] [US1] 编写种子幂等集成测试 `tests/integration/seed-idempotency.test.ts`：首次 seed 后断言 plan.md §14.2–§14.5 的计数（6/18/51/1/69）；修改任一小区 `avg_price_sqm` 后再次 seed，断言数量不翻倍且修改保留；断言 `source = "fallback"`。
- [x] T012 [P] [US1] 编写种子完整性测试 `tests/integration/seed-completeness.test.ts`：每个精耕板块 2–4 个标杆、参照板块 ≥2、总标杆 ≥40、行政区覆盖朝阳/东城/通州/海淀/丰台/大兴、默认画像字段与权重为预设 `commuter`、缓存 69 条且含两个默认工作地耗时。
- [x] T013 [P] [US1] 编写种子坐标测试 `tests/integration/seed-coordinates.test.ts`：遍历所有板块中心点、小区坐标、默认画像工作地，断言 GCJ-02 北京边界与 `coord_system = "gcj02"`；检查种子文件无任何外部 Key 字面量。

### Implementation for User Story 1

- [x] T014 [P] [US1] 编写行政区与板块种子 `src/lib/seed/plates.ts`：严格按 plan.md §14.1–§14.2 的 6 区、18 板块、中心点、均价、标杆数、`potential_scores`、`school_card_default`、`tags`；使用确定性 ID。
- [x] T015 [P] [US1] 编写标杆小区种子 `src/lib/seed/communities.ts`：51 个小区，必需字段与 `data_source = "seed"`，按 plan.md §14.3 形成多梯队差异，保留 3–5 个 `pitfall_tags = null` 或学区缺失样本；`pitfall_tags` 的 null/`[]` 语义遵循 plan.md §11.4。
- [x] T016 [P] [US1] 编写默认画像与 fallback 缓存种子 `src/lib/seed/profile-and-geo.ts`：按 plan.md §14.4–§14.5 生成默认画像、`workplace_hash`（调用 T009）、18 + 51 条缓存、板块通勤基线与小区梯队偏移；全部 `source = "fallback"`。
- [x] T017 [US1] 实现幂等 seed 编排 `src/lib/seed/seed.ts` 与 CLI `scripts/seed.ts`：单事务内按依赖顺序 `INSERT ... ON CONFLICT DO NOTHING`（绝不 update/delete/清库），CLI 先确保迁移再 seed；依赖 T014–T016、T006。
- [x] T018 [US1] 实现种子校验 `src/lib/seed/validate.ts`：校验计数、精耕板块标杆数、坐标边界、外键与 `workplace_hash` 一致性，返回可被 verify 脚本消费的结构化报告。

**Checkpoint**: US1 可独立通过 T011–T013；无 Key、无网络完成初始化。

---

## Phase 4: User Story 2 - 配置买房画像与硬门槛一票否决过滤 (Priority: P1)

**Goal**: 画像读取/更新、权重与工作地归一化、预算/通勤/行政区/标签/房龄硬门槛及结构化淘汰原因。

**Independent Test**: 用不同画像夹具调用硬门槛纯函数，断言 715 vs 660、双人 68 > 55、标签/行政区/房龄淘汰，以及缺失数据 `skipped` 而非误杀。

### Tests for User Story 2

- [x] T019 [P] [US2] 编写硬门槛单元测试 `tests/unit/hard-filters.test.ts`：预算 `65 * 110000 = 715万 > 600万 * 1.1 = 660万` 淘汰且原因含数值；`<=` 边界通过；行政区白名单、`excludedSchoolRiskTags`（继承后的 `riskTags` 交集）、`excludedTags`、`minBuiltYear`；`pitfall_tags = null` / 学区卡片缺失时对应检查 `skipped`。
- [x] T020 [P] [US2] 编写通勤硬门槛测试 `tests/unit/hard-filters-commute.test.ts`：双人 35/68 vs 55 淘汰并指出“国贸 68 分钟”；每个超时工作地一条原因；无工作地/无 `T_max`/无缓存 → `skipped`；恰好 55 通过；权重归一化不参与“最大单程”判定。
- [x] T021 [P] [US2] 编写画像归一化测试 `tests/unit/profile-normalization.test.ts`：5 维权重和归一化到 100；全 0 拒绝；1 人权重强制 1.0；2 人按比例归一化、全 0 时 0.5/0.5；坐标越界拒绝；`interest_rate`、`down_payment_ratio` 边界。
- [x] T022 [P] [US2] 编写画像服务集成测试 `tests/integration/profile-service.test.ts`：默认画像读取；局部更新预算/通勤阈值/权重后持久化且归一化；更新不存在的画像返回 `NOT_FOUND`。

### Implementation for User Story 2

- [x] T023 [US2] 完善画像校验与仓储：`src/lib/validation/profile.ts`（`UserProfile.id/budget_max_wan/target_area_sqm/down_payment_ratio/down_payment_wan/loan_years/interest_rate/max_monthly_pay/preferred_min_year/workplaces/weights/hard_filters`，见 plan.md §11.1、§11.6–§11.8）与 `src/server/repositories/profile-repository.ts`（读写、JSON 边界解析）。
- [x] T024 [US2] 实现硬门槛纯引擎 `src/lib/scoring/hard-filters.ts`：按 plan.md §13.4 的六项检查（预算/行政区/学区风险标签/通勤/居住硬伤/房龄）累计检查，输出 `passed` / `rejectionReasons` / `skippedChecks` / `checks`；任一失败不短路后续检查；学区标签使用小区继承板块默认卡片后的 `riskTags`。
- [x] T025 [US2] 实现淘汰原因构造 `src/lib/scoring/rejections.ts`：按 plan.md §13.4 的六类失败模板生成可追溯中文原因；金额/分钟/标签/年份必须带具体数值与工作地名称。
- [x] T026 [US2] 实现画像服务 `src/server/services/profile-service.ts`：`getProfile` / `updateProfile`，负责归一化、默认值、`VALIDATION_ERROR` / `NOT_FOUND` 错误契约（plan.md §12.2）。

**Checkpoint**: US2 可独立通过 T019–T022；硬门槛结果可被 US3 直接复用。

---

## Phase 5: User Story 3 - 5 维 × 12 指标评分、置信度与购买力/月供测算 (Priority: P1) 🎯

**Goal**: 12 指标可解释评分、缺项不记 0、Confidence、双层聚合/空板块降级、可买面积与等额本息月供、4 套预设/自定义调权。

**Independent Test**: 对完整小区、极简小区、空板块分别执行评估，断言子指标映射、缺失剔除、Confidence、降级标记、可买面积/月供与预设切换排序；全量评估 p50 ≤ 50 ms。

### Tests for User Story 3

- [x] T027 [P] [US3] 编写财务引擎测试 `tests/unit/finance.test.ts`：7.5 万/㎡、600 万、80㎡ → 可买 80.0㎡ 与正确等额本息月供；全款（贷款 0）→ 月供 0 且指标 12 = 95；零利率 → 本金/期数；面积比与月供比分段边界；极端值 clamp 且无 `NaN`/`Infinity`。
- [x] T028 [P] [US3] 编写 12 指标映射测试 `tests/unit/metrics.test.ts`：星级 1/3/5 → 20/60/100；房龄桶 + 板楼/塔楼/产权修正；`pitfall_tags` null 缺失、`[]` 满分、微瑕每项 -15 且下限 20；学区风险标签最保守映射与“六年一学位已占用”降档；通勤分段（0.5T/T/超过 T → 100/60/20）；地铁 500/800/1200 边界与换乘 +8；POI 星级。
- [x] T029 [P] [US3] 编写置信度/维度聚合测试 `tests/unit/confidence.test.ts`：缺 1/2 潜力指标时维度分母只剩有效项；维度与总体 `Confidence` 公式；`< 0.70` 警告；全维无数据时 `totalScore = null`；缺失清单完整。
- [x] T030 [P] [US3] 编写板块聚合测试 `tests/unit/plate-aggregation.test.ts`：空板块降级 `isFallbackFromPlateCenter = true`；通过集最高分代表；全淘汰取最佳并保留原因；非标杆小区不参与；板块潜力注入每个小区。
- [x] T031 [P] [US3] 编写权重解析测试 `tests/unit/weights.test.ts`：4 套预设精确值（20/10/15/35/20 等）；`options.weights` > `preset` > 画像权重；自定义归一化；输出 `weightsUsed`。
- [x] T032 [P] [US3] 编写种子库全量评估集成测试 `tests/integration/evaluate-all.test.ts`：评估 18 板块；切换 `commuter` → `school` 至少一个板块排序变化；极简小区 Confidence < 1；空板块/全淘汰标记与原因可下钻；每结果含 12 项 metric 明细。
- [x] T033 [P] [US3] 编写性能测试 `tests/perf/evaluate-all.perf.test.ts`：seed 后 warmup，`evaluateAll` 重复统计 p50 ≤ 50 ms（SC-002），失败时输出实测耗时。

### Implementation for User Story 3

- [x] T034 [US3] 实现归一化工具 `src/lib/scoring/normalize.ts`：`clamp(0,100)`、`starsToScore`、线性分段、安全除法（0 分母返回 `null`，不产生 `NaN`）。
- [x] T035 [US3] 实现财务引擎 `src/lib/scoring/finance.ts`：严格按 plan.md §13.3 计算 `buyableAreaSqm`、`targetPriceWan`、`downPaymentWan`、`loanWan`、`monthlyPaymentYuan` 及指标 11/12 分数；处理全款、零利率、首付金额优先于比例。
- [x] T036 [US3] 实现 12 指标映射 `src/lib/scoring/metrics.ts`：按 plan.md §13.1–§13.2 逐项产生 `MetricResult`（`score: null` 表示缺失、`missingReason`、`rationale`、`source`、`inheritedFrom`）；学区卡片从小区到板块默认卡的独立继承。
- [x] T037 [US3] 实现维度聚合与置信度 `src/lib/scoring/aggregate.ts`：按 plan.md §13.5 计算维度分/覆盖率/总分/总体 Confidence/`lowConfidenceWarning`/`missingMetrics`；全维无数据返回 `null`。
- [x] T038 [US3] 实现权重解析 `src/lib/scoring/weights.ts`：预设表、归一化、自定义/预设/画像优先级，输出 `weightsUsed`。
- [x] T039 [US3] 实现读取仓储：`src/server/repositories/plate-repository.ts`、`community-repository.ts`（读部分）、`geo-repository.ts`（按 `target_type + target_id + workplace_hash` 读取唯一缓存行；001 全为 `fallback`，003 可原地升级 `source`）；JSON 边界解析引用 plan.md §11.3–§11.5。
- [x] T040 [US3] 实现评估服务（小区/板块）：`src/server/services/evaluation-service.ts` 的 `evaluateCommunity`、`evaluatePlate`，完成上下文装配、硬门槛、12 指标、财务、学区继承与空板块降级；依赖 T024、T034–T039。
- [x] T041 [US3] 实现板块聚合与查询/全量评估：`src/lib/scoring/plate-aggregation.ts`（通过集最高分代表/全淘汰最佳/`allBenchmarksRejected`）与 `evaluation-service.ts` 的 `listPlates`、`listBenchmarkCommunities`、`evaluateAll`（排序、`generatedAt`、`profileSnapshot`、`weightsUsed`），满足 FR-014 的板块/小区查询与评估排序契约。

**Checkpoint**: US3 可独立通过 T027–T033；US1+US2+US3 构成 P1 MVP 计算闭环。

---

## Phase 6: User Story 4 - 板块与标杆小区极简增改与轻量学区/笔记维护 (Priority: P2)

**Goal**: 3 必填新增小区、手动数据源、学区卡片/质量星级/避坑标签更新后即时参与评分并提升 Confidence。

**Independent Test**: 调用服务仅传 `name` / `plate_id` / `avg_price_sqm` 创建小区 → 立即评估得到低于 1 的 Confidence；补充学区卡片与质量星级后重新评估，分数与 Confidence 提升且持久化。

### Tests for User Story 4

- [x] T042 [P] [US4] 编写极简新增测试 `tests/integration/community-create.test.ts`：仅 3 必填成功、`data_source = "manual"`、`is_benchmark = true`；缺字段/空白名称/负均价/无效 `plate_id` 拒绝；`plate_id + name` 重复返回 `DUPLICATE_COMMUNITY`。
- [x] T043 [P] [US4] 编写更新校验测试 `tests/unit/community-update.test.ts`：`school_card`（`comboRating` 1–5、`riskTags`、`schoolsSummary`、`policyNotes`）、`quality_scores.communityStars` + rationale、`pitfall_tags` 的 `null`/`[]`/数组语义；非法星级与越界坐标拒绝；`null` 表示清空、`undefined` 表示不变。
- [x] T044 [P] [US4] 编写创建→评估→更新→置信度提升集成测试 `tests/integration/community-update-confidence.test.ts`：新建小区评估 → 记录 Confidence；补学区卡片/质量星级/避坑标签 → 重新评估，断言 `school`/`quality` 维度有效项增加、`confidence` 上升、数据持久化。

### Implementation for User Story 4

- [x] T045 [US4] 实现小区写仓储 `src/server/repositories/community-repository.ts`：创建/局部更新、唯一键冲突映射、JSON 字段序列化；字段引用 plan.md §11.4。
- [x] T046 [US4] 实现小区服务 `src/server/services/community-service.ts`：`createCommunity`（3 必填、默认 `manual`/`benchmark`）与 `updateCommunity`（局部更新、学区卡片/质量/标签），错误契约见 plan.md §12.2–§12.3。
- [x] T047 [US4] 完善小区校验 `src/lib/validation/community.ts`：极简新增 schema、更新 schema、`school_card`/`quality_scores` 的星级与 rationale 联动、GCJ-02 坐标、`pitfall_tags` 三态语义；主观项有星级必须带 rationale。

**Checkpoint**: US4 可独立通过 T042–T044；用户录入的小区立即参与 US3 评分。

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: 无 Key 端到端验收、文档、宪章合规与完成门禁。

- [x] T048 [P] 实现无 Key 验收脚本 `scripts/verify.ts`：临时目录内迁移 → seed → 计数/坐标/幂等复跑 → 预算与通勤淘汰样例 → 极简新增 → 评分/Confidence → 预设调权 → 打印结构化报告并按失败非零退出；全程无网络。
- [x] T049 [P] 更新 `README.md`：补充 001 的运行命令（`npm run db:generate` / `db:migrate` / `db:seed` / `test` / `typecheck` / `build` / `verify`）、无 Key 说明、数据文件位置与“UI/地图属于 002”的边界。
- [x] T050 [P] 增加宪章守卫测试 `tests/unit/constitution-guards.test.ts`：扫描 `src/lib`、`src/server`、`scripts`，断言无 `fetch(`、无高德/LLM Key 字面量、无 `xlsx`/`papaparse`/粘贴解析/税费精算等 002–004 功能导入，且 `.env.local` 未被提交。
- [x] T051 执行完成门禁一：在仓库根运行 `npm run typecheck`、`npm run test`、`npm run build`，修复 `src/`、`tests/`、`scripts/` 中所有报错直至全绿；核对 `package.json` 脚本。
- [x] T052 执行完成门禁二：运行 `scripts/verify.ts` 与性能测试，记录全量评估 p50、种子耗时、无 Key/断网结论；修复任何 Given/When/Then 场景偏差。
- [x] T053 最终范围审计：对照 plan.md §16 与 spec.md，确认未实现 002 地图/看板/API Route、003 CSV/高德、004 粘贴解析/LLM，未改动 `specs/002`–`004`；确认 `data/*.db` 与 `.env.local` 未被提交；在 README 项目进度中记录 001 完成。

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001–T004)**: 无依赖，立即开始；T001 为阻塞项（安装与骨架）。
- **Foundational (T005–T010)**: 依赖 Setup；**阻塞所有用户故事**。
- **User Stories**:
  - US1（T011–T018）依赖 Foundational；US1 的种子是 US3 集成测试与 verify 的数据前提。
  - US2（T019–T026）依赖 Foundational；纯函数与画像服务可先于 US1 种子完成（测试用夹具）。
  - US3（T027–T041）依赖 Foundational + US2 的硬门槛（T024）；`evaluate-all` 集成测试额外依赖 US1 种子。
  - US4（T042–T047）依赖 Foundational + US3 评估服务（T040），以便验证 Confidence 提升。
- **Polish（T048–T053）** 依赖全部目标故事完成。

### User Story Dependencies

- **US1 (P1)**: 无其他故事依赖；产出种子与幂等初始化。
- **US2 (P1)**: 不依赖 US1 种子（使用 `tests/fixtures`）；其硬门槛被 US3 复用。
- **US3 (P1)**: 依赖 US2 的硬门槛结果类型与函数；种子库集成测试依赖 US1。
- **US4 (P2)**: 依赖 US3 的 `evaluateCommunity`；不阻塞 P1 MVP。

### Within Each User Story

- 测试（T011–T013 / T019–T022 / T027–T033 / T042–T044）必须先写并确认失败，再实现。
- 数据 → 仓储 → 服务 → 集成，禁止反向依赖。
- 每完成一个故事即 STOP 并跑该故事的独立测试。

### Parallel Opportunities

- Setup：T002、T003、T004 可并行（T001 先完成）。
- Foundational：T007、T008、T009 可并行；T010 在 T006/T008 后。
- US1：T011–T013 并行；T014–T016 并行；T017 依赖三份种子；T018 依赖 T017。
- US2：T019–T022 并行；T023–T026 可按文件并行（T026 依赖 T023）。
- US3：T027–T033 并行；T034–T039 中不同文件可并行；T040 依赖 T024/T034–T039；T041 依赖 T040。
- US4：T042–T044 并行；T045–T047 可并行后再联调。
- Polish：T048–T050 并行；T051–T053 串行收口。

---

## Parallel Example: User Story 1

```bash
# 先并行写三个会失败的种子测试：
Task: "T011 幂等测试 tests/integration/seed-idempotency.test.ts"
Task: "T012 完整性测试 tests/integration/seed-completeness.test.ts"
Task: "T013 坐标测试 tests/integration/seed-coordinates.test.ts"

# 再并行写三份互不依赖的种子数据：
Task: "T014 板块种子 src/lib/seed/plates.ts"
Task: "T015 小区种子 src/lib/seed/communities.ts"
Task: "T016 画像与缓存种子 src/lib/seed/profile-and-geo.ts"

# 最后串行编排：
Task: "T017 seed 编排 src/lib/seed/seed.ts + scripts/seed.ts"
Task: "T018 种子校验 src/lib/seed/validate.ts"
```

## Parallel Example: User Story 3

```bash
# 测试并行：
Task: "T027 财务 tests/unit/finance.test.ts"
Task: "T028 指标 tests/unit/metrics.test.ts"
Task: "T029 置信度 tests/unit/confidence.test.ts"
Task: "T030 聚合 tests/unit/plate-aggregation.test.ts"
Task: "T031 权重 tests/unit/weights.test.ts"
Task: "T032 全量评估 tests/integration/evaluate-all.test.ts"
Task: "T033 性能 tests/perf/evaluate-all.perf.test.ts"

# 引擎并行（不同文件）：
Task: "T034 normalize src/lib/scoring/normalize.ts"
Task: "T035 finance src/lib/scoring/finance.ts"
Task: "T038 weights src/lib/scoring/weights.ts"
Task: "T039 读取仓储 src/server/repositories/*.ts"
```

---

## Implementation Strategy

### MVP First（P1 计算闭环）

1. 完成 Phase 1 + Phase 2。
2. 完成 US1（种子/初始化）→ 跑 T011–T013。
3. 完成 US2（画像/硬门槛）→ 跑 T019–T022。
4. 完成 US3（评分/财务/聚合）→ 跑 T027–T033。
5. **STOP & VALIDATE**：无 Key 跑 `verify`，确认 12 指标、Confidence、降级、淘汰原因、月供与调权全部可解释。
6. 此时 001 的 P1 MVP 已可交付给 002 使用。

### Incremental Delivery

1. US1 交付“可初始化、可复现”的数据基座。
2. US2 交付“先筛后评”的画像与硬门槛。
3. US3 交付“为什么排第一”的算分大脑与财务联动。
4. US4（P2）交付低摩擦的自有小区沉淀能力；不阻塞 002 启动。
5. 每个故事均独立测试、独立提交，失败不进入下一优先级。

### Parallel Team Strategy

- 单人或双人：严格按 P1 顺序串行，避免跨故事文件冲突。
- 多人：Setup/Foundational 共同完成；此后 A 负责 US1 种子，B 负责 US2 画像/硬门槛，C 负责 US3 纯引擎；US3 的 `evaluate-all` 集成测试待 US1 种子合入后联调；US4 最后接入服务层。

---

## Notes

- `[P]` 任务必须不同文件且无未完成依赖；同一文件（如 `evaluation-service.ts`）的 T040/T041 不可并行。
- 所有字段约束以 `plan.md §11` 为准；任务中的字段名即 canonical 名，实现不得改名。
- 缺失值一律 `null` + `missingReason`，严禁写入 0 分；`pitfall_tags` 的 `null`/`[]` 不得混淆。
- 种子只 `insert ... on conflict do nothing`；禁止 `update`/`delete`/清库。
- 每任务完成后至少跑相关测试；每个 checkpoint 跑全量 `test` + `typecheck`。
- 提交信息遵循仓库既有风格；不提交 `data/*.db`、`.env.local`、任何 Key。
- 不触碰 `specs/002-plate-map-and-compare`、`003-geo-enrichment-and-io`、`004-paste-text-parser`。

---

## Task Summary

| 阶段 | 任务 | 数量 |
| :--- | :--- | :---: |
| Setup | T001–T004 | 4 |
| Foundational | T005–T010 | 6 |
| US1（P1 种子/初始化） | T011–T018 | 8 |
| US2（P1 画像/硬门槛） | T019–T026 | 8 |
| US3（P1 评分/财务/聚合） | T027–T041 | 15 |
| US4（P2 极简增改） | T042–T047 | 6 |
| Polish | T048–T053 | 6 |
| **合计** | T001–T053 | **53** |

**MVP 范围**：Setup + Foundational + US1 + US2 + US3（43 个任务）；US4 为 P2 增量，可在 002 启动前或并行补齐。

**格式校验**：全部任务均为 `- [ ] [TaskID] [P?] [US?] 描述 + 精确文件路径`；Setup/Foundational/Polish 不带 `[US]` 标签。
