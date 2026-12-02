# 003 实施计划：高德地理增强、缓存队列与 CSV/Excel/全库导入导出

**Feature Branch**: `003-geo-enrichment-and-io`（自 `002-plate-map-and-compare` / `e0d347e` 切出，含 001+002 全部代码）
**Spec**: [spec.md](./spec.md) | **Constitution**: v1.1.1 | **Status**: Implemented
**Scope**: 仅 003；不实现 004 粘贴解析与 Phase 3 房源/税费。

## 0. 范围与前置结论

- 保留 001 的 7 张表与 5 维 × 12 指标评分引擎，**不新增破坏性迁移**；仅扩展 JSON 载荷类型。
- 高德 Web 服务 Key 仅从服务端环境变量 `AMAP_WEB_SERVICE_KEY` 读取；无 Key 时所有功能降级可用。
- 前端唯一新增页面为完整版 `/data`；`/profile` 仅增量接入地理编码候选。
- 解析依赖限定在 `src/server/io/**`；高德网络请求限定在 `src/server/amap/**`，由宪章守卫测试白名单约束。
- 现有测试基线为 **37 文件 / 156 条**（spec SC-007 的 158 为旧估算，以仓库实测为准）。

## 1. 技术上下文

| 项 | 决策 |
| :--- | :--- |
| 运行时 | Next.js 16 App Router + React 19 + TypeScript；`npm run build` = `next build --webpack` |
| 数据 | SQLite `data/house.db`（WAL）+ Drizzle + `better-sqlite3`；不引入 Redis/Worker/外部 DB |
| 地图/UI | 复用 002 的 shadcn/ui + Radix + Vaul + Tailwind；图表复用 ECharts |
| 高德 | 服务端 `fetch` 调用 Web 服务 v3：路径规划、步行、周边 POI、Place 文本检索 |
| 导入导出 | PapaParse（CSV）+ SheetJS `xlsx`（.xlsx），仅服务端；新增依赖 `papaparse`、`xlsx`、`@types/papaparse` |
| 坐标 | 入库始终 GCJ-02；纯函数转换 WGS-84/BD-09 → GCJ-02，并校验北京边界 |
| 新 API | `AppError` + `handle*(request, db)` + 002 统一 JSON 响应；新增 409/502 映射 |

## 2. Constitution Check（原则 I–VII）

| 原则 | 结论 | 落地证据 |
| :--- | :--- | :--- |
| I. Local-First / 零 Key | 通过 | 无 Key 走 `fallback` 估算；无 Key 时导入/导出/手工校准全部可用；不引入外部服务或队列；Key 只在服务端读取。 |
| II. GCJ-02 一致性 | 通过 | 高德返回 GCJ-02；导入层显式转换 WGS-84/BD-09，转换后校验 `lng ∈ [115.4,117.6]`、`lat ∈ [39.4,41.1]`，入库恒写 `gcj02`。 |
| III. 可解释评分 | 通过 | 不改变评分/硬门槛算法；补全只填充既有 `GeoCachePayload`；缺失仍剔除分母并影响 Confidence；POI 星级规则透明可下钻。 |
| IV. 双层锚点 / 北京保真 | 通过 | 板块与标杆小区分别补全；小区无坐标回退板块中心并在载荷标注；不引入学校关系表或税费精算。 |
| V. 零摩擦 / 人机闸门 | 通过 | 小区仍坚持 3 项必填；导入先 `dryRun` 预览再事务提交；幂等 Upsert；绝不触碰 `geo_enrichment_cache` 与 `viewing_notes`。 |
| VI. SDD / 测试门禁 | 通过 | 本切片先 Plan/Tasks；坐标、限流、缓存、导入合并、导出快照均有单测/集成测试；最终全量门禁。 |
| VII. 双端响应式 | 通过 | `/data` 单栈适配 PC ≥1024 与 375–430；移动端手工校准用 Vaul 抽屉；表格局部滚动；浏览器视口验收。 |

## 3. 架构与数据流

1. **补全**：`GET /api/geo/status` 读取当前画像 `workplaceHash` → 目标清单（板块中心 + 标杆小区）与覆盖统计。
2. `POST /api/geo/enrich` 获取单进程运行锁 → 逐目标判断缓存/`manual` 保护 → 有 Key 时经全局 500ms 间隔限流器调用高德并 Upsert `geo_enrichment_cache`；无 Key 时生成 `fallback`。
3. **即时生效**：评分服务每次请求按 `(targetType,targetId,workplaceHash)` 读缓存，无需额外失效通知；看板/对比/详情刷新即显示新来源。
4. **导入**：multipart 上传 → 大小/扩展名/行数/表头校验 → 解析 CSV/XLSX → 行级校验与引用解析 → `dryRun` 返回预览；确认后在单个 SQLite 事务内按唯一键非破坏合并。
5. **导出**：JSON 直接读取 7 表；SQLite 用在线快照生成独立临时 `.db`；CSV 复用导入列定义，保证可回导。

## 4. 核心模块与文件清单

### 4.1 共享契约与纯逻辑（无网络、无解析依赖）

- `src/lib/geo/contracts.ts`：`GeoStatusResponse`、`EnrichmentRequest/Result`、`ManualGeoPatch`、`GeocodeResult`、目标状态 DTO。
- `src/lib/geo/coord-transform.ts`：`wgs84ToGcj02`、`bd09ToGcj02`、`normalizeToBeijingGcj02`、北京边界守卫。
- `src/lib/geo/haversine.ts`：GCJ-02 球面距离。
- `src/lib/geo/fallback-estimator.ts`：公交/驾车基线与逐工作地分钟估算。
- `src/lib/geo/poi-rating.ts`：POI 计数 → `1–5` 星透明阈值与 notes。
- `src/lib/io/contracts.ts`：导入预览/提交、模板、导出 DTO。
- `src/lib/io/columns.ts`：plates/communities 稳定列定义、表头别名、空值/标签规范化。
- `src/lib/scoring/types.ts`（增量）：`PoiSummary.counts?`；`CommuteResult` 可选 `origin?: { source: "community" | "plate_center"; note?: string }`。
- `src/lib/validation/geo-enrichment.ts`、`src/lib/validation/io.ts`：Zod 入参与行级校验。

### 4.2 高德服务端（唯一允许外网与 Key 的边界）

- `src/server/amap/config.ts`：读取/判定 `AMAP_WEB_SERVICE_KEY`，永不导出 Key 值。
- `src/server/amap/rate-limiter.ts`：全局串行队列，出站间隔 `>= 500ms`（QPS ≤ 2），时钟/睡眠可注入。
- `src/server/amap/client.ts`：路径规划（公交/驾车）、步行、周边 POI、Place 文本；8s 超时、单次不重试、Key 脱敏。
- `src/server/amap/normalizers.ts`：高德响应 → `CommuteResult` / `NearestMetro` / `PoiSummary`；分钟向上取整。
- `src/server/amap/errors.ts`：配额/Key 无效/网络错误分类；全局错误中止本批外网调用。

### 4.3 业务服务与仓储

- `src/server/repositories/geo-repository.ts`（扩展）：按 `workplaceHash` 列行、覆盖计数、目标清单、`onConflictDoUpdate` Upsert、手工载荷合并。
- `src/server/services/geo-enrichment-service.ts`：目标展开、缓存/`manual` 跳过、有 Key 补全、无 Key fallback、运行锁与逐项汇总。
- `src/server/services/geo-manual-service.ts`：PATCH 校验、部分合并、写 `manual`。
- `src/server/services/geo-geocode-service.ts`：北京 Place 文本检索，过滤北京边界，最多 5 条。
- `src/server/io/csv.ts` / `src/server/io/xlsx.ts`：PapaParse / SheetJS 解析与模板/导出序列化。
- `src/server/io/merge.ts`：非破坏合并、嵌套 `schoolCard`/`qualityScores`/`potentialScores` 合并、`NONE`/`无硬伤` 语义。
- `src/server/services/data-import-service.ts`：预检、唯一键解析、事务 Upsert、变更统计。
- `src/server/services/data-template-service.ts`：CSV BOM / XLSX（数据 + 字段说明 sheet）。
- `src/server/services/data-export-service.ts`：JSON 7 表、CSV 当前库导出。
- `src/server/services/sqlite-snapshot-service.ts`：WAL 一致性快照、流式读取、临时文件清理。

### 4.4 API 路由与 handler

- `src/server/http/handlers/geo.ts`：status / enrich / manual / geocode。
- `src/server/http/handlers/io.ts`：templates / import / export。
- `src/app/api/geo/{status,enrich,manual,geocode}/route.ts`
- `src/app/api/io/templates/[entity]/route.ts`
- `src/app/api/io/import/route.ts`
- `src/app/api/io/export/{json,sqlite}/route.ts`
- `src/app/api/io/export/csv/[entity]/route.ts`

### 4.5 `/data` 与 `/profile` 客户端

- `src/client/types.ts`、`src/client/api.ts`（增量）：geo/io DTO 与请求函数。
- `src/components/data/data-center-page.tsx`：三功能区 + 004 占位，PC 分栏/移动堆叠。
- `src/components/data/capability-card.tsx`：模式徽章、覆盖率、`workplaceHash` 短码、最后更新时间。
- `src/components/data/geo-enrichment-panel.tsx`、`geo-target-list.tsx`：范围选择、触发、结果摘要、逐目标来源。
- `src/components/data/manual-geo-drawer.tsx`：Vaul 抽屉，编辑通勤/地铁/POI。
- `src/components/data/import-panel.tsx`、`import-preview.tsx`：模板下载、上传、dryRun、错误清单、确认入库。
- `src/components/data/export-panel.tsx`：JSON / SQLite / CSV 一键下载。
- `src/components/data/paste-parser-placeholder.tsx`：仅 004 说明，不含解析。
- `src/components/data/use-data-center.ts`：轮询/刷新、加载与错误状态。
- `src/components/profile/geocode-picker.tsx` + `workplace-editor.tsx`（增量）：地址候选回填；无 Key 保留商圈快选。
- `src/app/data/page.tsx`：替换 002 占位页。

## 5. API 契约

### 5.1 地理

`GET /api/geo/status?includeTargets=1`

```json
{
  "mode": "amap | fallback",
  "hasWebServiceKey": true,
  "workplaceHash": "…",
  "counts": { "total": 69, "amap": 0, "fallback": 69, "manual": 0, "missing": 0 },
  "inProgress": false,
  "lastFetchedAt": 1760000000000,
  "targets": [{ "targetType": "plate", "targetId": "plate-wangjing", "name": "望京", "source": "fallback", "commuteResult": { "workplaces": [{ "workplaceId": "…", "minutes": 42 }] }, "nearestMetro": null, "poiSummary": null, "fetchedAt": 1760000000000 }]
}
```

`targets` 为 `includeTargets=1` 时的增量字段，含当前缓存载荷以支撑手调抽屉；基础字段严格保持 spec。

`POST /api/geo/enrich`

```json
{ "scope": "all | missing_or_fallback | plate", "plateId": "…", "forceRefresh": false, "overwriteManual": false, "mode": "auto | fallback_only" }
```

```json
{ "requested": 69, "enriched": 0, "skippedCache": 69, "skippedManual": 0, "fallbackGenerated": 0, "failed": 0,
  "items": [{ "targetType": "plate", "targetId": "…", "targetName": "…", "status": "enriched | skipped_cache | skipped_manual | fallback | failed", "source": "amap | fallback | manual", "coordinateSource": "community | plate_center", "warnings": [], "reason": null }] }
```

- 运行中重复触发：`409 ENRICHMENT_IN_PROGRESS`；`scope=plate` 缺 `plateId` 或不存在：`400/404`。
- 全局配额/Key 错误：立即中止剩余外网调用；已写入保留，未完成保留原缓存，汇总含脱敏 `globalError`。

`PATCH /api/geo/manual`

```json
{ "targetType": "plate | community", "targetId": "…",
  "commuteResult": { "workplaces": [{ "workplaceId": "…", "minutes": 35 }] },
  "nearestMetro": { "stationName": "…", "distanceMeters": 600, "lines": 2 },
  "poiSummary": { "convenienceStars": 4, "notes": "…", "counts": { "commercial1km": 12, "hospital3km": 2, "park1500m": 3 } } }
```

- 至少一个可编辑字段；`commuteResult` 按 `workplaceId` 与旧值合并；服务端派生 `workplaceHash`，写 `source=manual`。

`GET /api/geo/geocode?q=<2–80 字>`

```json
{ "mode": "amap | fallback", "results": [{ "name": "…", "address": "…", "lng": 116.48, "lat": 39.99 }], "warning": null }
```

- 无 Key 或上游失败均返回 200 + `mode=fallback` + 空结果 + 温和 `warning`；不阻塞画像编辑。

### 5.2 导入导出

- `GET /api/io/templates/[entity]?format=csv|xlsx`，`entity ∈ {plates, communities}`；CSV 带 BOM，XLSX 含 `数据` 与 `字段说明` sheet 及示例行。
- `POST /api/io/import`（multipart：`entity`、`file`、`dryRun`）：
  `{ totalRows, validRows, createdCount, updatedCount, unchangedCount, coordConvertedCount, errors:[{row,field,message}] }`。
  `dryRun=true` 不写库；`dryRun=false` 且任一错误 → `400 IMPORT_HAS_ERRORS`，零写入；全部通过则单事务提交。
- `GET /api/io/export/json`：`{schemaVersion, exportedAt, districts, plates, communities, userProfiles, geoEnrichmentCache, listings, viewingNotes}`。
- `GET /api/io/export/sqlite`：`application/x-sqlite3` 二进制流，文件名为 `house-backup-YYYYMMDD-HHmmss.db`。
- `GET /api/io/export/csv/[entity]`：与导入模板同列、UTF-8 BOM。
- 所有下载带 `Content-Disposition`；错误响应不含 Key、完整上游 URL 或环境变量。

## 6. 高德限流、缓存与降级策略

- **限流**：模块级单例 `RateLimiter`，任意两次实际 `fetch` 间隔 ≥ 500ms（QPS ≤ 2）；地理编码与补全共享同一队列。测试注入 `now/sleep`，不真实等待整批。
- **并发锁**：全局单飞锁 + `/status.inProgress`；重复 `enrich` 返回 409；`finally` 释放。单进程 Local-First 足够，不引入分布式锁。
- **调用预算**：每目标 ≈ 1–2 次通勤 + 2 次地铁（周边检索 + 步行）+ 3 次 POI；69 目标在 QPS ≤2 下约 3–4 分钟，前端提示预计耗时并保持按钮禁用。
- **缓存优先**：`manual` 默认永不覆盖；`amap` 默认命中即跳过；`fallback` 在增强模式下视为待升级；`forceRefresh` 才重取 `amap`，`overwriteManual=true` 才重取 `manual`。无 Key 模式绝不覆盖 `amap/manual`。
- **降级估算**：按工作地坐标做 Haversine；公交 `12 + km/18*60` 分钟、驾车 `8 + km/26*60` 分钟，向上取整；仅生成 `commuteResult`，地铁/POI 保持 `null` 以保证诚实置信度；文案标注“本地距离估算”。
- **坐标回退**：小区 `lng/lat` 缺失时使用所属板块中心，并在 `CommuteResult.origin` 记录 `plate_center` 与说明。
- **POI 规则**：1km 商超/菜场、3km 三甲医院、1.5km 公园分别取 AMap `count`；归一 `min(1, count/8)`、`min(1, count/3)`、`min(1, count/3)`，权重 45/30/25，`stars = clamp(1,5, round(1+4*score))`，notes 记录原始计数。
- **错误分类**：`DAILY_QUERY_OVER_LIMIT`、`CUQPS_HAS_EXCEEDED_THE_LIMIT`、`INVALID_USER_KEY`、`USERKEY_PLAT_NOMATCH`、`SERVICE_NOT_AVAILABLE` 视为全局错误；单项失败保留已成功字段并以 `warnings` 汇报；密钥与 URL 查询参数一律脱敏。

## 7. CSV / Excel 幂等 Upsert 与坐标纠偏边界

- **列契约**：`plates` 含 `name, district_name, center_lng, center_lat, coord_system, avg_price_sqm, industry_transit_stars, industry_transit_rationale, liquidity_supply_stars, liquidity_supply_rationale, school_*, tags`；`communities` 含 `name, plate_name, district_name?, is_benchmark, lng, lat, coord_system, avg_price_sqm, built_year, building_type, property_type, community_stars, community_rationale, plot_ratio, parking_ratio, property_fee, heating_type, school_*, pitfall_tags`。支持中文别名与英文规范名。
- **唯一键**：板块 `district_name + name`；小区 `plate_name + name`（跨区重名时要求 `district_name`）。名称 `trim()`；纯 ASCII 名称大小写不敏感匹配；同文件重复键报行级错误。
- **新建边界**：小区仅 `name + plate_name + avg_price_sqm` 必填，其余 `null`；板块需名称、行政区、中心 GCJ-02 坐标与均价。新小区 `data_source="import"`、`is_benchmark` 默认 true。
- **更新边界**：空单元格=保留原值；仅非空列更新；嵌套对象按子字段合并；`pitfall_tags` 空=保留，`NONE`/`无硬伤`=显式 `[]`；主观星级必须配对应 rationale（学校组合星级除外，schema 无 rationale）；绝不写 `geo_enrichment_cache`、`viewing_notes`，不删除行。
- **坐标纠偏**：`coord_system` 缺省按 `gcj02`；`wgs84`/`bd09` 先数学转换；转换后越界拒绝。经纬度必须成对；板块新建坐标必填；`coord_system` 入库恒 `gcj02`，预览统计 `coordConvertedCount`。
- **文件防护**：仅 `.csv`/`.xlsx`，≤5MB、≤2000 数据行；兼容 BOM、CRLF/LF、引号内逗号、空尾行；损坏/超限 `400 VALIDATION_ERROR`。
- **事务与幂等**：预检只读；确认导入用 `db.transaction`，全部行通过后逐行 Upsert；第二遍同文件 `created=updated=0`，`unchanged=N`，总行数不变。

## 8. JSON / SQLite 一致性导出

- JSON：读取 7 表原行，附 `schemaVersion="1.0"`、ISO `exportedAt`；不读取任何环境变量；文件名 `house-backup-YYYYMMDD-HHmmss.json`。
- SQLite：通过底层 better-sqlite3 句柄执行 `VACUUM INTO '<temp>'`（单事务一致性，兼容 WAL，不锁死运行库）；临时文件位于系统临时目录、随机 UUID；`Readable.toWeb` 流式返回，`after()`/流关闭时 `unlink`；文件名带时间戳。
- 验收：快照可独立打开、`PRAGMA integrity_check = ok`、7 表行数与运行库一致；JSON 行数与库一致且无 `AMAP_*`/`NEXT_PUBLIC_*`。
- CSV 导出复用第 7 节列定义与 BOM 序列化，导出文件可直接回导。

## 9. `/data` 与 `/profile` UI

- **PC**：顶部能力卡；下方三列/标签页（地理补全、导入、导出）；导入面板左右分栏（上传/预览），表格容器内部滚动；004 占位卡置底。
- **移动**：全部卡片垂直堆叠；手工校准用 Vaul 抽屉；导入错误/预览表格容器 `overflow-x-auto` + 首列 sticky；导出按钮全宽；底部导航沿用 002。
- **状态**：无 Key 显示“无 Key 降级模式”、隐藏/禁用增强触发并保留“生成本地估算”；运行中按钮禁用并显示进度/预计耗时；`manual` 行有徽章；导入先预览后确认。
- **画像**：工作地编辑增加地址关键词与“地理编码定位”；结果最多 5 条，点选回填名称/经纬度；无 Key 或失败显示提示且不清空现有输入。

## 10. 安全与宪章守卫更新

- `tests/unit/constitution-guards.test.ts`：为 `fetch` 与 `AMAP_*` 增加 **仅 `src/server/amap/**`** 白名单；为 `xlsx`/`papaparse` 增加 **仅 `src/server/io/**`** 白名单；其余目录继续全面禁止。
- 继续拦截 `LLM_API_KEY`、`LLM_BASE_URL`、`parsePastedText`/paste parser、二手房税费、`sk-...` 硬编码。
- `.env.example` 增加服务端 `AMAP_WEB_SERVICE_KEY=` 占位（空值）；不提交 `.env.local`、`data/*.db`。
- 所有 AMap 错误日志只保留 `infocode/info`，不拼接 Key。

## 11. 测试矩阵与门禁

| 层 | 覆盖 |
| :--- | :--- |
| 单元 | 坐标转换与边界；Haversine/fallback；POI 星级；限流间隔；高德响应归一化；列别名/空值/标签语义；合并规则 |
| 集成 | 缓存命中零外呼；`manual` 保护；全局错误中止；CSV/XLSX 幂等两遍、坐标纠偏、geo/notes 保留；JSON 7 表；WAL 快照 integrity |
| API | geo 四端点、409/400/404/502、无 Key 200 降级、Key 脱敏；模板/导入/三种导出、错误映射、下载头 |
| 组件 | 能力卡、补全面板、手调抽屉、导入预览错误、导出区、画像候选；无 Key 文案 |
| 端到端 | 1440×900 + 390×844 + 375×667 `/data`、`/profile`；整页 `scrollWidth <= clientWidth`；抽屉/表格局部滚动 |
| 命令 | `npm run typecheck`、`npm run test`、`npm run build`、`npm run verify` |

## 12. 已知边界与不做

- 不实现 004 LLM/正则粘贴解析、Diff 确认；`/data` 仅占位说明。
- 不提供网页端上传 `.db` 覆盖运行库；恢复需停服替换文件。
- 高德公交接口若不能指定历史班次，按可用 `date/time` 参数请求下一工作日 08:30；若上游不支持，则按默认策略请求并在 notes/rationale 标注“早高峰基线”。
- `nearestMetro.lines` 仅在响应可识别时填写，不猜测线路数。
- 不新增数据库表/列；`PoiSummary.counts` 与 `CommuteResult.origin` 为 JSON 向后兼容扩展，旧种子/缓存可继续读取。
