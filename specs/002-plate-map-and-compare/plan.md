# Implementation Plan: 北京板块地图看板、双端响应式界面与横向对比工作台

**Branch**: `002-plate-map-and-compare` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: [spec.md](./spec.md)、[001 服务契约](../001-foundation-seed-scoring/plan.md)、[宪章 v1.1.0](../../.specify/memory/constitution.md)、[产品设计 v2.0](../../docs/product-design.md)（`D-01`–`D-11`）

> **产物说明**：按用户评审要求，本切片只产出 `plan.md` 与 `tasks.md`。Spec Kit 的 `research.md` / `data-model.md` / `contracts/` / `quickstart.md` 内容合并进本文件 §0、§2、§9。评审通过后再进入实现。

---

## Summary

在已交付的 `001-foundation-seed-scoring` 之上交付 MVP 1.0 的核心可视化交互层：

1. **本地 HTTP API 薄封装**：把 001 的画像、评估、板块、小区服务暴露为 Next.js Route Handlers，统一错误码映射；严禁在 Route 或前端复制任何算分/硬门槛/月供公式。
2. **双端响应式应用壳**：PC 顶部导航 + 左榜右图；移动端底部 Tab + 全屏地图 + `Vaul` 三档底部抽屉；同一套 Tailwind + shadcn/ui 组件，不拆双端代码。
3. **首页地图看板**：行政区/关键词/硬门槛视图筛选，4 套预设与 5 维滑块实时试算，板块卡片展开标杆小区，地图/列表双向联动，高德 JS API 2.0 与免 Key GCJ-02 交互画布双模。
4. **横向对比工作台**：2–4 个板块/小区混排，五维雷达、均价-得分四象限、12 项指标矩阵；移动端表格容器内横滑、首列吸顶。
5. **画像配置页**：全量画像字段、工作地快选与 GCJ-02 校验、硬门槛、权重；保存后全站生效；`workplace_hash` 无缓存时明确提示“通勤缺失、不记 0 分”。
6. **板块详情页**：5 维 × 12 项可解释拆解树、地理来源徽章、标杆小区极简新增与编辑（学区卡片、质量星级 + rationale、`pitfall_tags` 三态控件）。

**明确不做**：高德 Web 服务 API 后台补全、CSV/Excel 导入导出、粘贴文本解析/LLM、房源台账/税费精算（均留给 003/004/Phase 3）。

---

## Technical Context

**Language/Version**: TypeScript 5.9（strict）+ Node.js `v24.x` + Next.js 16 App Router + React 19。

**UI Stack**: Tailwind CSS 4 + shadcn/ui（源码组件，不新增独立 UI 框架）+ Radix UI primitives + `lucide-react` + `class-variance-authority` + `clsx` + `tailwind-merge`。

**移动端抽屉**: `vaul`（三档 snap points，`modal={false}` 以保留地图点击交互）。

**图表**: `echarts` 按需引入 `echarts/core` + `RadarChart` / `ScatterChart` / `CanvasRenderer` / `TooltipComponent` / `LegendComponent` / `GridComponent` / `GraphicComponent`，自建轻量 React 包装，不引入 `echarts-for-react`。

**对比矩阵**: `@tanstack/react-table` + 容器内横滑 + 首列 sticky。

**地图双模**: 高德 JS API 2.0（仅浏览器加载，`NEXT_PUBLIC_AMAP_KEY` + `NEXT_PUBLIC_AMAP_SECURITY_CODE`）；无 Key/加载失败/8 秒超时 → 自研 SVG **GCJ-02 交互坐标画布**（无外部瓦片、无 Leaflet 依赖、纯离线可渲染）。

**HTTP**: Next.js Route Handlers，Node runtime，`dynamic = "force-dynamic"`，`Cache-Control: no-store`；所有 handler 复用 001 `src/server/services/*`。

**State**: React 本地状态 + URL 查询参数（对比清单）+ `localStorage`（对比栏草稿）；不引入 Redux/Zustand 等全局状态库。

**Testing**: Vitest + React Testing Library + jsdom（前端/纯函数）；Vitest + 内存 SQLite（API handler 集成测试）；`agent-browser` 做 1440×900 / 390×844 / 375×667 视口与无 Key 降级验收。

**Performance Goals**: 看板权重变化到排行榜+地图气泡刷新端到端 ≤ 300 ms（SC-002）；API 计算复用 001（p50 ≈ 17 ms），前端 200 ms debounce + `AbortController` 取消过期请求。

**Constraints**: 零 Key 全流程可用；GCJ-02 全链路；不在服务端请求高德 Web 服务或 LLM；不新增数据库表/迁移；生产构建沿用 `next build --webpack`（规避本机 Turbopack CSS panic）。

**Scale/Scope**: 1 默认画像、18 板块、51 标杆小区、2 工作地、4 个核心页面 + `/data` 占位；单用户本地。

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原则 | 本方案如何满足 | 结论 |
| :--- | :--- | :--- |
| **I. Local-First 与零 Key 优雅降级** | 所有数据与算分在本地 API/服务层完成；地图无 Key 时切换纯离线 SVG 画布；高德 JS API 仅为有 Key 增强；不调用高德 Web 服务/LLM；Key 仅存 `.env.local`，前端只读 `NEXT_PUBLIC_*`。 | ✅ 通过 |
| **II. 全链路 GCJ-02** | API 返回 001 已校验的 GCJ-02 坐标；前端地图不转换坐标系；工作地快选使用 GCJ-02 静态坐标并经 001 Zod 校验；SVG 画布与高德底图均直接使用同一坐标。 | ✅ 通过 |
| **III. 可解释评分与反“伪精确”** | 前端只消费 001 的 `EvaluationResult`：总分/维度/12 项/Confidence/原始值/缺失原因/淘汰原因完整展示；`null` 显示“待补全”，绝不以 0 代替；图表仅做可视化，不改分。 | ✅ 通过 |
| **IV. 双层锚点与北京业务保真** | 板块卡片显示代表小区口径并展开 2–4 个标杆；空板块显示“板块中心点估算”徽章；预算可买面积/估算月供直接来自 001 finance；学区卡片/代表校/风险标签在详情页展示与编辑。 | ✅ 通过 |
| **V. 零摩擦录入与人机确认闸门** | 详情页仅名称 + 均价即可新增小区；编辑表单支持 `null`（未采集）与 `[]`（确认无硬伤）显式切换；本切片不做 CSV/粘贴解析，不存在静默写库。 | ✅ 通过 |
| **VI. 规格驱动与测试门禁** | Route Handler 抽离为可注入 DB 的纯 handler；API 集成测试覆盖正常/错误码；前端纯函数与组件测试；`test` + `typecheck` + `build` + 双端视口 + 无 Key验收全部作为完成门禁。 | ✅ 通过 |
| **VII. 双端响应式与单栈一致** | 单套 Tailwind + shadcn/ui + Vaul 代码：PC `≥1024px` 左榜右图/顶部导航；移动端 `375–430px` 全屏地图 + 底部 Tab + 三档抽屉；对比表容器内横滑、首列吸顶；根容器 `min-w-0`、长文本换行、禁止整页横向溢出；视口验收纳入门禁。 | ✅ 通过 |

**Post-design re-check**：§1–§9 未复制 001 算分逻辑、未引入外部服务端依赖、未新增 DB 表、未提前实现 003/004，七项原则全部通过。**Complexity Tracking：无违规项。**

---

## Project Structure

### Documentation (this feature)

```text
specs/002-plate-map-and-compare/
├── spec.md              # 已存在
├── plan.md              # 本文件（含研究决议 / API 契约 / UI 规格 / 验证矩阵）
├── tasks.md             # 后续任务拆解
└── verification.md      # 实现阶段产出的双端/无 Key 验收记录
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── layout.tsx                    # 应用壳 + 全局导航
│   ├── page.tsx                      # 首页看板路由
│   ├── globals.css                   # Tailwind + shadcn 主题变量
│   ├── error.tsx                     # 全局错误边界
│   ├── not-found.tsx                 # 404
│   ├── compare/page.tsx              # 横向对比
│   ├── profile/page.tsx              # 买房画像
│   ├── plates/[id]/page.tsx          # 板块详情
│   ├── data/page.tsx                 # 003/004 占位说明页（不实现业务）
│   └── api/
│       ├── health/route.ts
│       ├── profile/route.ts
│       ├── evaluations/route.ts
│       ├── plates/route.ts
│       ├── plates/[id]/route.ts
│       ├── communities/route.ts
│       └── communities/[id]/route.ts
├── components/
│   ├── shell/app-nav.tsx             # PC 顶部导航 / 移动端底部 Tab
│   ├── shell/compare-badge.tsx
│   ├── dashboard/dashboard-page.tsx
│   ├── dashboard/filter-panel.tsx
│   ├── dashboard/weights-panel.tsx
│   ├── dashboard/plate-card.tsx
│   ├── dashboard/compare-tray.tsx
│   ├── dashboard/mobile-drawer.tsx
│   ├── map/map-panel.tsx
│   ├── map/fallback-map.tsx          # SVG GCJ-02 交互画布
│   ├── map/amap-view.tsx             # 高德 JS API 2.0
│   ├── map/map-badge.tsx
│   ├── compare/compare-page.tsx
│   ├── compare/radar-chart.tsx
│   ├── compare/scatter-chart.tsx
│   ├── compare/metrics-matrix.tsx
│   ├── compare/compare-empty.tsx
│   ├── profile/profile-page.tsx
│   ├── profile/budget-section.tsx
│   ├── profile/workplace-editor.tsx
│   ├── profile/hard-filter-editor.tsx
│   ├── profile/weights-editor.tsx
│   ├── plate/plate-detail-page.tsx
│   ├── plate/explain-tree.tsx
│   ├── plate/community-list.tsx
│   ├── plate/community-create-dialog.tsx
│   ├── plate/community-edit-drawer.tsx
│   ├── charts/echarts-client.tsx
│   └── ui/                           # shadcn 风格原子组件
├── client/                           # 仅浏览器侧代码（可 fetch）
│   ├── api.ts                        # 类型化 API 客户端 + ApiClientError
│   ├── compare-store.ts              # CompareTarget 解析/URL/localStorage
│   ├── map-capability.ts             # Key/降级判定纯函数
│   ├── amap-loader.ts                # JS API 动态脚本加载（安全密钥/超时）
│   ├── beijing-workplaces.ts         # 工作地 GCJ-02 快选
│   ├── format.ts                     # 分值/金额/面积/置信度格式化
│   └── types.ts                      # CompareTarget/MapPoint/ViewMode 等前端类型
│   └── utils.ts                      # cn() 等 UI 工具
├── lib/
│   ├── validation/api.ts             # API query/body Zod schema（复用 001 schema）
│   └── ...                           # 001 既有模块保持不变
└── server/
    ├── http/
    │   ├── respond.ts                # JSON/错误码映射
    │   ├── parse.ts                  # body/query 解析
    │   ├── dashboard-data.ts         # EvaluateAllResult -> DashboardEvaluationResponse
    │   ├── commute-status.ts         # workplace_hash 缓存状态
    │   └── handlers/                 # 可注入 HouseDb 的纯 handler（便于测试）
    │       ├── health.ts
    │       ├── profile.ts
    │       ├── evaluations.ts
    │       ├── plates.ts
    │       └── communities.ts
    └── ...                           # 001 服务/仓储保持不变，必要时仅新增查询函数
tests/
├── api/                              # Route Handler 集成测试（内存 SQLite）
├── unit/                             # 前端纯函数/格式化/对比变换
├── components/                       # RTL 组件测试
├── fixtures/                         # 复用 001 夹具
└── perf/                             # 评估 API 性能
```

**Structure Decision**：保持单 Next.js 项目。`src/server/http/handlers` 与 `src/app/api/*/route.ts` 分离，route 仅做 `getDb()` 注入与响应；`src/client` 为唯一允许浏览器 `fetch` 的目录；`src/lib` / `src/server` / `src/app/api` 保持“服务端无外部网络请求”；`src/components` 只消费 API 客户端与 001 类型。

---

## Phase 0: Research Decisions

| 编号 | 决议 | 理由 | 备选与取舍 |
| :--- | :--- | :--- | :--- |
| R-01 | Route Handler 逻辑下沉为 `handle*(request, db)`，Route 文件只注入 `getDb()` | 可对 API 做内存 SQLite 集成测试，不依赖启动 server/端口；保持 001 服务层唯一算法源 | 拒绝在测试中 mock 全局 DB（脆弱、难以覆盖真实 SQL 路径） |
| R-02 | 看板 API 返回 `DashboardEvaluationResponse`（`EvaluateAllResult` + `districts` + `mapPoints`） | 一次请求同时驱动榜单与地图，避免地图坐标二次请求；评分部分仍是 001 原样 `EvaluateAllResult` | 拒绝另起 `/api/map-data`（多一次 RTT，且与预览权重易不同步） |
| R-03 | 看板始终请求 `includeRejected=true`，客户端切换“仅看通过/显示淘汰” | 切换视图无需重新请求；保留 001 已修复的“合格板块优先”排序；空态可即时解释 | 拒绝每次切换都打 API（增加延迟与状态竞态） |
| R-04 | 无 Key 地图采用自研 SVG GCJ-02 画布，不引入 Leaflet/瓦片 | 宪章 I 要求纯离线；海外瓦片不可靠；SVG 无额外依赖且可精确做双向联动 | 拒绝 Leaflet + OSM（需外网/瓦片）；拒绝静态图片（无交互） |
| R-05 | 高德 JS API 动态加载：先注入 `window._AMapSecurityConfig`，再加载脚本；8s 超时/脚本错误自动降级 | 满足 FR-008 安全密钥配置与断网/无效 Key 容错；不阻塞首屏 | 拒绝 `next/script` 静态加载（无法按 Key 缺失条件与超时降级） |
| R-06 | ECharts 按需引入核心模块 + 自建 `EChartsClient` 包装（`ResizeObserver`） | 降低 bundle；移动端/容器变化可靠重绘 | 拒绝 `echarts-for-react`（额外依赖且 React 19 兼容性待验） |
| R-07 | 对比清单以 URL 为主、`localStorage` 为草稿 | 刷新/分享可复现；看板拖拽选择在跨页时仍有草稿 | 拒绝仅内存状态（刷新丢失）；拒绝仅 localStorage（不可分享/深链） |
| R-08 | 对比矩阵用 `@tanstack/react-table` + 容器 `overflow-x-auto` + 首列 `sticky left-0` | 满足 FR-010；移动端仅表格内部横滑，不撑破页面 | 拒绝自研复杂表格（易在吸顶/列宽/可访问性上返工） |
| R-09 | 雷达图缺失维度以中心占位并显式标注“缺失，不计 0 分”；散点只绘有总分标的；矩阵显示“待补全” | 避免图表把 `null` 当 0 造成伪精确；与宪章 III 一致 | 拒绝给缺失补 0（违背原则）；拒绝整图跳过（丢失目标对比） |
| R-10 | 四象限以“当前候选集的中位均价 / 中位总分”为轴 | 2–4 个标的规模下相对比较最直观；不引入全市固定阈值 | 拒绝固定全市阈值（用户预算/权重变化后失真） |
| R-11 | 权重滑块 200ms debounce + `AbortController` + 请求序号 | 满足 300ms 目标；避免慢响应覆盖新响应 | 拒绝无取消的连续请求（竞态、闪烁） |
| R-12 | 不引入全局状态库；React state + URL + localStorage | 页面规模小，状态边界清晰；减少依赖 | 拒绝 Redux/Zustand（过度设计） |
| R-13 | 响应式采用单一 `lg:1024px` 断点 + 移动端 `Vaul` 三档抽屉 | 与宪章 VII、产品 D-11 对齐；桌面深度对比/移动踩盘 | 拒绝双套页面代码；拒绝仅桌面优先的横向滚动方案 |
| R-14 | 视口验收用 `agent-browser` CLI，不新增 Playwright 依赖 | 本机已有浏览器自动化能力；避免额外几百 MB 浏览器依赖 | 拒绝引入 Playwright（可后续按需补充） |
| R-15 | 001 宪章守卫测试扩展到 `src/app/api`，允许 `src/client` 浏览器 fetch | 保留“服务端零外部请求”红线，同时支持前端调用本地 API | 拒绝全局放开 fetch（无法防止 003 外部请求偷跑） |

---

## §1 Architecture & Data Flow

```text
Browser (React client)
  ├─ components/* (UI only)
  └─ client/api.ts (fetch, only browser-side)
        │
        ▼
Next Route Handlers (src/app/api/*/route.ts)
  └─ src/server/http/handlers/* (request parse + zod + error mapping)
        │
        ▼
001 service layer (src/server/services/*)
  ├─ profile-service / community-service / evaluation-service
  └─ 001 pure engines (scoring/finance/hard filters)
        │
        ▼
SQLite data/house.db (001 schema/seed)
```

**硬规则**：

1. 前端与 Route 层**不得出现**任何算分、硬门槛、月供、可买面积、Confidence 公式；只能消费 `EvaluationResult` / `EvaluateAllResult`。
2. `src/client` 可 `fetch` 本地 `/api/*`；`src/lib`、`src/server`、`src/app/api` 禁止出现 `fetch` / 高德 Web 服务 / LLM 调用（由宪章守卫测试扩展覆盖）。
3. 高德 JS API 仅由浏览器脚本加载；服务端不读取 `AMAP_WEB_SERVICE_KEY`。
4. 页面数据通过本地 API 获取；不在 React 组件中直接 import `better-sqlite3` 或 001 repository。

---

## §2 HTTP API Contracts (canonical)

> 所有响应均为 JSON；成功响应不加 `{data}` 包裹；错误统一 `{ error: { code, message, details? } }`。所有路由 `runtime="nodejs"`、`dynamic="force-dynamic"`、`Cache-Control: no-store`。

### 2.1 错误映射（FR-002）

| `AppError.code` | HTTP | 前端提示 |
| :--- | :---: | :--- |
| `VALIDATION_ERROR` | 400 | 展示 `message` + 字段 issues（若有） |
| `NOT_FOUND` | 404 | 资源不存在/已删除；详情页给返回看板按钮 |
| `DUPLICATE_COMMUNITY` | 409 | “同一板块下已存在该小区” |
| `INVALID_REFERENCE` | 400 | “板块/行政区不存在” |
| 未知异常 | 500 | “本地服务异常，请查看终端日志”；不泄漏堆栈 |

### 2.2 端点

| Method & Path | 请求 | 响应 | 复用 001 |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | — | `HealthResponse` | `getSeedCounts` |
| `GET /api/profile` | — | `ProfileResponse` | `getProfile` + hash/缓存状态 |
| `PATCH /api/profile` | `ProfilePatchInput`（001 schema） | `ProfileResponse` | `updateProfile` |
| `GET /api/evaluations` | query: `preset?`, `includeRejected?`, `profileId?` | `DashboardEvaluationResponse` | `evaluateAll` |
| `POST /api/evaluations` | body: `{preset?, weights?, includeRejected?, profileId?}` | `DashboardEvaluationResponse` | `evaluateAll` |
| `GET /api/plates` | — | `{ plates: PlateSummary[], districts: DistrictSummary[] }` | `listPlates` + `listDistrictRows` |
| `GET /api/plates/[id]` | path id | `{ evaluation: PlateEvaluation, communities: CommunityDTO[] }` | `evaluatePlate` + community repo |
| `GET /api/communities/[id]` | path id | `{ community: CommunityDTO, evaluation: EvaluationResult }` | `findCommunity` + `evaluateCommunity` |
| `POST /api/communities` | `CommunityCreateInput`（001 schema） | `{ community: CommunityDTO, evaluation: EvaluationResult }`（201） | `createCommunity` + `evaluateCommunity` |
| `PATCH /api/communities/[id]` | `CommunityUpdateInput`（001 schema） | `{ community: CommunityDTO, evaluation: EvaluationResult }` | `updateCommunity` + `evaluateCommunity` |

### 2.3 响应类型

```ts
type HealthResponse = {
  ok: boolean; mode: "local-first"; seeded: boolean;
  counts?: SeedCounts; hint?: string; version: "002";
};

type DistrictSummary = { id: string; name: string };

type CommuteCacheStatus = {
  workplaceHash: string;
  available: boolean;
  rowCount: number;
  source: "amap" | "fallback" | "manual" | null;
};

type ProfileResponse = { profile: UserProfileDTO; commuteCache: CommuteCacheStatus };

interface MapPoint {
  kind: "plate" | "community";
  id: string;
  plateId: string;
  name: string;
  lng: number; lat: number;             // 001 已校验 GCJ-02
  avgPriceSqm: number;
  score: number | null;
  confidence: number;
  passedHardFilters: boolean;
  isFallbackFromPlateCenter: boolean;
}

interface DashboardEvaluationResponse extends EvaluateAllResult {
  districts: DistrictSummary[];
  districtsById: Record<string, string>;
  mapPoints: MapPoint[];               // 18 板块 + 有坐标的标杆小区
}
```

- `mapPoints` 由 `dashboard-data.ts` 从 001 的 plate/community 行与 `PlateEvaluation` 组合；不包含新算分。
- 无坐标的新增小区不产生 community MapPoint（仅在列表中展示），不伪造坐标。
- `GET /api/evaluations` 默认 `includeRejected=true`；`POST` 支持实时试算权重/预设。
- `PATCH /api/profile` 返回新的 `workplaceHash` 与缓存状态；若无缓存，前端提示“通勤缺失、不记 0 分”（FR-012）。

**与 Spec 契约的兼容说明**：

- `GET/POST /api/evaluations` 的 `DashboardEvaluationResponse` **extends** `EvaluateAllResult`：001 原有字段全部保留在顶层，新增 `districts` / `districtsById` / `mapPoints` 仅用于地图与筛选。
- `GET /api/plates/[id]` 的响应为 `{ evaluation: PlateEvaluation, communities: CommunityDTO[] }`；`evaluation` 即 Spec 所述单板块 `PlateEvaluation`，`communities` 是详情编辑所需的完整 DTO，不替代 `evaluation`。
- `GET /api/communities/[id]` 为新增的只读端点，仅用于对比页与详情编辑获取 `CommunityDTO + EvaluationResult`；不改变 Spec 已列端点语义。
- `POST/PATCH /api/communities` 在 001 `CommunityDTO` 之外附加一次即时 `EvaluationResult`，避免保存后再发一次评估请求；两字段均来自 001 服务，未重算。

### 2.4 Handler 分层（可测试）

```text
src/app/api/health/route.ts          -> handleHealth(req, getDb())
src/app/api/profile/route.ts         -> handleGetProfile/handlePatchProfile(req, getDb())
src/app/api/evaluations/route.ts     -> handleGetEvaluations/handlePostEvaluations(req, getDb())
src/app/api/plates/route.ts          -> handleGetPlates(req, getDb())
src/app/api/plates/[id]/route.ts     -> await params -> handleGetPlate(req, params.id, getDb())
src/app/api/communities/route.ts     -> handleCreateCommunity(req, getDb())
src/app/api/communities/[id]/route.ts-> handleGetCommunity / handleUpdateCommunity
```

- 测试直接调用 `handle*` 并注入 `createTestDb({seed:true})` 的 `db`，覆盖真实 SQL 与错误映射。
- Route 文件不包含业务分支，只做 `getDb()`、`await params`、`Response` 返回。

---

## §3 Dashboard (`/`)

### 3.1 数据加载与实时试算

1. 首次挂载：`GET /api/evaluations`（响应已含 `districts`、`districtsById`、`mapPoints`），一次请求驱动榜单与地图。
2. 权重/预设变化：`POST /api/evaluations`（`weights` 优先于 `preset`），200ms debounce；每次请求递增序号并用 `AbortController` 取消旧请求。
3. 响应后以 `weightsUsed` 回显归一化权重；`plates` 按 001 已修复的“合格板块优先 + 总分降序”展示。
4. “保存至画像”：`PATCH /api/profile { weights: weightsUsed }`，成功后刷新画像与看板；失败保留试算状态并展示错误。
5. 首次加载失败 / DB 未初始化：展示 `HealthResponse.hint` + “执行 `npm run db:seed`”操作指引，不白屏。

### 3.2 筛选与视图

- 行政区下拉：`all` + `districts`。
- 关键词：匹配板块名或旗下任一标杆小区名（大小写/空格规范化）。
- 视图：`pass`（仅看通过项）/ `all`（显示淘汰项并附原因）。
  - `pass` 模式下过滤 `representative.passedHardFilters === false` 的板块。
  - 全部被淘汰时展示空态卡片：“显示淘汰项”“前往调整画像”。
- 筛选全部在客户端完成；不因切换视图重复请求。

### 3.3 卡片内容（FR-006/FR-007）

**板块卡片**：

- 板块名、行政区、综合分（`null` → “待补全”）、Confidence（百分比 + `<70%` 警示色/虚线环）。
- 参考均价（`plate.avgPriceSqm`）、可买面积、估算月供（来自 `representative.finance`，标注“代表小区口径”）。
- 硬门槛状态：通过 / 淘汰（`rejectionReasons` 折叠列表）。
- `isFallbackFromPlateCenter` → “板块中心点估算”徽章。
- “加入对比”按钮；已选 4 个时禁用并提示上限。
- 原地展开：`representative` 说明 + 2–4 个标杆小区行；每行显示分数/Confidence/均价/可买面积/月供/门槛状态；新增小区无坐标时只列表不地图。

**交互**：点击卡片 → 地图高亮 + 居中；点击地图气泡 → 展开/滚动到对应卡片；选中态共享 `selectedPlateId`。

### 3.4 Compare Tray

- 常驻底部（PC 地图下方 / 移动端 Tab 上方）；展示已选 chips、数量、清除、“横向对比”。
- 2–4 个才可进入 `/compare`；超过 4 个阻止并提示；少于 2 个按钮禁用并提示。
- 草稿写入 `localStorage`，跳转 URL `?targets=plate:<id>,community:<id>`（URL 编码）。
- 选择变更派发 `house:compare-change` 事件，导航角标即时更新。

### 3.5 响应式布局（FR-005，宪章 VII）

- **PC `≥1024px`**：顶部导航（64px）；内容 `grid-template-columns: 420px minmax(0,1fr)`；左侧筛选/调权/榜单，右侧 sticky 地图 `height: calc(100vh - 64px)`。
- **移动 `<1024px`**：地图铺满视口（顶部留导航、底部留 Tab/Tray）；`Vaul.Drawer` 三档 snap `[0.12, 0.55, 0.92]`，`modal={false}`；抽屉内为筛选/调权/榜单；地图仍可点击。
- 代码根容器 `min-w-0`；长小区名/标签 `break-words`；安全区 `env(safe-area-inset-bottom)`；禁止整页 `scrollX`。

---

## §4 Map Dual-Mode (FR-008)

### 4.1 能力判定与加载

- `resolveMapCapability({key, securityCode})`：
  - key + securityCode → `amap`
  - key 缺失 → `fallback`（reason `no-key`）
  - key 有、securityCode 缺失 → `fallback`（reason `missing-security`）
  - 脚本 onerror / 8s 超时 → `fallback`（reason `load-failed` / `timeout`）
- `amap-loader.ts`：先 `window._AMapSecurityConfig = { securityJsCode }`，动态注入 `https://webapi.amap.com/maps?v=2.0&key=...`，单例 Promise；SSR 不执行。
- 失败后不重试无限循环；显示温和提示条与“免 Key 降级视图”徽章。

### 4.2 统一地图契约

```ts
interface MapMarker {
  kind: "plate" | "community" | "workplace";
  id: string; name: string;
  lng: number; lat: number;
  score?: number | null; avgPriceSqm?: number;
  passedHardFilters?: boolean;
  isFallback?: boolean;
}
```

- 地点：18 个板块（常显）、当前选中板块的标杆小区（仅选中时展示）、1–2 个工作地锚点（常显）。
- 双向联动：`selectedId` / `onSelect(kind,id)` / `onSelectPlate(id)`。
- 选中板块 → 板块中心圆点 + 旗下小区小点 + 从中心到小区的概览连线；工作地锚点始终可见。

### 4.3 SVG 免 Key 画布

- 使用 001 GCJ-02 坐标，动态计算北京数据包围盒（含 padding），投影到 `viewBox`。
- 背景：浅色网格 + 环线/北京关键地标参考网格（静态装饰，不引入外部瓦片）。
- 支持指针拖拽平移、滚轮/按钮缩放、重置视图；marker 支持键盘聚焦与 `Enter` 选择。
- 画布容器 `w-full h-full overflow-hidden`；不产生页面横向滚动。
- 徽章：“免 Key 降级视图 · GCJ-02 坐标画布”。

### 4.4 高德 JS API 2.0

- 仅配置有效 Key + securityCode 时启用；使用原生 GCJ-02，不纠偏。
- 板块 marker / community marker / workplace marker 样式区分；选中板块绘制中心到小区的 `Polyline`。
- 地图点击空白清除选中；marker 点击回调同一 `onSelect`。
- 组件卸载清理 map/markers/事件，避免 HMR 泄漏。

---

## §5 Compare (`/compare`)

### 5.1 目标模型与 URL

```ts
type CompareTarget =
  | { type: "plate"; id: string }
  | { type: "community"; id: string };

// url: /compare?targets=plate%3Aplate-wangjing,community%3Acommunity-wangjing-02
```

- 2–4 个；重复目标去重；>4 截断并提示；<2 显示 `CompareEmpty`（返回看板 / 一键填充当前榜单前 2–4 个）。
- 查询参数优先；无参数时读取 localStorage 草稿；页面内移除/追加目标时同步 `router.replace` 与草稿。
- 非法/不存在 ID：跳过该目标并显示“部分标的已失效”提示；全部失效则空态。

### 5.2 数据装配

- `plate:<id>` → `GET /api/plates/[id]` → 取 `evaluation.representative`，标签用板块名，副标签“代表小区：…”。
- `community:<id>` → `GET /api/communities/[id]` → `evaluation` + `community`。
- `Promise.allSettled` 并行；单目标失败不影响其余；顶部展示失败目标。
- 所有分值/财务/原因直接来自 001，不在前端二次计算。

### 5.3 雷达图

- 5 维指标：区域潜力、学区、居住质量、周边配套、财务匹配；范围 0–100。
- 每目标一条 series；`score === null` 的维度使用中心占位但 tooltip/legend 标注“缺失（不计 0 分）”，并用虚线/半透明样式。
- 缺失维度不参与“最佳维度”文案；图表轴标签显示维度 Confidence？矩阵中展示。

### 5.4 四象限散点

- x = 代表均价（元/㎡），y = 综合总分；仅纳入 `totalScore !== null` 的目标；无总分目标在图表下方以列表提示“未入散点：待补全”。
- 轴阈值 = 当前候选集 x/y 中位数；`markLine` 画十字；四象限文案：
  - 左上（低均价/高得分）：相对高性价比
  - 右上（高均价/高得分）：高价高分
  - 左下（低均价/低得分）：低价低分
  - 右下（高均价/低得分）：高价低分
- 2 个目标时中位数即中点，文案注明“相对当前候选集”。

### 5.5 12 项矩阵

- 顶部汇总行：综合分、Confidence、硬门槛状态、淘汰原因摘要。
- 5 维行：维度分 + 维度 Confidence。
- 12 项指标行：`label` + 每目标 `rawValue`（人类可读格式化）+ `score`（null → “待补全”）+ 缺失原因 tooltip。
- 财务行：参考均价、预算可买面积、估算月供、月供/收入比。
- 每行自动高亮非 null 最高分（并列则并列高亮）；无有效分不高亮。
- `@tanstack/react-table`；首列 `position: sticky; left: 0`；容器 `overflow-x-auto`；移动端页面不横溢。
- 低 Confidence 单元格显示警示；避坑标签/风险标签完整换行。

### 5.6 响应式

- PC：图表左右并排或 2 列网格；矩阵全宽。
- 移动：图表单列，容器高度自适应；矩阵仅容器内横滑，首列吸顶；长文本省略/换行不撑破。
- 图表用 `ResizeObserver` 随容器重绘；无 `NaN`/空图崩溃。

---

## §6 Profile (`/profile`)

### 6.1 表单范围（FR-011）

- 预算：`budgetMinWan` / `budgetMaxWan`。
- 目标面积、偏好房龄 `preferredMinYear`。
- 首付：比例 `downPaymentRatio`（0–1）与可选金额 `downPaymentWan`（金额优先，UI 显式说明）。
- 贷款：`loanYears` / `interestRate`（年化 %）。
- `maxMonthlyPay`（元/月）。
- 1–2 个工作地：名称、GCJ-02 坐标、`transit|driving`、权重；单工作地 UI 自动显示权重 1。
- 5 维权重滑块 + 4 套预设；显示原始和与保存后归一化结果。
- 硬门槛：`maxCommuteMinutes`、`allowedDistricts`、`minBuiltYear`、`excludedTags`、`excludedSchoolRiskTags`。

### 6.2 工作地快选与校验

- `beijing-workplaces.ts` 静态 GCJ-02 节点：望京 SOHO、国贸 CBD、酒仙桥/将台、金融街、中关村/上地、丽泽、亦庄、通州运河。
- 支持快速切换 + 手动改坐标；客户端使用 001 `lngSchema/latSchema` 预校验，提交仍由服务端 Zod 最终校验。
- 地图点选为**可选增强**：仅当高德 Key 可用时提供；未配置 Key 时隐藏入口，不引入额外依赖（不阻塞 MVP）。
- 修改工作地后保存：显示 `commuteCache.available`；无缓存时横幅“新工作地暂无通勤缓存，通勤项按缺失处理（不计 0 分），可在 003 补全或人工维护”。

### 6.3 保存与刷新

- `PATCH /api/profile`；成功后更新本地表单为服务端归一化结果，并派发全局刷新事件 / 路由刷新，使 `/`、`/compare`、`/plates/[id]` 看到新阈值。
- 客户端校验（必填、正数、坐标范围、权重和）与 API 错误双重展示；失败不丢用户输入。
- 权重和不为 100 时显示“保存后将按比例归一化”；服务端结果为准。

### 6.4 响应式

- PC：两列表单（预算/贷款 + 工作地/硬门槛），权重单列卡片。
- 移动：单列分区；长标签 chips 换行；输入框/按钮触控高度 ≥44px；无整页横向溢出。

---

## §7 Plate Detail (`/plates/[id]`)

### 7.1 可解释拆解（FR-013）

- 头部：板块名、行政区、代表分、Confidence、参考均价、可买面积/月供、空板块降级徽章、代表小区说明。
- `ExplainTree`：5 个维度 accordion；每维显示维度分/权重/覆盖率；12 项 metric 行显示：
  - 名称、原始值（人类可读）、归一化分（null → “待补全”）、维度内权重占比
  - 主观 `rationale`、地理 `source` 徽章（高德实测 / 预置估算 / 人工修正）
  - 学区 `inheritedFrom === "plate"` 标记、缺失原因
- 全量标杆小区列表：累计分、Confidence、硬门槛状态/原因、财务摘要；点击展开。

### 7.2 极简新增（FR-014）

- 弹窗/移动端底抽屉：名称 + 均价（板块固定）；可选高级字段折叠（建成年份/形态/学区/质量/标签）。
- 提交 `POST /api/communities`；成功返回 `community + evaluation`，列表立即插入并显示低 Confidence 提示；不覆盖既有数据。
- 重复名称 → 409 提示；非法/空值 → 400 字段错误。

### 7.3 编辑小区

- 字段：均价、建成年份、建筑形态、产权形态、学区卡片（片区名/组合 1–5 星/风险标签/代表校/政策说明）、社区质量星级 + 必填 rationale、`pitfall_tags` 三态控件。
- `pitfall_tags` 三态：`null` 未采集 / `[]` 确认无硬伤 / 标签数组；UI 用 radio + chips，明确语义。
- 主观星级填写但 rationale 空 → 前端阻止 + 服务端 400。
- 保存 `PATCH /api/communities/[id]`；返回新 `evaluation`，刷新拆解树/列表/Confidence。
- 移动端编辑使用 `Vaul` 抽屉；PC 使用 Dialog/侧边面板；内容可滚动、不超屏。

### 7.4 路由与空态

- 无效 id → 404 友好页 + 返回看板。
- API 失败 → 错误卡片 + 重试按钮。
- 空板块（无标杆） → “板块中心点估算”说明 + 引导新增。
- 全员淘汰 → 保留列表并附原因，不隐藏。

---

## §8 UI System & Responsive Rules

### 8.1 组件与依赖

- 新增运行时依赖：`echarts`、`vaul`、`@tanstack/react-table`、`class-variance-authority`、`clsx`、`tailwind-merge`、`lucide-react`、`@radix-ui/react-{slot,dialog,select,slider,checkbox,label,tabs,accordion}`。
- shadcn/ui 采用“源码组件”方式；新增 `components.json` 与 `src/components/ui`（不做 CLI 网络安装）。
- 主题：`globals.css` 定义 shadcn 语义色变量（background/foreground/muted/border/primary/destructive），Tailwind 4 `@theme inline`；默认浅色、保证对比度。
- 通用组件：`Button`、`Card`、`Badge`、`Input`、`Label`、`Select`、`Slider`、`Checkbox`、`Tabs`、`Accordion`、`Dialog`、`Drawer`、`Skeleton`、`Alert`、`Table`。
- 触控目标 ≥44px；移动端文本 `break-words`；图标按钮带 `aria-label`。

### 8.2 断点与溢出

- 单一 `lg` 断点 1024px 切换 PC/移动布局；不维护两套页面。
- 所有页面根容器 `min-w-0`；横向滚动只允许出现在明确容器（对比表）。
- 图片/图表/SVG `max-w-full`；`Vaul` 抽屉内容 `overflow-y-auto`。
- 移动端底部固定元素加 safe-area padding。
- 视口验收：`document.documentElement.scrollWidth <= clientWidth`。

---

## §9 Testing & Verification

### 9.1 API / Handler（Vitest + 内存 SQLite）

| 测试 | 覆盖 |
| :--- | :--- |
| `tests/api/health.test.ts` | 已 seed 200；未 seed/缺表 503 + hint；错误映射 |
| `tests/api/profile.test.ts` | GET/PATCH、权重归一化、工作地 hash 变化、无缓存提示、400 |
| `tests/api/evaluations.test.ts` | GET/POST、preset/weights 优先级、includeRejected、mapPoints/districts、性能 p50 |
| `tests/api/plates.test.ts` | 列表 + districts、详情、404 |
| `tests/api/communities.test.ts` | GET 详情、POST 极简、PATCH 学区/质量/标签、409/400/404、rationale 必填 |
| `tests/api/errors.test.ts` | 四种 AppError → 状态码/JSON 形状；未知异常 500 |

### 9.2 Client 纯函数 / 组件（Vitest + RTL）

| 测试 | 覆盖 |
| :--- | :--- |
| `tests/unit/compare-targets.test.ts` | URL 解析/序列化、2–4 上限、去重、非法 ID |
| `tests/unit/map-capability.test.ts` | key/security 组合、加载失败/超时降级 |
| `tests/unit/dashboard-filters.test.ts` | 行政区/关键词（含小区名）/通过视图过滤 |
| `tests/unit/compare-transforms.test.ts` | 雷达 null、散点排除 null、中位象限、行最优高亮 |
| `tests/unit/format.test.ts` | `null → 待补全`、Confidence 预警、金额/面积格式 |
| `tests/components/plate-card.test.tsx` | null 分、低 Confidence、降级徽章、展开小区 |
| `tests/components/weights-panel.test.tsx` | 预设/滑块/200ms debounce/取消旧请求 |
| `tests/components/fallback-map.test.tsx` | marker 渲染、点击回调、无 Key 徽章 |
| `tests/components/compare-matrix.test.tsx` | 首列/12 行/高亮/缺失 |
| `tests/components/pitfall-control.test.tsx` | null/[]/数组三态 |
| `tests/components/profile-form.test.tsx` | 客户端校验、权重和提示、保存载荷 |

### 9.3 现有 001 测试

- 保持 001 全部 93 条测试通过；`constitution-guards.test.ts` 扩展扫描 `src/app/api`、`src/server`，允许 `src/client` 的本地 fetch；仍禁止服务端外部网络/AMap Web Service/LLM。
- 001 的 `evaluateAll` 排序/includeRejected 行为不得被 002 改写；看板只消费。

### 9.4 双端与无 Key 验收（agent-browser）

- 视口：`1440×900`、`390×844`、`375×667`。
- 页面：`/`、`/compare?targets=…`、`/profile`、`/plates/plate-wangjing`、`/data`。
- 每页断言：无未捕获异常/console error；`scrollWidth <= clientWidth`；地图/抽屉/图表可用；对比表容器内横滑且首列吸顶。
- 无 Key：清空 `NEXT_PUBLIC_AMAP_KEY` / `NEXT_PUBLIC_AMAP_SECURITY_CODE` 启动，确认“免 Key 降级视图”徽章、气泡/联动/抽屉正常；无无限 loading。
- 记录到实现阶段的验收报告（不复用 003/004 功能）。

### 9.5 完成门禁

1. Spec 中 Given/When/Then 场景逐条通过。
2. `npm run typecheck`、`npm run test`（001 93 + 002 新增）、`npm run build`（`--webpack`）全绿。
3. 无 Key、断网路径可运行；服务端无高德 Web 服务/LLM 请求。
4. 双端视口无整页横向溢出；`/compare` 表格仅内部横滑。
5. 无 003/004 功能偷跑；`/data` 仅为占位说明。

---

## §10 Performance & Reliability

- 看板首次：并行 evaluations + plates；API 复用 001 p50≈17ms；首屏在本地 ≤300ms 目标。
- 调权：200ms debounce + AbortController + 序号防竞态；目标端到端 ≤300ms。
- ECharts 按需模块 + 动态 import；只在 `/compare` 加载。
- 地图：高德脚本惰性加载；失败/超时 8s 降级；SVG 画布无网络。
- 大 payload（18 板块 + 51 小区 + 12 指标）一次传输；Next 压缩；实测若 >1MB 再评估 summary/streaming（不在本切片引入复杂缓存）。
- 新增小区 `POST → 列表/详情刷新` 目标 ≤3s（SC-005）；API 返回即时 `evaluation` 免二次请求。
- 错误边界：页面级 `error.tsx`；API 失败卡片；DB 未初始化 setup 指引。
- 可观测：开发模式 console 记录 API 错误码；不记录任何 Key。

---

## §11 Scope & Non-Goals (002)

**本切片实现**：Route Handlers、统一错误映射、双端应用壳、看板（筛选/调权/卡片/抽屉）、双模地图、对比页（雷达/散点/矩阵）、画像页、板块详情与小区极简增改、API/组件/双端/无 Key 验收。

**明确不做**：

- `003`：高德 Web 服务 API 通勤/POI 批量补全、缓存刷新队列、CSV/Excel 导入导出、备份导出。
- `004`：粘贴文本解析（正则/LLM）、Diff 预览、确认入库。
- Phase 3：房源台账、看房笔记、历史调价、二手房税费/组合贷精算。
- 不新增数据库表/迁移；不修改 001 算分公式；不在服务端请求高德 Web 服务/LLM。
- 不实现多用户/登录/权限；不实现分享链接后端；不引入 Playwright/双套 UI 库。

---

## Complexity Tracking

> 无宪章违规项，无需豁免。

| Violation | Why Needed | Simpler Alternative Rejected Because |
| :--- | :--- | :--- |
| — | — | — |

---

## Risks & Mitigations

| 风险 | 影响 | 缓解 |
| :--- | :--- | :--- |
| 高德 JS API 域名/安全密钥/额度失败 | 地图白屏 | 8s 超时 + onerror 降级 SVG；始终保留免 Key 画布；徽章明确来源 |
| Vaul/Radix/ECharts 与 React 19 兼容性 | 组件运行时异常 | T001 安装后立即做最小渲染冒烟；组件测试覆盖；不兼容时替换为原生受控实现（保持单栈） |
| ECharts 打包过大/React 19 兼容 | 首屏慢/构建失败 | 按需 core 模块 + 动态 import；自建轻量包装；构建门禁验证 |
| 移动端表格/长标签撑破页面 | 违反宪章 VII | 容器内 `overflow-x-auto`、首列 sticky、`break-words`；三视口 `scrollWidth` 验收 |
| 调权请求竞态/闪烁 | 排行榜错乱 | debounce + AbortController + 请求序号；只采纳最后一次 |
| 看板 payload 过大 | >300ms | 复用 001 计算、gzip、必要时后续切片再优化；实现阶段实测 |
| 前后端复制算分 | 数据不一致 | Route/handler 只调用 001 服务；SC-004 对照测试；code review 重点 |
| `useSearchParams` 静态构建报错 | build 失败 | compare 页由 server wrapper `await searchParams` 传入 client；或 Suspense 边界 |
| DB 未 seed/缺表 | 首屏报错 | `/api/health` 503 + hint；页面 setup 空态；不自动清库 |
| 001 守卫测试误杀客户端 fetch | CI 失败 | 扫描范围限定 server 目录；`src/client` 明确允许 |
| 无 Key 画布过于简陋 | 可用性不足 | 环线/地标参考网格 + 双向高亮 + 缩放平移；明确“坐标画布”定位 |
| 工作地改坐标后无缓存 | 通勤误判 | 画像返回 `commuteCache`；横幅提示缺失、不计 0 分（001 已保证） |
