# Feature Specification: 粘贴文本双模解析器与 Diff 预览确认入库工作台

**Feature Branch**: `004-paste-text-parser`

**Created**: 2026-12-02

**Status**: Implemented

**Input**: 基于已交付的 `001-foundation-seed-scoring`（SQLite 数据基座、朝阳/东城/通州种子库、5 维 × 12 指标可解释评分引擎）、`002-plate-map-and-compare`（双端响应式看板、高德/无 Key 地图、横向对比与画像/板块维护工作台）以及 `003-geo-enrichment-and-io`（高德 Web 服务限流补全与持久化缓存、CSV/Excel 幂等导入与全库导出），依据项目宪章 [constitution.md](../../.specify/memory/constitution.md)（v1.1.1，含原则 `I`–`VII`）与上游产品设计文档 [product-design.md](../../docs/product-design.md)（v2.0，`D-01`–`D-11`），交付 MVP 1.0 第四个也是最后一个特性切片：本地离线正则解析器、可选 OpenAI 兼容大模型深度提取、结构化 Diff 预览与人机确认安全闸门，以及双端响应式双入口工作台（`/data` 与 `/plates/[id]`）。

> **范围边界说明**：本切片聚焦“粘贴非结构化文本提取标杆小区客观属性与可选地铁步行补充，经结构化 Diff 预览由用户显式确认后安全入库”。`总价`/`面积`/`户型`/`满五唯一`/`满二` 等房源级信息仅作预览区参考摘要与单价反推依据，**不写入 `listings` 表，严禁引入 Phase 3 的房源级挂牌历史追踪、看房图文笔记业务或北京二手房复杂税费/组合贷精算逻辑**；也不包含图片 OCR 或网页爬虫直抓链接。

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 本地离线正则解析器（零 Key 默认可用） (Priority: P1)

作为购房决策者，当我在链家/贝壳复制小区详情页简介、收到中介发来的微信/朋友圈房源推荐，或阅读北京学区派位分析段落时，我希望无需配置任何大模型 API Key、零外网请求，就能把大段非结构化文本直接粘贴到工作台并确定性抽取出结构化的小区字段（小区名、所属板块推断、均价或总价/面积反推均价、建成年份、建筑形态、产权性质、物业/供暖/容积率/车位比参数、标准化避坑标签、轻量学区卡片线索及最近地铁站步行距离），同时清晰展示未落库的房源参考摘要（总价、面积、户型、交易税费标签）。

**Why this priority**: 这是全流程零门槛与 Local-First 零 Key 可用红线的基石——即便断网或没有任何 LLM Key，用户也能在几秒内将杂乱中介文本结构化。

**Independent Test**: 在清空 `LLM_API_KEY` 与 `LLM_BASE_URL` 环境变量的纯离线环境下，针对“贝壳小区详情、微信中介房源（仅含总价和面积）、学区风险段落、带否定表述的避坑段落、极简两字段文本” 5 类典型北京样本调用本地正则解析器：验证零外网请求触发、全部目标客观字段与 `001` 规范标签精确命中、否定语境不误标、且绝不自动编造 1–5 星主观评分。

**Acceptance Scenarios**:

1. **Given** 未配置任何 LLM 环境变量，用户粘贴标准链家/贝壳小区详情文本（包含小区名、均价如 `8.5万/㎡` 或 `85000元/㎡`、所属板块、建成年份如 `2014年建成`、`板楼`/`塔楼`、`商品房`/`已购公房`、物业费 `3.2元/㎡/月`、集中供暖、容积率 `2.4`、车位比 `1:1.2`、地铁站及步行距离如 `距14号线望京南站约650米`），**When** 触发默认离线正则解析，**Then** 系统零外网请求抽取全部匹配的 `ParsedCommunityFields` 字段，并在预览中附带来源原文片段定位。
2. **Given** 中介微信推荐文本未直接给出单价，但写明总价与建筑面积（如 `望京新城 89平米 623万 2001年 板塔结合 满五唯一 2室1厅`），**When** 本地正则解析器执行提取，**Then** 自动反推参考均价 `avgPriceSqm = Math.round(623 * 10000 / 89) = 70000`，同时在 `listingHints` 中展示 `totalPriceWan: 623`、`areaSqm: 89`、`layout: "2室1厅"`、`tradeTags: ["满五唯一"]` 与明确的反推算式说明（`623万 ÷ 89㎡ ≈ 70,000元/㎡`），且标注这些房源级参考信息仅作本次辅助、不写入 `listings` 表。
3. **Given** 粘贴文本同时包含正向与否定表述（如 `纯板楼、有电梯、人车分流、距地铁500米，但北侧临高架、六年一学位已占用、划片多校派位`），**When** 正则解析器抽取 `pitfallTags` 与 `schoolCard`，**Then** 仅将命中的负面事实精确映射到 `001` 规范标签（如 `pitfallTags: ["临高架"]`，不误标 `无电梯`/`塔楼`/`无明显人车分流`），`schoolCard.riskTags` 规范映射为 `["六年一学位已占用", "稳健多校派位"]`，且**不生成**任何 `qualityScores.communityStars` 或 `schoolCard.comboRating` 主观星级。
4. **Given** 用户仅粘贴极简文本（如 `融科橄榄城 望京 9.6万/平`），**When** 执行解析，**Then** 准确抽取出 `name`、匹配已有 `plateId`（`望京`）与 `avgPriceSqm: 96000`，其余未提及字段保持 `undefined`（未提取），不填充假默认值。
5. **Given** 用户粘贴完全不包含房产关键信息的闲聊文本（如“明天上午十点开会别忘了”），**When** 执行解析，**Then** 返回空提取摘要与温和中文提示（“未能从文本中识别出小区或价格信息，可手动补充或改用 AI 深度提取”），绝不抛未处理异常。

---

### User Story 2 - 结构化 Diff 预览与人机确认安全闸门（防静默写库与防误覆盖） (Priority: P1)

作为精细维护个人买房库的决策者，无论刚才走的是本地正则还是大模型提取，我都绝不希望系统未经我同意就静默写入数据库或冲掉我辛苦校对过的均价、避坑标签和人工核定字段；我希望先看到按目标小区自动比对出的字段级 Diff 预览（新增 / 待覆盖旧值 / 无变化），对既有非空字段（尤其是 `data_source = "manual"` 的记录）默认取消勾选保护，让我自由切换目标板块、微调解析数值、勾选要写入的字段，最后点击“确认写入”才在单事务内安全落盘。

**Why this priority**: 严格落实宪章原则 V（人机确认闸门）与产品指南第 5 条（防幻觉与防覆盖），确保粘贴解析高效率的同时零误伤既有核心台账数据。

**Independent Test**: 构造库内已有“望京·融科橄榄城（`data_source = "manual"`，含人工均价、既有 `geo_enrichment_cache`、`schoolCard`、`pitfallTags = []` 已确认无硬伤及一条关联或保留 `viewing_notes`）”测试数据，对粘贴文本调用预览接口：验证预览后库内数据零变化；验证 `overwrite` 字段与 `pitfallTags`（因原值为 `[]`）全部默认取消勾选且带“人工核定保护”标记；取消预览库内仍零变化；仅勾选部分安全字段提交确认后，验证未勾选字段、`geo_enrichment_cache` 通勤/POI 与 `viewing_notes` 完好无损。

**Acceptance Scenarios**:

1. **Given** 用户粘贴文本并点击“解析预览”（`POST /api/parser/preview`），**When** 系统完成解析与库内匹配并返回结构化 Diff，**Then** 服务端严格保持只读，SQLite 中 `communities`、`geo_enrichment_cache`、`listings`、`viewing_notes` 等所有表的行数与内容变更数为 `0`；若用户在预览后点击“取消/关闭”，数据库依然零变更。
2. **Given** 文本中的 `(plateId, trim(name))` 命中库内既有小区，且该小区已有 `avgPriceSqm`、`builtYear` 等非空值或 `data_source = "manual"`，**When** 生成字段级 `diffFields`，**Then** 库内原为 `null`/空且本次提取有值的字段标为 `status = "add"` 且默认勾选；库内已有不同非空值的字段标为 `status = "overwrite"` 且**默认取消勾选**，若记录为 `data_source = "manual"` 则显式展示“人工核定保护（默认不覆盖）”警示徽章。
3. **Given** 库内既有小区已有 `pitfallTags = ["无电梯"]`，新文本又提取到 `["临主干道", "无电梯"]`，**When** 生成标签类字段 Diff，**Then** 默认提议合并去重集 `["无电梯", "临主干道"]` 以便补全而不丢失旧标签；反之若库内既有小区显式标定 `pitfallTags = []`（已确认无硬伤），新文本提取出标签时标为 `overwrite` 且默认取消勾选，防止破坏人工“无硬伤”结论。
4. **Given** 文本未明确写明所属板块，或提取的板块名称存在歧义，**When** 预览界面打开，**Then** 若全库唯一同名小区存在则预选该小区的所属板块并给出置信度提示；用户可在预览面板手动下拉切换目标板块或修改 `name` / 任意字段值，切换板块或小区名后自动触发重新匹配并刷新 `diffFields` 与人工保护状态，同时针对新建小区实时校验极简 3 项必填（`name`、`plateId`、`avgPriceSqm`）完整度。
5. **Given** 用户在预览中确认目标为新建小区（缺项未强行填充）或既有小区已勾选字段，**When** 点击“确认写入”（`POST /api/parser/commit`），**Then** 服务端在单个 SQLite 事务内执行 Zod 校验与安全写入：新建小区设 `data_source = "import"` 且未填可选字段保持 `null`；更新小区仅修改 `selectedFields` 覆盖字段（保持原 `data_source`），**绝不覆盖既有 `geo_enrichment_cache`（通勤/POI）与 `viewing_notes`**；若用户同时勾选了提取到的 `nearestMetro`，仅以局部合并方式更新当前 `workplace_hash` 的 `nearestMetro`（保留已有 `commuteResult` 与 `poiSummary`，且若已有 `amap`/`manual` 地铁数据时默认不勾选）。

---

### User Story 3 - 可选 OpenAI 兼容大模型深度提取与无缝降级 (Priority: P2)

作为希望偶尔处理极度口语化、跨多段排版混乱的微信聊天记录或长篇小区测评的购房者，当我在 `.env.local` 配置了兼容 OpenAI 接口的大模型（如 DeepSeek、通义千问兼容模式等 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`）时，我希望在工作台主动勾选“使用 AI 深度提取”获得更强的语义解析与风险归纳能力；而当我未配置 Key、或遇到网络超时/限流/返回畸形结果时，系统能安全脱敏并瞬间自动降级为本地正则解析结果，让我继续顺畅完成 Diff 预览，绝不报错丢失输入文本。

**Why this priority**: 兼顾“有 Key 自动增强处理复杂长文”与“无 Key 或上游抖动零阻塞可用”的宪章原则 I，避免依赖单一外部大模型接口稳定度。

**Independent Test**: 分别在以下 4 种场景测试 `/api/parser/status` 与 `/api/parser/preview`：(1) 未配置 `LLM_API_KEY`；(2) Mock LLM 返回合规 JSON；(3) Mock LLM 返回 `401`/`429`/`500` 或触发超时；(4) Mock LLM 返回非 JSON 文本或越界星级字段。验证第 (1) 种开关禁用、第 (2) 种通过 Zod 校验并与正则互补后进入 Diff 预览（不捏造星级）、第 (3)/(4) 种均无缝降级至 `engineUsed = "regex"` 且响应/日志零密钥泄露。

**Acceptance Scenarios**:

1. **Given** `.env.local` 未配置 `LLM_API_KEY` 或 `LLM_BASE_URL`，**When** 打开粘贴解析工作台查询 `GET /api/parser/status`，**Then** 返回 `llmConfigured: false`，界面状态徽章显示“离线正则模式”，且“使用 AI 深度提取”开关禁用并附带简明配置说明（可在 `.env.local` 配置，无需重启外部服务）。
2. **Given** 已配置合法 `LLM_BASE_URL`、`LLM_API_KEY`（与可选 `LLM_MODEL`），用户在工作台勾选“使用 AI 深度提取”并粘贴高度口语化的长文（如群聊口碑讨论+零散报价），**When** 调用 `POST /api/parser/preview`（`mode: "llm"`），**Then** 服务端通过独立 `src/server/llm/` 模块向 `{LLM_BASE_URL}/chat/completions` 发起带超时控制的请求，严格以 Zod 校验输出并将标签映射至规范词表（过滤模型可能私自输出的主观星级），与正则确定性数值互补融合后返回 `engineUsed: "llm"` 供 Diff 预览。
3. **Given** 已配置 LLM 环境变量并勾选 AI 深度提取，但上游接口返回 `401 Unauthorized`、`429 Too Many Requests`、`5xx` 错误或请求超时，**When** 服务端执行提取，**Then** 自动捕获错误并剥离所有 `API Key` / 请求头，平滑执行本地离线正则解析作为降级结果返回，响应中标记 `engineUsed: "regex"`、`degradedFromLlm: true` 及可读中文 `degradeReason`，用户原文与预览流程零中断。
4. **Given** 上游 LLM 返回内容包含 Markdown 代码块包裹、夹杂多余解释文字或完全非法的 JSON / 不满足 Zod 约束（如 `avgPriceSqm <= 0` 或捏造字段），**When** 服务端解析校验模型响应，**Then** 若可安全剥离 Markdown 代码围栏且通过 Zod 校验则正常使用，否则判定格式校验失败并自动降级为离线正则结果（`degradedFromLlm: true`），绝不将未校验脏数据送入写入通道。

---

### User Story 4 - 双端响应式双入口工作台（`/data` 与 `/plates/[id]`） (Priority: P2)

作为在电脑前整理房源笔记、也会在手机微信里看到中介推送就想顺手录入的用户，我希望既能在 `/data` 数据中心完整体验粘贴解析（取代 `003` 的占位卡），也能在任意板块详情页 `/plates/[id]` 点击“粘贴文本快速导入”直接带着当前板块上下文完成录入与刷新；并且无论是 `1440×900` 桌面端还是 `375px–430px` 手机端，输入框、示例填充按钮、Diff 预览与提交反馈都布局清晰、零整页横向溢出。

**Why this priority**: 让粘贴解析真正融入日常决策两条最高频动线（全局数据录入中心与板块调研详情页），同时严守宪章原则 VII 的双端可用标准。

**Independent Test**: 在桌面端（`1440×900`）与移动端（`375×667`、`390×844`）分别打开 `/data` 与 `/plates/cy-wangjing`：验证 `/data` 已移除 `PasteParserPlaceholder` 且存在“粘贴解析”可用标签/工作区，验证一键示例文本填充、解析预览、移动端 `Vaul` 底部抽屉编辑字段与确认写入后 `/plates/[id]` 评估结果实时更新，且各状态 `document.documentElement.scrollWidth <= window.innerWidth`。

**Acceptance Scenarios**:

1. **Given** 用户在 PC 桌面端（`≥ 1024px`）打开 `/data`，**When** 切换至“粘贴解析”工作区，**Then** `003` 占位卡已被替换，顶部展示当前解析引擎能力（`离线正则模式` 或 `AI 深度提取可用`），输入区提供大文本框、目标板块默认选择器、AI 开关（未配置时禁用）与 1–2 个“填入北京示例文本”快捷按钮，解析后以清晰的桌面端 Diff 预览卡片/弹窗呈现字段勾选、微调表单与房源参考摘要。
2. **Given** 用户正在浏览某板块详情页 `/plates/[id]`，**When** 点击工具栏“粘贴文本快速导入”按钮，**Then** 打开粘贴解析容器（PC 为模态对话框 / 移动端为 `Vaul` 底部抽屉），默认预选当前板块为目标板块；完成文本解析与 Diff 确认写入后，页面自动刷新当前板块详情、拆解树与标杆小区列表并给出成功提示。
3. **Given** 用户在移动端视口（`375px–430px`）操作 `/data` 与 `/plates/[id]` 的粘贴解析全流程，**When** 粘贴长段文本、查看含长中文说明和旧值/新值对比的 Diff 卡片、修改字段并点击确认，**Then** Diff 预览在 `Vaul` 底部抽屉内安全纵向滚动、长文案自动换行折断、按钮与复选框触控区域清晰不遮挡，整页水平溢出（`scrollWidth > clientWidth`）严格为 `0`。

---

### Edge Cases

- **空文本、超长文本与纯噪声输入**：粘贴空字符串或纯空白直接前端禁用或后端返回 `400 VALIDATION_ERROR`；单次粘贴超过合理上限（如 `10,000` 字符）返回 `400 VALIDATION_ERROR` 中文提示，避免超大输入阻塞正则或消耗大量 LLM Token；无房产关键词文本返回零匹配结果与温和提示而非报错。
- **价格与数字歧义防护**：
  - 支持 `8.5万/㎡`、`8.5w/平`、`85000元/平米`、`均价9.2万`；当文本同时出现总价（`620万`）和均价（`85000元/㎡`）时，**直接均价优先作为 `avgPriceSqm`**，总价与面积仅填入 `listingHints` 参考展示；
  - 若文本仅有多个房源的挂牌总价与面积且无明确小区均价，反推 `Math.round(totalWan * 10000 / areaSqm)` 并在预览显著标注“由挂牌总价 ÷ 面积反推，建议核对”。
  - 严禁把“14号线”、“600米”、“满5年”、“2室1厅”、“3.2元/㎡/月”误识别为建成年份、面积或价格。
- **否定语境与避坑标签精准度**：文本出现“有电梯/带电梯”、“非塔楼/纯板楼”、“人车分流/实行人车分流”、“远离高架/不临街”等正向或否定词组时，正则解析器必须过滤，不得误触发 `无电梯`、`塔楼`、`无明显人车分流`、`临高架` 标签。
- **极简 3 项必填缺口拦截**：若粘贴文本未能提取出 `name`、所属 `plateId` 或 `avgPriceSqm` 中的某几项，预览阶段仍正常展示其它已抽出属性并高亮缺失的必填项允许用户在 Diff 面板直接补填；但若用户补填前直接提交 `POST /api/parser/commit` 新建小区，服务端 Zod 守卫 MUST 拒绝并返回规范 `400 VALIDATION_ERROR`。
- **预览区修改小区名或切换板块后的 Diff 一致性**：若用户在预览卡片里修正了 `name`（例如把解析出的“望京融科”修正为库内已有“融科橄榄城”）或切换了目标 `plateId`，界面须重新请求或重算与库内记录的匹配及 Diff 状态，避免把“更新既有 `manual` 小区”误判为“新增重复小区”。
- **`nearestMetro` 与既有地理缓存协同保护**：若确认写入包含 `nearestMetro`，对当前 `workplace_hash` 已有缓存行执行局部更新时仅更新 `nearestMetro` 与 `fetchedAt`，**绝对保留原有的 `commuteResult` 与 `poiSummary`**；若当前 `workplace_hash` 尚无缓存行，才写入新行（`source = "manual"`、`commuteResult = null`、`poiSummary = null`）。
- **敏感密钥零泄露**：`LLM_API_KEY`、请求 `Authorization` 头与上游完整诊断堆栈严禁出现在任何 `/api/parser/*` API 响应、服务端日志（除脱敏摘要）及前端页面源码中。

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 系统 MUST 提供解析能力状态接口（`GET /api/parser/status`），在服务端检测 `.env.local` 是否同时配置了有效 `LLM_BASE_URL` 与 `LLM_API_KEY`，返回 `{ llmConfigured: boolean, defaultMode: "regex", model: string | null, baseUrlHost: string | null }`，严禁返回 `LLM_API_KEY` 原文或完整认证信息。
- **FR-002**: 系统 MUST 在 `src/lib/parser/` 实现纯函数本地离线正则解析器（零网络请求、零环境变量依赖），能够从中文房产/中介/学区文本中确定性抽取并规范化：
  1. 基础标识与价格：`name`、`plateNameHint`、`avgPriceSqm`（支持直接单价及总价/面积反推）；
  2. 建筑与品质参数：`builtYear`（`1900–2100`）、`buildingType`、`propertyType`、`qualityScores` 中的客观字段（`propertyFee`、`heatingType`、`plotRatio`、`parkingRatio`）；
  3. 规范化标签与学区线索：`pitfallTags`（映射到 `001` `VETO_TAGS` / `MINOR_PITFALL_TAGS`，含否定语境过滤）、`schoolCard` 客观字段（`zoneName`、`riskTags` 映射到 `001` `SCHOOL_RISK_TAGS`、`schoolsSummary`、`policyNotes`）；
  4. 可选地铁线索：`nearestMetro`（`stationName`、`distanceMeters`、`lines`）；
  5. 房源参考摘要（仅预览展示，不落库）：`listingHints`（`totalPriceWan`、`areaSqm`、`layout`、`tradeTags`、`derivedAvgPriceFormula`）与原文匹配证据片段 `evidence`。
  严禁生成或填充 `qualityScores.communityStars` 或 `schoolCard.comboRating` 主观星级。
- **FR-003**: 系统 MUST 在独立白名单目录 `src/server/llm/` 实现可选 OpenAI 兼容 LLM 提取客户端：
  1. 仅在服务端读取 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`（未配置模型名时使用可明确约定的兼容默认模型名或校验要求）；
  2. 调用 `{LLM_BASE_URL}/chat/completions`（带 AbortSignal 超时控制，如 15–20 秒）请求结构化 JSON 输出；
  3. 剥离可选 Markdown 代码围栏后经严格 Zod Schema 校验，将标签映射至 `001` 规范词表并丢弃任何主观星级字段，与离线正则结果合理互补合并；
  4. 遇到未配置、超时、网络错误、非 2xx HTTP 状态、JSON 解析失败或 Schema 校验不通过时，自动剥离敏感密钥并安全降级回退至离线正则解析结果（返回 `degradedFromLlm: true` 与可读中文 `degradeReason`）。
- **FR-004**: 系统 MUST 提供只读预解析与 Diff 生成接口（`POST /api/parser/preview`）：入参包含 `{ rawText, mode?: "regex" | "llm", plateIdHint?, nameOverride? }`（文本长度上限校验如 10,000 字符），**严禁产生任何数据库写入**；系统按 `(resolvedPlateId, trim(resolvedName))`（未传 `plateIdHint` 且提取未锁定板块时可按全库唯一同名辅助匹配并提示）比对库内既有小区，输出完整 `ParsePreviewResponse`（含 `engineUsed`、`degradedFromLlm`、`degradeReason`、`matchedCommunity`、`parsed`、`listingHints`、`diffFields` 与 `warnings`）。
- **FR-005**: `diffFields` 生成与默认勾选策略 MUST 严格遵守以下安全规则：
  1. 每个待变更属性标明 `field`、`label`、`group`（`basic` | `quality` | `school` | `pitfall` | `geo`）、`status`（`"add" | "overwrite" | "unchanged"`）、`oldValue`、`newValue`、`defaultChecked`、`protectedByManual` 与 `reason`；
  2. `status = "add"`（新建小区或既有小区原值为 `null`/`undefined`）时 `defaultChecked = true`；
  3. `status = "overwrite"`（既有小区已有不同非空值）时 **`defaultChecked = false`**，若目标小区 `dataSource === "manual"` 则设置 `protectedByManual = true` 并在 UI 显式提示；
  4. 数组标签字段（`pitfallTags`、`schoolCard.riskTags`）若库内已有非空数组，默认提议值为去重并集（`existing ∪ extracted`）；若库内 `pitfallTags` 显式为 `[]`（已确认无硬伤），新提取到硬伤标签时标为 `overwrite` 且 `defaultChecked = false`；
  5. 若目标小区当前 `workplace_hash` 已存在 `source = "amap"` 或 `"manual"` 的 `nearestMetro` 缓存，则 `nearestMetro` Diff 项置为 `defaultChecked = false` 并标明已存在实测/人工缓存。
- **FR-006**: 系统 MUST 提供唯一写入接口（`POST /api/parser/commit`）：
  1. 接收经用户在前端确认/微调后的 `{ targetMode: "create" | "update", targetCommunityId?, plateId, name, fields, selectedFields }`，经服务端 Zod 严格校验并在**单个 SQLite 事务**内执行；
  2. `targetMode = "create"` 时，强制要求极简 3 项必填（`name`、`plateId`、`avgPriceSqm > 0`），校验同板块重名冲突（存在则提示改为更新或返回 `409`），以 `data_source = "import"` 入库，未填写/未勾选可选字段保持 `null`；
  3. `targetMode = "update"` 时，仅按 `selectedFields` 白名单局部更新对应字段（复合 JSON 字段 `qualityScores` 与 `schoolCard` 执行子字段局部合并，不冲掉未涉及子字段），**严禁覆盖既有 `data_source`、既有 `geo_enrichment_cache`（通勤/POI）及既有 `viewing_notes`**。
- **FR-007**: 当用户在 `selectedFields` 中显式勾选 `nearestMetro` 提交时，服务端 MUST 在同一确认流程中为当前 `workplace_hash` 局部更新 `geo_enrichment_cache` 的 `nearestMetro` 字段（若已有缓存行则保留原有 `commuteResult`、`poiSummary` 与非降级 `source`，仅已有为 `null`/缺失时新建 `source = "manual"` 行）。
- **FR-008**: 房源级信息（`totalPriceWan`、`areaSqm`、`layout`、`tradeTags`）在 `004` 中 MUST 仅限于预览展示与反推小区均价，严禁写入 `listings` 表或引入 Phase 3 二手房税费/挂牌追踪逻辑。
- **FR-009**: 系统 MUST 升级 `/data` 页面：移除 `PasteParserPlaceholder` 预告组件，替换为完整的双端响应式“粘贴解析”工作台（可通过标签页或清晰分栏访问），集成引擎能力徽章、1–2 个北京示例文本一键填充、板块预设选择、可选 AI 开关、结构化 Diff 预览确认流与成功后跳转/刷新反馈。
- **FR-010**: 系统 MUST 在 `/plates/[id]` 页面新增“粘贴文本快速导入”入口，打开时默认绑定当前板块 ID 作为 `plateIdHint`，用户在当前页完成粘贴解析、Diff 确认写入后自动刷新板块评估详情与标杆小区列表。
- **FR-011**: 所有新增与升级界面 MUST 严格遵守宪章原则 VII：单代码库响应式兼容 PC 桌面端（`≥ 1024px`，弹窗/并排卡片）与移动端（`375px–430px`，使用 `Vaul` 底部抽屉与单列自适应卡片），整页水平溢出（`scrollWidth > clientWidth`）严格为 `0`。
- **FR-012**: 所有新增 API Route MUST 沿用既有 `AppError` JSON 错误响应契约与 HTTP 状态码映射（`400`/`404`/`409`/`502` 等），任何错误消息严禁包含密钥或敏感认证头。
- **FR-013**: 服务端范围守卫测试（`tests/unit/constitution-guards.test.ts`）MUST 随 `004` 演进精确更新：在既有的 `src/server/amap/` 与 `src/server/io/` 白名单基础上，仅新增放行 `src/server/llm/`（`fetch`、`LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`）及 `004` 指定解析模块；继续严格拦截白名单外的外网 `fetch`、`NEXT_PUBLIC_` 泄露服务端密钥、硬编码密钥（`sk-...`）以及 Phase 3 `taxCalculator` / `二手房税费` 等未到切片功能。
- **FR-014**: 继续复用 `001` 既有 SQLite Schema（`communities`、`geo_enrichment_cache`），零破坏性表结构修改或数据迁移。
- **FR-015**: 核心确定性逻辑与边界契约 MUST 具备完备自动化单元与集成测试：离线正则解析器多样本与否定语境单测、Diff 合并与 `manual` 人工保护单测、LLM 客户端 Mock（正常增强/超时/HTTP 错误/畸形输出降级/密钥脱敏）单测、`/api/parser/{status,preview,commit}` 集成测试（验证预览零写库、确认安全局部写入、不破坏缓存与看房笔记、极端输入拦截），以及更新后的 `constitution-guards` 守卫测试。

### Key Entities & Interfaces

- **`ParserStatusResponse`**（`GET /api/parser/status`）：
  - `{ llmConfigured: boolean; defaultMode: "regex"; model: string | null; baseUrlHost: string | null }`。
- **`ParsedCommunityFields` & `ListingHints`**（解析结果核心结构）：
  - `ParsedCommunityFields`: `name?`, `plateNameHint?`, `plateIdHint?`, `avgPriceSqm?`, `builtYear?`, `buildingType?`, `propertyType?`, `qualityScores?: { plotRatio?, parkingRatio?, propertyFee?, heatingType? }`, `schoolCard?: { zoneName?, riskTags?, schoolsSummary?, policyNotes? }`, `pitfallTags?: string[]`, `nearestMetro?: { stationName, distanceMeters, lines? }`（绝不含 `communityStars` 或 `comboRating`）；
  - `ListingHints`: `{ totalPriceWan?: number; areaSqm?: number; layout?: string; tradeTags?: string[]; derivedAvgPriceFormula?: string }`。
- **`DiffFieldItem` & `ParsePreviewResponse`**（`POST /api/parser/preview`）：
  - `DiffFieldItem`: `{ field: string; label: string; group: "basic" | "quality" | "school" | "pitfall" | "geo"; status: "add" | "overwrite" | "unchanged"; oldValue: unknown; newValue: unknown; defaultChecked: boolean; protectedByManual: boolean; reason?: string }`；
  - `ParsePreviewResponse`: `{ engineUsed: "regex" | "llm"; degradedFromLlm: boolean; degradeReason: string | null; resolvedPlate: { id: string; name: string; districtId: string } | null; matchedCommunity: { id: string; name: string; dataSource: string } | null; targetMode: "create" | "update"; parsed: ParsedCommunityFields; listingHints: ListingHints; evidence: Record<string, string>; diffFields: DiffFieldItem[]; warnings: string[] }`。
- **`ParseCommitRequest` & `ParseCommitResponse`**（`POST /api/parser/commit`）：
  - 请求体：`{ targetMode: "create" | "update"; targetCommunityId?: string; plateId: string; name: string; fields: ParsedCommunityFields; selectedFields: string[] }`；
  - 响应体：`{ communityId: string; targetMode: "create" | "update"; appliedFields: string[]; skippedFields: string[]; metroCacheUpdated: boolean }`。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 在无任何外部 Key 的离线环境下，离线正则解析器对标准北京多样式房产测试集（链家/贝壳小区简介、微信中介总价反推文案、学区风控段落、带“有电梯/纯板楼/人车分流”否定语境文本、极简文本、无房产噪声文本）的核心抽取准确率与防误触发通过率均达到 **100%**，外网请求数为 **0**。
- **SC-002**: 对任意文本调用 `POST /api/parser/preview` 与取消关闭操作后，数据库所有表变更行数为 **0**；对库内 `data_source = "manual"` 记录生成 Diff 时，所有非空旧值字段默认勾选率为 **0%**。
- **SC-003**: 经确认提交 `POST /api/parser/commit` 后，极简 3 项必填新建小区 100% 立即可见于 `/`、`/plates/[id]` 与 `/compare`；对已有小区局部确认写入后，未勾选字段、既有 `geo_enrichment_cache`（通勤/POI）与 `viewing_notes` 丢失数为 **0**。
- **SC-004**: 在 Mock LLM 集成测试中，正常合规返回可成功增强抽取并进入 Diff 确认；遇到超时、`401`/`429`/`5xx` 或非 JSON / Schema 越界返回时 **100%** 平滑降级为离线正则结果，且任何 API 响应与错误提示中 `LLM_API_KEY` 泄露次数为 **0**。
- **SC-005**: 在 PC 桌面端（`1440×900`）与移动端（`375×667`、`390×844`）视口下验证 `/data` 与 `/plates/[id]` 的粘贴解析、Diff 预览与确认全流程，整页水平溢出（`scrollWidth > clientWidth`）均为 **0**。
- **SC-006**: `tests/unit/constitution-guards.test.ts` 精确锁定 `src/server/llm/` 白名单边界，继续 100% 拦截非白名单外网请求、Phase 3 税费代码与硬编码密钥。
- **SC-007**: `npm run typecheck`、`npm run test`（涵盖 `001`–`003` 既有全部 357 条测试及 `004` 新增全部测试）与 `npm run build`（`next build --webpack`）全部 **100%** 通过。

## Assumptions

- 沿用 `001` 既有 SQLite Schema（`data/house.db`，WAL 模式），`004` 无需变更表结构或执行数据迁移。
- 系统默认采用“离线正则模式”，仅当服务端配置了 `LLM_BASE_URL` 与 `LLM_API_KEY` 且用户在界面主动勾选“使用 AI 深度提取”时才发起模型调用，避免默认静默消耗用户大模型配额。
- 可选大模型接口兼容标准 OpenAI `POST {LLM_BASE_URL}/chat/completions`（自动规范化末尾 `/`），推荐模型可在 `LLM_MODEL` 中指定（未单独设置 `LLM_MODEL` 时在 `plan.md` 中明确合理默认模型名或校验策略）。
- 坚持人工粘贴文本作为输入边界，不支持微信截图 OCR 或直接输入链家 URL 抓取网页内容（符合宪章原则 I 与 VI 的范围与可信来源约束）。
