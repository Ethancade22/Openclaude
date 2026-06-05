# OpenClaude 工作进展记录

> 这份文档记录 PPT 和技术报告之后的功能差异。当前仓库没有可用 git commit 基线，第一版基于现有代码、README、PPT 大纲和技术报告重建；后续按功能批次手动追加。

## 记录方式

每次追加建议包含四项：

- 日期：改动发生或验收的日期。
- 变化：新增、调整或删除了什么能力。
- 影响：Demo、技术报告或答辩叙事需要怎么更新。
- 验证：跑过的测试、构建或浏览器检查。

---

## PPT / 技术报告基线

时间：2026-05

已覆盖能力：

- 三层记忆架构：Episodic、Semantic、Generative。
- 内容感知 MCP 插件系统：RSS、Web Scraper、Summarizer、Deduplicator、Push Notifier。
- 增量式内容处理流水线：fetch、clean、URL 去重、SimHash、Embedding、summary、memory、recommendation、push。
- 透明推荐系统：个人/专家双风格 Why This、证据链、三档反馈。
- 本地优先存储：SQLite 保存内容、推荐、记忆、来源和运行统计。

Demo 叙事：

- 重点解释“为什么推荐这条内容”以及“反馈如何写入记忆”。
- 插件系统强调扩展能力，不把业务逻辑和 Agent Core 耦合。

---

## AIHOT 全量同步与渠道化 Source 管理

时间：2026-05 后续

变化：

- AIHOT 公开 API 接入从单页精选扩展到全量分页同步。
- 将 AIHOT 返回内容里的 `source` 聚合成渠道级内容源。
- 内容源写入 SQLite 后可在 Control 页单独启停、调质量分和用户权重。

影响：

- Demo 可以从“单一 AIHOT 数据源”升级为“多渠道内容源治理”。
- 推荐结果可以解释为同时受内容质量、来源权重和用户反馈影响。

验证：

- README 已加入 AIHOT 全量同步说明和 API 示例。
- Pipeline 路由测试覆盖全量同步参数与渠道注册。

---

## 12 小时定时同步

时间：2026-05 后续

变化：

- Web 后端加入 scheduler，支持按固定间隔自动运行 AIHOT 同步。
- 定时同步与手动运行复用同一 Pipeline 路径。

影响：

- OpenClaude 不只是一次性 Demo，而是可以持续更新的个人内容 Agent。
- 答辩时可以强调“定时收集 + 本地记忆 + 可控推荐”的闭环。

验证：

- `packages/web/src/scheduler.test.ts` 覆盖调度逻辑。

---

## 72 小时时效窗口

时间：2026-06-02

变化：

- 默认只推荐最近 72 小时内容。
- 超过窗口的内容在 adjust/define 模式下必须达到高分阈值才保留。
- `publishedAt` 缺失或非法视为旧内容；off 模式直接排除。

影响：

- “今日推荐”有明确时间边界，不再混入大量三天前甚至更早内容。
- 旧文保留从隐式行为变成可解释规则。

验证：

- MemoryManager 测试覆盖新鲜内容、低分旧文过滤、高分旧文数量上限。

---

## 调整 / 定义 / 禁用算法三模式

时间：2026-06-02

变化：

- 新增 `adjust`、`define`、`off` 三种推荐模式。
- `adjust`：保留记忆、实体兴趣、source 权重、质量分和反馈学习。
- `define`：用户显式填写关注关键词和排除关键词。
- `off`：关闭个性化和语义重排，只按发布时间倒序展示新鲜内容。
- Web Control 页新增算法控制面板；Feed 页显示当前模式和时效策略。

影响：

- 推荐控制从“调参数”扩展为“定义规则”和“关闭算法”。
- 与调研报告中 Artifact / Feedly Leo / Inoreader / 今日头条等模式可以对应讲解。

验证：

- 算法 API 测试覆盖默认值、保存和非法配置。
- MemoryManager 测试覆盖 define/off 行为。
- 浏览器检查确认 define/off UI 能正确显现。

---

## Agentic Control v1：OPENCLAUDE.md、Slash 命令栏、Plan → Recommend

时间：2026-06-02

变化：

- 新增项目根 `OPENCLAUDE.md`，用于声明用户关注、不想看和推荐规则。
- 后端新增偏好 profile API：`GET /api/preferences/profile`、`POST /api/preferences/reload`。
- Pipeline 运行和计划生成会在 adjust/define 模式合并 `OPENCLAUDE.md` 关键词；off 模式保持纯时间线。
- Web 全局新增 Slash 命令栏，支持 `/help`、`/adjust`、`/define`、`/exclude`、`/off`、`/run`、`/plan`、`/prefs`。
- 新增 `POST /api/pipeline/plan`，生成推荐前计划但不抓取外部内容。
- Control 页新增“推荐计划”区域，展示执行步骤、过滤规则和风险提示，可按计划运行。

影响：

- OpenClaude 更接近 Claude Code 的可控工作流：偏好文件、命令式控制、先计划再执行。
- Demo 可以新增一段：先 `/plan selected` 看推荐前计划，再 `/define Claude MCP` 调整策略，最后运行同一组参数。

验证：

- 偏好 API、Slash 命令解析、Pipeline plan 和 Memory 推荐规则已补单元/路由测试。
- `pnpm test` 通过：16 个测试文件、63 个测试。
- `pnpm build`、`pnpm --filter @openclaude/web build`、`pnpm --filter @openclaude/web build:server` 通过。
- 浏览器验收通过：命令栏在 Feed / Memory / Control 都显示；`/define Claude MCP Agent` 切换 define 并显示关键词输入；`/off` 隐藏关键词输入并禁用旧文阈值/上限；`/plan selected` 只生成计划且不改变 pipeline stats；`/prefs` 显示项目根 `OPENCLAUDE.md` 解析结果。
- 验收后算法设置已恢复默认 `adjust`。

---

## v1.1 文档同步：技术报告 + PPT + 大纲全面更新

时间：2026-06-03

变化：

- 技术报告 `docs/technical-report.md` 从 v1.0 升级到 v1.1：
  - 更新头部日期、版本号、摘要统计数据。
  - 新增 4 个章节：2.5 Web 前端架构、4.6 三种算法模式、5.5 Agentic Control、6.4 渠道来源管理与定时同步。
  - 更新 11 个现有章节：目录树、SQLite 表、Generative Memory (LLM 集成)、证据链、反馈闭环、Pipeline 阶段、三级去重、AIHOT API、代码统计、测试覆盖、未来展望。
  - 全部统计数据统一：~13,200 行生产代码 / ~15,400 行含测试 / 66 项测试 (17 文件) / 10 Pipeline 阶段 / 19 组件 / 224 i18n key。
- PPT 大纲 `docs/ppt-outline.md` 从 27 张重写为 31 张：
  - 4 张新幻灯片：Web 前端、三种算法模式、Agentic Control、渠道来源管理。
  - 14 张现有幻灯片更新：统计数据、阶段数、反馈机制、架构图、竞品对比。
- PPT 二进制文件 `openclaude-ppt-v1.1.pptx` 33 张幻灯片：
  - 使用 python-pptx 更新 29 张现有幻灯片文本内容。
  - 追加 4 张新幻灯片（Web 前端、算法模式、Agentic Control、来源管理），需在 PowerPoint 中手动调整顺序。
  - 备份原文件为 `openclaude-ppt-v1.0-backup.pptx`。

影响：

- 技术报告、PPT 大纲、PPT 二进制文件三者数据一致，答辩准备就绪。
- 新功能（三种算法、Agentic Control、Web 前端、渠道管理）在全部文档中体现。

验证：

- `pnpm test` 通过 66 项测试。
- PPT 内容验证：关键统计数据、新增功能描述已写入对应幻灯片。
- 技术报告与 PPT 交叉验证：行数/测试数/阶段数/组件数一致。
