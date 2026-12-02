# Implementation Plan: 004 粘贴文本双模解析器与 Diff 预览确认入库

**Feature Branch**: `004-paste-text-parser`（已从 `003-geo-enrichment-and-io` 切出）

**Spec**: [spec.md](./spec.md) · **Constitution**: [constitution.md](../../.specify/memory/constitution.md) v1.1.1

**Scope**: 离线正则解析 + 可选 OpenAI 兼容 LLM 增强 + 只读 Diff 预览 + 单事务人工确认落库 + `/data` 与 `/plates/[id]` 双入口双端 UI。不做 OCR、网页抓取、`listings` 写入、Phase 3 税费/挂牌追踪。

## 1. 目标与非目标

**目标**
- 零 Key、零外网时，`src/lib/parser/` 纯函数正则解析器确定性抽取小区客观属性。
- 所有解析结果必须先经字段级 Diff 预览，用户显式勾选后才允许写入。
- 可选 LLM 增强严格隔离在 `src/server/llm/`，未配置/异常/畸形输出均无缝降级为 regex。
- 复用 `001` SQLite Schema，零迁移；不覆盖 `geo_enrichment_cache` 的通勤/POI 与 `viewing_notes`。
- `/data` 移除占位卡并接入完整工作台；`/plates/[id]` 新增预选当前板块的快速导入入口。

**非目标**
- 不写 `listings`；`totalPriceWan`/`areaSqm`/`layout`/`tradeTags` 仅预览展示与均价反推。
- 不生成 `qualityScores.communityStars` / `schoolCard.comboRating` 主观星级。
- 不重构 `003` 导入/导出、高德补全或评分引擎；不改表结构。

## 2. 宪章合规性检查（Constitution Check）

| 原则 | 结论 | 落地措施 |
| --- | --- | --- |
| I. Local-First / 零 Key | 通过 | regex 零网络零 env；LLM 仅在 `src/server/llm/` 读取 3 个 `LLM_*`；未配置/失败自动降级并在 UI 标注 `离线正则模式`。 |
| II. GCJ-02 | 通过 | 解析不产出坐标；`nearestMetro` 仅写入缓存 JSON；不触碰 lng/lat，新建小区坐标保持 null，由既有 003 补全链路处理。 |
| III. 可解释评分 | 通过 | 解析器与 LLM Schema 均排除主观星级；只抽客观字段；Diff 展示 old/new 与来源片段；缺失字段留空不填假默认值。 |
| IV. 双层锚点与业务保真 | 通过 | 解析目标为板块下标杆小区；`plateId` 必填；学区卡片沿用轻量 `school_card`；不引入学校多对多或税费精算。 |
| V. 零摩擦 + 人机闸门 | 通过 | 新建仅 3 项必填；预览严格只读；非空旧值/`manual` 记录默认不勾选；`pitfallTags=[]` 享“已确认无硬伤”保护。 |
| VI. SDD 与可测试性 | 通过 | 解析、Diff、LLM 降级、事务写入均有单测/集成测试；按 Phase 分批实现并即时打勾。 |
| VII. 双端单栈 | 通过 | 单套 React/Tailwind/shadcn；PC 用 Dialog/内联卡片，移动端用 Vaul Drawer；长文本 `break-words`、抽屉内纵向滚动，验收 `scrollWidth <= innerWidth`。 |

## 3. 模块边界与文件清单

### 3.1 纯解析/合并/Diff 层 `src/lib/parser/`（零网络、零 env、零 DB）

| 文件 | 职责 |
| --- | --- |
| `types.ts` | `ParsedCommunityFields`、`ListingHints`、`ParseEvidence`、`DiffFieldItem`、`ParsePreviewResponse`、`LlmExtraction`、`ExistingCommunitySnapshot`、可写叶子字段白名单。 |
| `normalize.ts` | 全角转半角、去零宽字符、统一空白与常见单位写法。 |
| `price.ts` | 单价/总价/面积识别、`万` 与 `元` 归一、反推均价与算式、歧义排除。 |
| `tags.ts` | 避坑/学区风险标签词表映射，带正负向上下文窗口（“有电梯/纯板楼/人车分流/不临街”不得误标）。 |
| `basic-fields.ts` | `name`、`plateNameHint`、`builtYear`、`buildingType`、`propertyType` 抽取。 |
| `school-metro.ts` | `schoolCard` 客观字段、`nearestMetro`（站名/距离/线路）抽取。 |
| `regex-parser.ts` | 聚合入口 `parseRegexText(rawText): ParseRegexResult`，组装 `parsed`、`listingHints`、`evidence`、`warnings`。 |
| `merge.ts` | `mergeRegexAndLlm(regex, llm)`：确定性数值以 regex 为准；LLM 只补缺失文本字段；标签取规范词表并集；丢弃星级。 |
| `diff-engine.ts` | 纯函数 `buildDiffFields(parsed, snapshot, metroSnapshot)`，不依赖 Drizzle/DB。 |
| `index.ts` | 对外导出；禁止导入 `@/server/*`、`@/lib/db/*`。 |

**纯函数约束**：不调用 `fetch`、不读 `process.env`、不打开数据库；`evidence` 为“字段 → 原文片段”的字符串映射，用于预览定位。

### 3.2 可选 LLM 层 `src/server/llm/`（唯一新增允许 `fetch` 与 `LLM_*` 的服务端目录）

| 文件 | 职责 |
| --- | --- |
| `config.ts` | 读取 `LLM_BASE_URL`/`LLM_API_KEY`/`LLM_MODEL`；规范化末尾 `/`；暴露 `llmConfigured`、有效 `model`、`baseUrlHost`（仅 hostname）。未设 `LLM_MODEL` 时默认 `deepseek-chat`（`.env.example` 首示例，可覆盖）。 |
| `schema.ts` | 上游 JSON 的 Zod Schema（`.strip()` 丢弃未知字段）：允许与 `ParsedCommunityFields` 同构的客观字段，禁止/丢弃 `communityStars`、`comboRating`；`avgPriceSqm>0`、`builtYear 1900–2100`。 |
| `client.ts` | `extractWithLlm(rawText)`：`POST {base}/chat/completions`，`AbortSignal.timeout(15_000)`；剥离 Markdown 代码围栏；Zod 校验；失败抛内部 `LlmDegradeError`（仅含中文原因与 HTTP 状态，不含 key/header/响应正文）。 |

**禁止**：`src/lib/parser` 导入 `src/server/llm`；只有 `parser-preview-service` 可组合两者。LLM 日志仅打印脱敏状态。

### 3.3 校验、仓库、服务与 API

| 文件 | 职责 / 关键契约 |
| --- | --- |
| `src/lib/validation/parser.ts` | `previewRequestSchema`、`commitRequestSchema`、`parserStatus` 类型；`rawText` trim 后 1–10,000 字符；`selectedFields` 枚举白名单；`fields` Schema 排除星级与 `name`/`plateId`。 |
| `src/server/repositories/parser-repository.ts` | 只读匹配：按 `plateId` 找板块、按板块名找候选、按 `(plateId, trim(name))` 找小区、全库同名唯一匹配；读当前 `workplace_hash` 的缓存；局部更新 `nearestMetro`（`set` 仅 `nearestMetro/fetchedAt/updatedAt`，必要时 `source`）。 |
| `src/server/services/parser-preview-service.ts` | 解析（regex / llm+降级）、板块/小区匹配、构建 Diff；**纯只读，零写库**。 |
| `src/server/services/parser-commit-service.ts` | 单 `db.transaction` 内 create/update；JSON 子字段局部合并；标签并集防御；`nearestMetro` 局部缓存写入。 |
| `src/server/http/handlers/parser.ts` | `handleParserStatus`、`handleParserPreview(request, db)`、`handleParserCommit(request, db)`；沿用 `jsonResponse`/`errorResponse`/`parseInput`。 |
| `src/app/api/parser/status/route.ts` | `runtime="nodejs"`, `dynamic="force-dynamic"`；`GET`。 |
| `src/app/api/parser/preview/route.ts` | 同上；`POST`。 |
| `src/app/api/parser/commit/route.ts` | 同上；`POST`。 |

错误沿用 `AppError`：`VALIDATION_ERROR→400`、`NOT_FOUND→404`、`DUPLICATE_COMMUNITY→409`、LLM 降级不算 HTTP 错误。错误消息禁止包含 key/Authorization/上游响应正文。

### 3.4 双端 UI

| 文件 | 职责 |
| --- | --- |
| `src/components/parser/use-paste-parser.ts` | 状态机：status/rawText/plateId/mode/parsed/diffFields/selectedFields/edits/preview/commit；名称/板块变化时带 `nameOverride`/`plateIdHint` 重跑预览并保留本地编辑。 |
| `src/components/parser/paste-parser-workspace.tsx` | 文本框、板块下拉、AI 开关（未配置时禁用+说明）、2 个北京示例填充、解析按钮、错误/成功反馈。 |
| `src/components/parser/parser-status-badge.tsx` | `离线正则模式` / `AI 深度提取可用`；降级时展示中文原因。 |
| `src/components/parser/parse-diff-preview.tsx` | 分组 Diff 卡片：勾选、可编辑 newValue、旧值/新值、`人工核定保护` 徽章、`pitfallTags=[]` 保护理由、房源参考摘要与反推算式、`nearestMetro` 缓存保护提示。 |
| `src/components/parser/parser-entry-dialog.tsx` | `/plates/[id]` 入口：`useMediaQuery("(min-width:1024px)")` 选择 Dialog 或 Vaul Drawer；默认 `plateIdHint=当前板块`；`onCommitted` 后刷新。 |
| `src/components/parser/sample-texts.ts` | 2 条北京示例文本（不含真实隐私信息）。 |
| `src/client/types.ts` / `src/client/api.ts` | 新增 `ParserStatusResponse`、`ParsePreviewResponse`、`ParseCommitRequest/Response`；`getParserStatus()`、`previewParse()`、`commitParse()` 复用既有 `request()`。 |

页面改造：
- `src/components/data/data-center-page.tsx`：Tabs 增加“粘贴解析”（`grid-cols-2 sm:grid-cols-4`），移除占位卡，内联工作台。
- 删除 `src/components/data/paste-parser-placeholder.tsx`。
- `src/components/plate/plate-detail-page.tsx`：工具栏“粘贴文本快速导入”，成功后 `handleMutated(...)` 刷新。

## 4. 精确接口契约

### 4.1 `GET /api/parser/status`

```ts
{ llmConfigured: boolean; defaultMode: "regex"; model: string | null; baseUrlHost: string | null }
```

- 仅当有效 `LLM_BASE_URL` + `LLM_API_KEY` 时 `llmConfigured=true`；`model` 为 `LLM_MODEL` 或默认 `deepseek-chat`，未配置时 null；`baseUrlHost` 仅 hostname，不含 path/query/凭据。

### 4.2 `POST /api/parser/preview`

请求：`{ rawText: string; mode?: "regex" | "llm"; plateIdHint?: string; nameOverride?: string }`

响应：

```ts
{
  engineUsed: "regex" | "llm";
  degradedFromLlm: boolean;
  degradeReason: string | null;
  resolvedPlate: { id; name; districtId } | null;
  matchedCommunity: { id; name; dataSource } | null;
  targetMode: "create" | "update";
  parsed: ParsedCommunityFields;
  listingHints: ListingHints;
  evidence: Record<string, string>;
  diffFields: DiffFieldItem[];
  warnings: string[];
}
```

- **严格只读**：服务只调用查询，不执行 insert/update/delete。
- `mode="llm"` 但未配置/异常/畸形 → `engineUsed="regex"`、`degradedFromLlm=true`、中文 `degradeReason`，流程不中断。
- 匹配顺序：`plateIdHint` → `plateNameHint` 全库唯一 → 全库同名小区唯一；`nameOverride` 优先于解析名。歧义时 `resolvedPlate=null` + warning。
- 使用默认画像 `DEFAULT_PROFILE_ID` 的 `workplaceHash` 判断已有地铁缓存；响应不含该 hash。

### 4.3 `POST /api/parser/commit`

请求：`{ targetMode: "create" | "update"; targetCommunityId?: string; plateId: string; name: string; fields: ParsedCommunityFields; selectedFields: string[] }`

> 请求名义沿用 spec 的 `ParsedCommunityFields`；服务端 Zod 仅保留可写叶子，`name`/`plateIdHint`/`plateNameHint` 等 identity 字段与任何星级字段被丢弃，不参与写入。

响应：`{ communityId; targetMode; appliedFields: string[]; skippedFields: string[]; metroCacheUpdated: boolean }`

- `create`：`name` + 有效 `plateId` + `avgPriceSqm>0` 必须齐全且 `avgPriceSqm` 在 `selectedFields`；同板块重名 → `409 DUPLICATE_COMMUNITY`；写入 `data_source="import"`，未选字段 `null`。
- `update`：`targetCommunityId` 必填且属于 `plateId`；只写 `selectedFields`；保持原 `dataSource`；不写 `viewing_notes`；不触碰坐标。
- JSON 局部合并：`qualityScores.*` / `schoolCard.*` 仅改选中子字段，保留 `communityStars`/`comboRating` 等未选内容。
- 标签防御：既有非空 `pitfallTags` / `schoolCard.riskTags` 与提交值取去重并集，绝不丢旧标签；既有 `[]`（已确认无硬伤）时按用户显式提交值写入。
- `nearestMetro` 选中时同事务更新当前 `workplace_hash` 缓存：已有行仅改 `nearestMetro`/`fetchedAt`/`updatedAt`，保留 `commuteResult`/`poiSummary`；`source` 为 `amap|manual` 保持不变，`fallback` 时改为 `manual`；无行则新建 `source="manual"`、通勤/POI 为 `null`。

## 5. 正则解析规则（确定性边界）

- **价格**：支持 `8.5万/㎡`、`8.5w/平`、`85000元/㎡`、`均价9.2万`。直接单价优先；仅当存在**唯一**“总价 + 面积”组合且无直接单价时反推 `Math.round(totalWan*10000/areaSqm)`，并输出 `derivedAvgPriceFormula`。多组或歧义 → 不反推 + warning。
- **数字排除**：`14号线`、`600米`、`2室1厅`、`3.2元/㎡/月`、`满5年` 不得被识别为建成年份/面积/房价。
- **建成年份**：必须邻近 `建成/竣工/交房/建于` 且 `1900–2100`。
- **规范值**：`buildingType ∈ {板楼, 塔楼, 板塔结合}`；`propertyType` 将 `已购公房/房改房` 归一为 `公房`，`商品房` 保留。
- **标签**：只输出 `VETO_TAGS ∪ MINOR_PITFALL_TAGS` 中的规范值；负向上下文（“有电梯/纯板楼/人车分流/不临街/远离高架”）不触发对应硬伤。学区风险只输出 `SCHOOL_RISK_TAGS` 值。
- **地铁**：`{stationName, distanceMeters, lines?}`；距离必须有“米/公里”单位；站名必须邻近“地铁/号线/站”。
- **无星级**：任何路径都不生成 `communityStars` / `comboRating`；文本无关键词时返回空 `parsed` + 温和 warning，不抛异常。

## 6. Diff 生成与默认勾选

叶子字段白名单（`field` 名即 commit 的 `selectedFields`）：

| group | fields |
| --- | --- |
| basic | `avgPriceSqm`, `builtYear`, `buildingType`, `propertyType` |
| quality | `qualityScores.plotRatio`, `qualityScores.parkingRatio`, `qualityScores.propertyFee`, `qualityScores.heatingType` |
| school | `schoolCard.zoneName`, `schoolCard.riskTags`, `schoolCard.schoolsSummary`, `schoolCard.policyNotes` |
| pitfall | `pitfallTags` |
| geo | `nearestMetro` |

`DiffFieldItem = { field,label,group,status,oldValue,newValue,defaultChecked,protectedByManual,reason? }`

1. 新目标或旧值为空：`add`，`defaultChecked=true`。
2. 旧值非空且等值：`unchanged`，`false`。
3. 旧值非空且不同：`overwrite`，`defaultChecked=false`；`dataSource="manual"` 时 `protectedByManual=true`。
4. 标签数组：旧数组非空 → 提议 `existing ∪ extracted`，若新增则 `status="add"`、默认勾选；旧值为 `[]` → `overwrite`、默认不勾选、`reason="已确认无硬伤，默认不破坏人工结论"`。
5. `nearestMetro`：当前缓存已有 `amap|manual` 地铁数据 → `overwrite` 且默认不勾选、`reason="已有实测/人工地铁缓存"`。
6. 任何 `communityStars` / `comboRating` 永不进入 Diff。

## 7. 零破坏性 Schema

- 复用 `communities`、`geo_enrichment_cache`；不新增表/列/索引/迁移。
- `data_source` 仍只取值 `seed|manual|import`；更新保持原值。
- `listings`、`viewing_notes` 只读保护，不参与写入。

## 8. LLM 降级与安全

- 触发：`mode="llm"` 且已配置；默认仍 regex，避免静默消耗配额。
- 请求：`{ model, messages:[system,user], temperature:0, max_tokens:~1200 }`；提示词要求仅返回 JSON、只用规范标签、禁止星级/编造。
- 成功：剥离 ````json` 围栏 → Zod → 规范标签过滤 → `mergeRegexAndLlm`（regex 数值优先，LLM 补缺，标签并集）。
- 降级：未配置、超时、网络错误、非 2xx、非 JSON、Schema 失败、`avgPriceSqm<=0` → regex 结果 + `degradedFromLlm=true` + 可读原因。
- 脱敏：不记录 key、Authorization、请求体、上游正文；`baseUrlHost` 也只暴露 host。

## 9. `constitution-guards.test.ts` 最小白名单演进

1. 删除已失效的 `粘贴解析实现` 禁止规则（004 已进入范围）。
2. 新增 `LLM_DIR = "src/server/llm/"`：仅该目录放行 `fetch(` 与 `LLM_(API_KEY|BASE_URL|MODEL)`。
3. 保留并继续拦截：非白名单 `fetch`、`NEXT_PUBLIC_AMAP`、硬编码 `sk-...`、`taxCalculator|二手房税费`。
4. 新增定向断言：`src/lib/parser/**` 不得含 `fetch(`、`process.env`、`@/server/`、`@/lib/db/`、`LLM_`；`src/server/llm/` 不得被 `src/lib/parser` 导入。
5. 保留“白名单只匹配目录本身、不放行父目录”的前缀断言。

## 10. 双端 UI 行为

- `/data`：Tabs 四栏（移动端 2×2）；工作台内联；示例按钮；解析后 Diff 卡片分组渲染；移动端编辑字段用 Vaul Drawer，桌面端用 Dialog/内联面板。
- `/plates/[id]`：工具栏按钮 → `ParserEntryDialog`，`plateIdHint` 预选当前板块；提交成功 `refresh()` 并提示，社区列表/评分实时更新。
- 所有长中文、旧/新值、公式说明 `break-words`；输入框 `min-w-0`；抽屉 `max-h-[94dvh]` 内部滚动；禁用整页横向溢出。
- 未配置 LLM：开关禁用 + `.env.local` 配置说明；AI 请求失败：保留原文与预览，显示降级原因。

## 11. 测试与门禁

| 层级 | 文件 | 覆盖 |
| --- | --- | --- |
| 单测 | `tests/unit/parser-regex.test.ts` | 5 类样本、价格歧义排除、否定语境、`pitfallTags=[]`、无关键词、零星级。 |
| 单测 | `tests/unit/parser-diff.test.ts` | add/overwrite/unchanged、manual 保护、标签并集/显式空数组、地铁缓存保护。 |
| 单测 | `tests/unit/parser-llm.test.ts` | Mock fetch 正常/围栏/超时/401/429/5xx/坏 JSON/Schema 越界/密钥脱敏/合并优先级。 |
| API/集成 | `tests/api/parser.test.ts` | 三路由状态码、400/404/409、错误契约、零写库前后全表快照。 |
| 集成 | `tests/integration/parser-commit.test.ts` | create 必填/重复 409、update 局部合并、缓存与 `viewing_notes` 不变、metro 保留通勤/POI。 |
| 组件 | `tests/components/paste-parser.test.tsx`、更新 `tests/components/data-center.test.tsx` | 开关禁用、Diff 勾选默认、编辑重匹配、提交反馈。 |
| 守卫 | `tests/unit/constitution-guards.test.ts` | 白名单边界与 parser 纯函数边界。 |

门禁：每个 Phase 结束运行 `npm run typecheck` 与相关 `vitest run <files>`；最终 `npm run test` 全绿、`npm run build`（`next build --webpack`）通过；手工验证无 Key 路径与 `1440×900`/`375×667`/`390×844` 零横向溢出。

## 12. 关键决策与风险

- **默认模型**：`LLM_MODEL` 未设时用 `deepseek-chat`；失败必降级，因此默认名只影响“已配置但未指定模型”的场景。
- **重匹配**：名称/板块变化由前端重调 preview，并保留用户在本地编辑过的字段值，避免覆盖人工微调。
- **数组提交**：服务端对非空旧标签做并集兜底，防止前端漏算导致旧标签丢失；显式 `[]` 视为人工结论，只有用户显式提交才覆盖。
- **一致性**：Diff 引擎输入为纯 `snapshot` 类型，不复用 Drizzle Row，确保 `src/lib/parser` 可独立测试且零 DB 依赖。
