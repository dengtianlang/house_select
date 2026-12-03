# Feature Specification: 首页地图标杆小区点击交互与双向联动悬浮卡片

**Feature Branch**: `005-map-community-interaction`

**Created**: 2026-12-03

**Status**: Implemented（2026-12-03，验收见 [verification.md](./verification.md)）

**Input**: 基于已归档的 MVP 1.0 全量能力基线 [docs/current-specs.md](../../docs/current-specs.md)（`001`–`004`）、上游产品设计文档 [docs/product-design.md](../../docs/product-design.md)（v2.0，`D-01`–`D-11`）以及项目宪章 [constitution.md](../../.specify/memory/constitution.md)（v1.1.1，含原则 `I`–`VII`），补齐 `/` 首页看板中绿色「标杆小区锚点」在地图视图（高德 JS API 2.0 增强模式与无 Key 降级坐标画布）与左侧板块排行榜之间的点击反馈与双向联动交互。

> **范围边界说明**：本切片聚焦 `/` 看板地图标杆小区点击后的可解释悬浮信息卡、地图点位与左侧标杆小区行双向选中高亮及双端响应式布局，完全复用首页已加载的 `EvaluationResult` 数据。**零新增后端 API、零数据库 Schema 变更、零额外第三方依赖，严禁提前引入 Phase 3 的房源挂牌历史、看房图文笔记或北京二手房复杂税费逻辑。**

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 点击地图绿色标杆小区弹出可解释悬浮信息卡 (Priority: P1)

作为使用 `/` 看板查看区域分布的购房决策者，当我选中一个板块并展开其下属绿色「标杆小区锚点」后，我希望点击地图上任意一个绿色标杆小区图标时，系统立即在地图视口内弹出该小区的悬浮信息卡，让我无需离开地图即可直接查看该小区的综合分、均价、预算可买面积、估算月供、通勤与最近地铁距离、学区及避坑摘要，并能一键“加入/移出对比”或跳转到“板块详情”。

**Why this priority**: 消除当前地图绿色小区图标“可见但点击无独立反馈”的核心交互断点，让“板块 + 标杆小区锚点”双层模型（宪章原则 IV）在地图浏览动线上真正发挥比选价值。

**Independent Test**: 在桌面端与移动端分别选中 `望京` 板块使其绿色标杆小区出现在地图上（分别覆盖高德增强模式与无 Key 降级画布）：点击任意绿色小区图标，验证零额外 `/api/*` 网络请求发生、悬浮信息卡即时弹出并完整渲染核心财务 KPI、可解释指标摘要、`加入/移出对比` 与 `板块详情` 链接，点击卡片内 `加入对比` 后底部对比栏实时更新。

**Acceptance Scenarios**:

1. **Given** 用户在 `/` 看板已选中某个板块（如 `望京`），地图上已显示该板块下的绿色标杆小区图标（无论是高德 JS API 2.0 地图还是无 Key 降级坐标画布），**When** 用户点击任意一个绿色标杆小区图标，**Then** 系统不触发额外后端请求，直接在地图区域内弹出该小区的悬浮信息卡，展示：小区名称、所属板块名、综合总分（小数点后 1 位）、硬门槛状态（`通过` / `已淘汰`）、数据覆盖率徽章（`< 70%` 时显式提示 `低置信度`）以及关闭按钮。
2. **Given** 某标杆小区悬浮信息卡已弹出且各项数据齐全，**When** 用户查看卡片内容，**Then** 卡片清晰显示 3 项核心财务格（`小区均价`、`预算可买面积`、`估算月供`），以及基于已有 `EvaluationResult.dimensions` 提取的可解释摘要（早高峰通勤耗时与来源、最近地铁站名及步行距离、学区片区与风险标签、避坑硬伤或政策要点；若为被硬门槛淘汰小区则醒目展示完整 `rejectionReasons`）。
3. **Given** 悬浮信息卡已打开，**When** 用户点击卡片上的 `加入对比` / `移出对比` 按钮（受底部对比栏最多 4 个标的上限约束），**Then** 底部对比栏立即同步增减该小区（与左侧列表卡片按钮状态完全一致）；当用户点击 `板块详情` 按钮时导航至 `/plates/[plateId]`；点击关闭按钮时收起悬浮信息卡。

---

### User Story 2 - 地图点位与左侧标杆小区列表双向联动与无闪烁高亮 (Priority: P1)

作为在左榜右图之间来回对照排查不同梯队小区的购房者，我希望在地图点击绿色标杆小区时，地图该点位高亮并居中定位、同时左侧对应 `PlateCard` 自动展开并高亮该小区行；反之，我在左侧已展开的 `PlateCard` 里点击某个标杆小区卡片时，右侧地图也自动高亮定位到该绿色点位并打开对应的悬浮信息卡；并且当我切换板块、点地图空白处或通过筛选隐藏该板块时，旧小区的悬浮卡片能够自动关闭，不留下孤儿弹窗。

**Why this priority**: 保持首页双栏联动的直觉一致性，避免用户点击绿色点位或列表项后不知身处何处，同时杜绝高德图层因 `selectedId` 变化而整批重建覆盖物带来的视觉闪烁。

**Independent Test**: 验证以下 4 个双向联动动作：(1) 点击地图绿色小区点位 → 左侧对应 `PlateCard` 展开且该小区行呈高亮边框，地图点位叠加高亮外环并提高 `zIndex`（验证不重建全部 `AMap.Marker`）；(2) 点击左侧展开的小区行 → 地图弹出对应悬浮卡且点位高亮居中（点击行内“加入对比”按钮时不与选中状态冲突）；(3) 点击其他板块或点击地图空白处 → 自动清空 `selectedCommunityId` 并关闭悬浮卡；(4) 选中某小区后更改行政区筛选或搜索关键词使所属板块隐藏 → 悬浮卡自动消失。

**Acceptance Scenarios**:

1. **Given** 左侧板块列表或地图已呈现若干板块，**When** 用户点击地图上的绿色标杆小区图标，**Then** 系统保持或展开所属板块 `PlateCard`，并将左侧列表中对应的小区卡片高亮显示（例如显著的绿色选中边框/底色），同时地图上的对应标记在不销毁重建全部覆盖物的前提下更新为高亮态（白色外环高亮 + 提升 `zIndex`）并居中定位。
2. **Given** 用户在左侧列表中展开了某个板块的标杆小区列表，**When** 用户点击列表中的某一个标杆小区卡片主体（非按钮区域），**Then** 右侧地图立即选中并高亮该绿色标杆小区点位，同时弹出对应的悬浮信息卡；而仅点击该小区卡片上的 `加入对比` / `移出对比` 按钮时，只更新对比栏，不会产生误跳转。
3. **Given** 某个标杆小区的悬浮信息卡正处于打开状态，**When** 用户执行以下任一操作：点击地图空白区域、切换到另一个板块、点击左下/左上角取消选中板块，或调整筛选条件（行政区/搜索词/仅看通过）导致所属板块离开可见列表，**Then** 悬浮信息卡自动关闭且 `selectedCommunityId` 清空，绝不保留与当前板块/筛选状态矛盾的残留卡片。

---

### User Story 3 - 双端单栈响应式悬浮布局与无溢出验收 (Priority: P2)

作为同时在电脑宽屏与手机端看房时使用看板的决策者，我希望这套悬浮信息卡与高亮交互继续基于既有 `Tailwind CSS + shadcn/ui + Vaul` 单栈响应式实现：桌面端（`≥ 1024px`）卡片稳妥停靠在地图右上角（不遮挡图例和对比栏），移动端（`375px–430px`）自适应地图上方安全位置、长文案安全折行且内部可滚动，不与顶部状态徽章或底部手势抽屉冲突，全站整页水平溢出（`scrollWidth > clientWidth`）严格为 `0`。

**Why this priority**: 严守宪章原则 VII 的双端兼容与单栈一致红线，确保手机实地看房点开小区时体验完整顺滑。

**Independent Test**: 在无 Key 与有 Key（或 Mock）状态下，以 `1440×900`（PC）与 `375×667` / `390×844`（Mobile）视口访问 `/` 并弹出不同长度文案（含多条淘汰原因与长学区备注）的标杆小区悬浮卡：验证卡片不撑破视口、`document.documentElement.scrollWidth <= window.innerWidth`、按钮可正常点击关闭与加入对比。

**Acceptance Scenarios**:

1. **Given** 用户在 PC 桌面端（`≥ 1024px`）打开 `/` 并点击某绿色标杆小区，**When** 悬浮信息卡渲染完成，**Then** 卡片固定宽度（如 `lg:w-80`）停靠在地图右上角区域，最大高度受限且支持内部纵向滚动，不与地图左下角图例及底部常驻 `CompareTray` 发生错位遮挡。
2. **Given** 用户在移动端视口（`375px–430px`）打开 `/` 并展开/点击绿色标杆小区，**When** 悬浮信息卡渲染完成，**Then** 卡片左右贴合安全边距自适应宽度（避开左上角地图状态徽章），内部长中文与标签列表全部安全折行（`break-words`），内部超过一定高度自动纵向滚动，用户可直接点击 `加入对比`、`板块详情` 与 `关闭`，且整页水平溢出严格为 `0`。

---

### Edge Cases

- **高德地图 `AMap.Marker` 点击事件冒泡**：在高德 JS API 2.0 中，点击标记内容或 `AMap.Marker` 触发 `amapMarker.on("click")` 时，若底层 `map.on("click")` 同时被触发，会导致“刚选中小区又被地图空白点击清空”。实现必须确保通过 `stopPropagation` 或标记事件互斥安全处理（在 `AmapView` 与 `FallbackMap` 均验证有效）。
- **缺失字段与低置信度反“伪精确”展示**：当被点选的标杆小区缺少早高峰通勤耗时、最近地铁站、学区卡片或 `pitfallTags === null` 时，悬浮信息卡绝不得补假值 `0`，必须显示“未采集/暂无”并忠实透传 `< 70%` 低置信度徽章。
- **被硬门槛淘汰的标杆小区**：当用户在看板切换至“显示淘汰”并点击一个红色/灰色被淘汰小区时，悬浮卡需醒目标示 `已淘汰` 徽章并完整列出 `rejectionReasons`，帮助决策者一眼确认淘汰原因（而非隐藏不展示）。
- **对比栏满 4 项时的上限保护**：当底部对比栏已满 `MAX_COMPARE = 4` 时，悬浮卡对尚未加入对比的小区禁用 `加入对比` 按钮（保持与 `PlateCard` 一致），而已加入对比的小区仍允许点击 `移出对比`。
- **仅板块中心点估算（无标杆小区）**：如果所属板块没有挂接任何标杆小区，地图仅显示蓝色板块中心点，不会产生绿色图标，既有板块选中行为保持不变。
- **实时调权联动**：当悬浮卡片已打开且用户在左侧调节 5 维权重滑块触发 `previewEvaluations` 刷新时，由于 `selectedCommunity` 派生自最新 `data.plates`，悬浮卡中的综合总分与指标分值应自动实时更新，不锁死旧快照。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `DashboardPage` MUST 维护 `selectedCommunityId: string | null` 状态并与 `selectedPlateId` 协同：
  1. `selectedMarkerId` 优先取 `community:${selectedCommunityId}`（存在时），否则取 `plate:${selectedPlateId}`；
  2. 点击地图或列表中的板块时选中该板块并清空 `selectedCommunityId`；
  3. 点击地图绿色小区图标或列表标杆小区行时选中其所属板块（并确保在 `expanded` 中展开）同时设置 `selectedCommunityId`；
  4. 点击地图空白处、或筛选条件（`districtId` / `keyword` / `viewMode`）变化导致所属板块不再位于 `filteredPlates` 中，或目标小区从当前评估数据中消失时，自动清空 `selectedCommunityId` 并收起悬浮卡片。
- **FR-002**: 系统 MUST 新增独立可测试组件 `CommunityMapCard`（`src/components/dashboard/community-map-card.tsx`），纯基于已加载的 `EvaluationResult` 渲染悬浮信息卡，**不发起任何额外网络请求**，包含：
  1. 小区名、所属板块名、综合分（`formatScore`）、硬门槛状态徽章、覆盖率徽章（`< 70%` 低置信度警示）与关闭按钮（`aria-label="关闭小区卡片"`）；
  2. 3 格核心财务匹配指标：均价（`formatPricePerSqm`）、预算可买面积（`formatArea`）、估算月供（`formatMonthly`）；
  3. 可解释指标摘要：早高峰通勤（`amenities.commute` 耗时与来源）、最近地铁站（`amenities.metro_distance` 站名与步行距离）、学区卡片（`school.combo_quality` / `school.policy_certainty` 片区/风险标签）、居住/避坑信息或 `rejectionReasons`（缺失字段显式标注未采集，严禁填假值 0）；
  4. 操作按钮：`加入对比 / 移出对比`（受 `maxCompareReached` 约束）与 `板块详情`（跳转 `/plates/${community.plateId}`）。
- **FR-003**: `AmapView`（`src/components/map/amap-view.tsx`）MUST 在不破坏现有标记构建逻辑的前提下，支持独立响应式高亮更新：通过引用缓存（如 `Map<string, ...>`）在 `selectedId` 变化时直接更新对应 `AMap.Marker` 的高亮边框与 `zIndex`（并居中显示），**不得因选中状态切换而销毁并重建全部覆盖物**；同时防护标记点击冒泡到底图空白点击事件。
- **FR-004**: `FallbackMap`（`src/components/map/fallback-map.tsx`）MUST 保持对 `kind === "community"` 点位的准确点击回调与 `selectedId` 高亮反馈（验证选中小区时具备明显高亮样式且点击事件不冒泡至背景清空）。
- **FR-005**: `PlateCard`（`src/components/dashboard/plate-card.tsx`）MUST 扩展可选 Props（`selectedCommunityId?: string | null`、`onSelectCommunity?: (communityId: string) => void`），支持点击展开后的标杆小区行反向联动地图选中与高亮展示，且按钮点击（`加入对比 / 移出对比`）继续通过 `stopPropagation` 防止误触发。
- **FR-006**: `CommunityMapCard` 与双端看板 MUST 严格遵守宪章原则 VII（双端单栈响应式）：PC（`≥ 1024px`）定位地图右上角固定宽度可滚动面板，移动端（`375px–430px`）自适应地图上方安全区域并支持内部纵向滚动与长文案折行，整页水平溢出（`scrollWidth > clientWidth`）严格为 `0`。
- **FR-007**: 本切片 MUST 保持零后端 API 新增、零 SQLite Schema 修改、零新第三方依赖引入，不触碰任何服务端白名单守卫规则（`tests/unit/constitution-guards.test.ts`）。
- **FR-008**: 完成后 MUST 新增针对 `CommunityMapCard` 与双向联动交互的自动化组件/单元测试，并确保全部既有测试、类型检查（`npm run typecheck`）及生产构建（`npm run build`，即 `next build --webpack`）100% 通过。
- **FR-009**: 按 SDD 规范在验收通过后产出 `specs/005-map-community-interaction/verification.md` 并同步更新现行全量能力基线 [docs/current-specs.md](../../docs/current-specs.md)。

### Key Entities & Interfaces

- **复用领域对象**（零修改后端类型）：
  - `EvaluationResult`（`src/lib/scoring/types.ts`）：驱动悬浮卡片全部数值与可解释摘要；
  - `MapMarker` & `CompareTarget`（`src/client/types.ts`）：驱动地图点位选中与对比栏联动。
- **新增组件契约**：
  - `CommunityMapCardProps`:
    `{ community: EvaluationResult; compared: boolean; maxCompareReached: boolean; onToggleCompare: () => void; onClose: () => void }`
  - `PlateCardProps` 新增可选属性：
    `selectedCommunityId?: string | null; onSelectCommunity?: (communityId: string) => void;`

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 在高德增强模式与无 Key 降级画布下，点击地图绿色标杆小区 **100%** 弹出 `CommunityMapCard` 悬浮卡片，且触发过程产生额外 `/api/*` 请求数为 **0**。
- **SC-002**: 地图点击与左侧 `PlateCard` 列表点击双向高亮同步率 **100%**；点地图空白处、切换板块或筛选隐藏所属板块时，悬浮卡片 **100%** 自动收起，不产生残留卡片；`AmapView` 切换 `selectedId` 时不销毁重建覆盖物。
- **SC-003**: 悬浮卡内 `加入对比 / 移出对比` 与底部 `CompareTray` 同步率 **100%**（正确拦截第 5 个加入请求），`板块详情` 链接准确导航至 `/plates/[plateId]`。
- **SC-004**: 缺失指标与被淘汰小区在悬浮卡片中如实呈现缺项说明与淘汰原因，假默认值 `0` 填充率为 **0%**；实时调整 5 维权重后卡片内总分实时更新。
- **SC-005**: 在 PC 桌面端（`1440×900`）与移动端（`375×667`、`390×844`）弹出悬浮卡片状态下验收 `/`，整页水平溢出（`scrollWidth > clientWidth`）均为 **0**，控制台报错数为 **0**。
- **SC-006**: `npm run typecheck`、`npm run test`（涵盖既有全部 413 条测试及 `005` 新增组件/交互测试）与 `npm run build`（`next build --webpack`）全部 **100%** 通过。

## Assumptions

- 看板首次与调权后调用 `evaluateAll`（`/api/evaluations`）已经返回每个板块下属所有 `communities` 的完整 `EvaluationResult`（包含 `dimensions`、`finance` 与 `rejectionReasons`），因此悬浮信息卡可以直接纯前端派生渲染，无需新增单小区评估接口。
- 继续复用现有 Tailwind CSS + shadcn/ui + Lucide 图标，不新增额外 UI 库或地图依赖。
