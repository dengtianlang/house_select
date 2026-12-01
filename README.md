# 北京楼市个人买房决策工作台

一个面向个人北京购房决策的 **Local-First（本地优先）** Web 分析工作台，旨在解决买房过程中**跨板块难对比、同板块内部分化严重、信息维护成本高**的问题。

---

## 核心特性与设计共识（v2.0）

- **板块 + 标杆小区锚点双层分析**：宏观产业潜力与供应放在板块层，通勤、均价、居住质量与学区落到每个板块下挂的 2–4 个不同梯队标杆小区（未补小区时自动降级用板块中心点）。
- **精简可解释评分（5 维 × 12 指标）**：结合个人总价预算、双人早高峰通勤上限动态映射客观分数，输出 **“预算可买面积”与“估算月供”**；缺项不记 0 分，显式展示数据覆盖率（Confidence）。
- **轻量学区卡片**：聚焦北京核心判据（小升初组合星级、单校/多校/锁学位风险标签与政策备忘），避免过度复杂的学校表维护负担。
- **Local-First 零 Key 优雅降级**：配置高德 Key 解锁真实早高峰通勤、POI 自动补全与高德地图；未配 Key 时平滑降级为免 Key 底图与本地预估/手动数据，开箱即用。
- **零摩擦多模录入**：极简 3 项必填表单 + CSV/Excel 批量导入 + **粘贴文本解析**（本地正则兜底 + 可选兼容 OpenAI 的大模型深度提取，预览 Diff 确认后入库）。
- **首批数据精耕范围**：内置**朝阳 + 东城/通州方向**精耕种子库（望京、CBD/朝青、酒仙桥、和平里、运河核心区等）及少量全市参照基准。

---

## 001 当前可运行能力（Local-First 无 Key）

已实现 `001-foundation-seed-scoring` 切片：本地 SQLite 数据基座、6 行政区 / 18 板块 / 51 标杆小区种子库、默认买房画像、硬门槛过滤、5 维 × 12 指标可解释评分、缺失项置信度、板块 + 标杆小区双层聚合/空板块降级、预算可买面积与等额本息月供，以及供 002 调用的服务层。

```bash
npm install
npm run db:generate   # 生成 Drizzle SQL 迁移
npm run db:migrate    # 创建 data/house.db
npm run db:seed       # 幂等种子（重复执行只补缺、不覆盖用户修改）
npm run test          # 单元 + 集成 + 性能测试
npm run typecheck
npm run build
npm run verify        # 无 Key 端到端验收报告
```

- 本切片不调用高德/LLM，不需要任何 API Key；数据全部保存在 `data/house.db`（已 gitignore）。
- **构建稳定性**：Intel x86_64 macOS + Node 24 下 Next.js 16 Turbopack build 可能触发 panic，因此 `npm run build` 固定使用 `next build --webpack`；`npm run dev` 实测 Turbopack 可正常启动，保留默认开发模式。

---

## 002 当前可运行能力（双端工作台）

已实现 `002-plate-map-and-compare` 切片：

- **PC/移动双端**：PC 顶部导航 + 左榜右图；移动端底部 Tab + 全屏地图 + Vaul 三档底部抽屉。
- **首页看板 `/`**：行政区/关键词/硬门槛视图筛选、4 套预设与 5 维滑块实时试算、板块卡片展开标杆小区、地图/列表双向联动。
- **地图双模**：配置 `NEXT_PUBLIC_AMAP_KEY` + `NEXT_PUBLIC_AMAP_SECURITY_CODE` 时加载高德 JS API 2.0；未配置/加载失败/超时自动降级为纯离线 GCJ-02 SVG 交互画布。服务端不请求高德 Web 服务。
- **横向对比 `/compare`**：2–4 个板块/小区混排，五维雷达、均价-得分四象限、12 项指标矩阵（移动端容器内横滑 + 首列吸顶）。
- **画像 `/profile`**：预算/贷款/工作地 GCJ-02 快选/硬门槛/5 维权重；保存后全站生效；工作地改坐标后无缓存会明确提示“通勤缺失、不计 0 分”。
- **板块详情 `/plates/[id]`**：5 维 × 12 项可解释拆解树、来源徽章、标杆小区极简新增与编辑（学区卡片、质量星级 + rationale、`pitfall_tags` 三态）。
- **`/data` 占位**：仅说明 003/004 尚不包含导入、补全与粘贴解析。

```bash
npm run dev            # 启动本地工作台
npm run test           # 001 + 002 共 156 条测试
npm run typecheck
npm run build          # next build --webpack
npm run verify         # 001 无 Key 端到端验收
```

本地 API：`/api/health`、`/api/profile`、`/api/evaluations`、`/api/plates`、`/api/plates/[id]`、`/api/communities`、`/api/communities/[id]`。浏览器侧只调用本地 `/api/*`；`src/client` 之外禁止外部网络请求。

> 002 的双端/无 Key 验收记录见 [specs/002-plate-map-and-compare/verification.md](./specs/002-plate-map-and-compare/verification.md)。

---

## 技术栈

- **框架**：Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui（002 起）
- **本地存储**：SQLite (`data/house.db`) + Drizzle ORM（支持 CSV/JSON/DB 一键备份导出）
- **地图与图表**：高德 JS API 2.0（无 Key/失败时降级为纯离线 GCJ-02 SVG 交互画布）+ ECharts 按需模块
- **解析与导入**：SheetJS (`xlsx`) + PapaParse + Zod（003/004 预留）
- **双端 UI**：单套代码响应式兼容 PC 与移动端；shadcn/ui 风格组件 + Radix + Vaul（移动端底部抽屉）+ `@tanstack/react-table`（对比矩阵）

---

## 开发规范：基于 Spec Kit 的 SDD（Spec-Driven Development）

本项目开发严格遵循 Spec Kit 的规格驱动开发闭环：**`Constitution → Specify → Plan → Tasks → Implement & Verify`**。

MVP 1.0 规划拆分为以下 4 个有序 Spec 切片：

| 切片 | 名称 | 核心内容 |
| :--- | :--- | :--- |
| **`001`** | `001-foundation-seed-scoring` | SQLite Schema、朝阳/东城/通州种子数据、硬门槛与 12 指标评分/月供引擎 |
| **`002`** | `002-plate-map-and-compare` | 首页看板（板块+标杆小区联动）、实时调权、雷达/四象限横向对比、高德/降级地图 |
| **`003`** | `003-geo-enrichment-and-io` | 高德 Web 服务 API 队列与本地缓存、无 Key 降级标记、CSV/Excel 导入与 JSON/DB 导出 |
| **`004`** | `004-paste-text-parser` | 本地正则解析 + 可选 LLM 增强提取 + Diff 预览确认入库弹窗 |

---

## 文档导航

- 完整设计决议（`D-01`~`D-11`）、指标体系、数据模型与 SDD 规范：[docs/product-design.md](./docs/product-design.md)
- 001 技术方案 / 数据模型 / 服务契约 / 算分规则：[specs/001-foundation-seed-scoring/plan.md](./specs/001-foundation-seed-scoring/plan.md)
- 001 任务拆解：[specs/001-foundation-seed-scoring/tasks.md](./specs/001-foundation-seed-scoring/tasks.md)
- 002 技术方案 / API 契约 / UI 规格：[specs/002-plate-map-and-compare/plan.md](./specs/002-plate-map-and-compare/plan.md)
- 002 任务拆解：[specs/002-plate-map-and-compare/tasks.md](./specs/002-plate-map-and-compare/tasks.md)
- 002 双端/无 Key 验收记录：[specs/002-plate-map-and-compare/verification.md](./specs/002-plate-map-and-compare/verification.md)

---

## 项目进度

| 阶段 | 主要内容 | 状态 |
| :--- | :--- | :--- |
| **设计对齐（v2.0）** | 完成 `/grill-me` 决策树对齐，确定 11 项架构决议（含 D-11 双端响应式）与 Spec Kit SDD 规划 | 已完成 |
| **SDD 准备** | 初始化 `.specify/` 宪章（Constitution）并编写首个 Spec（`001`） | 已完成 |
| **MVP 1.0 / 001** | SQLite 数据基座、种子库、画像硬门槛、12 指标评分、置信度、购买力/月供、极简增改与验证脚本 | 已完成 |
| **MVP 1.0 / 002** | 双端看板、双模地图、实时调权、横向对比、画像页、板块详情与小区增改 | 已完成 |
| **MVP 1.0 / 003–004** | 高德 Web 服务补全与 CSV/导出、粘贴解析 | 待启动 |
| **Phase 2 / 3** | 扩展备选小区库、实地看房台账、历史调价曲线与北京二手房税费精算 | 规划中 |
