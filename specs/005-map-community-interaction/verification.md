# 验收记录：005 首页地图标杆小区点击交互与双向联动

**验收日期**：2026-12-03  
**分支**：`005-map-community-interaction`  
**环境**：macOS（Darwin 24.6.0）、Node `v24.x`、Next.js `16.4.6`（`next build --webpack`）、Vitest `4.1.12`  
**数据库**：复用既有 `data/house.db`（6 行政区 / 18 板块 / 51 标杆小区 / 69 条地理缓存），未读取、未修改 `.env.local` 与数据库内容。  
**地图模式**：生产构建（`npm run start`）按本机环境自动进入 **高德增强视图**；无 Key 降级画布使用 `NEXT_PUBLIC_AMAP_KEY= NEXT_PUBLIC_AMAP_SECURITY_CODE= npm run dev` 显式清空变量验证（未读取 Key 文件）。

## 1. 门禁结果

| 门禁 | 命令 | 结果 |
| :--- | :--- | :--- |
| 类型检查 | `npm run typecheck` | ✅ 0 报错 |
| 全量测试 | `npm run test` | ✅ **71 个测试文件 / 453 条测试全部通过**（既有 68 文件 / 413 条 + 005 新增 3 文件 / 40 条） |
| 生产构建 | `npm run build`（`next build --webpack`） | ✅ 编译成功，未使用 Turbopack |

005 新增测试明细：

| 文件 | 用例数 | 覆盖内容 |
| :--- | :--- | :--- |
| `tests/unit/dashboard-selection.test.ts` | 12 | marker ID 解析、小区优先选中、跨板块查找、消失/不可见清理谓词 |
| `tests/components/community-map-card.test.tsx` | 14 | 财务三格、硬门槛/覆盖率徽章、缺失指标不填 0、淘汰原因、对比上限、详情链接、关闭 |
| `tests/components/plate-card.test.tsx`（新增 4 条） | 7（总） | 小区行反向选中、对比按钮 `stopPropagation`、选中高亮属性、无新 Props 兼容 |
| `tests/components/fallback-map.test.tsx`（新增 4 条） | 7（总） | 小区点位回传/高亮、空白点击清理、拖拽不误清、小幅位移仍算点击 |
| `tests/components/dashboard-page.test.tsx` | 6 | 地图↔左榜双向联动、空白关闭、筛选（关键词/行政区/硬门槛视图）自动关闭、对比栏同步 |

## 2. FR 对照矩阵

| FR | 结论 | 证据 |
| :--- | :--- | :--- |
| FR-001 选中状态机 | ✅ | `dashboard-page.tsx` 维护 `selectedCommunityId`；`resolveSelectedMarkerId` 小区优先；板块点击清空小区；地图/列表小区点击设板块+小区；空白、筛选隐藏、数据消失自动清理。集成测试 `dashboard-page.test.tsx` 6 条全部通过。 |
| FR-002 `CommunityMapCard` | ✅ | 新增 `community-map-card.tsx`，纯消费 `EvaluationResult`，零 fetch；展示综合分、硬门槛、覆盖率、3 财务格、通勤/地铁/学区/避坑摘要、完整淘汰原因、对比与详情操作。14 条单测通过。 |
| FR-003 `AmapView` 原地高亮 | ✅ | marker 引用缓存 + 独立 `selectedId` effect；实测选中前后 `.amap-marker` 数量恒为 **22**，无重建；选中项白色外环、`zIndex=260`（小区）/ `200`（板块）并 `setCenter`；`originEvent.stopPropagation` + 350ms 抑制窗口防冒泡。 |
| FR-004 `FallbackMap` | ✅ | 保留 marker `stopPropagation`；新增空白点击 `onSelect(null)` 与 4px 拖拽阈值；修复指针捕获导致的 marker 点击重定向问题。7 条组件测试通过，手工实测空白关闭、拖拽不关闭、小区点位可选中。 |
| FR-005 `PlateCard` 反向联动 | ✅ | 新增可选 `selectedCommunityId` / `onSelectCommunity`；行主体回调、选中行 `ring-2 ring-emerald-600/70` + `data-community-selected`；行内对比按钮 `stopPropagation`。 |
| FR-006 双端响应式无溢出 | ✅ | 1440×900、375×667、390×844 三视口 `scrollWidth === innerWidth`（溢出 `0`），卡片不压图例/对比栏/底部抽屉。 |
| FR-007 零增量红线 | ✅ | `git status` / `git diff --stat` 未触碰 `src/app/api/**`、`src/lib/db/**`、`drizzle/**`、`package.json` / lockfile、`.env.local`、`data/house.db`；`constitution-guards.test.ts` 未改且全绿。 |
| FR-008 测试与构建 | ✅ | 见 §1；新增 40 条测试，typecheck/build 均通过。 |
| FR-009 归档 | ✅ | 本文件 + `docs/current-specs.md` 同步完成。 |

## 3. User Story 验收

### US1 点击地图绿色标杆小区弹出悬浮信息卡

| 场景 | 结论 | 实测记录 |
| :--- | :--- | :--- |
| 高德增强模式点击绿色小区 | ✅ | 点击 `望京 → 融科橄榄城` 后卡片即时弹出；名称、板块、`87.8`、`通过`、`覆盖 100%`、3 财务格、通勤/地铁/学区/避坑齐全；无额外 `/api/*`。 |
| 无 Key 降级画布点击绿色小区 | ✅ | 点击 `和平里 → 和平里北街新苑` 后卡片弹出并同步左侧高亮；无额外 `/api/*`。 |
| 加入/移出对比与详情/关闭 | ✅ | 卡片按钮与 `CompareTray`、左侧行按钮三处状态一致；`板块详情` href `/plates/[plateId]`；关闭按钮 `aria-label="关闭小区卡片"` 生效。 |

### US2 双向联动与无闪烁高亮

| 场景 | 结论 | 实测记录 |
| :--- | :--- | :--- |
| 地图小区 → 左侧行展开高亮 | ✅ | 选中后 `PlateCard` 自动展开，行 `data-community-selected="true"`，地图点位白色外环 + 提升层级并居中。 |
| 左侧行 → 地图选中/弹卡 | ✅ | 点击 `融科橄榄城` 行主体后，地图 `data-selected` 指向对应小区，悬浮卡打开，居中定位；对比按钮不触发行选中。 |
| 空白点击/切换板块关闭 | ✅ | 高德模式底图空白点击、降级画布空白点击均立即清空 `selectedCommunityId` 并关闭卡片；切换板块（望京 → 和平里/崇文门）卡片自动关闭。 |
| 筛选隐藏自动关闭 | ✅ | 关键词、行政区、硬门槛视图三种筛选隐藏所属板块时，卡片与选中行自动消失（集成测试 + 手工关键词验证）。 |
| 调权实时更新 | ✅ | 卡片打开时点击「学区兼顾自住」，分数由 `87.8` 实时变为 `85.0`，卡片不关闭；该次请求为既有调权预览 `POST /api/evaluations`。 |

### US3 双端响应式布局

| 视口 | 卡片几何 | 溢出 | 控制台 | 结论 |
| :--- | :--- | :--- | :--- | :--- |
| PC `1440×900` | `x=1056, w=320`，右侧留白 64px，顶部留白 12px，底部与 `CompareTray` 不重叠 | `scrollWidth=1440 / innerWidth=1440` → **0** | 0 报错 | ✅ |
| Mobile `375×667` | `x=12, w=351, y=56, bottom=352`；抽屉顶部 520，无覆盖 | `scrollWidth=375 / innerWidth=375` → **0** | 0 报错 | ✅ |
| Mobile `390×844` | `x=12, w=366, y=56, bottom=352`；抽屉顶部 658，无覆盖 | `scrollWidth=390 / innerWidth=390` → **0** | 0 报错 | ✅ |

移动端长文案与多条淘汰原因（`京贸国际城` 两条通勤超时）安全折行，卡片内部可纵向滚动；未出现假 `0` 值，缺失避坑显示「未采集」。

## 4. Success Criteria

| SC | 结论 | 证据 |
| :--- | :--- | :--- |
| SC-001 悬浮卡 100% 弹出且新增 API=0 | ✅ | 高德/降级两模式手工点击均弹卡；Network 记录选中过程中 `/api/*` 请求为 **0**。 |
| SC-002 双向同步、自动收起、无重建 | ✅ | 6 条集成测试；手工切换板块/空白/筛选全部收起；高德选中前后 marker 数量恒为 22。 |
| SC-003 对比同步与第 5 项拦截 | ✅ | 实测对比栏 4/4 后，第 5 个小区卡片「加入对比」为 disabled；移出后恢复。 |
| SC-004 缺项/淘汰如实呈现、调权实时 | ✅ | 卡片单测断言无假 `0`；淘汰卡完整展示 `rejectionReasons`；调权 87.8→85.0。 |
| SC-005 三视口零溢出/零报错 | ✅ | 见 §3 视口表。 |
| SC-006 门禁全绿 | ✅ | 见 §1。 |

## 5. 零增量与范围证据

```
M src/components/dashboard/dashboard-page.tsx
M src/components/dashboard/mobile-drawer.tsx
M src/components/dashboard/plate-card.tsx
M src/components/map/amap-view.tsx
M src/components/map/fallback-map.tsx
M tests/components/fallback-map.test.tsx
M tests/components/plate-card.test.tsx
?? src/client/dashboard-selection.ts
?? src/components/dashboard/community-map-card.tsx
?? tests/components/community-map-card.test.tsx
?? tests/components/dashboard-page.test.tsx
?? tests/unit/dashboard-selection.test.ts
```

- 未修改任何 `src/app/api/**`、`src/lib/db/**`、`drizzle/**`、`package.json` / lockfile；
- 未新增第三方依赖；
- 未触碰 `.env.local` 与 `data/house.db`；
- `tests/unit/constitution-guards.test.ts` 未修改且全绿。

## 6. 实测中发现并修复的交互缺陷

1. **无 Key 画布指针捕获吞掉 marker 点击**：`setPointerCapture` 在 SVG 上无条件执行会把 `pointerup/click` 重定向到背景，导致 marker 永远无法选中。修复：`pointerDown` 检测 `[role="button"]` 起点时跳过捕获（`fallback-map.tsx`）。已在真实浏览器复测通过。
2. **高德小区标签被板块标签遮挡**：原有 `zIndex`（板块 120 / 工作地 130 / 小区 110）下，选中板块后的板块标签压住绿色小区标签，部分小区不可点击。修复：小区基础层级提升为 210，选中小区 260、选中板块保持 200（`amap-view.tsx`）。复测「融科橄榄城」由不可点变为可点。

## 7. 已知偏差 / 残留风险

- **无 Key 降级手工验证使用 dev 服务**：本机生产构建会读取本地 `NEXT_PUBLIC_AMAP_*` 进入增强模式；为验证降级画布，使用显式空环境变量的 `npm run dev`，未读取/打印任何 Key。生产构建与增强模式已用 `npm run start` 实测。
- **同坐标绿色小区标签互相重叠**：极少数相邻小区（如望京的 `保利中央公园` 与 `望京西园三区`）在同一层级、坐标接近时后绘制者覆盖前者中心，仍可从标签边缘或左侧列表点击；未改变既有坐标/布局。
- **高德事件顺序**：采用 `stopPropagation` + 350ms 抑制窗口双保险；不同版本高德 SDK 的事件顺序差异仍以手工增强模式验收为准。
- 本阶段按任务约束未执行 `git commit` / `git push`。
