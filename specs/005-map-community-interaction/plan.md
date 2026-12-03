# 实施计划：005 首页地图标杆小区点击交互与双向联动

**Feature Branch**: `005-map-community-interaction`  
**关联 Spec**: [spec.md](./spec.md)  
**上游基线**: [docs/current-specs.md](../../docs/current-specs.md)（`001`–`004`）· [constitution.md](../../.specify/memory/constitution.md)（v1.1.1）  
**状态**: Draft（编码前评审；本阶段仅规划，不写业务代码）

## 1. 摘要与范围

在既有 `/` 看板（左榜右图）之上补齐绿色「标杆小区锚点」的点击反馈：地图点位与左侧 `PlateCard` 小区行双向选中、地图内悬浮 `CommunityMapCard`、自动清理孤儿卡片，以及 `AmapView` 无重建高亮。全部数据来自首页已加载的 `DashboardEvaluationResponse.plates[].communities[]`（`EvaluationResult`），纯前端派生。

### 1.1 本次交付
1. 新增独立组件 `CommunityMapCard`，展示综合分、硬门槛、覆盖率、3 项财务格、可解释摘要、对比与详情操作。
2. `DashboardPage` 维护 `selectedCommunityId`，与 `selectedPlateId` 协同并自动清理失效选中。
3. `PlateCard` 扩展可选 Props，支持小区行反向选中地图且按钮不误触。
4. `AmapView` 引用缓存高亮与点击冒泡防护；`FallbackMap` 校验点位/空白点击。
5. 双端单栈响应式悬浮布局与无溢出验收。

### 1.2 零增量红线
- **零新增后端 API**：不改动 `src/app/api/**`，不新增单小区评估接口。
- **零数据库变更**：不改 `src/lib/db/schema.ts`、migrations、seed；不触碰 `data/house.db`。
- **零新第三方依赖**：不修改 `package.json` / lockfile，继续复用 Tailwind、shadcn/ui、Vaul、Lucide。
- **零范围偷渡**：不引入 Phase 3 房源、看房笔记、税费精算。

## 2. 技术上下文

- 技术栈：Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui + Vaul；Vitest + Testing Library。
- 构建门禁：`npm run typecheck`、`npm run test`、`npm run build`（即 `next build --webpack`）。
- 现有数据契约：`EvaluationResult` / `PlateEvaluation`（`src/lib/scoring/types.ts`）、`MapMarker` / `CompareTarget`（`src/client/types.ts`）。
- 现有格式化：`formatScore`、`formatConfidence`、`isLowConfidence`、`formatPricePerSqm`、`formatArea`、`formatMonthly`、`formatSource`、`formatDistance`（`src/client/format.ts`）。
- 对比存储：`compare-store.ts` 的 `MAX_COMPARE = 4`、`targetKey`、`upsert/remove` 保持不变。

## 3. 宪章合规性检查（原则 I–VII）

| 原则 | 结论 | 落实方式 |
| :--- | :--- | :--- |
| **I 本地优先 & 零 Key** | ✅ 合规 | 悬浮卡仅消费已加载评估结果，选中/高亮不发起任何 `/api/*` 请求；无 Key 降级画布与高德增强模式行为一致，不做 Key 读取或新增外部服务。 |
| **II 全链路 GCJ-02** | ✅ 合规 | 仅复用既有 `MapMarker.lng/lat`（已为 GCJ-02），不新增坐标、不做转换、不入库。 |
| **III 可解释评分 / 反伪精确** | ✅ 合规 | 卡片直接消费 `dimensions` 指标分工与 `Confidence`；缺失字段显示“未采集/暂无”，绝不填 0；`< 70%` 展示低置信度；淘汰项完整展示 `rejectionReasons`。 |
| **IV 双层锚点 & 北京保真** | ✅ 合规 | 卡片同时呈现“所属板块 + 标杆小区”双层语义，详情入口回落到 `/plates/[plateId]`；复用现有 `school_card`/`pitfallTags` 摘要。 |
| **V 零摩擦与确认闸门** | ✅ 合规 | 本切片无写库、无导入、无解析；仅复用既有本地对比栏（`localStorage`），不触碰 `manual` 保护与确认闸门。 |
| **VI SDD 与测试门禁** | ✅ 合规 | 选中派生/清理逻辑抽为纯函数并单测；组件交互用 Testing Library 覆盖；实现后跑全量 typecheck/test/build。 |
| **VII 双端单栈响应式** | ✅ 合规 | 同一组件与同一代码库，PC 右上固定宽可滚动、移动端上方自适应宽可滚动；验收 `scrollWidth <= window.innerWidth`。 |

**结论**：本计划无宪章冲突，可进入 Tasks 阶段。

## 4. 数据流与选中状态机

### 4.1 状态与派生
- 既有：`selectedPlateId`、`expanded: Set<string>`、`compareTargets`。
- 新增：`selectedCommunityId: string | null`。
- 派生：
  - `selectedCommunity = findCommunityEvaluation(data.plates, selectedCommunityId)`；
  - `selectedMarkerId = selectedCommunityId ? "community:<id>" : selectedPlateId ? "plate:<id>" : null`（小区优先）；
  - `markers` 仍仅在 `selectedPlateId` 命中时生成该板块的小区点位（不改点位生成规则）；
  - 移动端新增受控抽屉档位 `mobileSnapPoint`（默认 `0.3`）。

### 4.2 交互矩阵

| 触发 | `selectedPlateId` | `selectedCommunityId` | `expanded` | 悬浮卡 |
| :--- | :--- | :--- | :--- | :--- |
| 点击地图/列表板块头 | 设为该板块 | 清空 | 加入该板块 | 关闭 |
| 点击地图绿色小区 | 设为所属板块 | 设为该小区 | 加入该板块 | 打开/切换 |
| 点击列表小区行主体 | 设为所属板块 | 设为该小区 | 加入该板块 | 打开/切换 |
| 点击小区行“加入/移出对比” | 不变 | 不变 | 不变 | 保持 |
| 点击地图空白 | 清空 | 清空 | 不变 | 关闭 |
| 点击卡片关闭 | 不变 | 清空 | 不变 | 关闭 |
| 筛选导致板块不可见 | 保持现状 | 清空 | 不变 | 关闭 |
| 评估数据中小区消失 | 保持现状 | 清空 | 不变 | 关闭 |
| 调权刷新 `previewEvaluations` | 不变 | 不变 | 不变 | 新数据实时更新 |

### 4.3 自动清理
在 `DashboardPage` 中：
1. 用 `useMemo` 从最新 `data.plates` 派生选中小区，保证调权后数值实时刷新、不锁旧快照。
2. 用 `useEffect` 监听 `[selectedCommunityId, selectedCommunity, visiblePlateIds]`：当选中小区不存在，或其 `plateId` 不在 `visiblePlateIds`（`filteredPlates` 派生）时，`setSelectedCommunityId(null)`；幂等且不会循环。
3. 若移动端从抽屉列表选中小区，将 `mobileSnapPoint` 回落到 `0.3`，避免悬浮卡被 92% 抽屉遮挡。

### 4.4 零网络请求保证
选中、高亮、关闭、筛选清理全部发生在 `useState`/`useMemo`/`useEffect` 与地图实例方法内；不调用 `api.*`、不 `fetch`。仅既有首次 `evaluateAll` 与调权预览保留。

## 5. 文件清单

### 5.1 新增
| 文件 | 职责 |
| :--- | :--- |
| `src/components/dashboard/community-map-card.tsx` | 悬浮信息卡（纯展示 + 回调） |
| `src/client/dashboard-selection.ts` | 选中派生/清理纯函数，便于单测 |
| `tests/components/community-map-card.test.tsx` | 卡片渲染、缺失值、淘汰、对比上限、关闭/详情 |
| `tests/components/dashboard-page.test.tsx` | 双向联动、空白清理、筛选清理（Mock 数据与地图面板） |
| `tests/unit/dashboard-selection.test.ts` | 选中 ID 优先级、查找、清理谓词 |

### 5.2 修改
| 文件 | 变更 |
| :--- | :--- |
| `src/components/dashboard/dashboard-page.tsx` | `selectedCommunityId`、派生、清理、事件分发、卡片挂载、连对比栏 |
| `src/components/dashboard/plate-card.tsx` | 新增可选 Props；小区行选中回调与高亮；按钮 `stopPropagation` |
| `src/components/dashboard/mobile-drawer.tsx` | 可选受控 `snapPoint`/`onSnapPointChange`，默认行为不变 |
| `src/components/map/amap-view.tsx` | 引用缓存高亮更新、点击冒泡防护 |
| `src/components/map/fallback-map.tsx` | 空白点击清理（拖动防误触），验证小区点位高亮 |
| `tests/components/plate-card.test.tsx` | 新增小区行联动/按钮隔离/选中样式用例 |
| `tests/components/fallback-map.test.tsx` | 新增小区点位点击、选中高亮、空白清理用例 |
| `docs/current-specs.md` | 验收后归档 005 增量与页面能力 |

### 5.3 明确不改
`src/components/map/map-panel.tsx`（继续透传 `markers/lines/selectedId/onSelect`）、`src/lib/scoring/types.ts`、`src/client/format.ts`、`src/client/compare-store.ts`、全部 `src/app/api/**`、数据库与依赖文件、`tests/unit/constitution-guards.test.ts`。

## 6. 组件接口契约

### 6.1 `CommunityMapCard`（新增）
```ts
export interface CommunityMapCardProps {
  community: EvaluationResult;
  compared: boolean;
  maxCompareReached: boolean;
  onToggleCompare: () => void;
  onClose: () => void;
}
```
渲染契约：
1. 头部：`targetName`、`plateName`、`formatScore(totalScore)`、硬门槛 `通过/已淘汰` 徽章、覆盖率徽章（`isLowConfidence` 或 `lowConfidenceWarning` 时 `低置信度`）、关闭按钮 `aria-label="关闭小区卡片"`。
2. 财务三格（`grid-cols-3 min-w-0`）：`formatPricePerSqm(finance.avgPriceSqm)`、`formatArea(finance.buyableAreaSqm)`、`formatMonthly(finance.monthlyPaymentYuan)`。
3. 可解释摘要（按 `dimensions.flatMap(d => d.metrics)` 按 `key` 查找，绝不补 0）：
   - `amenities.commute`：各 `rawValue.workplaces[].name/minutes` + `formatSource(metric.source)`；无值显示 `missingReason ?? "未采集"`。
   - `amenities.metro_distance`：`rawValue.stationName` + `formatDistance(distanceMeters)` + 来源；缺失同上。
   - `school.combo_quality` / `school.policy_certainty`：片区、组合星级、`riskTags`；`schoolCardInheritedFromPlate` 或 `metric.inheritedFrom === "plate"` 显示“继承板块”。
   - `quality.pitfall_hardship`：`pitfallTags === null` → “未采集”；`[]` → “确认无硬伤”；否则列出标签。
4. 未通过硬门槛时，醒目展示完整 `rejectionReasons`（`break-words`，逐条）。
5. 操作：`compared ? "移出对比" : "加入对比"`，`!compared && maxCompareReached` 时禁用；`板块详情` 链接 `href={/plates/${community.plateId}}`。
6. 无内部 fetch、无 `useDashboardData`、无服务端导入。

### 6.2 `DashboardPage`
- 事件：`handleSelectPlate` 同步清空小区；新增 `handleSelectCommunity(plateId, communityId)`；`handleMapSelect(null)` 清空两者；小区 marker 通过 `communityIdFromMarker` 提取 ID。
- `PlateCard` 透传 `selectedCommunityId` 与 `onSelectCommunity`。
- `CommunityMapCard` 渲染在 map `<section>` 内、`MapPanel` 之后；对比状态用 `targetKey({type:"community",id:targetId})` 与 `compareTargets` 对齐。
- 不改编排骨架与 `MapPanel` 接口。

### 6.3 `PlateCard`
```ts
export interface PlateCardProps {
  // 既有字段保持不变
  selectedCommunityId?: string | null;
  onSelectCommunity?: (communityId: string) => void;
}
```
- 展开后的小区行容器增加主体点击：`onSelectCommunity?.(community.targetId)`（未传时保持现状）。
- 选中行样式：`ring-2 ring-emerald-600/70 border-emerald-600` 或等价；加 `data-community-selected` 便于测试。
- 对比按钮增加 `event.stopPropagation()`，确保不触发行选中；行内不新增嵌套可点击区域。

### 6.4 `AmapView`
- 新增 `markerCacheRef: Map<string, { amapMarker; element; baseShadow; baseZIndex }>`，构建 effect 内填充，重建前清理缓存。
- 构建 effect 依赖保持 `[markers, lines, ready]`；`selectedId` 变化只运行独立高亮 effect：遍历缓存，选中项设置白色外环 `box-shadow` 与 `zIndex=200`（`setzIndex` 或 `setOptions`），其余恢复缓存基线；对选中项 `setCenter`。
- 保证 `selectedCommunityId` 变化不改变 `markers` 引用（`DashboardPage` 的 `useMemo` 不依赖它），因此不会销毁重建覆盖物。
- 点击冒泡：marker 点击先 `event.originEvent?.stopPropagation?.()`，并置 `suppressBlankClickRef`；`map.on("click")` 命中抑制标记时仅消费一次并跳过一次 `onSelect(null)`；辅以短时窗口防御事件顺序差异。
- 挂载前读取 `selectedId` ref，使重建后立即恢复选中高亮。

### 6.5 `FallbackMap`
- 现有 marker `<g>` 已有 `event.stopPropagation()`，保留。
- 新增 SVG/背景点击清理：`onSelect(null)`；以 `pointerdown/move` 位移阈值（如 4px）判定拖动，拖动结束不触发清理，避免平移误关卡片。
- `selectedId` 已驱动高亮圆环，验证 `community:<id>` 命中；选中文本标签可见。

### 6.6 `MobileDrawer`（最小必要）
```ts
snapPoint?: number | string | null;
onSnapPointChange?: (value: number | string | null) => void;
```
- 未传入时沿用内部 `useState(0.3)`，既有行为不变；DashboardPage 传入以在移动端小区选中时回落到 `0.3`。

### 6.7 `MapPanel`
零修改；悬浮卡由 `DashboardPage` 的 map 容器绝对定位渲染，不扩展 `MapPanelProps`。

## 7. 双端响应式与防溢出设计

| 场景 | 布局 | 约束 |
| :--- | :--- | :--- |
| PC `≥ 1024px` | `lg:absolute lg:right-16 lg:top-3 lg:w-80`，固定宽度 | `right-16` 避开 `FallbackMap` 右上缩放按钮列；`lg:max-h-[calc(100%-5.5rem)]` 留出底部 `CompareTray` 与左下角图例；内部 `overflow-y-auto overscroll-contain` |
| 移动端 `375–430px` | `absolute inset-x-3 top-14`，宽度自适应 | `top-14` 避开左上 `MapBadge`；`max-h-[calc(100dvh-11rem)]` 不压底部手势抽屉；选中时抽屉回落 `0.3` |
| 文本 | `break-words min-w-0`、`text-[11px]`、`tabular-nums`、`leading-relaxed` | 长学区备注/多条淘汰原因安全折行，不横向撑破 |
| 层级 | 卡片 `z-30`；`MapBadge` `z-20`；`CompareTray` 固定层仅占底部 | 卡片不与图例、对比栏、缩放按钮重叠 |

**溢出门禁**：卡片打开状态在 `1440×900`、`375×667`、`390×844` 下 `document.documentElement.scrollWidth <= window.innerWidth`，控制台 0 报错。

## 8. 测试与验证策略

### 8.1 自动化
- 纯函数单测：`resolveSelectedMarkerId` 优先级、`communityIdFromMarker`、`findCommunityEvaluation`、`shouldClearCommunitySelection`。
- `CommunityMapCard`：KPI 格式化、低置信度徽章、缺失字段不出现假 `0`、淘汰原因、对比按钮禁用/回调、详情链接、关闭回调。
- `PlateCard`：小区行点击回调、按钮不触发行选中、`selectedCommunityId` 高亮。
- `FallbackMap`：小区点位回传、空白点击清空、拖动不误清。
- `DashboardPage`：Mock `useDashboardData` 与 `MapPanel`，验证地图小区点击 → 卡片 + 左侧高亮；地图空白 → 关闭；筛选隐藏 → 自动清空。

### 8.2 手工（无 Key 必测）
1. 无 Key 降级画布：`/` 选中望京 → 点击绿色小区 → 卡片弹出；Network 面板无新增 `/api/*`。
2. PC `1440×900` 与移动 `375×667`、`390×844`：长文案 + 多条淘汰原因不溢出、内部可滚动、按钮可点。
3. 若本地已配置高德 Key（不读取 `.env.local`），观察 `高德增强视图`：切小区高亮不闪烁、白色外环与居中、点空白正确关闭。

### 8.3 门禁
`npm run typecheck` → `npm run test`（既有全量 + 005 新增全绿）→ `npm run build`（`next build --webpack`）。

## 9. 边界与风险

- **AMap 事件顺序**：不同版本 marker 点击与 map 点击可能先后不一；采用 `stopPropagation` + 一次性抑制标记 + 短窗口双保险，并以手工增强模式验收。
- **Markers 重建时机**：切板块会重建覆盖物（可接受）；仅切小区高亮时不重建。
- **移动抽屉遮挡**：通过受控档位回落，避免卡片被 92% 抽屉覆盖。
- **stale 数据**：以派生而非快照保证调权实时更新；清理 effect 幂等。
- **测试稳定性**：`DashboardPage` 测试 Mock 外部数据/地图/路由，避免真实网络与 Next 运行时。

## 10. 交付顺序

Phase 1（并行）：选择纯函数 → `CommunityMapCard` → `PlateCard` → `AmapView` → `FallbackMap`。  
Phase 2（串行）：`DashboardPage` + `MobileDrawer` 集成 → 联动组件测试。  
Phase 3（门禁）：typecheck/test/build → 无 Key 双端手工验收 → `verification.md` → `docs/current-specs.md` 归档。
