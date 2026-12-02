# Feature Specification: 高德地理增强补全、缓存队列与 CSV/Excel/全库导入导出

**Feature Branch**: `003-geo-enrichment-and-io`

**Created**: 2026-12-01

**Status**: Implemented

**Input**: 基于已交付的 `001-foundation-seed-scoring`（SQLite 数据基座、朝阳/东城/通州种子库、5 维 × 12 指标可解释评分引擎）与 `002-plate-map-and-compare`（双端响应式看板、高德/无 Key 地图、横向对比与画像/板块维护工作台），依据项目宪章 [constitution.md](../../.specify/memory/constitution.md)（v1.1.1，含原则 `I`–`VII`）与上游产品设计文档 [product-design.md](../../docs/product-design.md)（v2.0，`D-01`–`D-11`），交付 MVP 1.0 第三个特性切片：服务端高德 Web 服务 API 限流补全队列与 `GeoEnrichmentCache` 持久化缓存、无 Key 降级估算与人工微调机制、标准化 CSV/Excel 模板下载与幂等 Upsert 批量导入（含异构坐标纠偏）、全库 JSON / SQLite `.db` 备份导出，以及双端响应式 `/data` 数据中心页面。

> **范围边界说明**：本切片聚焦“地理/通勤/POI 数据增强与缓存管理”以及“表格导入与全库导出”。粘贴文本解析（本地正则解析器 + 可选 OpenAI 兼容大模型提取 + Diff 预览确认入库）属于 `004-paste-text-parser`；房源级台账、挂牌调价追踪与二手房复杂税费/组合贷精算属于 Phase 3。本切片严禁引入 `LLM_API_KEY`、`LLM_BASE_URL`、粘贴文本解析实现或 Phase 3 税费逻辑；`/data` 页面仅为 `004` 保留轻量说明卡片占位。

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 高德 Web 服务限流补全、缓存复用与无 Key 优雅降级 (Priority: P1)

作为购房决策者，当我在 `/profile` 设定或修改了 1–2 个工作地后，我希望在 `/data` 一键触发“通勤与周边 POI 补全”：若本地已配置 `AMAP_WEB_SERVICE_KEY`，系统在服务端通过限流队列（`QPS ≤ 2`）调用高德 Web 服务 API 获取各板块及标杆小区的早高峰通勤耗时、最近地铁站步行距离（含换乘线数）与周边商超/三甲医院/公园 POI 便利度，并将结果持久化到 `geo_enrichment_cache`（标记 `source = "amap"`）；同一工作地配置再次触发时直接命中本地缓存不发外网请求；若未配置高德服务端 Key（或高德配额耗尽/离线），系统平滑降级为基于坐标距离的本地估算（标记 `source = "fallback"`），并允许我对任意板块/标杆小区手动修正通勤、地铁或 POI 指标（标记 `source = "manual"`），且修正后立即反映到看板与对比页评分中。

**Why this priority**: 消除“修改工作地后通勤缺失”与“仅依赖静态种子估算”的核心缺口，让北京早高峰真实通勤与地铁步行距离驱动评分，同时通过强缓存保护个人开发者有限的高德日配额并守住无 Key 可用红线。

**Independent Test**:
1. 在配置 `AMAP_WEB_SERVICE_KEY`（或单元/集成测试注入 Mock 高德客户端）的环境下，针对当前画像触发批量补全，验证请求速率不超过 `QPS ≤ 2`、结果写入 `geo_enrichment_cache` 且 `source = "amap"`、看板与 `/plates/[id]` 立即显示“高德实测”徽章与最新通勤/地铁/POI 分值；不改工作地再次点击补全，验证外网请求次数为 `0`。
2. 清空 `AMAP_WEB_SERVICE_KEY` 后更换工作地再触发补全，验证零外网请求、正确产出 `source = "fallback"` 估算记录；对单小区执行人工修正后，验证 `source = "manual"` 生效且默认不会被后续批量补全覆盖。

**Acceptance Scenarios**:

1. **Given** `.env.local` 已配置有效 `AMAP_WEB_SERVICE_KEY` 且当前 `UserProfile` 配置了 1–2 个工作地（含 `transit` 或 `driving` 模式），**When** 用户在 `/data` 点击“补全缺失/估算项”（可选择单个行政区、指定板块或全量），**Then** 服务端按 `QPS ≤ 2` 限流依次请求高德 Web 服务（工作日早高峰公交/驾车路径规划、最近地铁站检索与步行距离、周边 1km 商超/菜场与 3km/30分钟三甲医院与 1.5km 公园 POI），持久化写入 `geo_enrichment_cache`（`source = "amap"`，绑定当前 `workplace_hash` 与当前 `profile.workplaces[].id`），并返回本批统计（新增/更新、缓存跳过、失败与降级数量）。
2. **Given** 当前 `workplace_hash` 对应的板块与标杆小区已存在 `source = "amap"` 缓存，**When** 用户不修改工作地而再次点击默认补全（未勾选强制刷新），**Then** 服务端全部命中本地缓存跳过，发起的高德外网请求次数严格为 `0`，页面清晰告知“已全部命中本地缓存，无需消耗配额”。
3. **Given** 用户在 `/profile` 修改了工作地坐标或出行方式（导致 `workplace_hash` 变化），**When** 用户前往 `/data` 查看地理补全状态，**Then** 页面显示当前 `workplace_hash` 的缓存覆盖率（如 `0 / 69`）与“工作地已变更，建议执行补全”提示，且此前旧 `workplace_hash` 的缓存行仍保留在库中以便切回原工作地时零成本复用。
4. **Given** 未配置 `AMAP_WEB_SERVICE_KEY`（无 Key 环境），**When** 用户打开 `/data` 并触发“生成/刷新本地估算”，**Then** 页面顶部清晰标注“无 Key 降级模式”，服务端不发起任何外网请求，使用内置 GCJ-02 距离与速度基线为缺失标的生成 `source = "fallback"` 缓存记录，同时支持用户在页面内手动修改任意标的的通勤分钟数、最近地铁站与步行距离、以及 POI 便利星级，保存为 `source = "manual"`。
5. **Given** 某标杆小区已被用户手工校准并保存为 `source = "manual"`，**When** 后续在有 Key 环境下执行批量高德补全（未显式勾选“覆盖人工修正项”），**Then** 系统自动跳过该 `manual` 记录，不覆盖用户已核定数据，并在结果摘要中列出跳过原因。

---

### User Story 2 - CSV / Excel 标准化模板下载与幂等 Upsert 批量导入 (Priority: P1)

作为购房决策者，当我在表格里整理了一批新的北京板块或标杆小区数据（如均价更新、新发现的次新小区、学区卡片与避坑标签）时，我希望在 `/data` 下载标准的 `plates` 和 `communities` 模板（支持 `.csv` 与 `.xlsx`），填写后上传导入：系统先展示校验与变更预览（新增几条、更新几条、哪几行有错误），确认导入后按唯一键（板块按 `行政区 + 板块名`，小区按 `所属板块 + 小区名`）执行幂等 Upsert，自动将外部 `wgs84` / `bd09` 坐标纠偏转换为 `gcj02`，且绝不清空或覆盖既有小区的地理缓存（`geo_enrichment_cache`）、看房笔记（`viewing_notes`）以及本次表格留空的已有属性。

**Why this priority**: 批量维护十几个板块、数十个标杆小区时，逐条点表单效率过低；标准化的幂等表格导入是保持个人买房库长期更新的关键零摩擦通道（宪法原则 V）。

**Independent Test**: 下载 `communities` 标准 CSV 与 Excel 模板，构造包含“新增小区 + 已有小区仅改均价（其余列留空） + 含 WGS-84 坐标小区 + 1 行非法均价”的测试文件上传：验证预览阶段精准标出行号级错误；修正后执行导入，验证重复导入同一文件 2 次结果完全幂等，既有 `geo_enrichment_cache`、既有 `school_card`/`quality_scores` 及 `viewing_notes` 零丢失，且 WGS-84 坐标已转换为合法北京 GCJ-02 坐标入库。

**Acceptance Scenarios**:

1. **Given** 用户打开 `/data` 的“CSV / Excel 批量导入”面板，**When** 点击下载板块模板或标杆小区模板（可选 `.csv` UTF-8 BOM 或 `.xlsx`），**Then** 浏览器立即下载包含规范表头、字段说明与 1–2 行北京示例数据的模板文件，Excel 打开无中文乱码。
2. **Given** 用户上传一个合法的 `communities` CSV 或 Excel 文件，其中某小区仅填写了极简 3 项必填（`name`、`plate_name`/`plate_id`、`avg_price_sqm`），**When** 系统执行预检并由用户确认导入，**Then** 新小区以 `data_source = "import"` 成功写入 SQLite，缺失项保持 `null`（不填假值、不记 0 分），在 `/` 看板和 `/plates/[id]` 立即可见并参与评分与低置信度提示。
3. **Given** 本地库中“望京·融科橄榄城”已存在 `geo_enrichment_cache`、`school_card`、`quality_scores` 与 `viewing_notes`，**When** 用户上传一份只包含 `plate_name="望京"`, `name="融科橄榄城"`, `avg_price_sqm=96000`（其余可选列为空）的表格并重复导入两次，**Then** 两次导入均命中唯一键更新 `avg_price_sqm`（无重复记录生成），原有的 `geo_enrichment_cache`、`school_card`、`quality_scores`、`pitfall_tags` 与 `viewing_notes` 全部完好保留。
4. **Given** 用户上传的表格中包含 `coord_system = "wgs84"` 或 `"bd09"` 的外部坐标，**When** 系统解析预处理该行，**Then** 服务端显式将其转换为 `gcj02` 坐标系并校验转换后坐标处于北京有效区间（`lng ∈ [115.4, 117.6]`、`lat ∈ [39.4, 41.1]`），入库时 `coord_system` 统一写入 `"gcj02"`，并在预览摘要中提示已自动完成坐标纠偏。
5. **Given** 上传文件存在格式或业务错误（如缺少必填列、引用了不存在的板块/行政区、均价 `<= 0`、坐标超出北京范围、星级超出 `1–5` 或填写了主观星级但未填 `rationale`），**When** 用户上传文件触发校验，**Then** 系统返回逐行错误清单（包含行号、字段名、错误原因中文提示），阻止写入错误行，不产生脏数据。

---

### User Story 3 - 全库备份导出与当前台账表格导出 (Priority: P2)

作为 Local-First 用户，我希望随时在 `/data` 一键导出完整的数据备份——包括结构化全库 JSON 文件（含全部数据表与元信息）和可直接拷贝归档的完整一致性 SQLite `.db` 数据库文件——同时也支持将当前数据库中的板块与标杆小区导出为标准 CSV，方便用 Excel 批量调价后再导回系统。

**Why this priority**: 单文件本地优先应用的数据主权与防误操作底线：一键完整备份让用户在批量导入或迁往云端 ECS 前零心理负担。

**Independent Test**: 在 `/data` 分别点击“导出全库 JSON”、“导出 SQLite 备份 (.db)”与“导出小区 CSV”：验证 JSON 包含全部 7 张核心表及导出时间/版本元数据且可解析；验证下载的 `.db` 文件能被 `sqlite3` 正常打开且表行数与运行库一致（即使在 WAL 模式下）；验证导出的 CSV 可直接重新上传并通过幂等导入校验。

**Acceptance Scenarios**:

1. **Given** 本地 SQLite 数据库包含用户修改过的画像、板块、标杆小区与地理缓存，**When** 用户在 `/data` 点击“导出全库 JSON 备份”，**Then** 服务端生成带时间戳文件名的 JSON 文件（如 `house-backup-YYYYMMDD-HHmmss.json`），内含 `schemaVersion`、`exportedAt` 及 `districts`、`plates`、`communities`、`userProfiles`、`geoEnrichmentCache`、`listings`、`viewingNotes` 完整数据，且绝不包含任何 `.env.local` 环境变量或密钥。
2. **Given** 运行中的数据库处于 SQLite WAL 模式，**When** 用户点击“导出 SQLite 数据库 (.db)”，**Then** 服务端先生成独立的一致性快照文件（如通过 SQLite 在线备份 / `VACUUM INTO`），以二进制流返回下载并在响应结束后清理临时文件，确保下载的 `.db` 文件独立完整、不缺失近期写入事务且不锁死运行库。
3. **Given** 用户希望批量更新全部标杆小区的最新挂牌均价，**When** 用户点击“导出当前板块 CSV”或“导出当前标杆小区 CSV”，**Then** 导出的 CSV 与系统导入模板列结构完全兼容（带 UTF-8 BOM），用户仅修改几行均价后可直接上传完成幂等 Upsert。

---

### User Story 4 - 双端响应式 `/data` 数据中心与画像工作地地理编码辅助 (Priority: P2)

作为同时在电脑端整理数据、在手机端实地踩盘微调信息的购房者，我希望 `/data` 页面取代 `002` 的占位页，在 PC 桌面端（`≥ 1024px`）与移动端（`375px–430px`）均能清晰查看地理能力状态、触发缓存补全、手工校准单条通勤/地铁指标、上传导入表格和导出备份（零整页横向溢出）；同时，在有高德服务端 Key 时，`/profile` 页面新增/编辑工作地可支持输入北京地址关键词直接调用服务端地理编码拿到精确 GCJ-02 坐标（无 Key 时无缝保持 `002` 既有的北京热门商圈快选与手动经纬度输入）。

**Why this priority**: 将 `003` 的全部后台能力收口到统一、易用且双端兼容的工作台界面，并补齐 `/profile` 工作地输入的最后一公里体验（产品文档 §5.2）。

**Independent Test**: 在 PC（`1440×900`）与移动端（`390×844`）分别打开 `/data` 与 `/profile`：验证 `/data` 无横向溢出，模式徽章（增强模式 / 无 Key 降级模式）准确且不泄露 Key；移动端可完整完成手动微调通勤、展开导入校验结果及触发导出；`/profile` 在有 Key 与无 Key 环境下均可流畅设定工作地。

**Acceptance Scenarios**:

1. **Given** 用户在 PC 桌面端（`≥ 1024px`）访问 `/data`，**When** 页面加载完成，**Then** 顶部显示当前服务能力状态卡片（`高德 Web 服务增强模式` 或 `无 Key 降级模式`、当前 `workplace_hash` 缓存覆盖率与最后更新时间），下方以清晰分栏/标签页组织“地理与通勤补全”、“CSV / Excel 导入”、“全库备份与导出”三个功能区，以及面向 `004` 的“粘贴文本解析（即将上线）”轻量占位说明卡片。
2. **Given** 用户在移动端视口（`375px–430px`）访问 `/data`，**When** 浏览各个卡片、查看导入错误明细表或打开单条地理数据手动编辑抽屉，**Then** 所有区块垂直堆叠自适应，导入预览/错误列表在容器内安全换行或局部滚动，手动微调表单使用 `Vaul` 底部抽屉呈现，整页水平溢出（`scrollWidth > clientWidth`）严格为 `0`。
3. **Given** 用户在 `/profile` 编辑工作地且服务端已配置 `AMAP_WEB_SERVICE_KEY`，**When** 输入北京办公地址关键词（如“朝阳区阜通东大街望京SOHO”）并点击“地理编码定位”，**Then** 服务端调用高德地理编码接口返回最多 5 个北京范围内的 GCJ-02 候选地址供点选回填经纬度；若未配置 Key 或调用失败，则显示温和提示并保留北京热门商圈快选与手动经纬度输入。

---

### Edge Cases

- **高德服务端配额耗尽、限流或网络异常**：当高德 Web 服务返回 `DAILY_QUERY_OVER_LIMIT`、`CUQPS_HAS_EXCEEDED_THE_LIMIT`、`INVALID_USER_KEY` 或网络超时时，队列必须立即捕获并按单条容错处理：若属于配额/Key 无效类全局错误应提前中止剩余外网调用以节省时间，已成功写入的标的保留其 `amap` 缓存，未完成标的保留原缓存（或用户可选择降级估算），绝不清空有效缓存或导致整页崩溃。
- **小区缺失自有经纬度时的地理补全**：对于极简录入（仅填名称、板块、均价，未填 `lng`/`lat`）的标杆小区，执行地理补全时必须回退使用其所属板块的 `center_lng`/`center_lat` 进行通勤与 POI 测算，并在该条缓存说明中注明“使用所属板块中心坐标测算”，防止空坐标报错。
- **双人工作地与 `workplaceId` 映射**：`UserProfile.workplaces` 支持 1–2 个工作地，且 `workplace_hash` 按地点坐标与出行方式生成而与权重无关。地理补全写入 `commute_result.workplaces` 时必须按当前画像每个工作地的 `id` 记录各自耗时（若工作地为 `driving` 模式走驾车规划，为 `transit` 模式走工作日早高峰公交/地铁综合规划），确保 `001` 评分引擎 `metrics.ts` 精确匹配计算。
- **重复并发触发批量补全**：若用户在上一批地理补全尚未结束时再次点击补全按钮，服务端与前端需具备防重入锁（如返回 `409 ENRICHMENT_IN_PROGRESS` 并禁用重复提交按钮），避免双队列叠加突破 `QPS ≤ 2` 限流红线。
- **CSV 编码、分隔符与空行容错**：导入器必须兼容带 UTF-8 BOM（`\uFEFF`）与无 BOM 的 CSV、`\r\n` 与 `\n` 换行、字段内包含逗号与双引号转义，以及 `.xlsx` 工作簿的空尾行；空行自动跳过，不误报为格式错误。
- **文件大小与非法文件防护**：上传非 `.csv` / `.xlsx` 扩展名、损坏文件或超过合理上限（如 5 MB / 2,000 行）的表格时，服务端返回规范 `400 VALIDATION_ERROR` 中文错误提示，不消耗过多内存。
- **同名大小写/前后空白规范化**：导入时对 `name`、`plate_name`、`district_name` 自动执行首尾 `trim()`，避免因尾部空格导致唯一键失配产生重复小区。
- **导入时不破坏主观依据约束与既有人工标注**：当 CSV 导入仅填写主观星级但未填写 `rationale` 时必须拦截报错；当更新已有小区且 CSV 中某可选列为空单元格时，必须保留数据库原值（不覆写为 `null`），仅当导入列提供了有效新值时才更新该字段；同时支持用显式标记（如 `NONE` / `无硬伤`）将 `pitfall_tags` 设为 `[]`（已确认无硬伤），与留空（保持原值或新建时为 `null` 未采集）清晰区分。
- **敏感密钥绝不泄露**：所有 `/api/geo/*` 与 `/api/io/*` 响应体、错误日志与导出备份文件严禁包含 `AMAP_WEB_SERVICE_KEY` 原文或拼接了 `key=` 参数的高德上游完整 URL。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 系统 MUST 在服务端提供高德 Web 服务能力检测与状态接口（`GET /api/geo/status`），返回当前模式（`"amap"` 增强模式或 `"fallback"` 无 Key 降级模式，绝不返回真实 Key）、当前 `UserProfile` 的 `workplace_hash`、总标的数量（板块 + 标杆小区）以及按 `source`（`amap` / `fallback` / `manual` / 缺失）统计的缓存覆盖明细。
- **FR-002**: 系统 MUST 在服务端实现受限流的地理补全执行器与队列（`POST /api/geo/enrich`），严格限制对高德 Web 服务的出站请求速率不超过 **`QPS ≤ 2`**（串行/令牌桶间隔控制），并具备单进程防并发重入保护（运行中重复触发返回 `409`）。
- **FR-003**: 在已配置 `AMAP_WEB_SERVICE_KEY` 的增强模式下，补全执行器 MUST 为每个目标标的（板块中心或标杆小区坐标，小区无坐标时回退板块中心）调用高德 Web 服务获取：
  1. **早高峰通勤耗时**（`commute_result`）：根据画像每个工作地的 `mode`（`transit` 采用北京工作日早高峰约 `08:30` 公交/地铁路径规划，`driving` 采用驾车路径规划）写入 `{ workplaceId, minutes }`；
  2. **最近地铁站步行距离**（`nearest_metro`）：检索周边地铁站并结合步行路径或精确距离写入 `{ stationName, distanceMeters, lines }`（尽可能识别换乘线路数）；
  3. **周边综合 POI 便利度**（`poi_summary`）：检索 1km 商超/菜场、3km（约 30 分钟可达）三甲/综合医院、1.5km 公园绿地，按透明确定性规则换算为 `convenienceStars (1–5)` 与可解释 `notes`（并可附带结构化计数元数据，向后兼容 `001` 评分引擎 `PoiSummary` 契约）。
- **FR-004**: 补全结果 MUST 按唯一键 `(target_type, target_id, workplace_hash)` 幂等 Upsert 至 `geo_enrichment_cache` 表并更新 `fetched_at`；当同一 `workplace_hash` 已存在 `source = "amap"` 或 `"manual"` 缓存且未勾选强制刷新时，MUST 直接命中本地缓存跳过、不发起外网请求；勾选强制刷新时默认跳过 `source = "manual"` 记录，除非用户显式勾选 `overwriteManual = true`。
- **FR-005**: 在未配置 `AMAP_WEB_SERVICE_KEY`（无 Key 降级模式）或用户显式选择“本地估算降级”时，系统 MUST 零外网请求运行，依据 GCJ-02 球面距离与北京常规通勤/步行估算基线为缺失标的生成 `source = "fallback"` 缓存记录，且绝不覆写已有的 `amap` 或 `manual` 记录。
- **FR-006**: 系统 MUST 提供人工地理校准接口（`PATCH /api/geo/manual`），允许用户针对任意板块或标杆小区在当前 `workplace_hash` 下手动设置或微调通勤分钟数、最近地铁站（名称、步行距离、线路数）及 POI 便利星级与备注，经 Zod 校验后写入 `geo_enrichment_cache` 并标记 `source = "manual"`，立即生效于后续评分计算。
- **FR-007**: 系统 MUST 提供可选的北京地址地理编码接口（`GET /api/geo/geocode?q=...`）：配置 `AMAP_WEB_SERVICE_KEY` 时在服务端代理调用高德北京地理编码/POI 检索返回最多 5 条 GCJ-02 候选坐标供 `/profile` 工作地快速填充；未配置 Key 时返回规范降级状态（不报错崩溃），`/profile` 保持既有热门商圈快选与手动坐标输入可用。
- **FR-008**: 系统 MUST 提供标准化的 CSV（UTF-8 BOM）与 Excel（`.xlsx`）模板下载接口（`GET /api/io/templates/[entity]`，支持 `plates` 与 `communities`），模板包含清晰中文/标准列名与合法北京示范行。
- **FR-009**: 系统 MUST 提供 CSV / Excel 批量导入的预检与执行接口（`POST /api/io/import`，支持 `dryRun: true` 校验预览与 `dryRun: false` 事务入库），解析 `.csv`（PapaParse）与 `.xlsx`（SheetJS `xlsx`），返回逐行校验错误（行号、字段、中文原因）与新增/更新/跳过统计摘要。
- **FR-010**: 批量导入 MUST 严格执行按唯一键幂等 Upsert（`plates` 按 `district + name`，`communities` 按 `plate + name`）：
  1. 新增标杆小区坚持**极简 3 项必填**（`name`、所属板块标识、`avg_price_sqm`），入库设置 `data_source = "import"`；
  2. 更新已有记录时采用**非破坏性合并**：表格留空的可选列不覆盖库内原有非空字段，且**严禁清空或修改既有的 `geo_enrichment_cache` 与 `viewing_notes`**；
  3. 重复导入同一文件必须保持结果完全幂等，不生成重复行。
- **FR-011**: 批量导入预处理层 MUST 实现全链路 GCJ-02 坐标系守卫与转换工具（纯函数模块，支持 `wgs84 -> gcj02` 与 `bd09 -> gcj02` 数学纠偏转换）：当导入行声明 `coord_system` 为 `wgs84` 或 `bd09` 时显式转换为 `gcj02`，随后统一校验经纬度处于北京合法范围（`lng ∈ [115.4, 117.6]`、`lat ∈ [39.4, 41.1]`），入库 `coord_system` 恒为 `"gcj02"`；越界或不支持的坐标系必须以行级错误拒绝。
- **FR-012**: 系统 MUST 提供三种数据导出接口：
  1. `GET /api/io/export/json`：导出包含 `schemaVersion`、`exportedAt` 与全部 7 张表数据的完整 JSON 备份（过滤任何环境变量/密钥）；
  2. `GET /api/io/export/sqlite`：通过 SQLite 在线一致性快照机制（兼容 WAL 模式）生成并流式下载独立完整的 `.db` 备份文件，随后清理临时文件；
  3. `GET /api/io/export/csv/[entity]`：将当前库内 `plates` 或 `communities` 导出为与导入模板完全兼容的 UTF-8 BOM CSV 文件。
- **FR-013**: 系统 MUST 将 `/data` 路由从 `002` 占位页升级为完整的双端响应式“数据中心”工作台（PC `≥ 1024px` 与移动端 `375px–430px` 单栈实现，使用 `Tailwind CSS + shadcn/ui + Vaul`，零整页横向溢出），集成：地理补全状态与触发面板、单条地理数据手动微调表单/抽屉、CSV/Excel 模板下载与预览导入流、全库 JSON / `.db` / CSV 一键导出区，以及 `004` 粘贴文本解析预留说明卡。
- **FR-014**: 所有新增 API Route MUST 沿用 `002` 统一的 `AppError` JSON 错误响应规范与 HTTP 状态码映射（`400`/`404`/`409`/`502` 等），并在任意高德网络错误中剥离敏感参数后输出可读中文提示。
- **FR-015**: 服务端范围守卫测试（`tests/unit/constitution-guards.test.ts`）MUST 随 `003` 范围演进同步更新：允许 `003` 限定的高德 Web 服务客户端（`AMAP_WEB_SERVICE_KEY` 与受控 `fetch`）及 CSV/Excel 解析库（`xlsx`、`papaparse`）位于指定服务端模块中，同时继续严格拦截 `004`（`LLM_API_KEY`、`LLM_BASE_URL`、`parsePastedText`）、Phase 3（二手房税费精算）及疑似硬编码密钥（`sk-...`）。
- **FR-016**: 核心确定性逻辑 MUST 具备完备的自动化单元与集成测试：坐标转换（`wgs84`/`bd09` → `gcj02` 及北京边界校验）、高德响应解析与 POI 综合星级换算、限流队列（`QPS ≤ 2`）与缓存命中零外网调用、`manual` 保护与错误降级、CSV/Excel 幂等 Upsert（验证不丢失 `geo_enrichment_cache` 与 `viewing_notes` 及留空列不覆盖）、全库 JSON 与 SQLite `.db` 一致性导出，以及新增 API Route 集成测试。

### Key Entities & Interfaces

- **地理补全缓存（复用 `GeoEnrichmentCache` 表，无需破坏性改表）**：
  - 唯一键 `(targetType, targetId, workplaceHash)`，`source ∈ {'amap', 'fallback', 'manual'}`；
  - `PoiSummary` 向后兼容扩展：保持 `convenienceStars: 1|2|3|4|5` 与 `notes?: string`，可选附带结构化计数 `counts?: { commercial1km: number; hospital3km: number; park1500m: number }`，供 `/plates/[id]` 拆解树与 `/data` 透明展示。
- **地理补全 API 契约**：
  - `GET /api/geo/status`：返回 `{ mode: "amap" | "fallback", hasWebServiceKey: boolean, workplaceHash: string, counts: { total, amap, fallback, manual, missing }, inProgress: boolean, lastFetchedAt: number | null }`；
  - `POST /api/geo/enrich`：入参 `{ scope?: "all" | "missing_or_fallback" | "plate", plateId?: string, forceRefresh?: boolean, overwriteManual?: boolean, mode?: "auto" | "fallback_only" }`，返回逐项汇总 `EnrichmentRunResult`（`requested`, `enriched`, `skippedCache`, `skippedManual`, `fallbackGenerated`, `failed`, `items[]`）；
  - `PATCH /api/geo/manual`：入参 `{ targetType: "plate" | "community", targetId: string, commuteResult?, nearestMetro?, poiSummary? }`，写入当前 `workplace_hash` 的 `manual` 缓存；
  - `GET /api/geo/geocode?q=<keyword>`：可选高德地理编码候选列表（无 Key 时返回 `{ mode: "fallback", results: [] }`）。
- **导入导出 API 契约**：
  - `GET /api/io/templates/[entity]`（`entity ∈ {"plates", "communities"}`，`?format=csv|xlsx`）；
  - `POST /api/io/import`（`multipart/form-data`，含 `entity`、`file`、`dryRun`）：返回 `ImportPreviewResult` / `ImportCommitResult`（`totalRows`, `validRows`, `createdCount`, `updatedCount`, `unchangedCount`, `coordConvertedCount`, `errors: Array<{ row: number; field: string; message: string }>`）；
  - `GET /api/io/export/json`、`GET /api/io/export/sqlite`、`GET /api/io/export/csv/[entity]`。
- **坐标系转换纯函数模块（`coord-transform`）**：
  - 提供 `wgs84ToGcj02(lng, lat)`、`bd09ToGcj02(lng, lat)`、`normalizeToBeijingGcj02(lng, lat, coordSystem)` 及 Haversine 球面距离计算（供无 Key 降级估算复用）。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 在配置 `AMAP_WEB_SERVICE_KEY`（或集成测试 Mock 高德客户端）时，批量补全严格遵守 `QPS ≤ 2` 限流约束；针对相同 `workplace_hash` 第二次执行默认补全时，缓存命中率达到 **100%** 且外网请求数为 **0**。
- **SC-002**: 在清空 `.env.local` 全部环境变量的无 Key 环境下，`/data` 全部功能（降级估算生成、手工校准通勤/地铁/POI、CSV/Excel 模板下载与导入、JSON/SQLite/CSV 导出）均可 **100%** 正常运行，零白屏、零外网请求失败阻塞。
- **SC-003**: 将包含 10+ 条板块或标杆小区的 CSV/Excel 文件连续导入两次，数据库总行数保持完全一致（幂等率 **100%**），且既有 `geo_enrichment_cache`、`viewing_notes` 及未在导入表中覆盖的已有字段丢失数为 **0**。
- **SC-004**: 导入含 `wgs84` 与 `bd09` 坐标的测试数据后，入库 `coord_system` 100% 为 `"gcj02"`，纠偏误差与标准火星坐标算法偏差 `< 5 米`，越界坐标拦截率 **100%**。
- **SC-005**: 一键导出的 JSON 备份包含全部 7 张表且与实时库记录数 100% 一致；一键导出的 SQLite `.db` 文件在 WAL 活跃写入后仍可被独立打开并通过 `PRAGMA integrity_check = ok` 校验。
- **SC-006**: 在 PC 桌面端（`1440×900`）与移动端（`375×667`、`390×844`）视口下验证 `/data` 与更新后的 `/profile`，整页水平溢出（`scrollWidth > clientWidth`）均为 **0**，移动端 `Vaul` 抽屉与表格导入导出全流程可完整操作。
- **SC-007**: `npm run typecheck`、`npm run test`（包含 `001`/`002` 既有全部 158 条测试及 `003` 新增单测/集成测试）与 `npm run build`（`next build --webpack`）全部 100% 通过。

## Assumptions

- 沿用 `001` 既有 SQLite Schema（`data/house.db`，WAL 模式），`003` 无需新增破坏性数据库表结构；`PoiSummary` JSON 字段的扩展保持完全向后兼容，旧有 `001` 种子数据无需迁移即可正常读取。
- 高德 Web 服务 API 使用环境变量 `AMAP_WEB_SERVICE_KEY`（仅在 Next.js 服务端读取，绝不添加 `NEXT_PUBLIC_` 前缀），调用范围限定为高德公开标准的地理编码、路径规划（公交/驾车/步行）及周边 POI 搜索接口。
- 面向单人本地工作台规模（约 18–40 个板块、50–200 个标杆小区），批量补全在 `QPS ≤ 2` 限流下可通过分板块/按需补全在可接受时间内同步或流式完成，无需引入 Redis、外部消息队列或独立后台 Worker 进程（符合宪章原则 I）。
- 导入操作默认采用“预检（`dryRun = true`）展示错误与统计 → 用户点击确认入库（`dryRun = false`）”两步体验；若文件存在任一行校验错误，默认阻止入库直至用户修正，避免静默跳过造成数据不一致。
- 全库 JSON / `.db` 备份导出聚焦“导出归档与迁移”；在线从 `.db` 文件一键覆写当前运行库存在并发句柄与安全风险，本切片暂不提供网页端“上传 `.db` 覆盖当前库”（用户可停服后直接替换 `data/house.db` 恢复），表单级数据回导统一走标准化 CSV/Excel 幂等 Upsert。
