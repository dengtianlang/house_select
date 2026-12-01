# 北京楼市个人买房决策工作台 Constitution

本项目是一套服务个人在北京购房全流程决策的 **Local-First（本地优先）** Web 分析工作台。本宪章依据产品上游基准 [docs/product-design.md](../../docs/product-design.md)（v2.0 决议 `D-01`–`D-11`）确立，所有后续特性规格（`spec.md`）、技术方案（`plan.md`）、任务拆解（`tasks.md`）及代码实现均不得违背以下不可妥协的核心原则。

## Core Principles

### I. Local-First 与零 Key 优雅降级 (Local-First & Zero-Key Graceful Degradation)
- 软件必须可在单机本地零外部服务依赖运行，主数据持久化采用单文件 SQLite（`data/house.db`），禁止引入需要独立部署运维的外部数据库。
- 所有第三方能力（高德地图 JS/Web 服务 API、可选大模型文本提取 API）必须严格遵循**“无 Key 默认可用、有 Key 自动增强”**的降级契约；未配置任何 Key 时，核心界面、地图视图、评分计算与台账读写必须正常运行，并显式标明数据来源（`amap` / `fallback` / `manual`）。
- 外部 API Key 只能保存在本地 `.env.local` 中（由 `.gitignore` 忽略），严禁硬编码或提交至版本库。

### II. 全链路 GCJ-02 坐标系一致性 (GCJ-02 Coordinate Integrity)
- 数据库存储、内置北京种子数据、高德地图服务及前端地图渲染全链路必须统一使用 **GCJ-02（火星坐标系）**。
- 禁止混入未经过纠偏转换的 WGS-84 或 BD-09 坐标；任何外部导入的异构坐标必须在入库预处理层完成显式转换并校验边界范围（北京合理经纬度区间）。

### III. 可解释评分与反“伪精确” (Explainable Scoring & Anti-Pseudo-Precision)
- 严格执行 **5 大维度 × 12 项核心指标** 的精简可解释评分模型，客观指标动态绑定用户画像个人阈值（如预算上限、目标面积、最大单程通勤时长 `T_max`），主观指标统一采用 `1–5 星 + rationale（文字依据）`。
- **缺失值不误杀原则**：缺失指标严禁默认记为 0 分，必须从对应维度的分母权重中剔除，并同步计算与展示数据覆盖率（`Confidence`）；当 `Confidence < 70%` 时必须给予视觉警示。
- **硬门槛优先**：预算购买力、单/双人通勤时长上限、行政区/学区约束及居住硬伤排除等一票否决条件必须在加权排名前完成判定，且保留完整的淘汰原因可追溯。
- 所有总分必须可下钻拆解至维度分、子指标原始值及归一化规则，杜绝黑盒单一总分。

### IV. 双层锚点与北京业务保真 (Dual-Layer Anchor & Beijing Fidelity)
- 采用**“板块 + 标杆小区锚点”**双层分析粒度：区域产业潜力与供需放在板块层；通勤耗时、均价与购买力、居住质量与学区落到板块下挂的 2–4 个不同梯队标杆小区（未补录标杆小区时自动降级采用板块中心点并显式标注）。
- 学区建模坚持轻量结构化 `school_card`（片区、小升初组合星级、多校/锁学位/滑档风险标签、代表校备忘），严禁在 MVP 阶段引入高维护成本的多对多学校关系表。
- MVP 即必须联动输出**“预算可买面积”**与**“估算月供”**，辅助看清“单价换空间”和月供压力；复杂二手房税费与组合贷精算留至 Phase 3 房源级。

### V. 零摩擦录入与人机确认闸门 (Zero-Friction Input & Human-in-the-Loop Gate)
- 新增标杆小区坚持**极简 3 项必填**（`name`、`plate_id`、`avg_price_sqm`），其余字段可渐进补全。
- CSV/Excel 批量导入必须按唯一键（如 `名称 + 板块`）执行幂等 Upsert，严禁清空或覆盖既有的地理缓存与看房笔记。
- 粘贴文本解析（本地正则规则兜底 + 可选 OpenAI 兼容大模型增强）无论命中何种引擎，**必须经过结构化 Diff 预览并由用户显式确认后才允许写入数据库**，严禁静默写库或自动覆盖用户已人工核定的字段。

### VI. 规格驱动开发与测试门禁 (Spec-Driven Development & Testability)
- 本项目严格遵循 Spec Kit SDD 闭环：**`Constitution → Specify → Plan → Tasks → Implement & Verify`**。未经 Spec 与 Plan 评审不得直接编写业务功能代码。
- 核心确定性逻辑——包括 **12 指标归一化与缺项置信度算分、硬门槛过滤、购买力与等额本息月供计算、本地正则解析器、CSV Upsert 合并及地理缓存键失效逻辑**——必须具备可自动化运行的单元测试并保持全绿。

### VII. 双端响应式兼容与单栈一致 (Responsive PC & Mobile Parity)
- 所有包含业务 UI 的页面（自 `002` 起）必须以**单一代码库**响应式兼容 **PC 桌面端（`≥ 1024px`）与主流移动端视口（`375px–430px`）**，严禁整页横向溢出，并确保移动端触控交互完整可用（弹窗/抽屉不超屏，筛选、调权、看房笔记与确认动作均可在窄屏完成）。
- 统一使用一套响应式 UI 组件栈，禁止拆分为两套独立前端 UI 库或双套页面代码。
- 具体页面的双端布局形态、断点切换与视口验收标准由各 UI 特性 Spec（`002`/`003`/`004`）定义并作为合并门禁。

## Technical Stack & Architecture Constraints

- **运行环境与栈**：Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Vaul（PC 侧栏/弹窗与移动端手势底部抽屉；复杂对比表格可搭配 `@tanstack/react-table`），匹配本机 Node `v24.x` 环境。
- **数据存储**：SQLite (`data/house.db`) + Drizzle ORM，提供标准化 CSV/Excel 导入及全库 JSON/SQLite 备份导出。
- **地图与图表**：高德 JS API 2.0（无 Key 时平滑降级为免 Key Leaflet 开源底图或坐标分布画布）+ ECharts。
- **首批种子数据基线**：内置覆盖**朝阳 + 东城/通州方向**精耕板块（兼顾少量海淀/丰台/亦庄全市横向参照基准），确保零配置初始化后立即可用。

## Development Workflow & Quality Gates

1. **切片推进**：MVP 1.0 按 `001-foundation-seed-scoring` → `002-plate-map-and-compare` → `003-geo-enrichment-and-io` → `004-paste-text-parser` 顺序逐一完成规格、方案、任务与验收。
2. **上下文清理与 Token 控本约束**：
   - 每次进入新 SDD 阶段（`Specify → Plan/Tasks → Implement`）或切换新特性切片（`002 → 003 → 004`）前，必须先清理上下文（开启新会话或执行 `/compact`），只加载当前阶段必需的磁盘文档（`constitution.md`、`spec.md`、`plan.md`、`tasks.md`）；
   - 大切片 `Implement` 必须按 `tasks.md` 的 Phase / User Story 分批执行，每完成一批并打勾落盘后清理上下文再继续下一批；
   - 后续切片的 `plan.md` 应保持精炼（建议控制在 200–350 行，聚焦接口契约、文件清单与关键边界），避免重复加载冗长上下文。
3. **`tasks.md` 子 Agent 并行执行与即时打勾确认**：
   - 对 `tasks.md` 中标记 `[P]`、前置依赖已满足且涉及文件互不重叠的任务，鼓励启动子 Agent 并行执行，并仅向子 Agent 传递最小必要上下文；
   - 禁止多个子 Agent 同时修改同一文件或同时编辑 `tasks.md`；由主 Agent 验收子 Agent 产出并通过对应测试后，**立即在 `tasks.md` 中将完成任务标记为 `- [x]`**，确保断点续跑无损衔接。
4. **变更验证门禁**：每次任务实现完成后，必须通过以下检查方可标记完成：
   - 对应 Spec 中 `Given / When / Then` 验收场景全部验证通过；
   - 自动化单元测试与 TypeScript 类型检查 / 构建（`npm run build`）无报错；
   - 无 Key 降级路径经手工或集成验证可正常运行；
   - 凡包含业务 UI 的 Spec（`002` 及以后），必须同时验证桌面端（`≥ 1024px`）与移动端（`375px–430px`）视口无布局破坏或整页横向溢出。
5. **范围纪律**：拒绝过度设计；非当前 Spec 切片范围内的高阶功能（如 Phase 3 二手房复杂税费、外部房产爬虫等）严禁提前偷渡进核心路径。

## Governance

- 本宪章高于所有临时编码习惯或口头约定；若后续技术方案或代码实现与本宪章冲突，必须修改实现或按流程修订宪章。
- 宪章修订采用语义化版本管理（`MAJOR.MINOR.PATCH`）：新增或删改核心原则需升级 `MAJOR` 或 `MINOR` 版本，并同步更新上游 [docs/product-design.md](../../docs/product-design.md) 中的 `Decision Log`。
- 每个 Spec 的 `plan.md` 必须包含“宪章合规性检查（Constitution Check）”小节，显式确认对原则 I–VII 的遵循情况。

**Version**: 1.1.1 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-01
