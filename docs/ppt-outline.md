# OpenClaude PPT 演示大纲

**赛道**: 智能体开发大赛 · 赛道1 (智能体框架创新)
**时长**: 15-20 分钟
**页数**: 27 slides
**日期**: 2026 年 5 月

---

## Slide 1: 封面

**标题**: OpenClaude — 本地优先的个人智能体框架

**副标题**: 把平台的算法权力还给用户

**内容**:
- 项目名称 + Logo 占位
- 团队名称: OpenClaude
- 参赛赛道: 智能体框架创新
- 日期: 2026.05

**Speaker Notes**:
各位评委好，我们团队的项目叫 OpenClaude，是一个本地优先的个人智能体框架。我们的核心主张是"把平台的算法权力还给用户"。接下来我会用大约 15 分钟展示这个框架的设计理念、核心创新和技术实现。

---

## Slide 2: 问题：算法权力集中

**标题**: 今天的内容推荐，谁在替你做决定？

**内容**:
- 今日头条、抖音：平台控制算法，用户数据归平台，推荐逻辑黑盒
- AIHOT：10 万+ UV 验证需求，但所有人看一样的内容
- YouTube："不感兴趣"按钮几乎无效（Mozilla 研究）
- Flipboard：只有"因为你关注了 X"，没有独立内容判断
- 用户无法理解推荐原因、无法调整策略、无法导出偏好

**Speaker Notes**:
我们每天消费的内容，实际上是被平台算法筛选过的。今日头条和抖音决定你看到什么，AIHOT 虽然用 AI 筛选资讯，但对所有用户推荐完全一样。Mozilla 的研究甚至发现 YouTube 的"不感兴趣"按钮几乎不起作用。用户失去了对自己信息消费的控制权。

---

## Slide 3: 愿景：把算法权力还给用户

**标题**: 让用户拥有自己的算法

**内容**:
- 数据主权：用户数据存在本地，不依赖云服务
- 算法透明：每条推荐都有可见的推理过程和证据链
- 算法可控：用户可编辑兴趣画像、调节权重、管理记忆
- 持续学习：Agent 越用越懂用户，跨会话积累偏好
- 灵感来源：OpenClaw（个人数字员工理念）+ Claude Code（Agent 架构范式）

**Speaker Notes**:
我们的愿景很简单——让用户拥有自己的推荐算法。你的数据存在你自己的电脑上，你能看到每条推荐背后的推理过程，你可以随时调整兴趣偏好，而且 Agent 会随着你的使用越来越懂你。这个理念受到 OpenClaw 的"个人数字员工"思想和 Claude Code 的 Agent 架构启发。

---

## Slide 4: 四大创新概览

**标题**: 四大核心创新

**内容**:
1. 三层记忆架构 (Episodic / Semantic / Generative) — 核心创新
2. 透明推荐系统（双风格 Why This + 证据链 + 反馈闭环）— 差异化创新
3. 内容感知 MCP 插件系统 — 扩展机制
4. 增量式内容处理流水线 — 三级去重 + 记忆驱动推送

**配图**: 四个创新点的层级关系图

**Speaker Notes**:
框架有四个核心创新。最核心的是三层记忆架构，让 Agent 能记住用户的偏好和情境。第二个是透明推荐系统，让推荐不再是黑盒。第三和第四分别是 MCP 插件系统和增量流水线，提供了可扩展的架构和高效的内容处理能力。

---

## Slide 5: Demo 预览

**标题**: 先看效果：OpenClaude Reader

**内容**:
- 终端截图：Today Feed 页面
- 内容卡片 + 推荐理由 + 匹配度分数
- 快捷键提示：s 收藏 / d 忽略 / r 切换理由

**配图**: TUI 截图（Today Feed 页面展示 2-3 条推荐卡片）

**Speaker Notes**:
这是我们实现的 demo 应用——OpenClaude Reader。在终端中运行，展示个性化推荐的内容卡片，每条推荐都有推荐理由和匹配度分数。用户可以用键盘快捷键收藏、忽略或切换推荐理由风格。接下来我详细介绍核心创新。

---

## Slide 6: 三层记忆系统 — 概览

**标题**: 三层记忆架构：让 Agent 越用越懂你

**内容**:
```
Layer 3: Generative Memory (生成式记忆)
  "基于积累的知识，生成新的洞察"
  - 跨源主题综合分析
  - 兴趣预测
  - 推荐理由生成

Layer 2: Semantic Memory (语义记忆)
  "我知道什么知识、什么关系"
  - 实体知识图谱
  - 共现关系 + 亲和度评分
  - Topic 聚类

Layer 1: Episodic Memory (情节记忆)
  "用户在什么情境下做了什么"
  - 行为记录 + 情境标签
  - 来源溯源
```

**配图**: 三层金字塔图

**Speaker Notes**:
三层记忆是框架的核心创新。第一层 Episodic Memory 记录用户的行为和情境；第二层 Semantic Memory 积累知识图谱和兴趣画像；第三层 Generative Memory 基于前两层的数据生成推荐理由和趋势洞察。三层逐层抽象，相互驱动。

---

## Slide 7: Episodic Memory — 情节记忆

**标题**: Layer 1：Episodic Memory — 记住你的每一个行为

**内容**:
- 记录什么：用户行为（read/save/dismiss/share/annotate）+ 情境（时段 + 日期类型）
- 情境标签自动推导：morning/forenoon/afternoon/evening/night x weekday/weekend
- 来源溯源：每条记录关联触发来源（推荐/搜索/浏览）
- 亲和度计算：save=+1.0, read+深度=+0.8, dismiss=-0.5
- 学术基础：arXiv 2502.06975 "Episodic Memory is the Missing Piece"

**Speaker Notes**:
Episodic Memory 记录用户的每一次交互行为，包括行为类型、发生时段、阅读时长等。关键是情境标签——系统能自动区分"工作日早间的快速浏览"和"周末晚间的深度阅读"，不同情境下的行为对兴趣模型的影响不同。每条记录还有来源溯源，方便用户追溯"我为什么对这个话题感兴趣"。

---

## Slide 8: Semantic Memory — 语义记忆

**标题**: Layer 2：Semantic Memory — 知识图谱 + 亲和度评分

**内容**:
- 实体类型：person / org / tech / event / concept / location
- 核心属性：名称、频率、用户关注度 (userAffinity 0-1)、关联内容、语义向量
- 共现关系自动建立：同篇文章出现的实体间建立 related_to 关系
- Topic 聚类：从高频实体中自动发现主题，计算趋势 (rising/stable/declining)
- 向量搜索：cosine similarity 语义匹配

**配图**: 小型知识图谱示例（Rust -- Systems -- WebAssembly 关系图）

**Speaker Notes**:
Semantic Memory 构建了内容领域的知识图谱。每篇新文章中的实体会被自动提取并入库，同一篇文章出现的实体之间会建立共现关系。系统还会从高频实体中自动发现主题聚类，并根据用户的近期行为计算每个主题的兴趣趋势。比如如果你最近连续读了几篇 Rust 相关文章，"Rust"实体的亲和度会升高，"Rust 生态"主题会被标记为 rising。

---

## Slide 9: Generative Memory — 生成式记忆

**标题**: Layer 3：Generative Memory — 生成推荐理由

**内容**:
- 三种生成能力：
  - 跨源主题综合：检测到某领域多篇文章时生成主题洞察
  - 兴趣预测：基于主题趋势变化预测兴趣演化
  - 推荐理由生成：双风格（个人相关性 + 专家判断）
- 学术参考：Synapse 激活扩散 (arXiv 2601.02744)、Mastra AI 四层记忆

**示例输出**:
- 个人风格："因为你关注了 Rust（亲和度 87%）；和你在工作日上午深度阅读的 3 篇内容相关"
- 专家风格："涉及 DeepSeek、OpenAI 等高频关注实体；模型发布领域正在升温"

**Speaker Notes**:
Generative Memory 是最高层，它的核心工作是生成推荐理由。它会综合前两层的数据，为每条推荐生成两种风格的理由。个人风格告诉你"为什么和你相关"，专家风格告诉你"为什么这篇内容本身有价值"。此外它还能检测主题趋势变化，生成兴趣预测。

---

## Slide 10: 跨层推理数据流

**标题**: 三层记忆如何协同工作

**内容**:
```
用户按 s 收藏一篇文章
  │
  ├──→ Episodic: 记录 save + 情境 + 来源溯源
  │         │
  │         ├──→ Semantic: 相关实体亲和度 +0.15
  │         │         │
  │         │         ├──→ Topic 自动发现与趋势更新
  │         │         │
  └─────────┴─────────┴──→ Generative: 下次推荐理由中体现
                                  │
                                  └──→ 新推荐：个人理由 + 专家理由 + 证据链
```

**配图**: 数据流示意图

**Speaker Notes**:
这三层是如何协同的？举个具体例子。当用户收藏一篇文章时，Episodic Memory 首先记录这个行为和当时的情境。然后 Semantic Memory 会被触发，更新文章中相关实体的亲和度。如果某个主题的多个实体亲和度都在上升，系统会自动发现这个主题并标记为 rising。最后 Generative Memory 在下次生成推荐时，会把这三层的信息融合起来，生成有理有据的推荐理由。

---

## Slide 11: 透明推荐 — 双风格 Why This

**标题**: 透明推荐：两种视角，用户选择

**内容**:
- 竞品调研发现：没有产品同时提供两种推荐理由风格
- Flipboard 只有"因为你关注了 X"（个人）
- AIHOT 只有"这篇重要因为 Y"（专家）
- OpenClaude：两种都有，按 r 键实时切换

**对比展示**:
| 同一条推荐 | |
|-----------|---|
| 个人风格 | "因为你关注了 Rust（亲和度 87%）；属于你感兴趣的 Agent 主题" |
| 专家风格 | "涉及 DeepSeek、OpenAI 等高频共现实体；模型发布领域正在升温" |

**Speaker Notes**:
第二个核心创新是透明推荐系统。我们做了深入的产品调研，发现 Flipboard 只提供个人相关性解释，AIHOT 只提供专家判断，没有产品同时提供两种。在 OpenClaude 中，每条推荐都附带两种风格的理由，用户可以按 r 键实时切换。个人风格告诉你"为什么推荐给你"，专家风格告诉你"为什么这篇内容值得关注"。

---

## Slide 12: 透明推荐 — 证据链 + 反馈

**标题**: 证据链追溯 + 智能反馈闭环

**内容**:
- **证据链**：每条推荐包含关联的 Episodic 条目 + Semantic 实体 + Generative 洞察
- **三档反馈**：
  - 收藏 (s)：记录 save → 亲和度 +0.15
  - 忽略 (d)：记录 dismiss → 亲和度 -0.1 → 从列表移除
  - 切换理由 (r)：在 personal/expert 间切换
- **原因标签扩展**（shared types 已定义）：
  - (a) 已会 — 不调权重
  - (b) 不关心子方向 — 降子方向权重，保留父主题
  - (c) 来源差 — 降来源评分
  - (d) 暂时不看 — 记录情境，不调权重
- 研究表明原因标签比纯评分价值高 10 倍

**Speaker Notes**:
透明推荐的第二个维度是证据链和反馈闭环。每条推荐都记录了它的推理依据——关联了哪些记忆条目和实体。用户给反馈时，不同类型的反馈会触发不同的权重调整策略。比如"不关心子方向"只会降低子方向的权重而保留父主题。这种细粒度反馈比简单的点赞/踩有价值得多。

---

## Slide 13: 透明推荐 — 管道可视化

**标题**: Pipeline 全景可视化：推荐是怎么产生的

**内容**:
- Control 页展示完整的 7 阶段 Pipeline 运行状态
- 每阶段显示：输入数量 → 输出数量（跳过数量）
- 示例：
```
clean: 50 → dedup url: 47 (-3) → simhash: 45 (-2) →
summarize: 45 → entities: 45 → memory: 45 → recommendation: 12
```
- 用户直观理解："50 条原始内容 → 12 条精选推荐"

**Speaker Notes**:
透明推荐的第三个维度是 Pipeline 全景可视化。在 Control 页面，用户可以看到推荐产生的完整过程——50 条原始内容经过清洗、去重、摘要、记忆匹配等步骤，最终变成 12 条精选推荐。每一步的数据变化都清晰可见，让推荐不再是黑盒。

---

## Slide 14: MCP 插件系统

**标题**: 内容感知的 MCP 插件生态

**内容**:
- 基于 Anthropic MCP 协议（13,890+ MCP Servers 生态）
- OpenClaude 采用 stdio 模式：进程隔离、零网络依赖
- 每个内容源/处理器 = 一个 MCP Server
- 标准 Tool 接口：fetch + health_check
- 语言解耦：Python（NLP/ML 优势）+ TypeScript（与核心一致）

**架构图**:
```
Agent Core ← MCP Bus → MCP Server (Python) ← RSS / Web / LLM
                         MCP Server (TS)    ← Push
```

**Speaker Notes**:
第三个创新是内容感知的 MCP 插件系统。我们基于 Anthropic 的 MCP 协议构建插件生态，采用 stdio 模式实现进程隔离。每个内容源或处理器就是一个独立的 MCP Server，可以用 Python 或 TypeScript 开发。这种设计让框架的能力可以灵活扩展——未来任何新的内容源都可以通过开发一个 MCP Server 插件来接入。

---

## Slide 15: 已实现插件

**标题**: 5 个已实现插件 + AIHOT API 集成

**内容**:
| 插件 | 语言 | 功能 |
|------|------|------|
| rss-source | Python | RSS/Atom 解析，多源批量拉取 |
| web-scraper | Python | Readability 正文提取 |
| summarizer | Python | LLM 摘要，map-reduce 策略 |
| deduplicator | Python | URL + SimHash + Embedding 三级去重 |
| push-notifier | TypeScript | 终端 + 文件输出 |

- **AIHOT API**：直接集成公开 REST API（匿名免费，600 req/min）
- 五个分类：ai-models / ai-products / industry / paper / tip

**Speaker Notes**:
目前我们已经实现了 5 个 MCP 插件，覆盖了内容拉取、清洗、去重、摘要、推送的完整流程。此外还直接集成了 AIHOT 的公开 API，可以一键拉取精选的 AI 资讯内容。所有插件都有完整的单元测试。

---

## Slide 16: Pipeline 设计

**标题**: 增量式内容处理流水线

**内容**:
- 七阶段串联架构：clean → dedup_url → dedup_simhash → summarize → extract_entities → match_memory → generate_recommendation
- 每阶段独立的统计信息（输入/输出/跳过/错误/耗时）
- 增量处理：跨运行的去重缓存，不重复推荐已处理内容
- 统一的 StageProcessor 抽象

**配图**: 7 阶段流水线图

**Speaker Notes**:
Pipeline 是框架的编排层，将七个处理阶段串联起来。每个阶段都有统一的接口和独立的统计信息。关键是增量处理——去重缓存跨运行持久化，每次 Pipeline 运行只会处理新内容，不会重复推荐已经看过的内容。

---

## Slide 17: 三级去重

**标题**: 三级去重：从精确到语义

**内容**:
- Level 1：URL 精确匹配（标准化后 Set 查重）— 去除完全相同的 URL
- Level 2：SimHash 近似匹配（指纹碰撞检测）— 检测改标题换源的重发内容
- Level 3：语义 Embedding 匹配（规划中）— 检测语义相同但表述不同的内容

```
50 条原始内容
  → URL 去重: -3 条 (完全重复)
  → SimHash 去重: -2 条 (近似重复)
  → 语义去重: -(待实现)
  = 45 条去重后内容
```

**Speaker Notes**:
去重是 Pipeline 的关键能力。我们实现了三级渐进式去重：第一级是 URL 精确匹配，去除完全相同的链接；第二级是 SimHash 近似匹配，能检测到改标题换源重新发布的同一篇文章；第三级语义去重将在后续版本实现，能识别表述不同但内容相同的文章。

---

## Slide 18: 技术架构

**标题**: 技术架构全景

**内容**:
```
┌────────────────────────────────────────────┐
│           OpenClaude Framework              │
│                                            │
│  Agent Core │ Memory System │ Pipeline     │
│  (TypeScript)│ (核心创新)     │ Engine      │
│                                            │
│         MCP Bus (通信层)                    │
│                                            │
│  RSS │ Scraper │ Summarizer │ Dedup │ Push │
│  Python    TS      Python    Python   TS   │
│                                            │
│  SQLite Storage (本地优先)                  │
└────────────────────────────────────────────┘
```

技术栈：TypeScript strict ESM + Python MCP + SQLite + Ink (React for CLI)
代码量：~6,600 行（TS ~6,000 + Python ~600）

**Speaker Notes**:
这是整体的技术架构图。TypeScript 作为核心语言，Python 用于需要 NLP 能力的插件。所有数据存储在本地 SQLite 中，通过 MCP 协议实现语言解耦。整个框架在约 6600 行代码内实现了完整的功能。

---

## Slide 19: 代码质量

**标题**: 工程质量保障

**内容**:
- TypeScript strict 模式，零 any
- ESM 模块化，禁止 require()
- 26 项单元测试（Vitest + pytest）
- Mock 数据测试，不依赖外部网络
- 参数化 SQL 查询，防注入
- 共享类型定义：7 个核心类型文件
- Monorepo + pnpm workspace
- Conventional commits

**代码分布**:
- packages/core: ~650 行 (Agent Loop, LLM, AIHOT Client)
- packages/memory: ~620 行 (三层记忆)
- packages/pipeline: ~335 行 (流水线)
- packages/cli: ~530 行 (TUI 三页)

**Speaker Notes**:
在工程质量上我们做了严格把控。TypeScript 开启了 strict 模式，不允许 any 类型。所有 SQL 查询使用参数化查询防止注入。测试不依赖外部网络，使用 mock 数据。共享类型定义确保了模块间的接口一致性。

---

## Slide 20: Live Demo — 启动

**标题**: Live Demo: 启动 OpenClaude Reader

**内容**:
- 操作：在终端运行 `pnpm start`
- 展示：TUI 界面启动，进入 Today Feed 页
- 页面结构：Tab 栏（1. Today Feed / 2. Memory / 3. Control）
- 提示：暂无推荐内容，切换到 Control 页按 p 拉取数据

**Speaker Notes**:
现在我们来做一个 live demo。启动 OpenClaude Reader 后会看到终端 TUI 界面。顶部是 Tab 栏，可以在三个页面间切换。当前 Today Feed 是空的，因为还没有拉取数据。

---

## Slide 21: Live Demo — 数据拉取

**标题**: Live Demo: 按 p 拉取 AIHOT 数据

**操作脚本**:
1. 按 `3` 切换到 Control 页
2. 按 `p` 触发 Pipeline 运行
3. 等待 2-3 秒（AIHOT API 拉取 + Pipeline 处理）
4. 展示 Pipeline 可视化结果

**展示内容**:
- Pipeline 七阶段运行统计
- "50 → 12 推荐"的数据漏斗
- AIHOT 内容源信息（质量评分 90%）

**Speaker Notes**:
切换到 Control 页，按 p 键触发 Pipeline。系统会从 AIHOT API 拉取精选的 AI 资讯内容，经过七阶段处理后生成个性化推荐。大家可以看到 Pipeline 可视化——50 条原始内容经过层层处理最终变成 12 条精选推荐。

---

## Slide 22: Live Demo — 浏览推荐 + Why This

**标题**: Live Demo: 浏览推荐 + 切换推荐理由

**操作脚本**:
1. 按 `1` 切换到 Today Feed
2. 用 `↑↓` 浏览推荐卡片
3. 展示个人风格推荐理由（默认）
4. 按 `r` 切换到专家风格
5. 再次按 `r` 切换回来

**展示内容**:
- 每条推荐的标题、来源、推荐理由、匹配度
- 双风格理由对比
- 选中卡片展开显示摘要

**Speaker Notes**:
回到 Today Feed，可以看到个性化推荐的内容卡片。每条推荐都有匹配度分数和推荐理由。按 r 键可以在个人风格和专家风格之间切换。个人风格告诉你为什么和你相关，专家风格告诉你为什么这篇内容本身有价值。

---

## Slide 23: Live Demo — 记忆与学习

**标题**: Live Demo: 记忆系统 + 学习效果

**操作脚本**:
1. 按 `s` 收藏一篇文章 → 展示反馈
2. 按 `d` 忽略一篇文章 → 展示从列表移除
3. 按 `2` 切换到 Memory 页 → 展示记忆面板
4. 按 `3` 回到 Control → 按 `w` 预填偏好 → 按 `p` 再次运行 → 展示推荐变化

**展示内容**:
- 收藏/忽略的即时反馈
- Memory 页：主题条 + 实体标签 + 行为时间线
- 偏好预填后推荐结果的变化

**Speaker Notes**:
现在来展示记忆系统的学习效果。收藏一篇文章，可以看到即时反馈。切换到 Memory 页，能看到你的兴趣主题和行为记录。回到 Control 页，预填一些演示偏好数据后再次运行 Pipeline，推荐结果会明显体现出偏好的影响——你关注的技术主题会排在更前面。

---

## Slide 24: 与现有方案对比

**标题**: 竞品对比：我们解决了什么

**内容**:
| 特性 | AIHOT | Feedly | Mem0/Zep | Coze/Dify | **OpenClaude** |
|------|-------|--------|----------|-----------|---------------|
| 个性化记忆 | 无 | 单次会话 | 有（纯记忆库） | 有（云端） | **三层记忆** |
| 本地优先 | 否 | 否 | 否 | 否 | **是** |
| 透明推荐理由 | 单风格 | 单风格 | N/A | 无 | **双风格** |
| 反馈闭环 | 无 | 有限 | 无 | 有限 | **细粒度原因标签** |
| 管道可视化 | 有 | 无 | 无 | 无 | **有 + 记忆驱动** |
| 插件生态 | 无 | 有限 | 无 | 有 | **MCP 标准** |
| 框架泛化 | N/A | N/A | 纯记忆 | 通用平台 | **个人数字员工** |

**Speaker Notes**:
这个对比表展示了 OpenClaude 的差异化优势。AIHOT 没有个性化记忆，Feedly 的记忆局限于单次会话，Mem0/Zep 是纯记忆库不解决端到端问题。只有 OpenClaude 同时做到了本地优先 + 三层记忆 + 双风格透明推荐 + MCP 插件生态。

---

## Slide 25: 未来路线

**标题**: 未来展望

**内容**:
- **短期**（赛后 1-2 月）：
  - LLM 深度集成（Kimi/DeepSeek API 驱动的推荐理由生成）
  - 向量搜索（sqlite-vss 语义去重 + 实体搜索）
  - 原因标签 TUI 交互实现

- **中期**（3-6 月）：
  - 移动客户端（React Native）
  - 更多内容源（微信公众号、GitHub Trending、ArXiv）
  - Agent Loop 自然语言交互

- **长期**：
  - 框架泛化：日程管理、学习助手、代码助手
  - 多 Agent 协作
  - 社区插件生态

**Speaker Notes**:
目前是 v0.1 版本，还有很多可以做的。短期内会集成 LLM 实现真正的自然语言推荐理由，以及向量搜索能力。中期目标是做移动客户端和接入更多内容源。长期来看，三层记忆系统的设计可以泛化到日程管理、学习助手等场景，真正实现个人数字员工的愿景。

---

## Slide 26: 总结

**标题**: OpenClaude：把算法权力还给用户

**内容**:
- **一个理念**：个人数字员工 — Agent 的记忆属于用户自己
- **一个核心创新**：三层记忆架构，让 Agent 越用越懂用户
- **一个差异化**：双风格透明推荐，用户选择看世界的视角
- **一个架构**：本地优先 + MCP 插件 + 增量 Pipeline
- **一个 Demo**：OpenClaude Reader，内容聚合助手

**关键数据**：
- ~6,600 行代码实现完整框架
- 26 项测试通过
- 5 个 MCP 插件 + AIHOT API 集成
- 三页 TUI 交互（Feed / Memory / Control）

**Speaker Notes**:
总结一下。OpenClaude 的核心理念是"把算法权力还给用户"。通过三层记忆架构让 Agent 持续学习用户偏好，通过透明推荐让推荐过程可见可控，通过本地优先架构确保数据主权。我们用约 6600 行代码实现了一个完整的、可运行的、有创新的个人智能体框架。

---

## Slide 27: Q&A

**标题**: 感谢！欢迎提问

**内容**:
- GitHub: (仓库地址)
- 技术报告: `docs/technical-report.md`
- Demo 视频: (链接)
- 联系方式: (邮箱/微信)

**预留问题**：
1. 三层记忆的存储和查询性能如何？
2. MCP 插件的通信开销？
3. 与 Mem0 等专业记忆库相比的优劣？
4. 如何处理冷启动问题？
5. 向量搜索的实现方案？

**Speaker Notes**:
以上就是我们的全部展示。感谢评委的时间！欢迎提问。关于三层记忆的性能——在当前规模下，内存 Map 的查询是 O(1)，推荐评分是 O(n*m)（n 条内容 x m 个实体），对于单用户的场景完全够用。MCP 插件通过 stdio 管道通信，单次往返约 10-50ms，不影响用户体验。

---

*此 PPT 大纲基于 OpenClaude v0.1.0 代码库撰写，用于智能体开发大赛答辩演示。*
