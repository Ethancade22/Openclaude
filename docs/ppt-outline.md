# OpenClaude PPT 演示大纲

**赛道**: 智能体开发大赛 · 赛道1 (智能体框架创新)
**时长**: 15-20 分钟
**页数**: 31 slides
**日期**: 2026 年 6 月
**版本**: v1.1

---

## Slide 1: 封面

**标题**: OpenClaude — 本地优先的个人智能体框架

**副标题**: 把平台的算法权力还给用户

**内容**:
- 项目名称 + Logo 占位
- 团队名称: OpenClaude
- 参赛赛道: 智能体框架创新
- 日期: 2026.06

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

## Slide 4: 核心创新概览

**标题**: 六大核心创新

**内容**:
1. 三层记忆架构 (Episodic / Semantic / Generative) — 核心创新
2. 透明推荐系统（双风格 Why This + 证据链 + 反馈闭环）— 差异化创新
3. 内容感知 MCP 插件系统 — 扩展机制
4. 增量式内容处理流水线 — 十阶段 + 三级去重（含 Embedding 语义去重）
5. 三种算法可切换模式（调整 / 定义 / 禁用）— 用户赋权
6. Agentic Control（OPENCLAUDE.md + Slash 命令 + 先计划再推荐）

**配图**: 六个创新点的层级关系图

**Speaker Notes**:
框架有六个核心创新。最核心的是三层记忆架构，让 Agent 能记住用户的偏好和情境。第二个是透明推荐系统，让推荐不再是黑盒。第三和第四分别是 MCP 插件系统和十阶段增量流水线。第五个是三种算法模式，让用户选择推荐策略。第六个是 Agentic Control，借鉴 Claude Code 的可控工作流。其中后三个是 v1.1 的重要新增。

---

## Slide 5: Demo 预览

**标题**: 先看效果：OpenClaude Reader

**内容**:
- Web 界面截图：三页交互（Feed / Memory / Control）
- 推荐卡片 + 双风格推荐理由 + 匹配度分数
- 暗色/亮色主题切换，中英双语支持
- Slash 命令栏：`/run selected` / `/define Claude MCP` / `/off`

**配图**: Web UI 截图（Feed 页面展示 2-3 条推荐卡片 + Slash 命令栏）

**Speaker Notes**:
这是我们实现的 demo 应用——OpenClaude Reader。在浏览器中运行，展示个性化推荐的内容卡片，每条推荐都有双风格推荐理由和匹配度分数。用户可以通过 Slash 命令栏控制算法模式，一键切换推荐策略。接下来我详细介绍核心创新。

---

## Slide 6: Web 前端架构（v1.1 新增）

**标题**: Web 控制台：React + Vite 三页交互

**内容**:
- **三页布局**：Feed（推荐卡片）/ Memory（知识图谱 + 时间线）/ Control（Pipeline 可视化 + 来源管理）
- **导航栏**：暗色/亮色主题切换，中文/英文语言切换
- **全局 Slash 命令栏**：8 个命令控制算法和 Pipeline
- **19 个组件**，~6400 行 React + TypeScript
- **零依赖 i18n**：224 键，类型安全，中英双语
- **REST API**：Hono 后端 8 路由模块，连接本地优先核心

**配图**: 浏览器截图（Feed / Memory / Control 三标签页）

**Speaker Notes**:
v1.0 是 CLI-only 的 Ink TUI。v1.1 新增了完整的 React Web 应用。三页布局和 TUI 概念一致，但交互更丰富——可点击的反馈条、可视化 Pipeline 阶段、SVG 知识图谱、懒加载证据链解析。所有这些都通过 Hono REST API 连接到同一个本地优先核心。

---

## Slide 7: 三层记忆系统 — 概览

**标题**: 三层记忆架构：让 Agent 越用越懂你

**内容**:
```
Layer 3: Generative Memory (生成式记忆)
  "基于积累的知识，生成新的洞察"
  - 跨源主题综合分析
  - 兴趣预测
  - 推荐理由生成（LLM 驱动 + 规则回退）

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
三层记忆是框架的核心创新。第一层 Episodic Memory 记录用户的行为和情境；第二层 Semantic Memory 积累知识图谱和兴趣画像；第三层 Generative Memory 基于前两层的数据生成推荐理由和趋势洞察。v1.1 中 Generative Memory 已集成 LLM API，能生成真正的自然语言推荐理由。三层逐层抽象，相互驱动。

---

## Slide 8: Episodic Memory — 情节记忆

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

## Slide 9: Semantic Memory — 语义记忆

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

## Slide 10: Generative Memory — 生成式记忆

**标题**: Layer 3：Generative Memory — LLM 驱动的推荐理由生成

**内容**:
- 三种生成能力：
  - 跨源主题综合：检测到某领域多篇文章时生成主题洞察
  - 兴趣预测：基于主题趋势变化预测兴趣演化
  - 推荐理由生成：双风格（个人相关性 + 专家判断）
- **LLM 集成（v1.1 已实现）**：DeepSeek / GLM / OpenAI 兼容端点，8 秒超时，结构化 JSON 输出
- **规则回退**：LLM 不可用时透明回退到规则模板
- 学术参考：Synapse 激活扩散 (arXiv 2601.02744)、Mastra AI 四层记忆

**示例输出**:
- 个人风格："因为你关注了 Rust（亲和度 87%）；和你在工作日上午深度阅读的 3 篇内容相关"
- 专家风格："涉及 DeepSeek、OpenAI 等高频关注实体；模型发布领域正在升温"

**Speaker Notes**:
Generative Memory 是最高层，它的核心工作是生成推荐理由。v1.1 已集成真正的 LLM API，能生成自然语言的推荐理由而非模板拼接。它会综合前两层的数据，为每条推荐生成两种风格的理由。个人风格告诉你"为什么和你相关"，专家风格告诉你"为什么这篇内容本身有价值"。此外它还能检测主题趋势变化，生成兴趣预测。当 LLM 不可用时，会透明回退到规则模板。

---

## Slide 11: 跨层推理数据流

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

## Slide 12: 透明推荐 — 双风格 Why This

**标题**: 透明推荐：两种视角，用户选择

**内容**:
- 竞品调研发现：没有产品同时提供两种推荐理由风格
- Flipboard 只有"因为你关注了 X"（个人）
- AIHOT 只有"这篇重要因为 Y"（专家）
- OpenClaude：两种都有，点击即可切换

**对比展示**:
| 同一条推荐 | |
|-----------|---|
| 个人风格 | "因为你关注了 Rust（亲和度 87%）；属于你感兴趣的 Agent 主题" |
| 专家风格 | "涉及 DeepSeek、OpenAI 等高频共现实体；模型发布领域正在升温" |

**Speaker Notes**:
第二个核心创新是透明推荐系统。我们做了深入的产品调研，发现 Flipboard 只提供个人相关性解释，AIHOT 只提供专家判断，没有产品同时提供两种。在 OpenClaude 中，每条推荐都附带两种风格的理由，用户可以一键切换。个人风格告诉你"为什么推荐给你"，专家风格告诉你"为什么这篇内容值得关注"。

---

## Slide 13: 三种算法模式（v1.1 新增）

**标题**: 三种算法模式：用户选择推荐策略

**内容**:
- **Adjust（调整算法）**：记忆驱动——保留实体亲和度、来源权重、反馈学习。72h 时效窗口，旧文需达高分阈值才保留。默认模式。
- **Define（定义算法）**：关键词驱动——用户指定关注/排除关键词。内容必须匹配关注关键词才进入推荐。适合冷启动。
- **Off（禁用算法）**：纯时间倒序——关闭个性化，只显示新鲜内容。适合"只看最新"。

**Web UI**: AlgorithmControlPanel 三向切换 + 参数输入

**配图**: AlgorithmControlPanel 截图

**Speaker Notes**:
这是 v1.1 的一个重大创新。用户不再只是调参数，而是选择根本不同的推荐策略。Adjust 模式是智能的记忆驱动方法。Define 模式允许用户明确声明关注什么和排除什么——就像给你的关注主题设置过滤器，特别适合新用户冷启动。Off 模式完全关闭算法，按时间倒序展示。这直接回应了比赛主题要求的算法控制——不只是透明，而是真正可控。

---

## Slide 14: 透明推荐 — 证据链 + 反馈

**标题**: 证据链追溯 + 智能反馈闭环

**内容**:
- **证据链**：每条推荐包含关联的 Episodic 条目 + Semantic 实体 + Generative 洞察
- **懒加载证据面板**：展开卡片时按需获取完整的记忆条目、实体和洞察（三列色彩编码）
- **多维反馈（Web UI 已实现）**：
  - 有价值 / 收藏 → 亲和度提升
  - 忽略 → 亲和度降低 + 四种原因选择：
    - (a) 已会 — 降低新颖度优先级
    - (b) 不关心子方向 — 降子方向权重，保留父主题
    - (c) 来源差 — 降低来源质量评分
    - (d) 暂时不看 — 临时降低，不持久影响
- 研究表明原因标签比纯评分价值高 10 倍

**Speaker Notes**:
透明推荐的第二个维度是证据链和反馈闭环。每条推荐都记录了它的推理依据——关联了哪些记忆条目和实体。v1.1 的懒加载证据面板可以展开看到三层记忆的完整解析。用户给反馈时，忽略操作会展开四种细粒度原因选择，每种触发不同的权重调整策略。比如"不关心子方向"只会降低子方向的权重而保留父主题。这种四维反馈比简单的点赞/踩有价值得多。

---

## Slide 15: Agentic Control（v1.1 新增）

**标题**: Agentic Control：先计划，再推荐

**内容**:
- **OPENCLAUDE.md 偏好文件**：在项目根目录声明关注内容、排除内容和推荐规则
  - 类似 Claude Code 的 `CLAUDE.md` 模式
  - 后端自动解析，关键词合并到 Pipeline
- **Slash 命令栏**：8 个命令统一控制
  - `/adjust` `/define Claude MCP` `/exclude funding hiring` `/off` — 切换算法
  - `/run selected` `/plan selected` — 运行或预览 Pipeline
  - `/prefs` — 查看当前偏好
- **Plan-then-Recommend**：`/plan selected` 生成干运行计划
  - 显示：执行步骤、过滤规则、风险提示
  - 用户审核后再执行

**配图**: `/plan selected` 输出截图

**Speaker Notes**:
v1.1 的另一个重大创新：Agentic Control，借鉴 Claude Code 的可控工作流。用户在项目根目录创建 OPENCLAUDE.md 文件，声明关注领域、要排除的内容和推荐规则。框架读取这个文件，将关键词合并到推荐流程中。Slash 命令栏像统一控制台，可以切换算法、运行 Pipeline、预览计划。/plan 命令是干运行——先展示 Pipeline 会做什么，你审核后再执行。这是先规划后执行的 Agent 工作流在内容推荐领域的应用。

---

## Slide 16: 透明推荐 — 管道可视化

**标题**: Pipeline 全景可视化：推荐是怎么产生的

**内容**:
- Control 页展示完整的 10 阶段 Pipeline 运行状态
- 每阶段显示：输入数量 → 输出数量（跳过数量）
- 示例：
```
clean: 50 → dedup url: 47 (-3) → simhash: 45 (-2) → embedding: 44 (-1) →
summarize: 44 → entities: 44 → memory: 44 → recommendation: 12 → push: 12
```
- 用户直观理解："50 条原始内容 → 12 条精选推荐"

**Speaker Notes**:
透明推荐的第三个维度是 Pipeline 全景可视化。在 Control 页面，用户可以看到推荐产生的完整过程——50 条原始内容经过清洗、三级去重（含语义去重）、摘要、记忆匹配、推荐生成等 10 个阶段，最终变成 12 条精选推荐。每一步的数据变化都清晰可见，让推荐不再是黑盒。

---

## Slide 17: MCP 插件系统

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

## Slide 18: 已实现插件 + AIHOT

**标题**: 5 个已实现插件 + AIHOT API 全量集成

**内容**:
| 插件 | 语言 | 功能 |
|------|------|------|
| rss-source | Python | RSS/Atom 解析，多源批量拉取 |
| web-scraper | Python | Readability 正文提取 |
| summarizer | Python | LLM 摘要，map-reduce 策略 |
| deduplicator | Python | URL + SimHash + Embedding 三级去重 |
| push-notifier | TypeScript | 终端 + 文件输出 |

- **AIHOT API 全量集成**：分页同步 + 渠道自动发现 + 日报接口
- 规则式实体抽取：19 个正则模式（OpenAI、Anthropic、Claude、MCP、DeepSeek 等）
- 五个分类：ai-models / ai-products / industry / paper / tip

**Speaker Notes**:
目前我们已经实现了 5 个 MCP 插件。AIHOT 集成已从单页精选扩展到全量分页同步，能自动发现内容渠道并注册为独立来源。还内置了规则式实体抽取，能从文章标题和摘要中识别出 19 个关键实体。

---

## Slide 19: 渠道来源管理与定时同步（v1.1 新增）

**标题**: AIHOT 渠道来源管理与定时同步

**内容**:
- **全量分页同步**：基于游标分页获取全部条目，自动发现渠道
- **渠道化管理**：每个 AIHOT 来源成为独立 ContentSource
  - 启停控制、质量评分 (0-1)、用户权重 (0.1-2.0)
  - SourceManager 面板：搜索、过滤、滑块调参
- **12 小时定时同步**：自动运行 Pipeline，可配置间隔，启动即运行
- **72 小时时效窗口**：只推荐最近 72h 内容
  - 超过窗口需达到高分阈值 (0.62) 才保留
  - 旧文保留上限：每轮最多 5 条

**配图**: SourceManager 面板截图

**Speaker Notes**:
AIHOT 集成从单页精选扩展到全量同步。每个 AIHOT 来源现在是一个可管理的渠道——可以单独启用或禁用、调整质量评分和用户权重。定时同步器每 12 小时自动运行 Pipeline，所以框架不再是一次性 Demo，而是持续运行的 Agent。72 小时时效窗口确保"今日推荐"真正展示新鲜内容。

---

## Slide 20: Pipeline 设计

**标题**: 增量式内容处理流水线

**内容**:
- **十阶段串联架构**：clean → dedup_url → dedup_simhash → dedup_embedding → summarize → extract_entities → match_memory → generate_recommendation → push
- 每阶段独立的统计信息（输入/输出/跳过/错误/耗时）
- 增量处理：跨运行的去重缓存，不重复推荐已处理内容
- 统一的 StageProcessor 抽象

**配图**: 10 阶段流水线图

**Speaker Notes**:
Pipeline 是框架的编排层，将十个处理阶段串联起来。每个阶段都有统一的接口和独立的统计信息。关键是增量处理——去重缓存跨运行持久化，每次 Pipeline 运行只会处理新内容，不会重复推荐已经看过的内容。v1.1 新增了 Embedding 语义去重和 Push 推送阶段。

---

## Slide 21: 三级去重

**标题**: 三级去重：从精确到语义

**内容**:
- Level 1：URL 精确匹配（标准化后 Set 查重）— 去除完全相同的 URL
- Level 2：SimHash 近似匹配（指纹碰撞检测）— 检测改标题换源的重发内容
- Level 3：语义 Embedding 匹配（已实现）— cosine similarity >= 0.85 检测语义相同的内容

```
50 条原始内容
  → URL 去重: -3 条 (完全重复)
  → SimHash 去重: -2 条 (近似重复)
  → Embedding 去重: -1 条 (语义重复)
  = 44 条去重后内容
```

**Speaker Notes**:
去重是 Pipeline 的关键能力。我们实现了三级渐进式去重：第一级是 URL 精确匹配；第二级是 SimHash 近似匹配，能检测到改标题换源的文章；第三级 Embedding 语义去重在 v1.1 已实现，能识别表述不同但内容相同的文章，使用内存 cosine similarity 计算。

---

## Slide 22: 技术架构

**标题**: 技术架构全景

**内容**:
```
┌──────────────────────────────────────────────┐
│            OpenClaude Framework v1.1          │
│                                              │
│  Agent Core │ Memory System │ Pipeline Engine│
│  (TypeScript)│ (核心创新)     │ (十阶段)      │
│                                              │
│         MCP Bus (通信层)                      │
│                                              │
│  RSS │ Scraper │ Summarizer │ Dedup │ Push   │
│  Python    TS      Python    Python   TS     │
│                                              │
│  Web Frontend (React + Vite)                 │
│  Web Server (Hono REST API + Scheduler)      │
│                                              │
│  SQLite Storage (本地优先)                    │
└──────────────────────────────────────────────┘
```

技术栈：TypeScript strict ESM + Python MCP + SQLite + React + Vite + Hono
代码量：~15,400 行（含测试），66 项测试

**Speaker Notes**:
这是整体的技术架构图。v1.1 新增了完整的 Web 层——React 前端和 Hono REST API 服务器。TypeScript 作为核心语言，Python 用于需要 NLP 能力的插件。所有数据存储在本地 SQLite 中。整个框架在约 15400 行代码内实现了完整的功能，包含 66 项测试。

---

## Slide 23: 代码质量

**标题**: 工程质量保障

**内容**:
- TypeScript strict 模式，零 any
- ESM 模块化，禁止 require()
- **66 项单元测试（17 个测试文件）**
- Mock 数据测试，不依赖外部网络
- 参数化 SQL 查询，防注入
- 共享类型定义：9 个核心类型文件
- Monorepo + pnpm workspace
- 零依赖 i18n：224 键，编译时类型保障

**代码分布**:
- packages/core: ~950 行 (Agent Loop, LLM, Config)
- packages/memory: ~1,900 行 (三层记忆 + LLM 集成)
- packages/pipeline: ~1,200 行 (十阶段流水线 + AIHOT)
- packages/web: ~6,400 行 (React 前端 + Hono 服务器)
- packages/storage: ~1,480 行 (SQLite 11 表)
- shared/types: ~810 行 (全局接口契约)

**Speaker Notes**:
在工程质量上我们做了严格把控。TypeScript 开启了 strict 模式。所有 SQL 查询使用参数化查询。测试不依赖外部网络，使用 mock 数据。v1.1 新增的 Web 包贡献了约 6400 行代码，包含 19 个 React 组件和完整的 i18n 系统。

---

## Slide 24: Live Demo — 启动

**标题**: Live Demo: 启动 OpenClaude Reader

**内容**:
- 操作：在浏览器打开 `localhost:5173`
- 展示：Web 界面启动，进入 Feed 页
- 页面结构：导航栏（Feed / Memory / Control）+ 主题切换 + 语言切换
- Slash 命令栏在页面底部
- 提示：暂无推荐内容，切换到 Control 页运行 Pipeline

**Speaker Notes**:
现在我们来做一个 live demo。启动 OpenClaude Web 后会看到浏览器界面。顶部是导航栏，可以在三个页面间切换，还有暗色/亮色主题和中英文切换。底部是全局 Slash 命令栏。当前 Feed 页是空的，因为还没有拉取数据。

---

## Slide 25: Live Demo — 数据拉取

**标题**: Live Demo: 运行 AIHOT Pipeline

**操作脚本**:
1. 点击 "Control" 切换到 Control 页
2. 点击 "Run Selected" 或在命令栏输入 `/run selected`
3. 等待 2-3 秒（AIHOT API 拉取 + Pipeline 处理）
4. 展示 Pipeline 10 阶段可视化结果

**展示内容**:
- Pipeline 十阶段运行统计
- "50 → 12 推荐"的数据漏斗
- AIHOT 内容源信息和渠道列表

**Speaker Notes**:
切换到 Control 页，点击 Run Selected 触发 Pipeline。系统会从 AIHOT API 拉取精选的 AI 资讯内容，经过十阶段处理后生成个性化推荐。大家可以看到 Pipeline 可视化——50 条原始内容经过层层处理最终变成 12 条精选推荐。

---

## Slide 26: Live Demo — 浏览推荐 + Why This

**标题**: Live Demo: 浏览推荐 + 切换推荐理由

**操作脚本**:
1. 点击 "Feed" 切换到 Feed 页
2. 浏览推荐卡片
3. 展示个人风格推荐理由（默认）
4. 点击切换到专家风格
5. 展开证据面板查看三层记忆证据
6. 点击忽略按钮展示四种原因选择

**展示内容**:
- 每条推荐的标题、来源、推荐理由、匹配度仪表盘
- 双风格理由对比
- 懒加载证据面板（三列：行为/实体/洞察）
- 四种忽略原因

**Speaker Notes**:
回到 Feed 页，可以看到个性化推荐的内容卡片。每条推荐都有匹配度仪表盘和双风格推荐理由。点击可以在个人风格和专家风格之间切换。展开证据面板可以看到推荐的三层记忆依据——关联的行为记录、实体和洞察。点击忽略按钮会展开四种细粒度原因选择。

---

## Slide 27: Live Demo — 记忆与学习

**标题**: Live Demo: 记忆系统 + 学习效果

**操作脚本**:
1. 点击收藏一篇文章 → 展示反馈
2. 点击忽略一篇文章并选择原因 → 展示反馈
3. 点击 "Memory" 切换到 Memory 页 → 展示知识图谱和时间线
4. 在命令栏输入 `/define Claude MCP Agent` → 切换算法模式
5. 再次运行 Pipeline → 展示推荐变化

**展示内容**:
- 收藏/忽略的即时反馈和亲和度变化
- Memory 页：知识图谱可视化 + 主题条 + 实体标签 + 行为时间线
- 算法模式切换和偏好影响

**Speaker Notes**:
现在来展示记忆系统的学习效果。收藏一篇文章，可以看到即时反馈。切换到 Memory 页，能看到 SVG 知识图谱、兴趣主题和行为记录。然后在命令栏输入 /define 切换到关键词驱动模式，再次运行 Pipeline，推荐结果会明显体现关键词过滤的影响。

---

## Slide 28: 与现有方案对比

**标题**: 竞品对比：我们解决了什么

**内容**:
| 特性 | AIHOT | Feedly | Mem0/Zep | Coze/Dify | **OpenClaude** |
|------|-------|--------|----------|-----------|---------------|
| 个性化记忆 | 无 | 单次会话 | 有（纯记忆库） | 有（云端） | **三层记忆** |
| 本地优先 | 否 | 否 | 否 | 否 | **是** |
| 透明推荐理由 | 单风格 | 单风格 | N/A | 无 | **双风格 + 懒加载证据面板** |
| 反馈闭环 | 无 | 有限 | 无 | 有限 | **四维反馈 + 原因标签** |
| 管道可视化 | 有 | 无 | 无 | 无 | **有 + 记忆驱动** |
| 算法控制 | 无 | 有限 | 无 | 有限 | **三模式（adjust/define/off）+ Slash 命令** |
| 插件生态 | 无 | 有限 | 无 | 有 | **MCP 标准** |
| Web UI | 有 | 有 | 有 | 有 | **有 (React + i18n + 主题切换)** |
| 框架泛化 | N/A | N/A | 纯记忆 | 通用平台 | **个人数字员工** |

**Speaker Notes**:
这个对比表展示了 OpenClaude 的差异化优势。v1.1 新增的算法控制和 Agentic Control 是其他产品都没有的组合能力——三种推荐策略切换、Slash 命令控制、先计划再推荐。只有 OpenClaude 同时做到了本地优先 + 三层记忆 + 双风格透明推荐 + 算法可控 + MCP 插件生态。

---

## Slide 29: 未来路线

**标题**: 未来展望

**内容**:
- **已完成**（v1.1）：
  - ~~LLM 深度集成~~ → DeepSeek/GLM/OpenAI 兼容，带规则回退
  - ~~向量搜索~~ → Embedding 语义去重已实现
  - ~~原因标签实现~~ → 四种忽略原因已实现
  - Web 前端、i18n、暗色/亮色主题
  - 三种算法模式、Agentic Control、渠道来源管理、定时同步

- **短期**（赛后 1-2 月）：
  - LLM 质量调优（提示词工程、温度调优）
  - sqlite-vss 原生向量索引（替代内存 cosine）
  - LLM 驱动的实体抽取和摘要生成

- **中期**（3-6 月）：
  - Agentic Control v2：对话式 Agent 界面
  - 移动客户端（React Native / PWA）
  - 更多内容源（微信公众号、GitHub Trending、ArXiv）

- **长期**：
  - 框架泛化：日程管理、学习助手、代码助手
  - 多 Agent 协作
  - 社区插件生态

**Speaker Notes**:
v1.1 已经完成了原计划的很多"未来"工作——LLM 集成、Embedding 去重、原因标签、Web 前端都已实现。短期内会优化 LLM 提示词质量和向量索引性能。中期目标是 Agentic Control v2 和移动客户端。长期来看，三层记忆系统可以泛化到日程管理、学习助手等场景，真正实现个人数字员工的愿景。

---

## Slide 30: 总结

**标题**: OpenClaude：把算法权力还给用户

**内容**:
- **一个理念**：个人数字员工 — Agent 的记忆属于用户自己
- **一个核心创新**：三层记忆架构，让 Agent 越用越懂用户
- **一个差异化**：双风格透明推荐，用户选择看世界的视角
- **一个架构**：本地优先 + MCP 插件 + 十阶段 Pipeline
- **一个突破**：三种算法模式 + Agentic Control，用户真正掌控推荐
- **一个 Demo**：OpenClaude Reader，Web + CLI 双端内容聚合助手

**关键数据**：
- ~15,400 行代码实现完整框架（v1.0: ~6,600）
- 66 项测试通过（v1.0: 26）
- 5 个 MCP 插件 + AIHOT API 全量集成
- 19 个 Web 组件，3 页交互，i18n 224 键
- 十阶段 Pipeline（v1.0: 七阶段）

**Speaker Notes**:
总结一下。OpenClaude 的核心理念是"把算法权力还给用户"。v1.1 在 v1.0 基础上新增了三种算法模式、Agentic Control、Web 前端、LLM 集成、全量同步等能力。代码量从 6600 行增长到 15400 行，测试从 26 项增加到 66 项。我们用一个本地优先的、有创新的、完整可运行的个人智能体框架，展示了"用户拥有自己的算法"的可行性。

---

## Slide 31: Q&A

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
4. 如何处理冷启动问题？—— Define 模式提供关键词驱动的冷启动方案
5. 三种算法模式在实际使用中有何不同？
6. Web 前端如何保持本地优先架构？
7. Agentic Control 与 Claude Code 的设计对应？

**Speaker Notes**:
以上就是我们的全部展示。感谢评委的时间！关于算法模式——Adjust 是默认的记忆驱动模式，Define 适合冷启动用关键词建立初始推荐，Off 则完全关闭算法。Web 前端通过 Hono REST API 连接到同一个本地优先核心，所有数据仍然在本地 SQLite。Agentic Control 的 OPENCLAUDE.md 对应 Claude Code 的 CLAUDE.md，Slash 命令对应命令面板，plan-then-recommend 对应先规划后执行。

---

*此 PPT 大纲基于 OpenClaude v1.1 代码库更新，用于智能体开发大赛答辩演示。v1.0→v1.1 差异记录见 [docs/work-progress.md](work-progress.md)。*
