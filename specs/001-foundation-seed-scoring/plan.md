# Implementation Plan: 数据基座、精耕种子库与精简评分引擎

**Branch**: `001-foundation-seed-scoring` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-foundation-seed-scoring/spec.md`

**Upstream**: [docs/product-design.md](../../docs/product-design.md) v2.0（`D-01`–`D-10`）与 [.specify/memory/constitution.md](../../.specify/memory/constitution.md) v1.0.0

> **产物说明**：本切片按用户评审要求只产出 `plan.md` 与 `tasks.md`。Spec Kit 标准流程中的 `research.md`、`data-model.md`、`contracts/`、`quickstart.md` 内容已合并进本文件对应章节（§0 研究决议、§11 数据模型、§12 服务契约、§15 验证指南），评审通过后如需拆分可再按标准目录补档。

---

## Summary

建立 MVP 1.0 的第一个可独立验证切片：**无任何外部 Key、零网络请求**即可完成本地 SQLite 单文件数据库初始化、北京朝阳/东城/通州精耕种子库 + 全市横向参照种子库的幂等载入、默认买房画像、画像权重与工作地归一化、硬门槛一票否决过滤、5 大维度 × 12 项核心指标可解释评分（缺失项剔除分母并输出 `Confidence`）、板块 + 标杆小区双层聚合与空板块降级、预算可买面积与等额本息月供测算，以及供 `002` 前端和测试套件直接调用的服务层契约。

**核心设计取舍**：

1. 算分/过滤/财务/聚合全部实现为**纯函数引擎**（输入为已组装的上下文对象），数据库只负责装配上下文与持久化，核心逻辑可脱离 DB 做全量单元测试。
2. 种子数据使用**确定性字符串 ID**（如 `plate-wangjing`、`community-wangjing-01`），配合 `INSERT ... ON CONFLICT DO NOTHING` 实现真正幂等；重复初始化只补缺失项，绝不覆盖用户修改。
3. `null` 与 `[]` 语义严格区分：`null = 未采集/未知`（计入缺失、剔除分母），`[] = 已确认没有`（视为有效数据）。
4. `001` 只交付服务层，不交付 HTTP 路由与任何 UI；`002` 再基于这些服务暴露 API Route 与页面。
5. 仅创建一张极简 Next.js 占位页以确保 `npm run build` 通过，不引入地图、图表、调权滑块等 `002` 能力。

---

## Technical Context

**Language/Version**: TypeScript 5.9（strict）+ Node.js `v24.x`

**Primary Dependencies**: Next.js 16（App Router，仅最小骨架）、React 19、Drizzle ORM 0.44、`better-sqlite3` 12、Zod 4、Vitest 4、`tsx`、`drizzle-kit`。不新增任何需要外部服务的依赖。

**Storage**: 本地单文件 SQLite `data/house.db`（可由 `HOUSE_DB_PATH` 覆盖）；Drizzle ORM + `better-sqlite3` 同步驱动；文件库启用 WAL 与外键约束；测试使用 `:memory:`。

**Testing**: Vitest（node 环境）+ 内存 SQLite 迁移 + 种子/服务集成测试；不发起任何网络请求；核心逻辑全量单元测试。

**Target Platform**: 本机 macOS / Node 24，`npm run dev`、`npm run build`、`npm run test`、`npm run typecheck` 可运行。

**Project Type**: 单项目 Next.js Web 应用（服务端服务层 + 最小页面骨架），不是前后端分离仓库。

**Performance Goals**: 无 Key 全量初始化（建表 + 18 板块 / 51 标杆小区种子）≤ 5 秒；全量板块 + 标杆小区硬门槛过滤 + 12 指标 + 财务测算单次 ≤ 50 ms（SC-002）。

**Constraints**: 完全离线可运行；坐标全链路 GCJ-02，入库前校验北京边界；任何 Key 只允许放 `.env.local`；本切片不调用高德/LLM，不实现 CSV/粘贴解析；不提前实现 `002`/`003`/`004`。

**Scale/Scope**: 1 份默认画像、6 个北京行政区、18 个板块、51 个标杆小区、default workplace hash 下的 69 条 fallback 地理缓存；`Listing` / `ViewingNote` 仅建空表预留，不做业务逻辑。

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原则 | 本方案如何满足 | 结论 |
| :--- | :--- | :--- |
| **I. Local-First 与零 Key 优雅降级** | 单文件 SQLite + `better-sqlite3`；001 无任何网络请求；全部种子与评分/财务在本地完成；`GeoEnrichmentCache.source` 支持 `amap / fallback / manual`，种子统一写 `fallback`；`.env.local` 已被 `.gitignore` 忽略。 | ✅ 通过 |
| **II. 全链路 GCJ-02 坐标系** | `Plate.center_lng/lat`、`Community.lng/lat`、`UserProfile.workplaces[].lng/lat` 全部经 Zod 边界校验（`lng 115.4–117.6`、`lat 39.4–41.1`）；`plates` / `communities` 增加 `coord_system` 列并 CHECK 固定为 `gcj02`；种子坐标单测逐条校验；001 不导入任何 WGS-84/BD-09 外部数据。 | ✅ 通过 |
| **III. 可解释评分与反“伪精确”** | 固定 5 维 × 12 指标；客观指标绑定画像阈值（预算/面积/`maxCommuteMinutes`/`preferredMinYear`/月供上限）；主观项强制 `1–5 星 + rationale`；缺失指标从分母剔除并输出维度/总体 `Confidence`，`< 0.70` 警告；硬门槛先于加权排序并返回结构化原因；每个结果可下钻到 12 项原始值与归一化分。 | ✅ 通过 |
| **IV. 双层锚点与北京业务保真** | 板块层负责区域潜力与降级中心点；标杆小区层负责通勤、地铁、居住、学区、价格；无标杆小区时用板块中心点 + 板块均价 + 板块默认学区卡片降级并标记 `isFallbackFromPlateCenter: true`；学区仅用 `school_card`；MVP 输出预算可买面积与估算月供。 | ✅ 通过 |
| **V. 零摩擦录入与人机确认闸门** | 新增小区仅强制 `name`、`plate_id`、`avg_price_sqm` 三项；本切片不实现 CSV（003）与粘贴解析（004），因此不存在静默覆盖风险；种子幂等只补缺不覆盖；手动新增默认 `data_source = "manual"`。 | ✅ 通过 |
| **VI. 规格驱动开发与测试门禁** | 先 Plan/Tasks 评审再实现；12 指标归一化/置信度、硬门槛、购买力/月供、workplace hash、种子幂等均有自动化测试；完成门槛为 Given/When/Then 场景通过 + `npm run test` + `npm run typecheck` + `npm run build` 全绿 + 无 Key 路径验证。 | ✅ 通过 |
| **VII. 双端响应式兼容与单栈一致** | 001 不含业务 UI，仅保留不读 DB 的静态占位页，因此不涉及 PC/移动端布局；自 002 起按宪章 VII 以单一 Tailwind + shadcn/ui + Vaul 栈实现响应式页面。 | ✅ 通过（本切片 N/A） |

**Post-design re-check**：§11–§15 设计未引入外部数据库、未混用坐标系、未引入黑盒总分、未提前实现后续切片，七项原则仍全部通过。**Complexity Tracking：无违规项，无需豁免。**

---

## Project Structure

### Documentation (this feature)

```text
specs/001-foundation-seed-scoring/
├── spec.md              # 已存在
├── plan.md              # 本文件（含研究决议 / 数据模型 / 契约 / 验证指南）
└── tasks.md             # /speckit-tasks 产出
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── layout.tsx                 # 最小 Next.js 骨架（002 再建看板）
│   ├── page.tsx                   # 占位页，不读数据库、不渲染业务 UI
│   └── globals.css
├── lib/
│   ├── db/
│   │   ├── schema.ts              # 7 张表 + 约束 + 索引
│   │   ├── client.ts              # 文件库/内存库连接、WAL、外键、迁移
│   │   └── paths.ts               # HOUSE_DB_PATH 解析与 data 目录创建
│   ├── validation/
│   │   ├── common.ts              # GCJ-02 坐标、正数、ID 等基础 schema
│   │   ├── profile.ts             # UserProfile / 工作地 / 权重 / 硬门槛
│   │   ├── community.ts           # 极简新增、更新、school_card、pitfall_tags
│   │   ├── geo.ts                 # 通勤/地铁/POI 缓存载荷
│   │   └── plate.ts               # 板块潜力与默认学区卡片
│   ├── scoring/
│   │   ├── types.ts               # 评估输入/输出契约
│   │   ├── constants.ts           # 维度/指标键、权重预设、标签枚举、阈值
│   │   ├── normalize.ts           # clamp、星级映射、区间映射
│   │   ├── finance.ts             # 可买面积、等额本息、指标 11/12
│   │   ├── metrics.ts             # 12 项指标逐项计算与缺失判定
│   │   ├── aggregate.ts           # 维度分、维度置信度、总分、总体 Confidence
│   │   ├── hard-filters.ts        # 预算/通勤/行政区/标签/房龄硬门槛
│   │   ├── rejections.ts          # 结构化淘汰原因文案
│   │   ├── weights.ts             # 预设权重解析、自定义权重归一化
│   │   ├── workplace-hash.ts      # 工作地缓存键 v1
│   │   └── plate-aggregation.ts   # 板块代表选取、空板块降级
│   ├── seed/
│   │   ├── plates.ts              # 6 行政区 + 18 板块
│   │   ├── communities.ts         # 51 个标杆小区
│   │   ├── profile-and-geo.ts     # 默认画像 + 69 条 fallback 缓存
│   │   ├── seed.ts                # 幂等 seed 编排
│   │   └── validate.ts            # 种子数量/坐标/引用完整性校验
│   └── server/
│       ├── repositories/
│       │   ├── profile-repository.ts
│       │   ├── plate-repository.ts
│       │   ├── community-repository.ts
│       │   └── geo-repository.ts
│       └── services/
│           ├── profile-service.ts
│           ├── community-service.ts
│           └── evaluation-service.ts
scripts/
├── migrate.ts                     # 跑 drizzle 迁移
├── seed.ts                        # 迁移 + 幂等种子
└── verify.ts                      # 无 Key 端到端验收脚本
drizzle/                           # drizzle-kit 生成并提交的 SQL 迁移
tests/
├── helpers/db.ts                  # :memory: 迁移与 seed 辅助
├── fixtures/                      # 画像/板块/小区/缓存测试夹具
├── unit/
├── integration/
└── perf/
data/                              # house.db 被 gitignore，仅保留 .gitkeep
```

**Structure Decision**: 单仓库单 Next.js 项目。`src/lib/scoring` 为无副作用纯函数核心；`src/server` 只做 DB 装配/持久化；`src/app` 仅占位；`scripts` 提供本地 CLI。`002` 后续可在 `src/app/api` 直接复用 `src/server/services`，无需重写算分逻辑。

---

## Phase 0: Research Decisions

| 编号 | 决议 | 理由 | 备选与取舍 |
| :--- | :--- | :--- | :--- |
| R-01 | `better-sqlite3` 同步驱动 + Drizzle | 单机单用户、数据量小；同步 API 让服务层与纯引擎更简单；内存库测试快 | 拒绝 `libsql`/远程 SQLite（违背 Local-First）；拒绝 Prisma（额外生成/运行时） |
| R-02 | 种子使用确定性字符串 ID + 只插入不更新 | 幂等与“不覆盖用户修改”最容易证明；测试可精确断言计数 | 拒绝 UUID（每次运行不同，幂等需额外自然键）；拒绝 `upsert` 覆盖（会重置用户数据） |
| R-03 | 算分引擎纯函数化，DB 只装配 `ScoringContext` | 12 指标/置信度/硬门槛可全量单测，不依赖 DB 与时钟 | 拒绝把查询与算分写在一个 service（难测、易耦合） |
| R-04 | `null` = 未知，`[]` = 已确认无 | 避免“极简录入”被误判为无硬伤满分；与 Confidence 语义一致 | 拒绝把空数组等同缺失（会误杀“已确认干净”的完整数据） |
| R-05 | 001 不暴露 HTTP Route / UI | 遵守切片边界；服务层已满足 FR-014，002 只需薄封装 | 拒绝提前建 `/api` 与页面（属于 002，扩大变更半径） |
| R-06 | 单默认画像（`id = "default"`），表结构支持多画像 | 满足开箱即用；主键设计不堵死未来多方案对比 | 拒绝把画像写进配置文件（无法本地编辑/测试） |
| R-07 | 维度内 12 指标等权，仅 5 个一级维度有权重 | 与产品设计“只暴露 5 个一级滑块”一致，避免伪精确 | 拒绝 12 项自定义权重（产品未要求，增加理解成本） |
| R-08 | 地块/小区 JSON 字段用 `text(mode:'json')` + Zod 边界解析 | SQLite 原生 JSON 文本，Drizzle 类型安全；迁移简单 | 拒绝拆成多张学区/评分关系表（违背 `D-07` 轻量卡片） |
| R-09 | 缓存键 `workplace_hash` 由工作地坐标+模式稳定哈希（v1） | 修改工作地自动失效；同一 hash 可复用 fallback/amap 缓存 | 拒绝仅按 profile id（画像改工作地后缓存污染） |
| R-10 | 性能不做额外缓存 | 18×51 规模纯计算远低于 50 ms；先保证可解释与正确性 | 拒绝提前引入 memo/索引表（过早优化） |
| R-11 | 坐标三重防线：Zod 边界 + DB CHECK + 种子单测 | 宪章 II 为不可妥协项；三重防线可防绕过 | 拒绝仅前端校验（服务层与脚本仍可写坏数据） |
| R-12 | 月供按标准等额本息，利率以“年化百分数”存储 | 与用户直觉一致；边界（零利率/全款）可确定处理 | 拒绝内部存月利率（易在 UI/导入层换算出错） |

---

## §11 Data Model (canonical)

> 所有金额单位必须按字段注释理解：`*_wan` = 万元；`avg_price_sqm` / `max_monthly_pay` = 元；面积 = ㎡；`interest_rate` = 年化百分数（`3.5` 表示 3.5%）；`down_payment_ratio` = 0–1 小数。
> 所有 `lng/lat` 为 **GCJ-02**；缺省 `coord_system = "gcj02"`。

### 11.1 `user_profiles`（UserProfile）

| 字段 | 类型 | 约束 / 语义 |
| :--- | :--- | :--- |
| `id` | text PK | 默认 `"default"`；未来可多画像 |
| `name` | text | 非空 |
| `budget_min_wan` | integer nullable | ≥ 0；仅展示用 |
| `budget_max_wan` | integer | > 0；硬门槛与财务引擎的预算上限 |
| `target_area_sqm` | real | > 0；既作“目标最小面积”参与硬门槛，也作可买面积匹配基准 |
| `down_payment_ratio` | real | 0–1，默认 0.3 |
| `down_payment_wan` | real nullable | ≥ 0；若提供，月供计算优先于比例 |
| `loan_years` | integer | > 0，默认 30 |
| `interest_rate` | real | 0–20，默认 3.5（年化 %） |
| `max_monthly_pay` | real | > 0（元/月） |
| `preferred_min_year` | integer | 默认 2010；指标 5 的动态房龄阈值 |
| `workplaces` | json | `Workplace[]`，0–2 项（见 11.6） |
| `weights` | json | `DimensionWeights`（见 11.7），写入时归一化到 100 |
| `hard_filters` | json | `HardFilters`（见 11.8） |
| `created_at` / `updated_at` | integer timestamp_ms | 自动维护 |

### 11.2 `districts`（District）

| 字段 | 类型 | 约束 / 语义 |
| :--- | :--- | :--- |
| `id` | text PK | 如 `district-chaoyang` |
| `name` | text unique | 朝阳 / 东城 / 通州 / 海淀 / 丰台 / 大兴 |
| `school_policy_summary` | text nullable | 行政区宏观学区政策摘要 |
| `created_at` / `updated_at` | integer timestamp_ms | — |

### 11.3 `plates`（Plate）

| 字段 | 类型 | 约束 / 语义 |
| :--- | :--- | :--- |
| `id` | text PK | 如 `plate-wangjing` |
| `district_id` | text FK → districts.id | 非空；ON DELETE RESTRICT |
| `name` | text | 非空；与 `district_id` 组成唯一键 |
| `center_lng` / `center_lat` | real | 非空，GCJ-02，北京边界 CHECK |
| `coord_system` | text | 非空，默认 `"gcj02"`，CHECK = `"gcj02"` |
| `avg_price_sqm` | integer | > 0（元/㎡）；空板块降级时的参考均价 |
| `potential_scores` | json | `PotentialScores`（见 11.9）；缺失星级 = 该指标缺失 |
| `school_card_default` | json nullable | 板块默认学区卡片；小区未填时继承 |
| `tags` | json | 板块特征标签数组（不参与避坑扣分） |
| `created_at` / `updated_at` | integer timestamp_ms | — |

### 11.4 `communities`（Community）

| 字段 | 类型 | 约束 / 语义 |
| :--- | :--- | :--- |
| `id` | text PK | 种子 `community-<plate>-<nn>`；用户创建 `community-<uuid>` |
| `plate_id` | text FK → plates.id | 非空；ON DELETE RESTRICT |
| `name` | text | 非空；与 `plate_id` 组成唯一键（幂等/防重） |
| `is_benchmark` | boolean | 默认 true；板块聚合只使用标杆小区 |
| `lng` / `lat` | real nullable | 若填写必须 GCJ-02 + 北京边界 |
| `coord_system` | text | 非空，默认/CHECK `"gcj02"` |
| `avg_price_sqm` | integer | 非空，> 0（元/㎡） |
| `built_year` | integer nullable | 1900–2100；缺失则指标 5 缺失 |
| `building_type` | text nullable | 如 板楼 / 塔楼 / 板塔结合 |
| `property_type` | text nullable | 如 商品房 / 公房 / 回迁房 / 经济适用房 |
| `quality_scores` | json nullable | `QualityScores`（见 11.10） |
| `school_card` | json nullable | 轻量学区卡片；`null` 时继承板块默认卡片 |
| `pitfall_tags` | json nullable | **`null` = 未采集（缺失）**；**`[]` = 已确认无硬伤** |
| `data_source` | text | `seed` / `manual` / `import`（003 预留）；默认 `manual` |
| `created_at` / `updated_at` | integer timestamp_ms | — |

**索引/约束**：`unique(plate_id, name)`；`index(plate_id, is_benchmark)`；坐标 CHECK `lng BETWEEN 115.4 AND 117.6`、`lat BETWEEN 39.4 AND 41.1`（NULL 自动通过）。

**`SchoolCard`（JSON，轻量学区卡片）**：

```ts
interface SchoolCard {
  zoneName?: string;                 // 学区片区名
  comboRating?: 1 | 2 | 3 | 4 | 5;   // 小升初组合星级
  riskTags?: string[];               // 如 单校确定 / 稳健多校派位 / 高滑档风险 / 六年一学位已占用
  schoolsSummary?: string;           // 代表校备忘
  policyNotes?: string;              // 政策说明
}
```

- 允许部分字段缺失（字段缺失 = 对应指标缺失）；`comboRating` 存在时建议带 `schoolsSummary`，但指标有效性只取决于星级。
- 板卡 `school_card_default` 与小区 `school_card` 使用同一结构；小区字段独立继承板块默认值。

### 11.5 `geo_enrichment_cache`（GeoEnrichmentCache）

| 字段 | 类型 | 约束 / 语义 |
| :--- | :--- | :--- |
| `id` | text PK | 确定性 ID：`geo-<workplace_hash>-<target_type>-<target_id>` |
| `target_type` | text | CHECK `"plate"` / `"community"` |
| `target_id` | text | 多态引用；应用层校验存在性 |
| `workplace_hash` | text | 见 11.11；非空 |
| `source` | text | CHECK `"amap"` / `"fallback"` / `"manual"`；种子全部 `fallback` |
| `commute_result` | json nullable | `{ workplaces: [{ workplaceId, minutes }] }` |
| `nearest_metro` | json nullable | `{ stationName, distanceMeters, lines? }` |
| `poi_summary` | json nullable | `{ convenienceStars: 1–5, notes? }` |
| `fetched_at` | integer timestamp_ms | 非空 |
| `created_at` / `updated_at` | integer timestamp_ms | — |

**唯一键**：`unique(target_type, target_id, workplace_hash)`；`index(workplace_hash)`。同一标的/工作地只有一行，`source` 表示当前数据可信来源；001 只插入缺失行，不覆盖。

### 11.6 `Workplace`（JSON）

```ts
{ id: string; name: string; lng: number; lat: number;
  mode: "transit" | "driving"; weight: number /* ≥0 */ }
```

- 1 个工作地：无论 `weight` 传入何值，归一化为 `1.0`。
- 2 个工作地：按权重比例归一化到总和 `1.0`；若权重总和为 0，则各取 `0.5`（避免除零）。
- 0 个工作地：通勤指标缺失、通勤硬门槛跳过；不记 0 分。

### 11.7 `DimensionWeights`（JSON）

```ts
{ potential: number; school: number; quality: number; amenities: number; finance: number }
```

- 五键齐全、非负；写入/计算前归一化，使总和 = 100。
- 全部为 0 → `VALIDATION_ERROR`（拒绝无意义画像）。

### 11.8 `HardFilters`（JSON）

```ts
{ maxCommuteMinutes: number | null;        // 单/双人最大单程通勤上限
  allowedDistricts: string[];               // 空数组 = 不限
  minBuiltYear: number | null;              // 房龄硬下限（硬门槛）
  excludedTags: string[];                   // 用户绝对排斥的居住硬伤标签
  excludedSchoolRiskTags: string[] }        // 绝对排斥的学区风险标签（如 高滑档风险）
```

### 11.9 `PotentialScores`（JSON，板块层主观项）

```ts
{ industryTransitStars: 1|2|3|4|5; industryTransitRationale: string;
  liquiditySupplyStars: 1|2|3|4|5; liquiditySupplyRationale: string }
```

- `stars` 存在时 `rationale` 必填（主观项必须可解释）；缺 `stars` → 对应指标缺失。

### 11.10 `QualityScores`（JSON，小区主观项）

```ts
{ communityStars: 1|2|3|4|5; communityRationale: string;
  plotRatio?: number; parkingRatio?: number; propertyFee?: number; heatingType?: string }
```

- 指标 6 只依赖 `communityStars`（`rationale` 在写入时强制）；辅助字段仅展示/未来使用。

### 11.11 `workplace_hash`（v1）

```ts
hash = sha256(JSON.stringify({
  version: "v1",
  workplaces: sortedBy(name, mode)[
    { name, lng: round5(lng), lat: round5(lat), mode }
  ]
}))
```

- 不含权重与工作地 `id`：同一地点/方式即便改名 id 或调整权重仍复用缓存；地点/方式变化即失效。
- `src/lib/scoring/workplace-hash.ts` 为唯一实现；种子与运行期共用。

### 11.12 Phase 3 预留表（仅建表，不写业务）

- `listings`：`id`、`community_id` FK、`layout`、`area_sqm`、`ask_price_wan`、`price_history` json、`status`、时间戳。
- `viewing_notes`：`id`、`listing_id` nullable FK、`profile_id` FK、`rating`、`pros`、`cons`、`visited_at`、时间戳。

---

## §12 Service Contracts (canonical)

> 001 的对外契约是 **server-side TypeScript 服务层**（FR-014），不是 HTTP 路由。`002` 直接调用这些服务并在 `src/app/api` 做薄封装。所有输入先经 Zod 解析，所有输出为纯 JSON 可序列化对象。

### 12.1 公共类型

```ts
type DimensionKey = "potential" | "school" | "quality" | "amenities" | "finance";
type MetricKey =
  | "potential.industry_transit" | "potential.liquidity_supply"
  | "school.combo_quality" | "school.policy_certainty"
  | "quality.building_age" | "quality.community_quality" | "quality.pitfall_hardship"
  | "amenities.commute" | "amenities.metro_distance" | "amenities.poi_convenience"
  | "finance.buyable_area_fit" | "finance.monthly_payment_fit";

interface MetricResult {
  key: MetricKey; label: string; dimension: DimensionKey;
  rawValue: unknown;                     // 原始值/输入，可下钻
  score: number | null;                   // null = 缺失，绝不记 0
  weightShareWithinDimension: number;     // 维度内占比（等权 = 1/该维指标总数）
  rationale: string | null;               // 主观项文字依据
  source: "amap" | "fallback" | "manual" | "computed";
  missingReason: string | null;
  inheritedFrom: "plate" | null;          // 学区卡片版块继承标记
}

interface DimensionResult {
  key: DimensionKey; label: string; weight: number;       // 归一化后（总和 100）
  score: number | null; confidence: number;               // 0–1
  validMetricCount: number; totalMetricCount: number;
  metrics: MetricResult[];
}

interface EvaluationResult {
  targetType: "community" | "plate";
  targetId: string; targetName: string;
  plateId: string; plateName: string; districtId: string;
  passedHardFilters: boolean;
  rejectionReasons: string[];
  skippedChecks: string[];
  hardFilterChecks: Record<string, { status: "pass" | "fail" | "skipped"; detail: string }>;
  totalScore: number | null;                // 全维无数据 => null
  confidence: number;                       // 0–1，4 位小数
  lowConfidenceWarning: boolean;            // confidence < 0.70
  dimensions: DimensionResult[];
  missingMetrics: Array<{ key: MetricKey; reason: string }>;
  finance: {
    avgPriceSqm: number; buyableAreaSqm: number; areaRatio: number;
    targetPriceWan: number; downPaymentWan: number; loanWan: number;
    monthlyPaymentYuan: number; monthlyRatio: number;
  };
  isFallbackFromPlateCenter: boolean;
  fallbackNote: string | null;
  schoolCardInheritedFromPlate: boolean;
  dataCoverage: { validMetrics: number; totalMetrics: 12 };
  weightsUsed: DimensionWeights;
}

interface PlateEvaluation {
  plate: { id: string; name: string; districtId: string; avgPriceSqm: number; center: { lng: number; lat: number } };
  representative: EvaluationResult;         // 板块代表（通过门槛中最高分；全淘汰则最佳者）
  communities: EvaluationResult[];          // 全部标杆小区明细（含淘汰者，供下钻）
  passedBenchmarkCount: number;
  allBenchmarksRejected: boolean;
  isFallbackFromPlateCenter: boolean;
}

interface EvaluateAllResult {
  profile: UserProfileDTO;
  weightsUsed: DimensionWeights;
  plates: PlateEvaluation[];                // 通过门槛的板块代表分降序，null 分置底
  generatedAt: string;                      // ISO
}
```

```ts
interface CommunitySummary {
  id: string; plateId: string; name: string; isBenchmark: boolean;
  avgPriceSqm: number; builtYear: number | null;
  dataSource: "seed" | "manual" | "import";
}

interface CommunityDTO extends CommunitySummary {
  lng: number | null; lat: number | null;
  buildingType: string | null; propertyType: string | null;
  qualityScores: QualityScores | null;
  schoolCard: SchoolCard | null;
  pitfallTags: string[] | null;
  createdAt: number; updatedAt: number;
}
```

### 12.2 服务函数

```ts
// src/server/services/profile-service.ts
getProfile(id?: string): UserProfileDTO;                         // 默认 "default"
updateProfile(patch: ProfileUpdateInput): UserProfileDTO;        // 局部更新 + 归一化

// src/server/services/community-service.ts
createCommunity(input: CommunityCreateInput): CommunityDTO;      // 3 必填
updateCommunity(id: string, patch: CommunityUpdateInput): CommunityDTO;

// src/server/services/evaluation-service.ts
listPlates(): Array<{ id: string; name: string; districtId: string;
  avgPriceSqm: number; center: { lng: number; lat: number }; benchmarkCount: number }>;
listBenchmarkCommunities(plateId: string): CommunitySummary[];
evaluateCommunity(communityId: string, options?: EvaluationOptions): EvaluationResult;
evaluatePlate(plateId: string, options?: EvaluationOptions): PlateEvaluation;
evaluateAll(options?: EvaluationOptions): EvaluateAllResult;

interface EvaluationOptions {
  profileId?: string;                     // 默认 "default"
  preset?: PresetKey;                     // commuter | school | improvement | asset
  weights?: DimensionWeights;             // 优先级高于 preset（同时传则 weights 胜）
  includeRejected?: boolean;              // 默认 true：淘汰项保留并返回原因；false 时 communities 与 evaluateAll 的板块列表都仅保留通过项
}
```

**错误契约**：

```ts
type AppErrorCode =
  | "VALIDATION_ERROR"        // Zod 校验失败，附 issues
  | "NOT_FOUND"               // 画像/板块/小区不存在
  | "DUPLICATE_COMMUNITY"     // plate_id + name 重复
  | "INVALID_REFERENCE"       // plate_id / district_id / target_id 无效
```

### 12.3 极简新增契约（FR-012）

```ts
interface CommunityCreateInput {
  name: string;                 // 非空，trim 后 1–100 字符
  plateId: string;              // 必须存在
  avgPriceSqm: number;          // 正整数（元/㎡）
  // 可选：isBenchmark?（默认 true）、lng/lat、builtYear、buildingType、
  // propertyType、qualityScores、schoolCard、pitfallTags
}
```

- 仅 3 项必填即可成功；其余保持 `null`（缺失）。
- 默认 `is_benchmark = true`、`data_source = "manual"`。
- `plate_id + name` 重复返回 `DUPLICATE_COMMUNITY`，不静默覆盖（批量 Upsert 属 003）。

### 12.4 输出字段命名对齐 Spec

- 淘汰项返回 `passedHardFilters: false` + `rejectionReasons: string[]`（对应验收场景 2.3）。
- 空板块降级返回 `isFallbackFromPlateCenter: true`（对应验收场景 3.3）。
- 缺失项返回 `confidence`（0–1）与 `missingMetrics`；`< 0.70` 时 `lowConfidenceWarning: true`。
- 全维无有效数据时 `totalScore: null`，不返回 0。

---

## §13 Scoring & Filter Rules (canonical)

### 13.1 指标清单与数据来源

| # | MetricKey | 维度 | 来源 | 缺失判定 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `potential.industry_transit` | 区域潜力 | 板块 `potential_scores.industryTransitStars` | 星级缺失 |
| 2 | `potential.liquidity_supply` | 区域潜力 | 板块 `potential_scores.liquiditySupplyStars` | 星级缺失 |
| 3 | `school.combo_quality` | 学区 | 小区 `school_card.comboRating`，否则板块 `school_card_default.comboRating` | 两者都无 |
| 4 | `school.policy_certainty` | 学区 | 小区 `school_card.riskTags`，否则板块默认卡片 | 无已知确定性标签 |
| 5 | `quality.building_age` | 居住质量 | 小区 `built_year` + `building_type` / `property_type` | `built_year` 缺失 |
| 6 | `quality.community_quality` | 居住质量 | 小区 `quality_scores.communityStars` | 星级缺失 |
| 7 | `quality.pitfall_hardship` | 居住质量 | 小区 `pitfall_tags` | `null` 缺失；`[]` 有效 |
| 8 | `amenities.commute` | 周边配套 | `GeoEnrichmentCache.commute_result` + 画像 `maxCommuteMinutes` | 无阈值或无任一工作地耗时 |
| 9 | `amenities.metro_distance` | 周边配套 | `GeoEnrichmentCache.nearest_metro.distanceMeters` | 距离缺失 |
| 10 | `amenities.poi_convenience` | 周边配套 | `GeoEnrichmentCache.poi_summary.convenienceStars`（001 只用星级） | 星级缺失 |
| 11 | `finance.buyable_area_fit` | 交易与财务匹配 | 预算上限 / 均价 / 目标面积 | 均价缺失（正常不出现） |
| 12 | `finance.monthly_payment_fit` | 交易与财务匹配 | 目标总价 / 首付 / 利率 / 月供上限 | 贷款参数缺失（画像已校验） |

**维度内等权**：每维 `weightShareWithinDimension = 1 / totalMetricCount`；缺失指标跳过，由 `aggregate` 对有效指标重新归一化。

### 13.2 归一化映射（全部严格 clamp 到 `[0,100]`）

```text
starsToScore(s) = 20 + (s - 1) * 20                  // 1→20, 3→60, 5→100
```

**指标 5（房龄与形态）**：令 `P = preferredMinYear`。

```text
base = builtYear >= P        ? 95
     : builtYear >= P - 10   ? 75
     : builtYear >= 2000     ? 55
     : 45
modifier（可叠加）:
  buildingType 含 "板楼"      → +10
  buildingType 含 "塔楼"      → -5
  propertyType 含 "商品房"    → +5
  propertyType 含 "公房"/"回迁"/"经济适用" → -5
score = clamp(base + modifier, 0, 100)
```

**指标 7（避坑扣分）**：

```text
pitfallTags == null              → 缺失
pitfallTags == []                → 100
score = max(20, 100
  - 15 * count(tags ∩ MINOR_PITFALL_TAGS)
  - 20 * count(tags ∩ VETO_TAGS))
```

- `MINOR_PITFALL_TAGS`（临主干道 / 无明显人车分流 / 自采暖成本高 / 车位紧张 / 物业口碑差 / 噪音明显）每项扣 15。
- `VETO_TAGS`（无电梯 / 塔楼 / 回迁房 / 临高架 / 临铁路 / 顶层无电梯 / 半地下）若被用户勾选进硬门槛，先一票否决；**未勾选时仍按重度硬伤每项扣 20**，杜绝“未设硬门槛反而拿满分”。
- 同一标签去重后只扣一次；未知标签只展示、不扣分。
- 标签集合与扣分常量集中在 `src/lib/scoring/constants.ts`。

**指标 4（学区政策确定性）**：基于已知风险标签，采用“已知信号取最保守”规则：

```text
若含 "高滑档风险"                → base 40
否则含 "稳健多校派位"            → base 75
否则含 "单校确定" 或 "九年一贯"  → base 95
否则                             → 缺失

若含 "六年一学位已占用"          → base - 15（最低 20）
score = clamp(base, 0, 100)
```

**指标 8（早高峰通勤）**：令 `T = maxCommuteMinutes`（>0），每个工作地耗时 `t`：

```text
t <= 0.5T        → 100
0.5T < t <= T    → 100 - 40 * (t - 0.5T) / (0.5T)    // T 处 = 60
t > T            → 20                                 // 有意保留硬阈值断崖
```

- 多工作地：对“有耗时数据”的工作地按归一化权重加权平均；某工作地缺数据则剔除该工作地并在剩余权重上重新归一化；全缺 → 指标缺失。
- `T` 为空或 ≤0 → 指标缺失（不猜默认阈值）；通勤硬门槛同时跳过。
- 无工作地 → 指标缺失、硬门槛跳过。

**指标 9（地铁步行）**：

```text
<=500m → 100; <=800m → 80; <=1200m → 55; >1200m → 25
若 lines >= 2（换乘）→ +8，封顶 100
```

**指标 10（POI 综合便利）**：`convenienceStars` 1–5 → `starsToScore`。有 Key 后由 003 计算数量合成；001 只用星级。

### 13.3 财务公式

```text
avgPriceYuan = avg_price_sqm
buyableAreaSqm = budgetMaxWan * 10000 / avgPriceYuan
areaRatio = buyableAreaSqm / targetAreaSqm

targetPriceWan = min(budgetMaxWan, targetAreaSqm * avgPriceYuan / 10000)
downPaymentWan = profile.downPaymentWan ?? targetPriceWan * downPaymentRatio
loanWan = max(0, targetPriceWan - downPaymentWan)
loanYuan = loanWan * 10000
r = interestRate / 100 / 12
n = loanYears * 12
monthlyYuan = loanYuan == 0 ? 0
            : r == 0       ? loanYuan / n
            : loanYuan * r * (1 + r)^n / ((1 + r)^n - 1)
monthlyRatio = monthlyYuan / maxMonthlyPay
```

**指标 11（可买面积匹配度）**：

```text
areaRatio >= 1.0        → min(100, 90 + 20 * (areaRatio - 1.0))   // 1.5x = 100
0.8 <= areaRatio < 1.0  → 65 + 25 * (areaRatio - 0.8) / 0.2       // 0.8=65, 1.0=90
areaRatio < 0.8         → max(25, 65 - 40 * (0.8 - areaRatio) / 0.8)
```

**指标 12（月供承受度）**：

```text
monthlyRatio <= 0.75       → 95
0.75 < ratio <= 1.0        → 95 - 30 * (ratio - 0.75) / 0.25       // 1.0 = 65
ratio > 1.0                → max(20, 65 - 45 * (ratio - 1.0) / 0.5) // 1.5 = 20
```

- 全款（`loanWan = 0`）→ 月供 `0` → `ratio = 0` → 95 分。
- 零利率 → 月供 = 本金 / 期数；不得出现 `NaN` / `Infinity`。
- 所有输出参与聚合前统一 `clamp(0, 100)`。

### 13.4 硬门槛（先于加权排序，全部检查不短路，累计原因）

| 顺序 | 检查 | 规则 | 失败原因示例 | 数据缺失时 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 预算购买力 | `targetAreaSqm * avgPriceYuan <= budgetMaxWan * 10000 * 1.1`（严格 `<=`） | `超出预算购买力上限：65㎡ × 110000元/㎡ = 715万元 > 预算上限 600万元 × 1.1 = 660万元` | 均价必填，不缺失 |
| 2 | 行政区白名单 | `allowedDistricts` 非空时，`districtId` 必须在其中 | `行政区不符合：海淀` | 白名单为空 = 不限 |
| 3 | 学区风险标签 | 继承后的 `school_card.riskTags ∩ excludedSchoolRiskTags` 非空即失败 | `命中排除学区风险标签：高滑档风险` | 未配置排除标签 / 小区与板块均无学区卡片 → `skipped` |
| 4 | 最大单程通勤 | 对每个有耗时的工作地：`t <= maxCommuteMinutes`；任一超时即失败 | `通勤超时：国贸 68 分钟 > 上限 55 分钟`（每个超时工作地一条） | 无工作地 / 无 `T_max` / 无耗时 → `skipped`，不淘汰 |
| 5 | 居住硬伤标签 | `pitfall_tags ∩ excludedTags` 非空即失败 | `命中排除标签：无电梯、临高架` | `pitfall_tags = null` → `skipped`，不淘汰 |
| 6 | 房龄硬下限 | `minBuiltYear` 非空且 `built_year < minBuiltYear` 即失败 | `房龄低于下限：1998 < 2000` | `built_year` 缺失 / 未设下限 → `skipped` |

- 任一失败 → `passedHardFilters = false`，但**不静默丢弃**：结果保留在列表并附全部原因（`includeRejected` 默认 true）。
- 每项检查写入 `hardFilterChecks`（`pass` / `fail` / `skipped` + detail），供 002 置灰与下钻。

### 13.5 聚合与 Confidence

```text
维度分 D_k = sum(score_i for valid metrics) / valid_count_k    // 维度内等权
维度覆盖率 C_k = valid_count_k / total_count_k
总分 TotalScore = sum(D_k * W_k for dimensions with valid metrics)
                / sum(W_k for dimensions with valid metrics)
总体 Confidence = sum(C_k * W_k for ALL 5 dimensions) / sum(W_k for ALL 5 dimensions)
lowConfidenceWarning = Confidence < 0.70
全 5 维均无有效指标 → TotalScore = null（"待补全"），不伪造 0 分
```

- 维度分只对有效指标求均值（缺失指标不进入分母）。
- 总分只对“有有效指标的维度”重新归一化权重；Confidence 分母始终为全部 5 维权重，反映整体覆盖。
- `dataCoverage.validMetrics` 统计 12 项中有效数量。

### 13.6 板块 + 标杆小区双层聚合

```text
输入：板块 P、其 is_benchmark = true 的小区集合 B、画像、地理缓存。

若 B 为空：
  → 用 P.center + P.avg_price_sqm + P.potential_scores + P.school_card_default
    + P 级地理缓存构造降级评估
  → isFallbackFromPlateCenter = true，fallbackNote = "板块暂无标杆小区，使用板块中心点与参考均价估算"
  → 运行质量三维缺失（无 built_year / communityStars / pitfall_tags），Confidence 相应降低

若 B 非空：
  逐小区执行硬门槛 + 12 指标评分；
  通过集 = passedHardFilters = true；
  representative = 通过集中 totalScore 最高者（null 分置底，同分按 id 字典序）
  若无任何通过者：
    representative = 全部小区中 totalScore 最高者（null 分置底）
    allBenchmarksRejected = true；representative 保留其全部 rejectionReasons
  返回 communities 明细数组（含淘汰项），供 002 下钻。
```

- 板块的“区域潜力”来自板块层，注入该板块下每个小区的评估。
- 小区 `school_card` 为 `null` 且板块有默认卡片 → 继承并置 `schoolCardInheritedFromPlate = true`；`comboRating` / `riskTags` 分别独立继承。
- 非标杆小区不参与板块代表选取，但仍可通过 `evaluateCommunity` 单独评估（Phase 2 扩展）。
- **全局板块排序必须先于分数比较**：`representative.passedHardFilters = true` 的板块永远排在 `allBenchmarksRejected = true` 的板块之前，再按 `totalScore` 降序；合格板块不得被“全员淘汰但高分”的板块压过。
- `includeRejected = false` 时，除清空小区淘汰明细外，必须同时移除 `representative.passedHardFilters = false` 的空壳板块。

### 13.7 权重模板与调权

预设值严格采用产品设计 §2.3：

| PresetKey | 名称 | potential | school | quality | amenities | finance |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `commuter` | 刚需通勤优先 | 20 | 10 | 15 | 35 | 20 |
| `school` | 学区兼顾自住 | 15 | 35 | 20 | 20 | 10 |
| `improvement` | 改善居住优先 | 20 | 15 | 35 | 20 | 10 |
| `asset` | 资产保值流通 | 30 | 20 | 20 | 15 | 15 |

- `options.weights` > `options.preset` > `profile.weights`。
- 自定义/画像权重在计算前归一化到 100；输出 `weightsUsed` 便于前端展示。
- 切换权重只重算排序，不改 DB 画像（除非显式 `updateProfile`）。

---

## §14 Seed Data Plan

### 14.1 行政区（6）

`district-chaoyang` 朝阳、`district-dongcheng` 东城、`district-tongzhou` 通州、`district-haidian` 海淀、`district-fengtai` 丰台、`district-daxing` 大兴；每区含 `school_policy_summary` 摘要。

### 14.2 板块（18）与标杆小区数量（合计 51）

| 分组 | 板块 ID / 名称 | 行政区 | 中心点（GCJ-02 近似） | 参考均价（元/㎡） | 标杆数 |
| :--- | :--- | :--- | :--- | :---: | :---: |
| 朝阳 | `plate-wangjing` 望京 | 朝阳 | 116.470, 39.996 | 95000 | 3 |
| 朝阳 | `plate-jiuxianqiao` 酒仙桥/将台 | 朝阳 | 116.492, 39.974 | 88000 | 3 |
| 朝阳 | `plate-taiyangong` 太阳宫 | 朝阳 | 116.447, 39.972 | 105000 | 3 |
| 朝阳 | `plate-chaoqing` 朝青/青年路 | 朝阳 | 116.517, 39.929 | 72000 | 3 |
| 朝阳 | `plate-beiyuan` 北苑/来广营 | 朝阳 | 116.424, 40.041 | 68000 | 3 |
| 朝阳 | `plate-changying` 常营/管庄 | 朝阳 | 116.599, 39.929 | 55000 | 3 |
| 朝阳 | `plate-shuangjing` 双井/百子湾 | 朝阳 | 116.462, 39.893 | 82000 | 3 |
| 朝阳 | `plate-yayuncun` 亚运村/安贞 | 朝阳 | 116.409, 39.966 | 85000 | 3 |
| 东城 | `plate-hepingli` 和平里 | 东城 | 116.421, 39.958 | 115000 | 3 |
| 东城 | `plate-chongwenmen` 崇文门 | 东城 | 116.418, 39.900 | 105000 | 3 |
| 东城 | `plate-guangqumen` 广渠门 | 东城 | 116.437, 39.895 | 100000 | 3 |
| 东城 | `plate-dongzhimen` 东直门/北新桥 | 东城 | 116.434, 39.941 | 108000 | 3 |
| 通州 | `plate-yunhe` 运河核心区/新华大街 | 通州 | 116.663, 39.909 | 52000 | 3 |
| 通州 | `plate-wuzixueyuan` 物资学院/草房 | 通州 | 116.626, 39.924 | 42000 | 3 |
| 通州 | `plate-liyuan` 梨园/九棵树 | 通州 | 116.639, 39.880 | 43000 | 3 |
| 参照 | `plate-qinghe` 清河/上地 | 海淀 | 116.307, 40.033 | 85000 | 2 |
| 参照 | `plate-lize` 丽泽 | 丰台 | 116.322, 39.865 | 70000 | 2 |
| 参照 | `plate-yizhuang` 亦庄核心区 | 大兴 | 116.506, 39.795 | 55000 | 2 |

- 每个精耕板块 3 个不同梯队标杆（低/中/高总价或老/次新档次），参照板块 2 个。
- 每个板块含 `potential_scores`（2 星项 + rationale）、`school_card_default`、特征 `tags`。
- 所有中心点必须在 Zod/DB 校验范围内；最终以 `src/lib/seed/plates.ts` 为准。

### 14.3 标杆小区（51）

每个小区必含：`name`、`plate_id`、`is_benchmark = true`、`avg_price_sqm`、`lng/lat`、`built_year`、`building_type`、`property_type`、`quality_scores`、`school_card`、`pitfall_tags`（部分可为 `[]` 或 `null` 以演示置信度差异）、`data_source = "seed"`。

- 梯队规则：同板块 3 个小区的价格/房龄/学区组合形成明显差异，便于排序与下钻验证。
- 至少 45 个为较完整数据；保留 3–5 个 `pitfall_tags = null` 或学区卡片缺失的小区，用于展示 `Confidence < 100%`。
- 名称采用真实感小区名，确定性 ID `community-<plate-slug>-01|02|03`。

### 14.4 默认画像（1）

```ts
id: "default"
name: "默认画像（望京/CBD 双职工）"
budgetMinWan: 500, budgetMaxWan: 800
targetAreaSqm: 70
downPaymentRatio: 0.3, downPaymentWan: null
loanYears: 30, interestRate: 3.5, maxMonthlyPay: 30000
preferredMinYear: 2010
workplaces: [
  { id: "wp-wangjing", name: "望京", lng: 116.470, lat: 39.996, mode: "transit", weight: 0.5 },
  { id: "wp-guomao",   name: "国贸", lng: 116.461, lat: 39.909, mode: "transit", weight: 0.5 }
]
weights: { potential: 20, school: 10, quality: 15, amenities: 35, finance: 20 }  // 刚需通勤优先
hardFilters: { maxCommuteMinutes: 75, allowedDistricts: [], minBuiltYear: null,
               excludedTags: [], excludedSchoolRiskTags: [] }
```

### 14.5 Fallback 地理缓存（69 = 18 板块 + 51 小区）

- 统一使用默认画像的 `workplace_hash`（v1），`source = "fallback"`，`fetched_at` 固定为种子生成时间。
- `commute_result.workplaces`：望京/国贸两个工作地的早高峰分钟基线（下方为板块级基线，小区级 = 基线 + 梯队偏移 `0 / +3 / +6` 分钟，透明标注为 fallback 估算）。
- `nearest_metro`：步行距离 250–1500m、站点名与线路数（部分换乘站 `lines >= 2` 以覆盖 +8 边界）。
- `poi_summary.convenienceStars`：板块级 2–5 星，小区级继承或下调 1 星。

板块级通勤基线（望京 / 国贸，分钟）：

| 板块 | 望京 | 国贸 | 板块 | 望京 | 国贸 |
| :--- | :---: | :---: | :--- | :---: | :---: |
| 望京 | 15 | 45 | 和平里 | 45 | 35 |
| 酒仙桥 | 20 | 35 | 崇文门 | 50 | 30 |
| 太阳宫 | 25 | 40 | 广渠门 | 50 | 30 |
| 朝青 | 35 | 30 | 东直门 | 40 | 30 |
| 北苑 | 40 | 50 | 运河核心区 | 70 | 65 |
| 常营 | 55 | 45 | 物资学院 | 75 | 65 |
| 双井 | 45 | 20 | 梨园 | 80 | 70 |
| 亚运村 | 35 | 40 | 清河 | 45 | 55 |
| 丽泽 | 55 | 45 | 亦庄 | 70 | 55 |

- 默认画像 `T_max = 75`，可让部分通州小区因梯队偏移或短板通勤被淘汰，验收场景可观察“淘汰集 + 原因”。
- 缓存中的工作地 ID 必须与默认画像一致；`workplace_hash` 由同一 `workplace-hash.ts` 计算。

### 14.6 种子幂等与保护

```text
seed(db):
  begin transaction
  insert districts ... on conflict do nothing
  insert plates ... on conflict do nothing
  insert communities ... on conflict (id) / (plate_id,name) do nothing
  insert default profile ... on conflict (id) do nothing
  insert geo caches ... on conflict (target_type,target_id,workplace_hash) do nothing
  commit

再跑一次：所有 conflict → 0 变更；用户已改的价格/笔记/缓存不被重置。
```

- 不做 `update`、不做 `delete`、不清库。
- `src/lib/seed/validate.ts` 在 seed 后校验：行政区 6、板块 18、标杆 ≥40（实际 51）、默认画像 1、缓存 69、每个精耕板块 2–4 个标杆、所有坐标在边界内、引用完整。

---

## §15 Validation & Quality Gates

### 15.1 自动化测试矩阵（constitution 强制）

| 测试文件 | 覆盖 |
| :--- | :--- |
| `tests/unit/coordinates.test.ts` | GCJ-02 边界、越界拒绝、NULL 允许、`coord_system` |
| `tests/unit/profile-normalization.test.ts` | 权重和归一化、1/2/0 工作地、权重为 0 的两人分配、非法输入 |
| `tests/unit/finance.test.ts` | 可买面积、等额本息、全款、零利率、面积/月供分段边界、极端值无 NaN |
| `tests/unit/metrics.test.ts` | 12 项映射、星级、房龄桶+形态修正、避坑 null/[]/微瑕/重度硬伤扣分、学区标签、通勤分段、地铁边界、POI |
| `tests/unit/confidence.test.ts` | 缺项剔分母、维度/总体 Confidence、<0.70 警告、全缺失 `null` 总分 |
| `tests/unit/hard-filters.test.ts` | 预算 715 vs 660、行政区、学区风险标签、排除标签、房龄、缺失跳过、边界严格 `<=` |
| `tests/unit/hard-filters-commute.test.ts` | 双人短板 68>55、工作地名+耗时、无工作地/无缓存跳过 |
| `tests/unit/plate-aggregation.test.ts` | 空板块降级、通过集最高分代表、全淘汰最佳代表、非标杆排除 |
| `tests/unit/weights.test.ts` | 4 套预设精确值、自定义优先级、归一化 |
| `tests/integration/seed-completeness.test.ts` | 计数、覆盖、引用、默认画像、fallback 缓存 |
| `tests/integration/seed-idempotency.test.ts` | 跑两次数量不变、用户修改不被覆盖 |
| `tests/integration/seed-coordinates.test.ts` | 全量种子坐标边界 + GCJ-02 |
| `tests/integration/profile-service.test.ts` | 画像读取/局部更新/归一化持久化 |
| `tests/integration/evaluate-all.test.ts` | 种子库全量评估、预设切换排序变化、降级与淘汰原因 |
| `tests/integration/community-create.test.ts` | 3 必填创建、`manual`、重复键、非法 plate |
| `tests/integration/community-update.test.ts` | 学区卡片/质量星级更新后 Confidence 提升、标签更新 |
| `tests/perf/evaluate-all.perf.test.ts` | 全量评估 warmup 后 p50 ≤ 50 ms |

> 所有测试先写失败用例再实现（TDD）；测试不得发起网络请求。

### 15.2 验收场景映射

| Spec 场景 | 覆盖任务 |
| :--- | :--- |
| US1-1 无 Key 初始化 + 种子数量 | T011–T013、T017–T018 |
| US1-2 重复初始化幂等、不覆盖用户修改 | T011、T017 |
| US1-3 坐标 GCJ-02 + 北京边界 | T012、T018 |
| US2-1 预算 715 > 660 淘汰 | T019、T024 |
| US2-2 双人通勤 68 > 55 淘汰并指出工作地 | T020、T024 |
| US2-3 保留淘汰项 + `passedHardFilters` + `rejectionReasons` | T024、T031、T038 |
| US3-1 7.5 万/㎡、600 万、80㎡ → 可买 80㎡ + 月供 | T027、T033、T039 |
| US3-2 极简小区缺项不记 0 + Confidence + 缺失清单 | T028–T029、T041–T045 |
| US3-3 空板块降级 `isFallbackFromPlateCenter` | T030、T038–T039 |
| US3-4 预设/自定义调权实时重排 + 下钻 | T029、T031、T036、T040 |
| US4-1 3 必填新增并立即参与评分 | T041、T043–T045 |
| US4-2 学区卡片/星级/避坑更新后分数与 Confidence 提升 | T042、T044–T045 |

### 15.3 完成门禁（每个任务/切片）

1. Spec 中 Given/When/Then 场景全部通过（`npm run verify` 输出证据）。
2. `npm run test` 全绿；`npm run typecheck` 无错；`npm run build` 成功。
3. 无 Key、断网路径可运行；001 代码中无 `fetch` / 高德 / LLM 调用。
4. 无硬编码 Key；`.env.local` 未提交；`data/*.db` 未提交。
5. 不出现 `002`/`003`/`004` 范围功能（地图、ECharts、CSV、粘贴解析、LLM、税费精算）。

### 15.4 手工/脚本验证指南（quickstart 合并）

```bash
npm install
npm run db:generate     # 生成 drizzle SQL（实现阶段执行一次并提交）
npm run db:migrate      # 创建 data/house.db
npm run db:seed         # 幂等种子
npm run test
npm run typecheck
npm run build
npm run verify          # 无 Key 端到端验收报告
```

`scripts/verify.ts` 使用临时目录内 SQLite，不触碰 `data/house.db`；执行：迁移 → 种子 → 计数/坐标校验 → 再跑一次验证幂等 → 预算/通勤淘汰样例 → 极简新增 → 评分/Confidence → 预设调权 → 打印通过/失败明细，失败非零退出。

---

## §16 Scope & Non-Goals (001)

**本切片实现**：DB schema/迁移、种子、画像服务、硬门槛、12 指标评分、置信度、板块双层聚合/降级、可买面积/月供、极简小区增改、服务层契约、验证脚本与测试。

**明确不做（留给后续切片）**：

- `002`：`/` 看板、`/profile`、`/compare`、`/plates/[id]`、`/data` 页面、地图（高德/Leaflet）、ECharts 雷达/象限、调权滑块 UI、HTTP API 路由。
- `003`：高德 Web 服务 API 调用、真实通勤/POI 补全、缓存刷新队列、CSV/Excel 导入导出、JSON/DB 备份。
- `004`：粘贴文本解析（正则/LLM）、Diff 预览、确认入库。
- Phase 3：房源级 `Listing`/`ViewingNote` 业务、历史调价、税费/组合贷精算、爬虫。
- 本切片不把 `Listing` / `ViewingNote` 接入任何评分或 UI。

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
| 种子数据量大、手写坐标越界 | 初始化失败/宪章违规 | Zod + DB CHECK + 全量种子坐标单测三重防线 |
| 缺失语义被实现成 0 分 | 违背宪章 III | `MetricResult.score = null` 类型 + 专项 confidence 单测；代码评审重点 |
| 幂等被实现成覆盖 upsert | 用户修改丢失 | 只用 `onConflictDoNothing` + “修改后重跑不变”集成测试 |
| 50ms 性能门禁在慢机器上抖动 | CI 偶发失败 | 内存库 warmup + p50 统计；实现保持 O(件数×12) 无 IO 循环 |
| 月供/面积单位（万/元）混用 | 财务结果错 10000 倍 | 字段命名带 `_wan` / `_yuan`；finance 单测锁定 600 万/80㎡ 样例 |
| 提前实现 002/003/004 | 变更半径失控 | 范围清单 + 完成门禁第 5 条；tasks 不含相关文件 |
