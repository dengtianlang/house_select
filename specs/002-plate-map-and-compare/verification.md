# 002 验收记录：双端响应式看板、地图与横向对比

**Date**: 2026-12-01 | **Branch**: `002-plate-map-and-compare` | **Base**: 001 commit `89f977f`

**Environment**: macOS Intel x86_64 · Node `v24.16.0` · Next.js 16.4.6 · `next build --webpack` · `agent-browser 0.41.1`

---

## 1. 自动化门禁

| 命令 | 结果 |
| :--- | :--- |
| `npm run test` | **37 个测试文件 / 156 个测试全部通过**（001 既有 93 条 + 002 新增 63 条） |
| `npm run typecheck` | 通过 |
| `npm run build`（`next build --webpack`） | 通过；`/`、`/profile`、`/data` 静态，`/compare`、`/plates/[id]` 与 7 个 API 动态 |
| `npm run verify`（001 回归） | 全部 PASS；全量评估 p50 ≈ 19.4 ms |

> Vitest 改为 `fileParallelism: false`：001/002 性能门禁对并行 CPU 竞争敏感，串行运行保证 p50 稳定。

## 2. 本地 API 冒烟（dev server）

| Endpoint | 状态 | 实测 |
| :--- | :---: | :--- |
| `GET /api/health` | 200 | `seeded:true`，6/18/51/1/69 |
| `GET /api/evaluations` | 200 | 18 板块、6 行政区、69 个 mapPoint |
| `GET /api/profile` | 200 | 默认画像、`commuteCache.available=true`、69 条缓存 |
| `GET /api/plates/plate-wangjing` | 200 | 望京评估、3 个标杆、districtName=朝阳 |

API handler 集成测试覆盖 GET/POST `/api/evaluations`、画像读写、板块列表/详情、小区 GET/POST/PATCH、409/400/404 错误映射、健康检查 503。

## 3. 双端视口验收（agent-browser）

### 桌面端 `1440×900`

| 页面 | 整页横向溢出 | 结果 |
| :--- | :---: | :--- |
| `/` | 否（`scrollWidth=clientWidth=1440`） | 左榜右图；17/18 通过视图；无 Key 徽章可见；无 console/page error |
| `/compare?targets=...` | 否 | 2 个 ECharts canvas；矩阵存在；首列 `position: sticky`；表格容器 1316/1316（桌面无需横滑） |
| `/profile` | 否 | 画像表单完整加载 |
| `/plates/plate-wangjing` | 否 | 12 项拆解树、标杆列表加载 |
| `/compare`（无目标） | 否 | 空态“请选择 2–4 个候选标的” |
| `/data` | 否 | 仅 003/004 占位说明 |

### 移动端 `390×844` / `375×667`

| 页面 | 整页横向溢出 | 结果 |
| :--- | :---: | :--- |
| `/` @390 / @375 | 否（`scrollWidth=clientWidth=390/375`） | 底部 Tab（看板/对比/画像/数据标签在抽屉之上可见）、Vaul 三档抽屉（0.3/0.6/0.92）、抽屉顶部对比栏均可见；地图免 Key 徽章可见 |
| `/compare` @390 | 否（390=390） | 图表 2 canvas；矩阵容器 `scrollWidth=760 > clientWidth=330`（仅容器内横滑）；首列 `position: sticky; left: 0px` |
| `/profile` @390 | 否 | 单列表单正常 |
| `/plates/plate-wangjing` @390 | 否 | 拆解树/标杆列表正常 |
| `/data` @390 | 否 | 占位说明正常 |

### 地图双模

- **无 Key 模式**：以空 `NEXT_PUBLIC_AMAP_KEY` / `NEXT_PUBLIC_AMAP_SECURITY_CODE` 启动，页面显示“免 Key 降级视图 · GCJ-02 坐标画布”，marker 可点击，无 error。
- **有 Key 模式**：使用本地 `.env.local`（未输出任何密钥值），页面显示“高德增强视图”，存在 `.amap-container`，无 error/overflow。
- 高德脚本仅在浏览器加载；服务端未调用高德 Web 服务（宪章守卫测试扫描 `src/app/api`、`src/server`、`src/lib`）。

## 4. 真实 UI 交互（临时数据库，已删除）

使用 `/tmp/house-002-verify.db`（迁移 + seed）启动 dev，完成：

1. `/profile` 修改总价上限为 700 万 → 保存成功；“预算 700万”回显。
2. `/` 点击“学区兼顾自住”预设 → 权重实时变为 15/35/20/20/10。
3. `/plates/plate-wangjing` 极简新增“UI验证小区 / 90000 元/㎡” → 成功提示、列表出现、Confidence 50% 低置信度提示。
4. 编辑小区社区质量星级 4 + 一句依据 → 保存成功、评分/覆盖率刷新。
5. 所有操作页面均无整页横向溢出、无 console/page error。

临时数据库与 dev server 验收后已停止并清理，未改动 `data/house.db`。

## 5. 截图（ephemeral）

- `/tmp/house-002-desktop-dashboard.png`
- `/tmp/house-002-mobile-dashboard-390.png`
- `/tmp/house-002-mobile-dashboard-fixed.png`
- `/tmp/house-002-mobile-dashboard-final.png`（最终层级：Tab 标签、对比栏、清理后的地图标签）
- `/tmp/house-002-desktop-compare.png`
- `/tmp/house-002-mobile-compare.png`
- `/tmp/house-002-mobile-profile.png`
- `/tmp/house-002-mobile-plate.png`
- `/tmp/house-002-desktop-plate.png`
- `/tmp/house-002-desktop-dashboard-amap.png`

## 6. 已知边界

- 003 高德 Web 服务通勤/POI 批量补全、CSV/Excel 导入导出仍未实现。
- 004 粘贴解析/LLM 与 Diff 确认仍未实现。
- `/data` 仅为占位说明页。
- 画像页未实现高德地图点选工作地（Spec 中为可选增强）；提供 GCJ-02 商圈快选 + 手动坐标。
- 无 Key 画布为纯离线 GCJ-02 坐标视图，不提供真实街道底图；UI 明确标注来源。
