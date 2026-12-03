# Verification — 004 粘贴文本双模解析器与 Diff 预览确认入库

**日期**：2026-12-02 · **分支**：`004-paste-text-parser`

**验证方式**：`npm run typecheck` / `npm run test` / `npm run build`（`next build --webpack`）串行执行；浏览器端通过 `agent-browser` 在本地生产构建（`PORT=3100 npm run start`）下验收。验收时以空值覆盖 `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`，未读取或修改 `.env.local`。

## 1. 自动化门禁

| 门禁 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `npm run typecheck` | 0 报错 |
| 全量测试 | `npm run test` | **413/413 通过**（68 个测试文件；含 001–003 既有测试与 004 新增 56 条单测/集成/组件测试） |
| 生产构建 | `npm run build` | 通过；`/api/parser/{status,preview,commit}` 均注册为动态 Node.js Route |

> 注：经独立审校后已补充修复并通过回归验证：重跑预览命中 `manual` 已有小区时重置勾选（防止沿用新建态勾选）、新建缺均价时可在 Diff 面板直接补填 `#parser-manual-avg-price`、`0` 勾选更新拦截与数字退格清空、展示原文依据与操作头、`/data` 写入后联动刷新，以及 `w/平`、`1200米` 四位数地铁距离与 `回迁房`/`央产房`/`两限房` 产权提取。

004 新增测试覆盖：

- `tests/unit/parser-regex.test.ts` — 6 类北京样本、价格歧义与数字排除、否定语境、零星级、零外网请求。
- `tests/unit/parser-diff.test.ts` — add/overwrite/unchanged、`manual` 人工保护、`pitfallTags=[]` 保护、标签并集、地铁缓存保护。
- `tests/unit/parser-llm.test.ts` — Mock LLM 正常/围栏/超时/401/429/5xx/非 JSON/Schema 越界/合并优先级/密钥脱敏。
- `tests/unit/parser-security.test.ts` — status/preview/commit 响应与上游错误消息零 `LLM_API_KEY` / `Authorization` / 上游正文泄漏。
- `tests/api/parser.test.ts` — 三路由状态码、400/404/409、preview 前后全表快照零变更、错误契约。
- `tests/integration/parser-commit.test.ts` — create 必填/重复、update 局部合并、`manual` 来源保持、`viewing_notes`/`listings` 不变、地铁缓存保留 `commuteResult`/`poiSummary`。
- `tests/integration/parser-llm.test.ts` — 三种 LLM 配置、增强成功、429 降级、未配置不发起请求、响应脱敏。
- `tests/components/paste-parser.test.tsx` + 更新 `tests/components/data-center.test.tsx` — AI 开关禁用、Diff 默认勾选、名称编辑重匹配、确认写入成功/失败反馈。
- `tests/unit/constitution-guards.test.ts` — 仅放行 `src/server/llm/` 的 `fetch`/`LLM_*`；`src/lib/parser/**` 无网络/env/server/db/星级边界。

## 2. 无 Key 离线状态

- `GET /api/parser/status`：`{"llmConfigured":false,"defaultMode":"regex","model":null,"baseUrlHost":null}`。
- `/data` 粘贴解析工作台：显示“离线正则模式”；“使用 AI 深度提取”复选框为 `disabled`；示例文本按钮可用；解析预览正常返回。
- 浏览器控制台/page errors：`agent-browser errors` 与 `console` 均无输出。

## 3. 视口与横向溢出

判定口径：`document.documentElement.scrollWidth <= document.documentElement.clientWidth` 为 0 溢出；同时记录弹窗/抽屉自身 `scrollWidth`。

| 页面 | 视口 | 状态 | `document.scrollWidth` | `document.clientWidth` | 结论 |
| --- | --- | --- | --- | --- | --- |
| `/data` | 1440×900 | 初始 | 1440 | 1440 | 无溢出 |
| `/data` | 1440×900 | 粘贴解析后（Diff 内联） | 1440 | 1440 | 无溢出 |
| `/data` | 390×844 | 初始 | 390 | 390 | 无溢出 |
| `/data` | 390×844 | Diff 在 Vaul 抽屉内 | 390 | 390 | 无溢出（抽屉 388/388，内部纵向滚动） |
| `/plates/plate-wangjing` | 1440×900 | 初始 | 1440 | 1440 | 无溢出 |
| `/plates/plate-wangjing` | 1440×900 | 快速导入 Dialog + Diff | 1440 | 1440 | 无溢出（Dialog 758/758，纵向滚动） |
| `/plates/plate-wangjing` | 390×844 | 初始 | 390 | 390 | 无溢出 |
| `/plates/plate-wangjing` | 390×844 | 快速导入 Vaul 抽屉 + Diff | 390 | 390 | 无溢出（抽屉 388/388，纵向滚动） |

双端形态确认：

- `/plates/[id]` 桌面端为受控 `Dialog`（`≥1024px`），移动端为受控 `Vaul Drawer`；由 `useMediaQuery` 条件渲染，而非 `lg:hidden` 隐藏 portal。
- `/data` 桌面端 Diff 内联卡片；移动端 Diff 在 `Vaul` 底部抽屉内，长中文、旧/新值与反推公式均折行显示。

## 4. 安全与范围确认

- 预览接口只执行查询；`tests/api/parser.test.ts` 对 `districts`/`user_profiles`/`plates`/`communities`/`geo_enrichment_cache`/`listings`/`viewing_notes` 全表快照前后严格相等。
- `data_source="manual"` 的覆盖字段默认取消勾选并标记“人工核定保护”；`pitfallTags=[]` 的“已确认无硬伤”结论默认不覆盖。
- 提交仅写 `selectedFields`；`qualityScores`/`schoolCard` 子字段局部合并，保留 `communityStars`/`comboRating`；`nearestMetro` 局部更新保留既有 `commuteResult`/`poiSummary`；不触碰 `viewing_notes`/`listings`。
- 未新增表/列/迁移，复用 `001` Schema。
- 未执行 `git commit` / `git push`。

## 5. Success Criteria 回勾

| 编号 | 结论 | 证据 |
| --- | --- | --- |
| SC-001 | 通过 | `parser-regex.test.ts` 6 类样本全命中；`fetch` 零调用断言；否定语境零误标。 |
| SC-002 | 通过 | `parser.test.ts` 预览前后全表 JSON 快照相等；`parser-diff.test.ts` manual overwrite 默认勾选率 0%。 |
| SC-003 | 通过 | `parser-commit.test.ts` create 后 `evaluateCommunity` 可评分；update 未选字段、缓存通勤/POI、`viewing_notes` 零丢失。 |
| SC-004 | 通过 | `parser-llm.test.ts` + `parser-llm` 集成测试覆盖成功/超时/401/429/5xx/非 JSON/Schema 越界；`parser-security.test.ts` 密钥泄漏 0。 |
| SC-005 | 通过 | 第 3 节双端视口测量，全部 `scrollWidth <= clientWidth`。 |
| SC-006 | 通过 | `constitution-guards.test.ts` 精确放行 `src/server/llm/`，继续拦截非白名单 fetch、Phase 3 税费与硬编码密钥。 |
| SC-007 | 通过 | 第 1 节：typecheck 0 报错、413/413 测试通过、`next build --webpack` 通过。 |

## 6. 遗留与说明

- 本次验收为无 Key 状态；LLM 正常增强与超时/401/429/5xx/畸形输出降级均由 Mock 单测与集成测试覆盖，未使用真实 Key 发起外部请求。
- 本地 `.env.local` 中已配置高德 Key，仅影响 003 地理补全能力，与本切片解析降级无关。
- **2026-12-03 线上 Bugfix 复验**：针对阿里云 ECS 实测 `ark-code-latest`（带思考 token 模型）返回 `null`、`parkingRatio: "1:1.1"`、`propertyFee: "3.5元/平/月"`、`nearestMetro.lines: ["14号线"]` 触发 Schema 整包降级的问题，已加固 `src/server/llm/schema.ts` 容错预处理并将 `client.ts` 超时放宽至 `30s`、`max_tokens: 2048`，新增单测并在远程实测验证通过。
