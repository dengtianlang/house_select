# Tasks: 北京板块地图看板、双端响应式界面与横向对比工作台

**Input**: Design documents from `specs/002-plate-map-and-compare/`

**Prerequisites**: [plan.md](./plan.md)（API 契约 / UI 规格 / 响应式规则 / 验证矩阵）、[spec.md](./spec.md)、[001 plan](../001-foundation-seed-scoring/plan.md)（服务层契约，唯一算分来源）

**Tests**: 本切片按 FR-016 与宪章 VI 强制要求测试：API Handler 集成测试、前端纯函数/组件测试、双端视口与无 Key 降级验收。所有测试先写失败用例再实现。

**Organization**: 任务按用户故事分组；API/UI 基础设施在 Foundational 阶段完成，保证每个故事可独立验证。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 可并行（不同文件、无未完成依赖）
- **[Story]**: 对应 spec.md 用户故事（US1–US4）
- 所有任务带精确文件路径；字段/接口引用以 `plan.md` 章节与 001 契约为准

## Path Conventions

单 Next.js 项目：源码 `src/`，测试 `tests/`，验收记录 `specs/002-plate-map-and-compare/`。浏览器侧 fetch 仅允许出现在 `src/client`。

---

## Phase 1: Setup (Shared UI & Test Infrastructure)

**Purpose**: 安装 UI/图表依赖，建立 shadcn 风格原子组件、Vaul 抽屉、ECharts 包装与 jsdom 测试环境；不写业务页面。

- [x] T001 安装 002 运行时与测试依赖：`echarts`、`vaul`、`@tanstack/react-table`、`class-variance-authority`、`clsx`、`tailwind-merge`、`lucide-react`、`@radix-ui/react-{slot,dialog,select,slider,checkbox,label,tabs,accordion}`；dev 依赖 `@testing-library/react`、`@testing-library/jest-dom`、`@testing-library/user-event`、`jsdom`。更新 `package.json` / `package-lock.json`；保持 `build = next build --webpack`，执行 `npm install` 验证依赖树。
- [x] T002 配置 shadcn/ui 主题与工具：创建 `components.json`、`src/client/utils.ts`（`cn()`）、更新 `src/app/globals.css`（Tailwind 4 `@theme inline` + background/foreground/muted/border/primary/destructive 语义变量、safe-area 变量）。遵循 plan.md §8.1。
- [x] T003 [P] 实现核心 UI 原子组件：`src/components/ui/button.tsx`、`card.tsx`、`badge.tsx`、`input.tsx`、`label.tsx`、`alert.tsx`、`skeleton.tsx`，使用 `cva`/`cn`，移动端触控目标 ≥44px。
- [x] T004 [P] 实现交互 UI 原子组件：`src/components/ui/dialog.tsx`、`select.tsx`、`slider.tsx`、`checkbox.tsx`、`tabs.tsx`、`accordion.tsx`，基于 Radix primitives，支持键盘与 `aria-*`。
- [x] T005 [P] 实现移动端抽屉包装：`src/components/ui/drawer.tsx`，基于 `vaul`，支持 `snapPoints`、`modal={false}`、内容滚动与 safe-area；供看板三档抽屉与移动编辑复用。
- [x] T006 [P] 实现 ECharts 客户端包装：`src/components/charts/echarts-client.tsx`，按需注册 `RadarChart`/`ScatterChart`/`CanvasRenderer`/Tooltip/Legend/Grid/Graphic，`ResizeObserver` 自适应、卸载 dispose、SSR 安全。
- [x] T007 [P] 配置 React 测试环境：更新 `vitest.config.ts`（jsdom 覆盖 `tests/components/**`、node 覆盖 API/纯函数）、创建 `tests/setup-dom.ts`（`@testing-library/jest-dom`），确认 `npm run test` 仍通过 001 既有测试。
- [x] T008 [P] 定义前端共享类型：`src/client/types.ts`（`CompareTarget`、`CompareItem`、`MapPoint`、`MapCapability`、`DistrictSummary`、`ViewMode`、`DashboardData`），严格对齐 plan.md §2.3 与 §5.1。

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Route Handler 分层、API 错误映射、可注入 DB 的 handler、客户端 API、对比草稿、地图能力判定、导航壳与 API 测试基础。**本阶段完成前不得开始任何页面业务实现。**

- [x] T009 实现 API 响应/错误映射：`src/server/http/respond.ts`，将 `AppError` 的 `VALIDATION_ERROR/NOT_FOUND/DUPLICATE_COMMUNITY/INVALID_REFERENCE` 映射为 400/404/409/400 JSON，未知异常 500 且不泄漏堆栈；设置 `no-store`。依据 plan.md §2.1。
- [x] T010 实现 API 请求解析：`src/server/http/parse.ts`，处理 JSON body 解析失败、query boolean/字符串转换，并复用 001 `parseInput` 转成 `AppError`。
- [x] T011 定义 API 校验 schema：`src/lib/validation/api.ts`（`presetSchema`、`evaluationQuerySchema`、`evaluationBodySchema`、`profileIdSchema`），复用 001 `dimensionWeightsSchema` / `profilePatchSchema` / `communityCreateSchema` / `communityUpdateSchema`，禁止重复字段校验逻辑。
- [x] T012 实现看板响应装配：`src/server/http/dashboard-data.ts`，把 001 `EvaluateAllResult` + 板块/小区坐标 + 行政区名组合为 `DashboardEvaluationResponse`（`districts`、`districtsById`、`mapPoints`）；无坐标小区不生成 MapPoint；不重算分值。依据 plan.md §2.3。
- [x] T013 [P] 实现工作地缓存状态查询：在 `src/server/repositories/geo-repository.ts` 增加 `getGeoCacheSummaryByHash(db, workplaceHash)`（只读、不新增表），并由 `src/server/http/commute-status.ts` 组装 `CommuteCacheStatus`。
- [x] T014 实现 Health handler：`src/server/http/handlers/health.ts`，已 seed 返回 `ok:true + counts`；缺表/空库返回 503 + `hint`；不自动迁移/清库。依据 plan.md §2.2–§2.3。
- [x] T015 实现 Profile handler：`src/server/http/handlers/profile.ts` 的 `handleGetProfile` / `handlePatchProfile`，复用 001 `getProfile` / `updateProfile`，返回 `ProfileResponse`（含 `commuteCache`）。
- [x] T016 实现 Evaluations handler：`src/server/http/handlers/evaluations.ts` 的 `handleGetEvaluations` / `handlePostEvaluations`，解析 preset/weights/includeRejected/profileId，复用 001 `evaluateAll`，经 T012 包装；weights 优先级高于 preset。
- [x] T017 实现 Plates handler：`src/server/http/handlers/plates.ts` 的 `handleGetPlates`（`plates + districts`）与 `handleGetPlate(id)`（`evaluation + communities`，复用 001 `evaluatePlate` + 小区仓储）。
- [x] T018 实现 Communities handler：`src/server/http/handlers/communities.ts` 的 `handleGetCommunity` / `handleCreateCommunity` / `handleUpdateCommunity`，复用 001 小区服务；POST 201；PATCH/GET 返回 `{community, evaluation}`；错误码透传。
- [x] T019 创建薄 Route 文件：`src/app/api/health/route.ts`、`profile/route.ts`、`evaluations/route.ts`、`plates/route.ts`、`plates/[id]/route.ts`、`communities/route.ts`、`communities/[id]/route.ts`；仅 `getDb()` 注入、`await params`、调用 handlers，`runtime="nodejs"`、`dynamic="force-dynamic"`。
- [x] T020 [P] 实现浏览器 API 客户端：`src/client/api.ts`，类型化封装上述端点、`cache:"no-store"`、`AbortSignal`、统一 `ApiClientError`（status/code/message/details）；禁止指向外部域名，仅允许 `/api/*`。
- [x] T021 [P] 实现对比草稿与目标解析：`src/client/compare-store.ts`（`parseCompareTargets` / `serializeCompareTargets` / localStorage 草稿 / 2–4 上限 / 去重 / `house:compare-change` 事件），依据 plan.md §5.1。
- [x] T022 [P] 实现地图能力判定与加载器：`src/client/map-capability.ts`（key/security/加载失败/超时 → `amap|fallback` 纯函数）与 `src/client/amap-loader.ts`（先注入 `window._AMapSecurityConfig`、动态脚本、8s 超时、单例 Promise、SSR 保护）。
- [x] T023 [P] 实现前端格式化：`src/client/format.ts`（`null → 待补全`、Confidence 百分比与 `<70%` 预警、金额/面积/月供/距离格式化），禁止把 null 格式化为 0。
- [x] T024 实现应用壳：更新 `src/app/layout.tsx`，创建 `src/components/shell/app-nav.tsx`（PC 顶部导航 / 移动端底部 Tab，含 `/`、`/compare`、`/profile`、`/data` 与对比数量角标），接入 `usePathname` 与 compare 事件。
- [x] T025 [P] 建立 API 测试基础：`tests/api/helpers.ts`（复用 `createTestDb({seed:true})`、构造 `Request`、断言错误 JSON/状态码）；编写 `tests/api/health.test.ts` 与 `tests/api/errors.test.ts`，覆盖 seed/空库、四种错误码、未知异常 500。
- [x] T026 [P] 编写 Evaluations/Plates API 集成测试：`tests/api/evaluations.test.ts`（GET/POST、preset/weights 优先级、includeRejected、districts/mapPoints、无坐标小区不出现）与 `tests/api/plates.test.ts`（列表、详情、404）。
- [x] T027 [P] 编写 Profile API 集成测试：`tests/api/profile.test.ts`（GET/PATCH、权重归一化、工作地变更后 `commuteCache.available=false`、非法 patch 400）。

**Checkpoint**: API、客户端基础、导航壳与测试工具就绪，用户故事可开始。

---

## Phase 3: User Story 1 - 双端响应式板块地图看板与实时调权 (Priority: P1) 🎯

**Goal**: PC 左榜右图、移动全屏地图 + Vaul 三档抽屉；筛选、预设/5 维滑块实时试算、板块卡片展开、地图双向联动与无 Key 降级。

**Independent Test**: 无 Key 与有 Key（可 mock）两种模式分别启动，在 `1440×900` 与 `390×844` 打开 `/`：榜单/卡片/展开/筛选/调权/地图联动正常，整页无横向溢出，无 Key 时显示降级徽章。

### Tests for User Story 1

- [x] T028 [P] [US1] 编写客户端纯函数测试：`tests/unit/dashboard-filters.test.ts`（行政区、关键词匹配板块名与小区名、pass/all 视图）、`tests/unit/format.test.ts`（null→待补全、Confidence<70% 警示、面积/月供格式）、`tests/unit/map-capability.test.ts`（key/security/失败/超时降级判定）。
- [x] T029 [P] [US1] 编写组件测试：`tests/components/plate-card.test.tsx`（null 分/低 Confidence/降级徽章/展开标杆/淘汰原因）与 `tests/components/weights-panel.test.tsx`（预设、滑块、200ms debounce、取消旧请求）。
- [x] T030 [P] [US1] 编写 FallbackMap 组件测试 `tests/components/fallback-map.test.tsx`：GCJ-02 marker 渲染、点击/键盘选择、选中板块小区连线、无 Key 徽章。

### Implementation for User Story 1

- [x] T031 [US1] 实现看板数据 Hook：`src/components/dashboard/use-dashboard-data.ts`，首次调用 `GET /api/evaluations`（已含 districts/mapPoints），权重/预设 200ms debounce 调用 `POST /api/evaluations`，AbortController + 请求序号防竞态；保存权重调用 `PATCH /api/profile`；错误/未初始化状态。
- [x] T032 [US1] 实现筛选面板：`src/components/dashboard/filter-panel.tsx`，行政区下拉、关键词输入、pass/all 视图切换；纯客户端过滤，复用 T028 逻辑。
- [x] T033 [US1] 实现调权面板：`src/components/dashboard/weights-panel.tsx`，4 套预设、5 维滑块、归一化展示、“试算/保存至画像”，移动端触控友好。
- [x] T034 [US1] 实现板块卡片与榜单：`src/components/dashboard/plate-card.tsx`（总分/Confidence/均价/可买面积/月供/门槛原因/降级徽章/加入对比/展开标杆）与列表容器，消费 001 `EvaluationResult`，禁止前端算分。
- [x] T035 [US1] 实现对比栏：`src/components/dashboard/compare-tray.tsx`，2–4 上限、chips、清除、跳转 `/compare?targets=...`、localStorage 草稿与事件同步，复用 T021。
- [x] T036 [US1] 实现免 Key SVG 地图：`src/components/map/fallback-map.tsx`，GCJ-02 投影、网格/环线参考、板块/小区/工作地 marker、拖拽/缩放、键盘选择、双向高亮；无外部瓦片。
- [x] T037 [US1] 实现高德 JS API 地图：`src/components/map/amap-view.tsx`，复用 T022 loader，板块/小区/工作地 marker、选中板块连线、点击回调、卸载清理；失败时通知父组件降级。
- [x] T038 [US1] 实现地图编排：`src/components/map/map-panel.tsx` 与 `src/components/map/map-badge.tsx`，能力判定/加载状态/异常降级/统一 `MapMarker`、`selectedPlateId`、`onSelect`；负责“高德增强视图 / 免 Key 降级视图”徽章。
- [x] T039 [US1] 实现双端看板布局：`src/components/dashboard/dashboard-page.tsx` 与 `src/components/dashboard/mobile-drawer.tsx`；PC `420px + minmax(0,1fr)`，移动全屏地图 + Vaul snap `[0.12,0.55,0.92]`、`modal={false}`；安全区与无横溢。
- [x] T040 [US1] 接入首页路由：更新 `src/app/page.tsx` 渲染 Dashboard，处理全空/全淘汰空态（“显示淘汰项”“调整画像”）、API 失败与未 seed 提示。
- [x] T041 [US1] 实现看板验收辅助：在 `src/client/format.ts`/组件层补齐地图气泡分值、工作地锚点、选中卡片滚动定位等联动细节；确保 300ms 内完成刷新。
- [x] T042 [US1] 组件级联调：把筛选/调权/卡片/地图/抽屉组合进 Dashboard，验证选中板块只展示其标杆小区 marker、空板块显示中心点估算、低 Confidence 视觉一致。

**Checkpoint**: US1 可独立通过 T028–T030 与手工/agent-browser 看板验收。

---

## Phase 4: User Story 2 - 多标的横向对比工作台 (Priority: P1) 🎯

**Goal**: `/compare` 支持 2–4 个板块/小区混排，雷达图、均价-得分四象限、12 项矩阵；移动端表格容器内横滑、首列吸顶。

**Independent Test**: 从看板选 3 个标的进入 `/compare`，刷新后保留；雷达/散点/矩阵与 001 返回值一致；`375px` 下无整页横溢，矩阵仅内部横滑。

### Tests for User Story 2

- [x] T043 [P] [US2] 编写对比目标测试 `tests/unit/compare-targets.test.ts`：URL 解析/序列化、2–4 上限、去重、非法/不存在 ID、localStorage 草稿。
- [x] T044 [P] [US2] 编写图表/矩阵变换测试 `tests/unit/compare-transforms.test.ts`：雷达 null 维度占位与“缺失”标记、散点排除 null 总分、中位象限、每行最优/并列/全缺失不高亮。
- [x] T045 [P] [US2] 编写对比组件测试 `tests/components/compare-matrix.test.tsx`：12 行 + 汇总行、首列 sticky 结构、缺失/低 Confidence/淘汰原因、长文本换行。

### Implementation for User Story 2

- [x] T046 [US2] 实现对比数据加载：`src/components/compare/use-compare-data.ts`，解析 URL/草稿，`Promise.allSettled` 拉取 `plate:<id>`（representative）与 `community:<id>`，单目标失败隔离、非法 ID 跳过、统一 `CompareItem`。
- [x] T047 [US2] 实现雷达图：`src/components/compare/radar-chart.tsx`，5 维 series、null 维度中心占位 + 缺失标注、动态尺寸重绘、无 NaN。
- [x] T048 [US2] 实现四象限散点：`src/components/compare/scatter-chart.tsx`，均价/总分坐标、中位 markLine、四象限文案、无总分目标列表提示、tooltip。
- [x] T049 [US2] 实现 12 项矩阵：`src/components/compare/metrics-matrix.tsx`，基于 `@tanstack/react-table`，汇总/维度/12 指标/财务/缺失与淘汰行，首列 sticky、容器横滑、行最优高亮。
- [x] T050 [US2] 实现对比页布局与状态：`src/components/compare/compare-page.tsx`、`src/components/compare/compare-empty.tsx`，2–4 提示、目标移除/追加、URL `router.replace`、少于 2 个空态/热门填充、多于 4 截断提示。
- [x] T051 [US2] 接入对比路由：创建 `src/app/compare/page.tsx`，由 server wrapper `await searchParams` 传入 client（规避 `useSearchParams` 静态构建问题），渲染 ComparePage。

**Checkpoint**: US2 可独立通过 T043–T045 与 `/compare` 双端验收。

---

## Phase 5: User Story 3 - 买房画像与硬门槛可视化配置 (Priority: P1) 🎯

**Goal**: `/profile` 全量编辑画像、工作地 GCJ-02 快选/手动、硬门槛与 5 维权重；保存后全站生效；无缓存工作地明确提示通勤缺失。

**Independent Test**: 修改预算/目标面积/通勤上限/排斥标签并保存，刷新 `/` 与 `/compare` 后门槛/财务立即变化；改坐标后出现无缓存提示且不误判 0 分。

### Tests for User Story 3

- [x] T052 [P] [US3] 编写画像表单组件测试 `tests/components/profile-form.test.tsx`：客户端必填/数值/坐标/权重和校验、保存载荷、服务端归一化回显、无缓存横幅。
- [x] T053 [P] [US3] 补强画像 API 测试 `tests/api/profile.test.ts`：工作地 hash 变化前后 `commuteCache` 状态、PATCH 权重归一化、无效坐标/预算/利率 400。

### Implementation for User Story 3

- [x] T054 [US3] 实现北京工作地快选数据：`src/client/beijing-workplaces.ts`（望京 SOHO、国贸 CBD、酒仙桥/将台、金融街、中关村/上地、丽泽、亦庄、通州运河，GCJ-02 坐标），复用 001 边界校验。
- [x] T055 [US3] 实现预算/贷款表单：`src/components/profile/budget-section.tsx`，预算上下限、目标面积、偏好房龄、首付比例/金额（金额优先说明）、贷款年限/利率、月供上限；字段错误内联展示。
- [x] T056 [US3] 实现工作地编辑器：`src/components/profile/workplace-editor.tsx`，1–2 行、名称/模式/权重/坐标、快选与手动输入、删除/新增（上限 2）、客户端坐标校验。
- [x] T057 [US3] 实现硬门槛编辑器：`src/components/profile/hard-filter-editor.tsx`，最大通勤、行政区多选（districts）、房龄下限、`excludedTags`（VETO/微瑕标签 chips）、`excludedSchoolRiskTags`；明确空数组=不限制。
- [x] T058 [US3] 实现画像权重编辑器：`src/components/profile/weights-editor.tsx`，4 套预设 + 5 维滑块、原始和/归一化提示，复用 T033 的交互模式但不耦合看板状态。
- [x] T059 [US3] 实现画像页与保存：`src/components/profile/profile-page.tsx`，加载 `GET /api/profile`、保存 `PATCH`、成功/失败反馈、`commuteCache.available=false` 横幅、保存后派发全局刷新事件。
- [x] T060 [US3] 接入画像路由：创建 `src/app/profile/page.tsx` 渲染 ProfilePage；移动端单列分区、PC 两列、无横溢。

**Checkpoint**: US3 可独立通过 T052–T053 与画像保存刷新验收。

---

## Phase 6: User Story 4 - 板块详情可解释拆解与标杆小区极简维护 (Priority: P2)

**Goal**: `/plates/[id]` 展示 5 维 × 12 项拆解树、来源徽章、标杆列表；极简新增与编辑小区（学区/质量/避坑三态），保存后即时重算。

**Independent Test**: 打开 `/plates/plate-wangjing`，核对 12 项与 001 一致；仅名称+均价新增小区 → 低 Confidence 立即出现；补学区/质量/标签后 Confidence 提升；缺 rationale 被阻止。

### Tests for User Story 4

- [x] T061 [P] [US4] 编写小区 API 集成测试 `tests/api/communities.test.ts`：GET 详情、POST 3 必填/201/409/400/无效 plate、PATCH 均价/学区/质量/`null|[]|数组` 标签、rationale 必填、404。
- [x] T062 [P] [US4] 编写详情组件测试 `tests/components/plate-detail.test.tsx`：拆解树 5 维/12 项/null 显示待补全/来源徽章/学区继承/空板块降级/404 空态。
- [x] T063 [P] [US4] 编写 `pitfall_tags` 三态控件测试 `tests/components/pitfall-control.test.tsx`：未采集（null）/确认无硬伤（[]）/标签数组，以及切换后提交载荷。

### Implementation for User Story 4

- [x] T064 [US4] 实现可解释拆解树：`src/components/plate/explain-tree.tsx`，维度 accordion、metric 原始值/分数/权重占比/rationale/source 徽章/inheritedFrom/缺失原因，移动端可折叠。
- [x] T065 [US4] 实现标杆小区列表：`src/components/plate/community-list.tsx`，代表说明、全部门槛状态/原因、分数/Confidence/财务摘要、展开。
- [x] T066 [US4] 实现极简新增：`src/components/plate/community-create-dialog.tsx`，名称+均价+高级字段折叠；POST 后插入列表并展示低 Confidence；错误映射。
- [x] T067 [US4] 实现小区编辑：`src/components/plate/community-edit-drawer.tsx`，PC Dialog/移动 Vaul，均价/房龄/形态/学区卡片/质量星级+rationale/避坑三态；PATCH 后刷新拆解树与列表。
- [x] T068 [US4] 实现详情数据加载：`src/components/plate/use-plate-detail.ts`，`GET /api/plates/[id]`、`GET /api/communities/[id]` 按需、404/错误/重试、CRUD 后重新拉取。
- [x] T069 [US4] 接入详情路由：创建 `src/app/plates/[id]/page.tsx`（await params）渲染 PlateDetailPage；无效 id 走 404 友好页；移动端布局无横溢。

**Checkpoint**: US4 可独立通过 T061–T063 与详情增改验收。

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: 占位页、错误页、守卫测试、双端/无 Key 验收、性能、文档与最终门禁。

- [x] T070 [P] 创建 `/data` 占位页 `src/app/data/page.tsx`：说明 003（高德补全/CSV/导出）与 004（粘贴解析）尚未实现，提供返回看板；不含任何 003/004 业务入口或表单。
- [x] T071 [P] 创建全局错误/404 页：`src/app/error.tsx`、`src/app/not-found.tsx`，友好中文与返回看板。
- [x] T072 [P] 扩展宪章守卫测试 `tests/unit/constitution-guards.test.ts`：扫描 `src/app/api` + `src/server` + `src/lib` 禁止外部 `fetch` / 高德 Web 服务 / LLM；允许 `src/client` 的本地 `/api/*` fetch；仍禁止硬编码 Key 与 003/004 功能。
- [x] T073 [P] 编写 API 性能测试 `tests/perf/evaluations-api.perf.test.ts`：`handlePostEvaluations`（seed 内存库）p50 预算 ≤ 300ms（预留前端交互），记录实测。
- [x] T074 [P] 双端视口验收：使用 `agent-browser` 在 `1440×900`、`390×844`、`375×667` 遍历 `/`、`/compare?targets=...`、`/profile`、`/plates/plate-wangjing`、`/data`；断言 `scrollWidth <= clientWidth`、无 console error、抽屉/图表/首列吸顶正常；记录到 `specs/002-plate-map-and-compare/verification.md`。
- [x] T075 [P] 无 Key 与降级验收：清空 `NEXT_PUBLIC_AMAP_KEY` / `NEXT_PUBLIC_AMAP_SECURITY_CODE` 启动，确认 SVG 画布徽章、气泡/联动/抽屉正常；模拟脚本超时/错误确认自动降级、无无限 loading；记录到 verification.md。
- [x] T076 执行完成门禁一：`npm run typecheck`、`npm run test`（001 93 + 002 新增全绿）、`npm run build`（`--webpack`），修复 `src/`、`tests/` 全部报错。
- [x] T077 执行完成门禁二：`npm run db:seed` 后启动本地 dev，按 README/verification 跑核心手工流程（筛选、调权、保存画像、对比、新增/编辑小区）；确认 300ms 交互目标与 SC-001–SC-005。
- [x] T078 [P] 更新 `README.md`：002 页面/命令/无 Key 地图说明、API 端点、双端验收方式；明确 003/004 未实现。
- [x] T079 最终范围审计：确认未新增 DB 表/迁移、未复制 001 算分、未请求高德 Web 服务/LLM、未实现 CSV/粘贴/税费；确认 `.env.local` 与 `data/*.db` 未提交；确认 build 脚本仍为 `next build --webpack`。

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001–T008)**: 无依赖；T001 为阻塞项（安装依赖）。
- **Foundational (T009–T027)**: 依赖 Setup；**阻塞所有用户故事**。
- **US1 (T028–T042)**: 依赖 Foundational；地图/看板可独立于 US2/US3 验证。
- **US2 (T043–T051)**: 依赖 Foundational + T021 对比草稿；看板对比栏（T035）完成后体验完整，但不是数据层硬依赖。
- **US3 (T052–T060)**: 依赖 Foundational + T027 画像 API；与 US1 的权重组件可并行复用。
- **US4 (T061–T069)**: 依赖 Foundational + T017/T018 板块/小区 API；不阻塞 P1 看板/对比/画像。
- **Polish (T070–T079)**: 依赖目标用户故事完成。

### User Story Dependencies

- **US1 (P1)**: 可独立完成；产出看板与地图。
- **US2 (P1)**: 数据层可独立于 US1 开始；入口对比栏来自 US1，但 `/compare` 可直接用 URL 验证。
- **US3 (P1)**: 独立；保存画像后刷新 US1/US2/US4 数据。
- **US4 (P2)**: 独立于 US2；依赖 001 小区服务与 API。

### Within Each User Story

- 测试先写并确认失败；纯函数/变换 → 组件 → 页面 → 路由。
- API handler 必须先有集成测试，再实现页面消费。
- 每完成一个故事跑该故事测试与相关视口验收。

### Parallel Opportunities

- Setup：T003/T004/T005/T006/T007/T008 可并行（T001/T002 先完成）。
- Foundational：T013/T020/T021/T022/T023/T025/T026/T027 可并行；T019 依赖 T014–T018；T012 依赖 T016 类型。
- US1：T028/T029/T030 测试并行；T036/T037/T038 地图层可并行后再联调；T032/T033/T034 可并行。
- US2：T043/T044/T045 并行；T047/T048/T049 三个图表/矩阵组件可并行。
- US3：T052/T053 测试并行；T055/T056/T057/T058 表单分区可并行。
- US4：T061/T062/T063 并行；T064/T065/T066/T067 可并行后联调。

---

## Parallel Example: User Story 1

```bash
# 先并行写三类会失败的测试：
Task: "T028 dashboard-filters + format tests"
Task: "T029 plate-card + weights-panel tests"
Task: "T030 fallback-map tests"

# 再并行实现独立组件：
Task: "T032 filter-panel.tsx"
Task: "T033 weights-panel.tsx"
Task: "T034 plate-card.tsx"
Task: "T036 fallback-map.tsx"
Task: "T037 amap-view.tsx"

# 最后串行编排：
Task: "T038 map-panel.tsx"
Task: "T039 dashboard-page.tsx + mobile-drawer.tsx"
Task: "T040 app/page.tsx"
```

## Parallel Example: User Story 2

```bash
Task: "T043 compare-targets tests"
Task: "T044 compare-transforms tests"
Task: "T045 compare-matrix tests"

Task: "T047 radar-chart.tsx"
Task: "T048 scatter-chart.tsx"
Task: "T049 metrics-matrix.tsx"
Task: "T046 use-compare-data.ts"

Task: "T050 compare-page.tsx"
Task: "T051 app/compare/page.tsx"
```

---

## Implementation Strategy

### MVP First（P1：看板 + 对比 + 画像）

1. 完成 Setup + Foundational（API/客户端/导航/测试工具）。
2. 完成 US1（看板/地图/调权）→ 跑 US1 测试 + 无 Key 看板验收。
3. 完成 US2（对比）→ 跑 US2 测试 + 双端对比验收。
4. 完成 US3（画像）→ 保存后验证看板/对比立即刷新。
5. **STOP & VALIDATE**：`typecheck` + `test` + `build` + 四页视口 + 无 Key。
6. 完成 US4（详情/增改）→ P2 增量交付。

### Incremental Delivery

- 每阶段独立跑测试；不把未通过的故事混入提交。
- 先 API 后 UI：API Handler 测试通过后再写页面消费。
- 先纯函数后组件后页面：过滤/变换/格式化逻辑必须可单测。
- 每个 checkpoint 记录 `verification.md` 的双端/无 Key 证据。

### Parallel Team Strategy

- 1 人：按 Phase 顺序串行；API → US1 → US2 → US3 → US4 → Polish。
- 多人：Foundational 共同完成；A 负责 US1 看板/地图，B 负责 US2 对比，C 负责 US3 画像，US4 最后接入；共享 `src/client/types.ts` 与 API 类型先行冻结。

---

## Notes

- `[P]` 仅用于不同文件且无未完成依赖；`evaluation-service.ts`/`layout.tsx`/`globals.css` 等共享文件串行修改。
- 所有评分/门槛/财务/Confidence 只来自 001；前端禁止写公式。
- `null` 一律显示“待补全”，绝不格式化为 0。
- API 错误码必须与 plan.md §2.1 一致；页面显示中文可操作提示。
- 浏览器 fetch 只在 `src/client`；服务端/Route 层禁止外部请求。
- 不新增 DB 表/迁移；不改 001 算分。
- 不实现 003/004；`/data` 仅占位说明。
- 双端验收必须记录 `scrollWidth <= clientWidth`；对比表只允许容器内横滑。
- 构建保持 `next build --webpack`。

---

## Task Summary

| 阶段 | 任务 | 数量 |
| :--- | :--- | :---: |
| Setup | T001–T008 | 8 |
| Foundational | T009–T027 | 19 |
| US1（P1 看板/地图/调权） | T028–T042 | 15 |
| US2（P1 横向对比） | T043–T051 | 9 |
| US3（P1 画像/硬门槛） | T052–T060 | 9 |
| US4（P2 详情/小区增改） | T061–T069 | 9 |
| Polish | T070–T079 | 10 |
| **合计** | T001–T079 | **79** |

**MVP 范围**：Setup + Foundational + US1 + US2 + US3（60 个任务）；US4 为 P2 增量。

**格式校验**：全部任务均为 `- [ ] [TaskID] [P?] [US?] 描述 + 精确文件路径`；Setup/Foundational/Polish 不带 `[US]` 标签。
