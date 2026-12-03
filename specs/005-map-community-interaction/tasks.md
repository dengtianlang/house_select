# 任务清单：005 首页地图标杆小区点击交互与双向联动

> **执行规则（AGENTS.md §3）**
> - Phase 1 的 `T001`–`T005` 标记 `[P]`：涉及文件互不重叠，可由子 Agent 并行执行；子 Agent 只接收任务、契约与文件路径，**禁止编辑 `tasks.md`**。
> - 每个任务完成后由主 Agent 核验改动、运行对应测试/类型检查，通过后**立即将 `- [ ]` 改为 `- [x]`**。
> - Phase 2 起为串行依赖，不得与 Phase 1 同时修改 `DashboardPage`。
> - 禁止读取/打印/修改 `.env.local` 与 `data/house.db`；禁止提交 git commit。

## Phase 1 — 独立逻辑与组件（可并行）

### T001 [x] 选中派生/清理纯函数与单测
- **文件**（仅这些）：`src/client/dashboard-selection.ts`（新增）、`tests/unit/dashboard-selection.test.ts`（新增）。
- **实现**：`communityIdFromMarker`、`resolveSelectedMarkerId`（小区优先于板块）、`findCommunityEvaluation(plates, id)`、`shouldClearCommunitySelection(community, visiblePlateIds)`；纯函数、零 React/网络/DB 依赖。
- **验收**：单测覆盖 ID 优先级、`community:<id>` 解析、跨板块查找、小区消失或板块不可见时返回清理 `true`、可见时 `false`；`npm run test -- tests/unit/dashboard-selection.test.ts` 全绿。

### T002 [x] `CommunityMapCard` 组件与单测
- **文件**（仅这些）：`src/components/dashboard/community-map-card.tsx`（新增）、`tests/components/community-map-card.test.tsx`（新增）。
- **契约**：严格按 `plan.md §6.1` 的 `CommunityMapCardProps`；复用 `format.ts` 与既有 `Badge/Button`，零新增依赖、零网络请求。
- **验收**：单测覆盖 KPI 三格格式化、硬门槛通过/淘汰、`< 70%` 低置信度、缺失通勤/地铁/学区/避坑显示“未采集/暂无”且不出现假值 `0`、`rejectionReasons` 完整展示、对比按钮文案与 `maxCompareReached` 禁用、`板块详情` 链接 `/plates/[plateId]`、关闭按钮 `aria-label="关闭小区卡片"` 触发 `onClose`。

### T003 [x] `PlateCard` 小区行反向联动与高亮
- **文件**（仅这些）：`src/components/dashboard/plate-card.tsx`、`tests/components/plate-card.test.tsx`（均在既有文件上修改）。
- **实现**：新增可选 `selectedCommunityId?: string | null`、`onSelectCommunity?: (communityId: string) => void`；展开的小区行主体可点击并回传 `targetId`；选中行高亮并加 `data-community-selected`；小区行对比按钮补 `event.stopPropagation()`。
- **验收**：既有 3 条测试保持全绿；新增用例验证行点击回调、对比按钮不触发行选中、`selectedCommunityId` 命中时高亮属性为真、未传新 Props 时行为不变。

### T004 [x] `AmapView` 引用缓存高亮与点击冒泡防护
- **文件**（仅）：`src/components/map/amap-view.tsx`。
- **实现**：按 `plan.md §6.4` 建立 marker 引用缓存；`selectedId` 独立 effect 仅更新选中项白色外环/`zIndex` 并 `setCenter`，不 `map.remove`/重建；marker 点击 `originEvent.stopPropagation` + 一次性抑制标记；重建后恢复当前选中态。
- **验收**：`npm run typecheck` 通过；代码审查确认构建 effect 不直接依赖 `selectedId`、高亮路径无 `map.remove/add`；手工增强模式验证留待 `T010`。

### T005 [x] `FallbackMap` 空白点击清理与小区点位验证
- **文件**（仅）：`src/components/map/fallback-map.tsx`、`tests/components/fallback-map.test.tsx`。
- **实现**：保留 marker `stopPropagation`；为空白区域增加 `onSelect(null)`，以指针位移阈值（约 4px）区分平移拖动与点击，拖动结束不清理。
- **验收**：既有 3 条测试全绿；新增用例验证 `community` 点位点击回传原 marker、`selectedId` 命中呈现高亮、空白点击回传 `null`、拖动后不清理。

## Phase 2 — 集成（串行，依赖 Phase 1）

### T006 [x] `DashboardPage` + `MobileDrawer` 选中状态机集成
- **前置**：`T001`–`T003` 完成（使用其契约；`T004/T005` 接口不变）。
- **文件**：`src/components/dashboard/dashboard-page.tsx`、`src/components/dashboard/mobile-drawer.tsx`。
- **实现**：
  1. `selectedCommunityId` 状态与 `findCommunityEvaluation` 派生；`selectedMarkerId` 小区优先。
  2. `handleSelectPlate` 清空小区；新增 `handleSelectCommunity(plateId, id)`；`handleMapSelect(null)` 清空两者；小区 marker 解析 ID。
  3. `useEffect` 自动清理：小区消失或所属板块不在 `visiblePlateIds`。
  4. map `<section>` 内挂载 `CommunityMapCard`，`compared` 用 `targetKey` 对齐 `compareTargets`，对比按钮复用 `handleToggleCompare`，详情链接由组件输出。
  5. `PlateCard` 透传 `selectedCommunityId`/`onSelectCommunity`。
  6. `MobileDrawer` 可选受控 `snapPoint`，默认 `0.3`；移动端小区选中时回落。
- **验收**：`npm run typecheck` 通过；人工快速路径：选中望京 → 点绿色小区 → 左侧展开高亮 + 卡片；点空白 → 两者关闭；切板块 → 卡片关闭；无新增网络请求。

### T007 [x] `DashboardPage` 双向联动组件测试
- **文件**（仅）：`tests/components/dashboard-page.test.tsx`（新增）。
- **实现**：Mock `useDashboardData`、`MapPanel`（暴露每个 marker 与“空白”按钮）、`next/navigation` 的 `useRouter`、`MobileDrawer`；使用真实 `PlateCard`/`CommunityMapCard`。
- **验收**：用例覆盖地图小区点击 → 卡片 + `PlateCard` 高亮；地图空白 → 卡片关闭且 `selectedCommunityId` 清空；列表小区行点击 → 卡片打开；`districtId/keyword/viewMode` 使板块隐藏 → 自动关闭；全绿且无控制台报错。

## Phase 3 — 门禁与归档

### T008 [x] 类型检查与全量测试门禁
- **命令**：`npm run typecheck`、`npm run test`。
- **验收**：typecheck 0 报错；测试全绿（既有 68 文件/413 条 + 005 新增），记录实际文件/用例数供 `verification.md`。

### T009 [x] 生产构建门禁
- **命令**：`npm run build`（即 `next build --webpack`）。
- **验收**：构建成功、0 报错；确认未引入 Turbopack。

### T010 [x] 无 Key 双端视口实测
- **前置**：`T008`、`T009` 通过。
- **步骤**：启动本地开发服务（不读取 `.env.local`，不打印 Key）。
  1. 确认 `/` 显示“免 Key 降级视图”；选中望京，点击绿色小区 → 悬浮卡弹出；Network 面板确认选中过程新增 `/api/*` 请求数为 0。
  2. PC `1440×900`：卡片右上停靠、内部可滚动、不遮图例/对比栏。
  3. Mobile `375×667`、`390×844`：卡片 `top-14` 安全区、长文案与多条淘汰原因安全折行、内部滚动、按钮可点、抽屉不遮挡。
  4. 三个视口 `document.documentElement.scrollWidth <= window.innerWidth`；控制台 0 报错。
  5. 联动：地图↔左侧高亮同步、空白/切板块/筛选隐藏自动关闭、对比栏增减与第 5 项拦截、调权后卡片总分实时更新。
  6. 若本机已配置高德 Key（不读取文件），观察 `高德增强视图` 下切小区无闪烁、白色外环、点空白关闭。
- **验收**：逐项记录实测结果与视口数值，异常项修复后复测。

### T011 [x] 产出 `verification.md`
- **文件**（仅）：`specs/005-map-community-interaction/verification.md`（新增）。
- **内容**：环境与日期；`FR-001`–`FR-009` 对照矩阵；`US1`–`US3` 与 `SC-001`–`SC-006` 逐条结论；typecheck/test/build 原始结果与测试数量；三视口 `scrollWidth/innerWidth` 数值；零新增 API/DB/依赖与 `git diff --stat` 证据；已知偏差（如有）。
- **验收**：每条 FR/SC 均有通过/失败结论及证据链接（测试文件或实测记录）；无未解释的失败项。

### T012 [x] 同步 `docs/current-specs.md`
- **文件**（仅）：`docs/current-specs.md`。
- **内容**：
  1. 更新“最后更新”日期；
  2. 在 §1 归档总览下新增“后续增量切片”小节，登记 `005-map-community-interaction`（状态 `Implemented`、核心能力、归档目录）；
  3. §5 第 1 项 `/` 页面能力补充“绿色标杆小区点击悬浮卡、地图/左榜双向选中高亮、空白/切换/筛选自动关闭、无重建高亮”；
  4. §6 基线中的测试数量与门禁结果更新为 `T008/T009` 实测值。
- **验收**：文档链接可跳转、不夸大（未实现的增强不写入）、不改变 001–004 历史结论。

### T013 [x] 范围与一致性终检
- **检查**：`git status` / `git diff --stat` 确认未触碰 `src/app/api/**`、`src/lib/db/**`、`drizzle/**`、`package.json`/lockfile、`.env.local`、`data/house.db`；`tests/unit/constitution-guards.test.ts` 未改且全绿；Spec 的 FR/SC 与实现、测试映射完整；`tasks.md` 全部任务已打勾。
- **验收**：范围纪律无违规；遗留风险仅限 `plan.md §9` 已列条目；本阶段不做 git commit。
