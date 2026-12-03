# 现行全量能力基线（Current Specs · Living Spec）

> **基线版本**：MVP 1.0 已交付归档（`001`–`004` 全部 `Implemented`），并含增量切片 `005`  
> **最后更新**：2026-12-03  
> **文档定位与更新规则**：本文件是项目现行全量系统规格与能力边界的单一可读总览，汇总已交付切片的累积结果，供后续 **Phase 2 / Phase 3 / 部署切片（`005+`）** 在清理上下文后快速加载全量现状。每个切片的增量背景、验收场景与过程记录仍永久归档在 `specs/<slice>/`；后续任意切片交付并验收通过后，必须同步修订本文件。

---

## 1. MVP 1.0 特性切片归档总览

| 切片标识 | 状态 | 核心交付能力 | 归档目录 |
| :--- | :--- | :--- | :--- |
| **`001-foundation-seed-scoring`** | `Implemented` | SQLite 单文件数据基座（7 表 WAL）、北京种子库、硬门槛过滤器、5 维 × 12 指标可解释评分引擎与购买力/月供计算 | [specs/001-foundation-seed-scoring/](../specs/001-foundation-seed-scoring/spec.md) |
| **`002-plate-map-and-compare`** | `Implemented` | 7 个核心 CRUD/评估 API、5 个双端响应式页面、高德 JS 2.0 / 开源降级双模地图、ECharts 五维雷达与四象限散点、12 项对比矩阵 | [specs/002-plate-map-and-compare/](../specs/002-plate-map-and-compare/spec.md) |
| **`003-geo-enrichment-and-io`** | `Implemented` | 高德 Web 服务限流补全（`QPS ≤ 2`）、`geo_enrichment_cache` 缓存与手动校准、工作地地理编码、CSV/Excel 幂等 Upsert 导入与 JSON/SQLite/CSV 导出、`/data` 数据中心 | [specs/003-geo-enrichment-and-io/](../specs/003-geo-enrichment-and-io/spec.md) |
| **`004-paste-text-parser`** | `Implemented` | 离线正则解析器 + 可选 OpenAI 兼容 LLM 深度提取及自动降级、只读字段级 Diff 预览与 `manual` 保护、单事务局部确认入库、`/data` 与 `/plates/[id]` 双入口 | [specs/004-paste-text-parser/](../specs/004-paste-text-parser/spec.md) |

### 1.1 后续增量切片

| 切片标识 | 状态 | 核心交付能力 | 归档目录 |
| :--- | :--- | :--- | :--- |
| **`005-map-community-interaction`** | `Implemented` | 首页地图绿色标杆小区点击悬浮信息卡；地图点位与左侧小区行双向选中高亮；空白/切板块/筛选自动收起；高德增强模式引用缓存原地高亮 + 无 Key 画布点击/拖拽区分 | [specs/005-map-community-interaction/](../specs/005-map-community-interaction/spec.md) |

上游权威规则（不可违背红线）参见 [.specify/memory/constitution.md](../.specify/memory/constitution.md)（v1.1.1）与产品设计基准 [docs/product-design.md](./product-design.md)（v2.0）。

---

## 2. 现行数据模型、坐标系与种子基线

### 2.1 SQLite 数据基座（`src/lib/db/schema.ts`，单文件 `data/house.db`，WAL 模式）

| 表名 | 用途与关键约束 |
| :--- | :--- |
| `districts` | 北京行政区主数据与片区学区政策摘要 |
| `user_profiles` | 买房画像（预算区间、目标面积、首付/贷款参数、1–2 个工作地 JSON、5 维权重 `weights`、硬门槛 `hard_filters`） |
| `plates` | 板块层：`center_lng`/`center_lat`（强制 `coord_system = 'gcj02'` 且校验 `lng ∈ [115.4, 117.6]`、`lat ∈ [39.4, 41.1]`）、板块均价、`potential_scores`、默认 `school_card_default` |
| `communities` | 小区层：`plate_id + name` 唯一约束；极简 3 项必填（`name`、`plate_id`、`avg_price_sqm`）；可选 GCJ-02 坐标、房龄/楼型/产权、`quality_scores`、`school_card`、`pitfall_tags`（`null` 未采集 / `[]` 已确认无硬伤）、`data_source ∈ {'seed','manual','import'}` |
| `geo_enrichment_cache` | 唯一键 `(target_type, target_id, workplace_hash)`；`source ∈ {'amap','fallback','manual'}`；存储 `commute_result`、`nearest_metro`、`poi_summary` |
| `listings` | **Phase 3 预留结构**（仅建表，MVP 1.0 禁止业务写入） |
| `viewing_notes` | **Phase 3 预留结构**（仅建表，导入/解析/补全链路严格只读保护，严禁破坏） |

### 2.2 全链路坐标系与种子数据
- **全链路 GCJ-02**：数据库 CHECK 约束、高德服务、种子库与地图渲染统一采用 **GCJ-02**；CSV/Excel 导入支持从 `wgs84` / `bd09` 自动纠偏转换并校验北京经纬度边界。
- **开箱即用种子库**：覆盖 **6 个行政区 / 18 个板块 / 51 个标杆小区 / 69 条 `fallback` 地理缓存**（精耕朝阳 + 东城 + 通州，并含海淀清河/上地、丰台丽泽、大兴亦庄基准），默认画像含望京、国贸 2 个 `transit` 工作地。

---

## 3. 现行可解释评分与硬门槛引擎（`src/lib/scoring/`）

- **硬门槛优先**：加权排序前依次判定 6 项约束（`budget` 含 1.1 倍缓冲、`district`、`schoolRisk`、`commute`、`tags`、`builtYear`），保留逐项 `pass / fail / skipped` 原因，杜绝未知值静默放行或黑盒淘汰。
- **5 大维度 × 12 项核心指标**：
  1. `potential`（区域潜力）：`industry_transit`、`liquidity_supply`
  2. `school`（学区）：`combo_quality`、`policy_certainty`（小区缺失时继承所属板块 `school_card_default` 并标注 `inheritedFrom = "plate"`）
  3. `quality`（居住质量）：`building_age`、`community_quality`、`pitfall_hardship`
  4. `amenities`（周边配套）：`commute`、`metro_distance`、`poi_convenience`
  5. `finance`（交易与财务匹配）：`buyable_area_fit`、`monthly_payment_fit`（联动输出“预算可买面积”与等额本息估算月供）
- **缺失值与置信度**：缺失指标严禁记 0 分，必须从对应维度分母权重中剔除并计算 `Confidence`；当 `Confidence < 70%`（`LOW_CONFIDENCE_THRESHOLD = 0.7`）时触发低置信度警告。

---

## 4. 现行全量 HTTP API 契约清单（19 个路由）

| 分组 | 路由与方法 | 核心职责 |
| :--- | :--- | :--- |
| **系统与画像（002）** | `GET /api/health` | 数据库连通性与基础健康检查 |
| | `GET / PATCH /api/profile` | 读取/更新默认买房画像（预算、工作地、权重、硬门槛） |
| | `POST /api/evaluations` | 实时计算全库评估、硬门槛过滤与看板地图点位（支持临时权重/预设覆盖） |
| | `GET / POST /api/plates` · `GET / PATCH /api/plates/[id]` | 板块列表/创建与单板块详情拆解/评分更新 |
| | `GET / POST /api/communities` · `GET / PATCH / DELETE /api/communities/[id]` | 标杆小区极简创建（3 项必填）、编辑（`manual`）与删除 |
| **地理与导入导出（003）** | `GET /api/geo/status` | 返回高德 Web 服务模式（`amap`/`fallback`）、`workplaceHash`、工作地列表与缓存覆盖率 |
| | `POST /api/geo/enrich` | 受控限流（`QPS ≤ 2` + 防重入 `409`）补全通勤/地铁/POI，默认保护 `manual` 记录 |
| | `PATCH /api/geo/manual` | 手工校准单板块/小区通勤、最近地铁与 POI 并标记 `source = "manual"` |
| | `GET /api/geo/geocode` | 有 Key 时返回北京最多 5 条 GCJ-02 地理编码候选，无 Key 返回降级空列表 |
| | `GET /api/io/templates/[entity]` | 下载标准 UTF-8 BOM CSV 或 Excel（`.xlsx`）模板（`plates` / `communities`） |
| | `POST /api/io/import` | 表格导入两阶段入口（`dryRun` 预览校验 + 事务内幂等非破坏 Upsert + 坐标纠偏） |
| | `GET /api/io/export/json` | 导出含 7 张表与元信息的全库 JSON 备份 |
| | `GET /api/io/export/sqlite` | 基于 `VACUUM INTO` 导出 WAL 一致性 `.db` 独立快照并清理临时文件 |
| | `GET /api/io/export/csv/[entity]` | 导出与导入模板列兼容的当前板块/小区 CSV |
| **粘贴文本解析（004）** | `GET /api/parser/status` | 检测可选 LLM 配置状态（`llmConfigured`、`model`、`baseUrlHost`，绝不暴露 Key） |
| | `POST /api/parser/preview` | 只读解析（离线正则 / 可选 LLM 自动降级）+ 按 `(plateId, name)` 生成 Diff（零写库） |
| | `POST /api/parser/commit` | 单事务局部写入已勾选字段（保护 `manual`、复合 JSON、既有缓存与 `viewing_notes`） |

---

## 5. 现行 5 个双端响应式页面

采用单一技术栈 **`Tailwind CSS + shadcn/ui + Vaul`（对比矩阵配 `@tanstack/react-table`、图表配 `ECharts`）**，全站实测兼容 **PC 桌面端（`≥ 1024px`）与移动端（`375px–430px`）**，整页水平溢出（`scrollWidth > clientWidth`）均为 `0`：

1. **`/`（地图看板首页）**：PC 左榜右图分屏 / 移动端全屏地图 + `Vaul` 三档底部抽屉；板块卡片原地展开标杆小区锚点，底部常驻对比栏；高德 JS 2.0 有 Key 加载底图、无 Key 降级坐标画布。**005 增量**：绿色标杆小区点击弹出可解释悬浮卡（综合分/硬门槛/覆盖率/财务三格/通勤·地铁·学区·避坑/淘汰原因），地图与左榜小区行双向选中高亮，点空白、切换板块或筛选隐藏时自动收起；高德模式引用缓存原地高亮不重建覆盖物，无 Key 画布区分点击与平移拖拽。
2. **`/compare`（横向对比工作台）**：2–4 个板块/小区并排对比，含 ECharts 五维雷达图、均价 vs 综合分四象限散点图、12 项核心指标吸顶横向对比矩阵。
3. **`/profile`（买房画像与硬门槛）**：预算/目标面积/贷款参数、1–2 个工作地（含北京商圈快选与有 Key 地理编码定位）、硬门槛与 4 套预设/5 维权重滑块。
4. **`/plates/[id]`（板块详情与小区维护）**：5 维 × 12 项可解释拆解树、数据来源与置信度徽章、标杆小区行内编辑、极简新增标杆及“粘贴文本快速导入”双端容器。
5. **`/data`（数据中心）**：集成“粘贴解析”、“地理补全”、“CSV/Excel 导入”、“JSON/SQLite/CSV 全库导出”四个工作区与服务端能力状态卡片。

---

## 6. 零 Key 降级、密钥隔离与自动化门禁现状

- **环境变量与零 Key 降级（见 [.env.example](../.env.example)）**：
  - `HOUSE_DB_PATH`（默认 `data/house.db`）；
  - `AMAP_WEB_SERVICE_KEY` / `NEXT_PUBLIC_AMAP_KEY` + `NEXT_PUBLIC_AMAP_SECURITY_CODE`（未配置时自动降级本地距离估算与免 Key 坐标底图）；
  - `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`（默认走离线正则，主动勾选且超时/HTTP 异常/畸形输出时自动降级正则，密钥零泄露）。
- **范围与纯度守卫（[tests/unit/constitution-guards.test.ts](../tests/unit/constitution-guards.test.ts)）**：
  - 全仓服务端目录中，**仅放行** `src/server/amap/`（高德 `fetch` + `AMAP_WEB_SERVICE_KEY`）、`src/server/io/`（`xlsx`/`papaparse`）与 `src/server/llm/`（大模型 `fetch` + `LLM_*`）；
  - `src/lib/parser/**` 保持零 `fetch`、零 `process.env`、零 `@/server/` 与 `@/lib/db/`、零主观星级；
  - 继续拦截 `NEXT_PUBLIC_AMAP` 服务端泄漏、硬编码 `sk-...` 密钥及 Phase 3 `taxCalculator` / `二手房税费`。
- **当前验收基线**：
  - `npm run typecheck`：0 报错；
  - `npm run test`：**71 个测试文件 / 453 条测试全绿**（既有 413 条 + 005 新增 40 条）；
  - `npm run build`（即 `next build --webpack`，规避本机 Intel macOS Turbopack CSS Panic）：通过。

---

## 7. 明确非当前范围（下一阶段演进入口）

1. **云端轻量生产部署套件（阿里云 ECS）**：Next.js `standalone` + `Dockerfile` + `/opt/house/data` 卷挂载 + Nginx Basic Auth / 高端口 / `_AMapService` 反向代理 + SQLite 每日自动快照备份。
2. **Phase 2（扩展小区库与深度看房筹备）**：同板块多梯队海量备选小区扩展、微环境细化与学区片区专项横评。
3. **Phase 3（房源台账与财务精算）**：启用 `listings`（挂牌总价/户型/调价历史曲线）、`viewing_notes` 实地看房图文笔记业务流、北京二手房满五唯一/公房土地出让金/组合贷税费精算器。
