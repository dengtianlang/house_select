# AGENTS.md — 北京楼市买房决策工作台执行约束

所有在本仓库工作的 AI Coding Agent 与子 Agent 必须遵守以下精简执行规范。

## 1. 上游权威文档索引
- 项目宪章（不可违背红线）：[.specify/memory/constitution.md](./.specify/memory/constitution.md)
- 上游产品与架构基准：[docs/product-design.md](./docs/product-design.md)
- 现行全量能力基线（Living Spec，增量开发必读）：[docs/current-specs.md](./docs/current-specs.md)
- 历史切片规格目录：`specs/<slice>/`（`spec.md`、`plan.md`、`tasks.md`、`verification.md`）

## 2. SDD 执行前强制上下文清理规范
1. **阶段/切片切换必清上下文**：进入新 SDD 阶段（`Specify → Plan/Tasks → Implement`）或切换到新特性切片（`002 → 003 → 004`）前，必须先清理上下文（开新会话或压缩上下文），只读取当前任务必需的磁盘文档（`constitution.md` 与当前切片的 `spec.md` / `plan.md` / `tasks.md`）。
2. **大切片按 Phase 分批实施**：不要在单个长会话内一次性强行跑完数十个 `Implement` 任务；按 `tasks.md` 的 Phase / User Story 分批推进，完成一批并验收打勾后再清理上下文进入下一批。
3. **`plan.md` 保持精炼**：后续切片的 `plan.md` 建议控制在 200–350 行，聚焦接口契约、文件清单与关键边界，减少每轮读取开销。

## 3. `tasks.md` 子 Agent 并行调度与即时打勾规则
1. **可并行任务启用子 Agent**：对 `tasks.md` 中标记 `[P]`、前置依赖已满足且涉及文件互不重叠的任务，主 Agent 应主动启动子 Agent 并行执行，且只向子 Agent 下发最小必要上下文（目标任务、契约接口与文件路径）。
2. **单写者冲突防护**：严禁多个子 Agent 同时编辑同一个源码文件或同时修改 `tasks.md`。
3. **完成即验收打勾**：子 Agent 返回后，主 Agent 需核验改动并运行对应测试/类型检查；确认通过后**立即在 `tasks.md` 中把对应任务从 `- [ ]` 更新为 `- [x]`**，保证随时可无损断点续跑。

## 4. 项目核心工程红线速查
- **Local-First 与零 Key 降级**：SQLite 单文件 `data/house.db`；高德 API 与可选 LLM 均须“无 Key 默认可用、有 Key 自动增强”，严禁在代码中硬编码或提交 `.env.local` / `data/*.db`。
- **全链路 GCJ-02**：坐标存储、种子与地图渲染统一采用 GCJ-02。
- **可解释评分**：5 维 × 12 指标；缺失项不记 0 分而是剔除分母并输出 `Confidence`；硬门槛优先于加权排序。
- **双端单栈响应式**：自 `002` 起一套代码同时兼容 PC（`≥ 1024px`）与移动端（`375px–430px`），禁止整页横向溢出，统一采用 `Tailwind CSS + shadcn/ui + Vaul`（表格配 `@tanstack/react-table`）。
- **构建命令**：生产构建统一使用 `npm run build`（即 `next build --webpack`，避免本机 Intel macOS Turbopack CSS Panic）。
- **范围纪律**：严禁提前偷渡非当前 Spec 切片范围内的功能。
