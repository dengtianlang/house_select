# 北京楼市个人买房决策工作台 — 指标体系、数据结构与 MVP 设计文档

> 版本：v2.0（`/grill-me` 决议对齐稿 · Spec Kit SDD 上游产品基准）  
> 适用范围：服务个人在北京购置自住/改善/学区房产的本地化定量分析与决策记录工作台。

---

## 0. 设计决议总览（Decision Log）

经过一轮结构化需求访谈（`/grill-me`），以下 10 项核心架构与产品边界决议已拍板锁定，作为后续 **Spec Kit SDD（Spec-Driven Development）** 编写宪章（Constitution）与拆分特性规格（Spec）的唯一上游依据：

| 编号 | 决策主题 | 已确认方案 | 核心收益与权衡 |
| :--- | :--- | :--- | :--- |
| **D-01** | **产品定位** | **双轨折中**：底层模型保持通用，首批数据与功能围绕目标方向精耕 | 兼顾架构可扩展性与当前购房决策的直接可用性 |
| **D-02** | **最小分析粒度** | **板块 + 标杆小区锚点**：宏观潜力放板块层，通勤/价格/居住/学区落到每板块 2–4 个不同梯队的标杆小区（未补小区时降级用板块中心点） | 解决北京同一板块内部房龄、价格与地铁距离严重撕裂的问题 |
| **D-03** | **地理与地图 API** | **高德 API 为主 + 无 Key 降级模式**：配置高德 Key 启用早高峰通勤与 POI 自动补全；无 Key 时基于预置/手动数据与免 Key 底图正常运行 | 降低首次启动门槛，全链路统一 GCJ-02 坐标系 |
| **D-04** | **数据录入工作流** | **极简必填 + CSV/Excel 导入 + 粘贴文本解析**：填核心 3 项即可算分，支持批量表格导入及片段文本解析 | 极大幅度降低日常维护摩擦，避免工具使用两周后吃灰 |
| **D-05** | **粘贴文本解析机制** | **本地正则规则兜底 + 可选大模型 API 增强**（兼容 OpenAI 接口），且解析结果须人工预览确认后入库 | 离线零成本默认可用，配置 Key 后支持杂乱长文深度提取 |
| **D-06** | **评分引擎复杂度** | **精简可解释模型**：5 大维度 × 每维 2–3 核心指标（共 12 项），客观项动态绑定个人阈值，主观项统一 `1–5 星 + 依据` | 消除黑盒“伪精确”，一眼看清总分构成与数据覆盖率 |
| **D-07** | **学区建模深度** | **轻量结构化卡片**：记录学区片区、小升初组合星级、风险标签（多校/锁学位/滑档风险）与代表校文本备忘 | 砍掉高维护成本的多对多学校关系表，保留北京学区核心判据 |
| **D-08** | **预算与财务联动** | **MVP 含轻量“预算可买面积”与估算月供**；复杂北京二手房税费/组合贷精算留到 Phase 3 房源级 | 筛板块时直观看到“预算换空间”与月供承受力 |
| **D-09** | **技术栈与存储** | **Next.js (App Router) + TypeScript + Tailwind CSS + SQLite 单文件**（Drizzle ORM）+ CSV/JSON 一键备份导出 | 贴合本机 Node `v24.16.0` 环境，单文件零运维、数据完全私有 |
| **D-10** | **首批精耕与开发范式** | 首批种子数据围绕**朝阳 + 东城/通州方向**精耕（望京/CBD/酒仙桥等东北部及东部通勤圈）；开发严格采用 **Spec Kit SDD** | 首批数据直击目标通勤圈，开发过程由规格与验收标准驱动 |

---

## 1. 产品定位与四级决策漏斗

### 1.1 核心定位

本软件不是“简化版房产中介平台”，而是一个**可量化、可解释、可自定义权重的个人买房决策漏斗**。系统底层保持全北京通用的多维评估框架，而首批预置数据与交互体验优先聚焦于你实际关注的东北部、东部与核心城区通勤圈，确保一启动即可辅助真实看房与选筹。

### 1.2 四级买房决策漏斗

```mermaid
flowchart LR
    A["1. 买房画像与硬门槛<br/>预算 / 双人工作地 / 通勤与房龄底线"] --> B["2. 板块 + 标杆小区锚点筛选 (MVP 1.0)<br/>宏观潜力 + 锚点小区通勤/价格/居住/学区"]
    B --> C["3. 扩展小区库与深度对比 (Phase 2)<br/>同板块多梯队小区横评 / 避坑过滤 / 实地笔记"]
    C --> D["4. 房源台账与财务精算 (Phase 3)<br/>户型朝向 / 挂牌调价追踪 / 二手房税费月供"]
```

### 1.3 四项核心设计原则

1. **客观数据与主观打分严格分离**：通勤时长、地铁步行距离、均价、预算可买面积等客观字段由 API 或公式直接得出；城市界面、规划兑现度、物业口碑等主观星级必须附带 `rationale`（一句话文字依据）。
2. **所有总分可下钻解释（反黑盒“伪精确”）**：绝不输出无法解释的单一分数。任何评分均支持展开至 5 大维度、12 项核心指标原始值与数据覆盖率（`Confidence`）。
3. **硬门槛一票否决优先于加权打分**：超出总价承受上限、通勤超时或命中硬伤标签的选项，在加权排名之前即被筛选过滤或降级提示。
4. **Local-First 零 Key 优雅降级**：无论是高德地图 API 还是大模型文本解析 API，均遵循“无 Key 可用、有 Key 增强”原则，所有核心分析与本地台账操作均可在纯离线单机环境下完成。

---

## 2. 精简可解释评分体系（5 大维度 × 12 核心指标）

为解决北京同一板块内部房龄、价格与地铁距离差异巨大的痛点，系统采用**“板块宏观层 + 标杆小区锚点层”两级融合计算**：
- **区域潜力**归属板块层；
- **通勤、地铁步行、价格与购买力、居住质量与学区**优先读取该板块下各标杆小区的指标（同时保留“板块均值聚合 view”和“展开看标杆小区明细 view”）；若某板块尚未录入标杆小区，则自动降级使用板块中心点与板块参考均价参与计算，并在界面标记“板块中心点估算”。

### 2.1 硬门槛过滤器（Hard Filters，先筛后评）

在计算加权总分之前，依据 `UserProfile` 中的硬约束进行前置过滤（界面支持切换“隐藏淘汰项”或“折叠置灰并显示淘汰原因”）：

| 过滤维度 | 作用层级 | 过滤规则说明 | 典型场景 |
| :--- | :--- | :--- | :--- |
| **总价与购买力上限** | 标杆小区 / 板块 | 按用户目标居室最小面积估算：`目标最小面积 * 均价 <= 预算上限 * 1.1`（预留 10% 议价缓冲） | 预算 600 万想买标准两居（≥65㎡），自动过滤单价 10.5 万+ 且无小两居的小区 |
| **最大单程通勤时长** | 标杆小区 / 板块 | 支持单人与双人工作地：`max(commute_A, commute_B) <= T_max` 或加权平均 `<= T_avg` | 双职工要求两人早高峰单程均不超过 55 分钟 |
| **行政区/学区刚性约束** | 板块 / 小区 | 限定可选行政区白名单，或排除“高滑档风险”学区标签 | 明确只看朝阳或东城，或排除高风险多校派位片区 |
| **居住硬伤排除** | 标杆小区 | 命中用户勾选的绝对排斥标签（如 `无电梯`、`塔楼`、`回迁房`、`临高架/铁路`） | 明确不看顶层无电梯或纯塔楼小区 |

### 2.2 五大维度与 12 项核心子指标明细

| 维度 | # | 子指标名称 | 归属层级 | 类型与来源 | 0–100 标准化规则（动态绑定个人阈值） |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **一、区域潜力** | 1 | **产业吸附与轨道规划兑现** | 板块 | 主观（1–5 星 + 依据） | 评估距核心产业极（CBD/望京/酒仙桥/金融街/副中心等）的就业辐射与在建地铁线提升预期：`1–5 星` 线性映射 `[20, 100]` |
| | 2 | **二手流动性与新房分流压力** | 板块 | 主观（1–5 星 + 依据，可选换手率辅助） | 综合二手带看成交活跃度与周边同价位新盘分流压制情况：`1–5 星` 映射 `[20, 100]` |
| **二、学区** | 3 | **小升初组合质量** | 小区/板块 | 轻量学区卡片（1–5 星 + 校名备忘） | 重点看对口初中派位/直升质量与保底线（而非只看小学名气）：`1–5 星` 映射 `[20, 100]` |
| | 4 | **政策确定性与锁学位风险** | 小区/板块 | 轻量学区卡片（风险标签） | `单校确定/九年一贯`=95，`稳健多校派位`=75，`高滑档风险/受政策节点限制`=40；命中 `六年一学位已占用` 等备注可降档 |
| **三、居住质量** | 5 | **房龄与建筑/产权形态** | 标杆小区 | 客观（导入/粘贴解析） | 房龄按 `UserProfile.preferred_min_year` 动态映射（如 2015 后=95，2005–2015=75，2000 前=45）；板楼/纯商品房加权 +10，塔楼/公房适度修正，封顶 100 |
| | 6 | **社区品质与物业印象** | 标杆小区 | 主观（1–5 星 + 依据，可选容积率/车位辅助） | 综合绿化、人车分流、车位与物业口碑打分：`1–5 星` 映射 `[20, 100]` |
| | 7 | **实地避坑硬伤扣分** | 标杆小区 | 客观/人工标签 | 基线 100 分，每命中一项非否决类微瑕标签（如 `临主干道`、`无明显人车分流`、`自采暖成本高`）扣 15 分，最低 20 分 |
| **四、周边配套** | 8 | **早高峰通勤耗时** | 标杆小区（降级板块） | API（高德）/ 降级估算 | 动态绑定 `T_max`：耗时 `<= 0.5*T_max` 得 100 分，在 `[0.5*T_max, T_max]` 线性降至 60 分，`> T_max` 降至 20 分（双人按权重加权） |
| | 9 | **最近地铁站步行距离** | 标杆小区（降级板块） | API（高德）/ 手动 | `<= 500m`=100，`500–800m`=80，`800–1200m`=55，`> 1200m`=25；双线及以上换乘站额外 +8 分（封顶 100） |
| | 10 | **商业/三甲医疗/公园综合便利** | 标杆小区（降级板块） | API POI / 降级 1–5 星 | 有 Key 时由 1km 商超菜场、30 分钟三甲医院与 1.5km 公园数量加权合成；无 Key 时支持 1–5 星人工评定 |
| **五、交易与财务匹配** | 11 | **预算可买面积匹配度** | 标杆小区 / 板块 | 客观计算 | 计算 `可买面积 = 预算上限 / 均价`，对比画像 `target_area_sqm`：`>= 1.0x`=90–100，`0.8x–1.0x`=65–90，`< 0.8x` 线性递减至 25 |
| | 12 | **估算月供承受度** | 标杆小区 / 板块 | 客观计算 | 按目标总价（或 `可买面积*均价`）与首付/基准利率算等额本息月供，对比 `max_monthly_pay`：`<= 0.75x`=95，`0.75x–1.0x`=65–95，`> 1.0x` 递减 |

### 2.3 汇总公式、缺项置信度与预设权重模板

#### 缺项不误杀与置信度计算

当用户极简录入一个小区（仅填名称、板块、均价）时，缺失指标**不记为 0 分**，而是从维度分母权重中剔除，并同步输出该标的的**数据覆盖率（`Confidence`）**：

```text
维度得分 D_k = sum(s_i * w_i for i in valid_metrics_k) / sum(w_i for i in valid_metrics_k)
维度覆盖率 C_k = valid_count_k / total_count_k

综合总分 TotalScore = sum(D_k * W_k for k in valid_dimensions) / sum(W_k for k in valid_dimensions)
总体置信度 Confidence = sum(C_k * W_k) / sum(W_k)
```

界面规则：当 `Confidence < 70%` 时，得分旁显示半透明虚线环与“待补全 N 项指标”提示，避免缺数据的高分标杆误导排序。

#### 4 套开箱即用的预设权重模板（仅暴露 5 个一级维度滑块）

| 买房画像模板 | 区域潜力 | 学区 | 居住质量 | 周边配套（含通勤） | 交易与财务匹配 | 适用场景 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **1. 刚需通勤优先** | 20% | 10% | 15% | **35%** | **20%** | 上车首套，严控通勤耗时与预算购买力 |
| **2. 学区兼顾自住** | 15% | **35%** | 20% | 20% | 10% | 关注东城/朝阳学区派位确定性，同时要求基本居住底线 |
| **3. 改善居住优先** | 20% | 15% | **35%** | 20% | 10% | 置换次新三居，看重房龄、板楼、社区品质与物业 |
| **4. 资产保值流通** | **30%** | 20% | 20% | 15% | 15% | 看重产业吸附、地铁规划增量与二手换手流动性 |

---

## 3. 精简核心数据模型（SQLite + Drizzle ORM）

相比早期设想，v2.0 移除了重型的多对多 `SchoolDistrict` / `School` 关系表，收口为 **7 个核心实体**（MVP 1.0 启用前 5 张表，`Listing` 与 `ViewingNote` 为 Phase 3 预留结构）：

### 3.1 实体关系图（ER Diagram）

```mermaid
erDiagram
    UserProfile ||--o{ ViewingNote : records
    District ||--o{ Plate : contains
    Plate ||--o{ Community : anchors
    Community ||--o{ Listing : has
    Listing ||--o{ ViewingNote : evaluated_by
    Plate ||--o{ GeoEnrichmentCache : caches
    Community ||--o{ GeoEnrichmentCache : caches

    UserProfile {
        string id PK
        string name
        int budget_min_wan
        int budget_max_wan
        int down_payment_wan
        int max_monthly_pay
        float target_area_sqm
        json workplaces
        json weights
        json hard_filters
    }
    District {
        string id PK
        string name
        string school_policy_summary
    }
    Plate {
        string id PK
        string district_id FK
        string name
        float center_lng
        float center_lat
        int avg_price_sqm
        json potential_scores
        json school_card_default
        json tags
    }
    Community {
        string id PK
        string plate_id FK
        string name
        boolean is_benchmark
        float lng
        float lat
        int avg_price_sqm
        int built_year
        string building_type
        string property_type
        json quality_scores
        json school_card
        json pitfall_tags
        string data_source
    }
    GeoEnrichmentCache {
        string id PK
        string target_type
        string target_id
        string workplace_hash
        string source
        json commute_result
        json nearest_metro
        json poi_summary
        datetime fetched_at
    }
    Listing {
        string id PK
        string community_id FK
        string layout
        float area_sqm
        int ask_price_wan
        json price_history
        string status
    }
    ViewingNote {
        string id PK
        string listing_id FK
        string profile_id FK
        int rating
        string pros
        string cons
        datetime visited_at
    }
```

### 3.2 关键表与字段设计要点

> 坐标系约束：全库所有 `lng`、`lat` 字段统一存储 **GCJ-02（高德火星坐标系）**。

1. **`UserProfile`（买房画像）**
   - `workplaces`：`[{ id, name, lng, lat, mode: "transit" | "driving", weight: number }]`，支持 1–2 个工作地。
   - `weights`：`{ potential, school, quality, amenities, finance }`（和为 100）。
   - `hard_filters`：`{ maxCommuteMinutes, allowedDistricts, minBuiltYear, excludedTags }`。
   - `loan_params`：`{ downPaymentRatio, years, interestRate }`（用于实时计算估算月供）。

2. **`Plate`（板块）**
   - `potential_scores`：`{ industryTransitStars, industryTransitRationale, liquiditySupplyStars, liquiditySupplyRationale }`。
   - `school_card_default`：当板块下小区未单独填写学区卡片时作为片区默认继承值。

3. **`Community`（标杆小区 / 备选小区）**
   - **极简必填**：仅 `name`、`plate_id`、`avg_price_sqm` 即可入库并参与全部基础打分。
   - `is_benchmark`：布尔值，标识是否为所属板块的锚点标杆小区（MVP 看板默认在每个板块下展示其 2–4 个标杆小区）。
   - `school_card`（轻量学区卡片）：`{ zoneName: string, comboRating: 1|2|3|4|5, riskTags: string[], schoolsSummary: string, policyNotes: string }`。
   - `quality_scores`：`{ communityStars, communityRationale, plotRatio?, parkingRatio?, propertyFee?, heatingType? }`。
   - `pitfall_tags`：字符串数组，如 `["临高架", "无电梯", "塔楼"]`。

4. **`GeoEnrichmentCache`（地理与通勤缓存表）**
   - `source`：`"amap" | "fallback" | "manual"` —— 显式区分高德真实测算、无 Key 种子/坐标降级估算、以及人工修正值，便于 UI 展示可信度标签。
   - `workplace_hash`：由 `UserProfile.workplaces` 坐标和出行方式计算；修改工作地时自动判定缓存失效或触发重新补全。

---

## 4. Local-First 混合数据流、种子范围与零摩擦录入

### 4.1 首批种子数据规划（朝阳 + 东城/通州精耕 + 全市横向基准）

为保证开箱即用且贴合目标通勤圈，首批内置种子库约 **16–20 个板块 + 40–55 个标杆小区**：

| 区域分组 | 精耕板块示例 | 典型决策权衡特征（每板块挂 2–4 个不同梯队标杆小区） |
| :--- | :--- | :--- |
| **朝阳精耕（核心）** | 望京、酒仙桥/将台、太阳宫、朝青（青年路/十里堡）、北苑/来广营、常营/管庄、双井/百子湾、亚运村/安贞 | 覆盖望京/CBD 强通勤、老破小 vs 次新品质断层、朝阳多校划片差异与东北部轨道规划 |
| **东城精耕** | 和平里、崇文门、广渠门、东直门/北新桥 | 体现东城锁区学区（学区卡片高确定性）与房龄老、总价单价高的居住质量取舍 |
| **通州精耕** | 运河核心区/新华大街、物资学院/草房外溢带、梨园/九棵树 | 体现预算换大面积空间、副中心轨道增量与新房供应分流压力 |
| **全市横向参照（基准）** | 海淀（清河/上地）、丰台（丽泽）、大兴（亦庄核心区） | 提供跨区性价比标尺，验证同预算在不同方向的购买力差异 |

### 4.2 高德 API 集成与无 Key 优雅降级

```mermaid
flowchart TB
    Trigger["用户点击补全通勤与 POI / 修改工作地"] --> CheckKey{"是否配置高德 Key?"}
    CheckKey -->|"是 (增强模式)"| Queue["限流请求队列 (QPS<=2)<br/>高德 Web 服务: 早高峰公交/驾车 + 地铁/POI"]
    Queue --> Cache["写入 GeoEnrichmentCache<br/>source = 'amap'"]
    CheckKey -->|"否 (无 Key 降级模式)"| Fallback["读取内置种子通勤基线 / 距离估算<br/>支持页面内手动微调"]
    Fallback --> Cache2["写入 GeoEnrichmentCache<br/>source = 'fallback' | 'manual'"]
    Cache --> Score["本地评分引擎秒级重算"]
    Cache2 --> Score
```

- **地图视图降级**：配置高德 JS API Key 时加载高德底图 2.0（原生 GCJ-02）；未配置 Key 时平滑切换为免 Key 开源地图（Leaflet + 坐标气泡层/矢量底图）或坐标分布画布，确保首页看板永不白屏报错。

### 4.3 三种零摩擦数据录入工作流

1. **极简表单录入**：新增标杆小区只需输入“名称 + 所属板块 + 均价”，其余指标随调研逐步补充。
2. **标准 CSV / Excel 批量导入**：提供 `plates_template.csv` 和 `communities_template.csv`，导入时按 `名称 + 板块` 做 Upsert 合并，**绝不清空已有的地理缓存与看房笔记**；支持一键导出完整 JSON / SQLite 备份。
3. **粘贴文本解析（双模引擎）**：
   - 在 `/data` 或任意板块详情页打开“粘贴文本快速导入”，直接粘贴链家/贝壳小区详情、中介朋友圈/微信发的房源简介或学区分析段落；
   - **默认本地正则解析器**（离线零成本）：提取 `小区名`、`挂牌/均价`、`总价`、`面积`、`建成年份`、`板楼/塔楼`、`产权性质`、`物业费`、`供暖`、`满五唯一`、`地铁距离` 及常见避坑关键词；
   - **可选大模型增强**：若用户在 `.env.local` 配置了 `LLM_API_KEY` 与 `LLM_BASE_URL`（兼容 OpenAI Chat Completions 格式），可勾选“使用 AI 深度提取”解析非结构化长文并自动归类风险/避坑标签；
   - **安全入库闸门**：解析后必须弹出**结构化预览确认卡片（高亮新增字段与待覆盖旧值的 Diff）**，用户勾选确认后才写入 SQLite。

---

## 5. MVP 1.0 页面流、技术栈与分期路线

### 5.1 推荐技术栈（匹配本机 Node `v24.16.0` 环境）

| 层级 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| **应用框架** | **Next.js (App Router) + TypeScript** | 前后端一体，本地 `npm run dev` 启动；服务端 API Route 保管高德/LLM Key 并直连 SQLite |
| **UI 组件库** | **Tailwind CSS + shadcn/ui** | 构建高信息密度卡片、动态调权滑块、Diff 预览弹窗与对比矩阵 |
| **本地数据库** | **SQLite (`data/house.db`) + Drizzle ORM** | 零运维单文件数据库，天然适配本地 Node 环境，备份仅需拷贝文件 |
| **地图与图表** | **高德 JS API 2.0（无 Key 降级 Leaflet）+ ECharts** | 板块/标杆小区地图联动、五维雷达图、均价 vs 综合得分四象限散点图 |
| **导入与解析** | **SheetJS (`xlsx`) + PapaParse + Zod** | Excel/CSV 解析、标准化 JSON 备份校验与文本解析输出结构化校验 |

### 5.2 MVP 1.0 五个核心页面

1. **`/profile` — 买房画像与硬门槛页**：设定总价预算、目标面积、首付/贷款参数、1–2 个工作地（支持高德地理编码或手动输入坐标）、硬门槛条件、4 套预设权重切换与 5 维滑块微调。
2. **`/` — 北京板块与标杆小区地图看板（核心首屏）**：
   - 左侧栏：快捷筛选（行政区、硬门槛状态、价格带）+ 实时 5 维调权抽屉 + 板块综合排行榜；每个板块卡片**可原地展开其下属 2–4 个标杆小区锚点**，显示各小区**“预算可买面积 / 估算月供 / 通勤 / 学区标签”**；
   - 右侧区：地图气泡联动（高德底图或无 Key 降级视图），标注工作地位置、板块与标杆小区分布；
   - 底部常驻对比栏：勾选 2–4 个板块或标杆小区一键进入横向对比。
3. **`/compare` — 横向对比工作台**：
   - 并排五维雷达图；
   - “均价 vs 综合得分”四象限散点图（识别高分低价性价比区域）；
   - 12 项核心指标逐行对比表，自动高亮最优项、硬伤警告与数据覆盖率。
4. **`/plates/[id]` — 板块详情与标杆小区管理页**：
   - 板块总分可解释拆解树（展示各指标原始值、动态阈值映射过程、`rationale` 及地理数据源状态）；
   - 板块内标杆小区列表（支持极简新增、行内调整 1–5 星评分、编辑轻量学区卡片与避坑标签）。
5. **`/data` — 数据导入导出与 API 补全中心**：
   - **粘贴文本快速解析面板**（本地正则 / 可选 LLM + Diff 预览确认弹窗）；
   - CSV/Excel 模板下载与批量导入、全库 JSON / `.db` 一键导出备份；
   - 高德 API 补全状态与手动刷新队列（清晰展示当前是 `高德增强模式` 还是 `无 Key 降级模式`）。

### 5.3 分期演进路线图

| 阶段 | 核心范围 | 主要能力 |
| :--- | :--- | :--- |
| **MVP 1.0** | 板块 + 标杆小区锚点筛选 | 画像硬门槛、5 维 12 指标精简评分、购买力/月供估算、朝阳/东城/通州种子库、高德/无 Key 双模地图与补全、粘贴文本解析、横向雷达对比 |
| **Phase 2** | 扩展小区库与深度看房筹备 | 大规模导入目标板块下全量备选小区、细化小区微环境评分与实地避坑清单、学区片区专项对比视图 |
| **Phase 3** | 实地看房台账与财务精算 | 房源级历史调价曲线（`price_history`）、看房图文笔记（`ViewingNote`）、北京二手房满五唯一/公房土地出让金/组合贷精算器、对比报告导出 |

---

## 6. 工程与决策避坑指南

1. **全链路 GCJ-02 坐标系**：高德使用 GCJ-02，百度使用 BD-09，GPS/部分开源边界使用 WGS-84。数据库与地图渲染统一使用 GCJ-02，外部坐标入库必须先做坐标纠偏。
2. **反“伪精确”陷阱**：当两个板块总分相差在 3 分以内时，应引导用户进入 `/compare` 对比具体 trade-off（如用多 15 分钟通勤换 15㎡ 面积和次新房龄），而非盲从总分小数点。
3. **北京早高峰通勤真实性**：坚决避免仅以直线距离替代通勤；有高德 Key 时优先采样早高峰公共交通规划时间，并单独展示“到最近地铁站真实步行距离”。
4. **API 配额与本地隐私**：高德个人开发者日配额有限，强依赖 `GeoEnrichmentCache` 缓存；高德 Key 与可选 LLM Key 仅保存在本地 `.env.local`（列入 `.gitignore`），严禁硬编码或提交至仓库。
5. **粘贴文本解析防幻觉与防覆盖**：无论是本地正则还是 LLM 提取，均不得绕过确认弹窗直接修改已有记录；对于已由用户手动标定过的字段，预览 Diff 时默认取消勾选覆盖。

---

## 7. 开发过程规范 — 基于 Spec Kit 的 SDD（Spec-Driven Development）

本项目自初始化起严格采用 **GitHub Spec Kit** 的**规格驱动开发（Spec-Driven Development）**流程推进：先确立不可妥协的项目宪章与特性规格，再由规格推导技术方案与任务拆解，最后逐项编码并按验收标准验证。

### 7.1 SDD 开发闭环

```mermaid
flowchart LR
    C["1. Constitution<br/>项目宪章<br/>固化架构红线与质量底线"] --> S["2. Specify<br/>编写特性 Spec<br/>用户故事 + Given/When/Then 验收标准"]
    S --> P["3. Plan<br/>技术实现方案<br/>Schema / API 契约 / 降级路径"]
    P --> T["4. Tasks<br/>拆解可执行任务<br/>带测试与验证门禁的原子清单"]
    T --> I["5. Implement & Verify<br/>逐任务编码 + 自动化/手工核验"]
```

### 7.2 MVP 1.0 的 Spec 切片规划

为控制单次变更半径、确保每个增量都可独立测试与演示，MVP 1.0 拆分为以下 4 个有序 Spec 切片：

| Spec 序号与标识 | 核心交付范围 | 关键验收门禁（示例） |
| :--- | :--- | :--- |
| **`001-foundation-seed-scoring`** | Next.js + SQLite (Drizzle) 骨架、朝阳/东城/通州种子数据、画像硬门槛、5 维 12 指标评分与预算可买面积/月供计算引擎 | 评分与硬门槛计算具备完整单元测试；缺失字段不记 0 分且正确输出 `Confidence`；`npm run build` 与测试全绿 |
| **`002-plate-map-and-compare`** | `/` 首屏看板（板块 + 标杆小区锚点联动展开）、`/profile` 实时调权、`/compare` 雷达图与四象限散点图、`/plates/[id]` 拆解页；高德/无 Key 降级地图 | 无任何 Key 启动应用时，地图与看板可正常渲染交互；调权滑块实时重排并在各页面体现可解释拆解 |
| **`003-geo-enrichment-and-io`** | 高德 Web 服务 API 队列与 `GeoEnrichmentCache` 持久化缓存、无 Key 降级标记、CSV/Excel 模板导入与 JSON/DB 导出 | 重复请求同一工作地命中本地缓存不发外网；CSV 重复导入按名称 Upsert 不丢失已有看房或缓存数据 |
| **`004-paste-text-parser`** | 本地正则规则解析器 + 可选 OpenAI 兼容 LLM 结构化提取 + Diff 预览确认入库弹窗 | 离线状态下粘贴典型贝壳/中介房源文本可准确抽出均价/面积/房龄/楼型等字段；未点击确认前数据库零变更 |

### 7.3 本机 Spec Kit 启动准备说明

当前工作区环境检查情况：
- 已具备：`git`、`node v24.16.0`、`npm`、`sqlite3`；
- 尚未安装：`uv` 与 `specify` CLI。

进入开发阶段时，可采用以下任一方式启动 Spec Kit 体系：
1. **标准 CLI 方式**：安装 `uv` 后在项目根目录执行 `git init` 及 `uvx --from git+https://github.com/github/spec-kit.git specify init .`，生成标准 `.specify/` 目录与工作流模板，随后依次编写宪章与 `001`–`004` 号 Spec。
2. **轻量目录方式**：若暂不安装 `uv`，可直接按 Spec Kit 标准目录结构在本仓库建立 `.specify/memory/constitution.md` 与 `specs/001-foundation-seed-scoring/{spec,plan,tasks}.md` 推进同等严格的 SDD 闭环。
