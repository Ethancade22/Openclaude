# OpenClaude — 本地优先的个人智能体框架：把平台的算法权力还给用户

**技术报告书**

**参赛赛道**: 智能体开发大赛 · 赛道1 (智能体框架创新)
**团队**: OpenClaude
**日期**: 2026 年 6 月
**版本**: v1.1

---

## 摘要

当今互联网内容消费被平台主导的推荐算法深度渗透——今日头条、抖音、AIHOT 等产品决定了用户看到什么、何时看到、以何种顺序看到。用户既无法理解推荐产生的原因，也无法有效调整推荐策略，更无法拥有自己的数据与偏好画像。现有替代方案（RSS 阅读器缺乏个性化记忆，通用 Agent 框架不专注内容场景，学术原型未框架化）均无法同时解决"个性化推荐"与"算法权力归还用户"的双重需求。本文提出 OpenClaude，一个本地优先的个人智能体框架，以三层认知记忆系统为核心创新，融合 MCP 插件生态与透明推荐机制，实现"用户拥有自己的算法"的愿景。框架的核心贡献包括：(1) 三层记忆架构（Episodic/Semantic/Generative），让 Agent 越用越懂用户；(2) 双风格透明推荐系统（个人相关性 + 专家判断），赋予用户对推荐逻辑的完整可见性与控制权；(3) 内容感知的 MCP 插件系统，提供标准化的能力扩展接口；(4) 增量式内容处理流水线（十阶段），实现三级去重与记忆驱动的推送决策；(5) 三种算法可切换模式（调整/定义/禁用），让用户选择推荐策略；(6) Agentic Control 机制（OPENCLAUDE.md 偏好文件 + Slash 命令栏 + 先计划再推荐工作流）。基于 TypeScript strict ESM 与 Python MCP Server 的混合架构，框架在 ~15400 行代码内实现了完整的 Agent Loop、记忆系统、Pipeline 编排、React+Vite Web 三页交互（19 组件、中英 i18n 224 键、暗色/亮色主题）与 Ink CLI，并通过 66 项单元测试（17 个测试文件）验证。以内容聚合助手（OpenClaude Reader）作为首个应用场景，框架展示了个人数字员工从理念到工程的可行性。

---

## 第一章：问题分析

### 1.1 算法权力集中化：用户失去对信息消费的控制

互联网内容推荐已经从"帮你发现"演变为"替你决定"。根据 EU DSA（Digital Services Act, 2024）的要求，大型在线平台必须公开推荐系统参数并提供非画像推荐选项——这一监管动作本身就印证了算法权力集中化已成为社会性问题。

在中国市场，今日头条 2022 年起依法提供"为什么我看到这个"的解释与个性化开关，但这只是被动合规而非主动赋权。用户依然无法：编辑自己的兴趣画像、导出偏好数据、理解推荐产生的完整推理链、或在不同平台间迁移自己的"算法认知"。

AIHOT（aihot.virxact.com）作为 2025 年涌现的 AI 资讯聚合产品，首日即获得 10 万+ UV，验证了"AI 帮你筛选资讯"的需求真实存在。但 AIHOT 的推荐对所有人完全相同——没有用户画像，没有个性化记忆，没有反馈闭环。这本质上是另一种形式的算法集中化：平台代替你筛选，但用的是平台的判断而非你的偏好。

### 1.2 用户应拥有自己的推荐算法

OpenClaw 理念（CCF YEF2026 提出）的核心主张是：每个人应该拥有自己的数字员工，就像每个人都有手机一样。将这一理念投射到内容消费领域，意味着：

- **数据主权**：用户的阅读历史、兴趣偏好、行为数据应存储在用户自己的设备上，而非平台的服务器上
- **算法透明**：用户应能理解每一条推荐背后的推理过程，并能主动干预推荐逻辑
- **算法可迁移**：用户的兴趣画像应能被导出、审计、删除，甚至在不同的 Agent 间迁移
- **持续学习**：Agent 应从用户的持续交互中学习，越用越懂用户，而非每次从零开始

### 1.3 现有方案的局限性

| 方案类别 | 代表产品 | 核心局限 |
|----------|----------|----------|
| **平台算法推荐** | 今日头条、抖音 | 平台控制算法，用户数据归平台，推荐逻辑黑盒，Mozilla 研究证实 YouTube 的"不感兴趣"按钮几乎不改变推荐 |
| **AI 资讯聚合** | AIHOT | 无个性化记忆、无用户画像、所有人看一样的内容、有推荐理由但无个人化 |
| **RSS 阅读器** | Feedly, Inoreader | 需要手动管理订阅源，无智能推荐，Feedly AI（Leo）有 PIR 意图建模但记忆局限于单次会话 |
| **AI 搜索** | Perplexity | 不"记住"用户，每次查询独立，无跨会话偏好积累 |
| **通用自动化** | n8n, RSSHub + LLM | 无记忆系统，每次从零开始，无用户兴趣演化追踪 |
| **Agent 平台** | Coze, Dify | 通用工作流平台，不专注个人场景，依赖云端 |
| **记忆库** | Mem0, Zep | 纯记忆基础设施，不解决端到端的内容聚合需求 |
| **学术原型** | EchoNews | 无框架化、无插件生态、未产品化 |

**核心缺口**：没有一个方案同时满足"本地优先的数据主权" + "跨会话持续学习的个性化记忆" + "透明的推荐理由与用户控制" + "可扩展的插件生态"。

---

## 第二章：系统架构

### 2.1 本地优先设计理念

本地优先（Local-first）在 OpenClaude 中不是附加功能，而是核心架构决策。这一选择源于 OpenClaw"个人数字员工"理念的本质要求——Agent 的记忆必须属于用户自己。

具体体现：

- **数据存储**：所有用户数据（行为记录、知识图谱、兴趣画像、推荐历史）存储在本地 SQLite 数据库中，用户可直接访问、导出、删除
- **计算本地化**：记忆系统完全在用户设备上运行，无需将数据发送到云端进行推荐计算
- **API 边界清晰**：仅在"拉取外部内容"时访问网络（如 AIHOT API、RSS 源），所有个性化计算均在本地完成
- **用户可审计**：每条推荐都附带完整的证据链（关联的记忆条目、实体、洞察），用户可在 Memory 页和 Control 页追溯推荐来源

### 2.2 Monorepo 包架构

OpenClaude 采用 pnpm workspace 管理的 TypeScript monorepo 架构，包之间通过 `@openclaude/*` 的内部包名引用：

```
openclaude/
├── packages/
│   ├── core/          # Agent Loop + Tool Router + Session + LLM 封装 + AIHOT Client
│   ├── memory/        # 三层记忆系统 (核心创新)
│   ├── pipeline/      # 十阶段内容处理流水线编排
│   ├── mcp-bus/       # MCP 客户端管理 (stdio 模式)
│   ├── storage/       # SQLite 持久化层
│   ├── cli/           # Ink TUI 入口 (三页交互)
│   └── web/           # Web 主入口 (React + Vite + Hono)
│       ├── src/       # React 前端 (19 组件, 3 页面, i18n 224 键)
│       └── server/    # Hono REST API (8 路由模块) + 定时同步 Scheduler
├── plugins/           # MCP Server 插件 (Python/TS)
│   ├── rss-source/    # RSS 内容源
│   ├── web-scraper/   # 网页抓取
│   ├── summarizer/    # LLM 摘要
│   ├── deduplicator/  # 去重引擎
│   └── push-notifier/ # 推送通知
├── shared/types/      # 共享 TypeScript 类型定义 (全局接口契约)
├── OPENCLAUDE.md      # 用户偏好声明文件 (关注/排除/推荐规则)
└── config/            # YAML 配置文件
```

**设计原则**：
- `shared/types/` 是全局接口契约，所有包必须遵循其中定义的 ContentItem、FetchResult、EpisodicEntry、Recommendation 等核心类型
- 包之间通过明确的 public API 交互，不直接访问其他包的内部实现
- Python 插件通过 MCP stdio 协议与 TypeScript 核心通信，语言解耦

### 2.3 SQLite 数据主权

存储层（`@openclaude/storage`）封装了所有 SQLite 操作，提供参数化查询接口：

- `content`：内容项存储（标题、正文、摘要、来源、实体、嵌入向量等）
- `episodic_entry`：情节记忆条目（用户行为、情境上下文、阅读时长等）
- `semantic_entity`：语义实体（知识图谱节点，含嵌入向量、用户关注度）
- `semantic_relation`：实体关系（知识图谱边，含关系强度和证据内容）
- `topic`：主题聚类（关键词、中心向量、兴趣趋势）
- `generative_insight`：生成式洞察（主题综合、兴趣预测）
- `recommendation`：推荐条目（双风格理由、证据链）
- `content_source`：内容源元数据（更新频率、质量评分、用户权重、启停状态）
- `user_feedback`：用户反馈记录（评级、忽略原因标签）
- `pipeline_stats`：Pipeline 运行统计（阶段详情、输入输出）
- `config`：键值配置存储（算法偏好等）
- Embedding 去重已通过内存 cosine similarity 实现；sqlite-vss 原生向量索引为后续性能优化

用户可随时通过标准 SQLite 工具查看、导出、删除自己的数据。

### 2.4 MCP stdio 插件隔离

Model Context Protocol（MCP）是 Anthropic 提出的 AI 工具互操作标准协议。OpenClaude 采用 MCP stdio 模式（非 Streamable HTTP）作为插件通信层：

- **每个内容源/处理器 = 一个 MCP Server**，框架通过 MCP Bus 管理其生命周期
- **标准 Tool 接口**：所有插件必须实现 `fetch`（拉取/处理内容）和 `health_check`（健康检查）两个 Tool
- **语言解耦**：插件可用 Python（NLP/ML 生态优势）或 TypeScript（与核心一致）实现
- **进程隔离**：每个 MCP Server 作为独立子进程运行，故障不影响框架核心

与通用 MCP 使用方式的区别：OpenClaude 在标准 MCP 协议之上增加了**内容源元数据层**——每个 MCP Server 不仅暴露工具，还暴露内容源的语义描述（主题、更新频率、内容类型），框架据此做智能调度。

### 2.5 Web 前端架构

v1.1 新增了完整的 Web 前端（`@openclaude/web`），作为主要用户界面替代 CLI-only TUI：

**技术架构**：
- 前端：React 18 + Vite + TypeScript strict，组件化开发
- 后端：Hono HTTP 服务器，REST API 暴露所有核心能力
- 通信：前端通过 REST API 与 Hono 后端交互，后端调用本地优先核心包（memory / pipeline / storage / mcp-bus）

**三页交互**（与 CLI TUI 概念一致，交互更丰富）：
- **FeedPage**：推荐卡片网格（标题、来源、发布时间、摘要、实体标签、匹配度仪表盘、双风格理由切换），内置 Resolved Evidence Panel 和 FeedbackBar
- **MemoryPage**：四标签（Timeline / Graph / Topics / Insights），包含 SVG 知识图谱可视化（同心环布局，最多 36 节点 80 边）、主题兴趣度滑块、实体亲和度调节
- **ControlPage**：Pipeline 运行配置、AlgorithmControlPanel（三种模式切换 + 参数调优）、PipelineRunPlan（干运行计划）、PipelineViz（10 阶段全景可视化）、SourceManager（来源启停/质量/权重）、PluginStatusCard（MCP 插件管理）

**19 个组件**，包括：Layout（导航栏 + 主题切换 + 语言切换）、SlashCommandBar（全局命令栏）、FeedCard、FeedbackBar（4 种忽略原因）、EvidencePanel / ResolvedEvidencePanel、MemoryGraph、TopicBar、EntityTag、TimelineList、PipelineViz、AlgorithmControlPanel、RunOptionsPanel、SourceManager、PluginStatusCard、StatCard、CommandBar、Skeleton、InlineError

**i18n 系统**：
- 零依赖、类型安全的国际化方案
- 224 个翻译键，支持中文 (zh) 和英文 (en)
- `satisfies Record<MessageKey, string>` 编译时类型保障
- localStorage 持久化用户语言选择
- `{{param}}` 模板插值支持动态参数

**REST API**（8 路由模块）：
- `/api/pipeline`：运行 Pipeline、生成计划、运行历史
- `/api/recommendations`：推荐列表、证据链解析、理由风格切换
- `/api/actions`：记录用户行为/反馈、更新记忆亲和度
- `/api/memory`：记忆统计、主题/实体/洞察 CRUD、知识图谱、行为时间线
- `/api/sources`：内容源管理（CRUD + 启停 + 质量/权重）
- `/api/plugins`：MCP 插件管理（启停/健康检查）
- `/api/algorithm`：算法偏好（三种模式 + 参数）
- `/api/preferences`：OPENCLAUDE.md 偏好配置文件（解析 + 重载）

**定时同步 Scheduler**：
- `startScheduledAIHOTSync()` 按可配置间隔自动运行 Pipeline
- 支持启动时立即运行，防并发运行保护
- 加载来源偏好和算法偏好后执行，结果持久化到 SQLite

**代码量**：~6400 行（前端 ~4740 行 + 服务器 ~1660 行）

---

## 第三章：三层记忆系统

### 3.1 设计动机

现有 Agent 记忆方案存在明显的分化：Mem0 专注语义向量存储，Zep 基于时序知识图谱，Letta（原 MemGPT）使用分层上下文管理。但内容聚合场景同时需要三种记忆能力：

1. **情境化行为记录**：知道"用户在工作日早间偏好技术文章，周末晚间偏好长文深度阅读"
2. **结构化知识积累**：知道"这篇新文章和用户之前读过的 Rust 异步运行时主题相关"
3. **生成式推理能力**：能"基于用户兴趣图谱，发现用户尚未关注但应该关注的方向"

没有单一记忆层能同时满足这三个需求。因此 OpenClaude 设计了三层认知记忆架构。

### 3.2 Layer 1：Episodic Memory（情节记忆）

**核心理念**：记录"用户在什么情境下做了什么、对什么内容有何反应"。

**数据模型**：每个 `EpisodicEntry` 记录包含：

| 字段 | 说明 | 示例 |
|------|------|------|
| `contentId` | 关联内容 | 指向被操作的 ContentItem |
| `action` | 用户行为 | read / save / dismiss / share / annotate / skip / view / click |
| `context.timeOfDay` | 情境标签：一天中的时段 | morning (6-9) / forenoon (9-12) / afternoon (12-18) / evening (18-21) / night (21-6) |
| `context.dayType` | 情境标签：日期类型 | weekday / weekend / holiday |
| `readDurationSec` | 阅读时长（秒） | 120 |
| `readProgress` | 阅读进度 0-1 | 0.85 |
| `triggerSource` | 触发来源 | recommendation / search / feed_browse / manual |
| `sourceTrace` | 来源溯源 | 记录来自哪条推荐或关联阅读 |

**关键设计决策**：

- **情境标签自动推导**：通过 `deriveContext()` 函数根据当前时间自动计算 timeOfDay 和 dayType，无需用户手动输入
- **来源溯源**：每条 Episodic Entry 记录 `triggerSource` 和 `sourceTrace`，用户可在 Memory 页查看"这条兴趣变化来自哪次阅读/反馈"，实现记忆的可审计性。这一设计参考了 ChatGPT Memory 的来源溯源模式
- **内容亲和度计算**：`getContentAffinity()` 方法根据用户行为类型（save=+1.0, read+深度=+0.8, dismiss=-0.5 等）综合计算用户对特定内容的兴趣程度
- **统计聚合**：`getRecentStats()` 提供近期行为概览（阅读/收藏/忽略计数、平均阅读时长、活跃时段分布）

**学术参考**：Episodic Memory 在 Agent 中的应用参考了 arXiv 2502.06975（"Episodic Memory is the Missing Piece"），该论文论证了情节记忆是 Agent 持续学习的关键缺失组件。Reflexion（NeurIPS 2023, arXiv 2303.11366）提出的语言强化学习 + Episodic Memory 自我改进机制也为本层设计提供了理论支撑。

### 3.3 Layer 2：Semantic Memory（语义记忆）

**核心理念**：积累"我知道什么知识、什么关系、用户对哪些领域感兴趣"。

**数据模型**：

- **SemanticEntity**（实体）：知识图谱的节点，包含名称、类型（person/org/tech/event/concept/location）、出现频率、用户关注度（userAffinity 0-1）、关联内容列表、语义向量
- **SemanticRelation**（关系）：知识图谱的边，包含源实体、目标实体、关系类型（related_to/part_of/author_of/mentions 等）、关系强度、证据内容 ID
- **TopicCluster**（主题聚类）：从实体中自动聚合的主题，包含关键词、中心向量、用户兴趣度、趋势（rising/stable/declining/new）

**关键设计决策**：

- **轻量图结构**：采用 JSON 对象 + Map 索引的知识图谱实现，而非引入 Neo4j 等外部图数据库。在 15 天的项目工期约束下，这是最小化依赖的理性选择
- **多级索引**：通过 `nameIndex`（名称到 ID）、`typeIndex`（类型到 ID 集合）实现 O(1) 名称查找和 O(1) 类型过滤
- **共现关系自动建立**：当新内容被 `ingestContent()` 处理时，自动在同一内容的多个实体间建立 `related_to` 关系，关系强度与共现次数正相关
- **亲和度动态更新**：用户行为（save=+0.15, read=+0.1, dismiss=-0.1 等）直接修改相关实体的 userAffinity 值，影响后续推荐分数
- **向量搜索**：支持基于 cosine similarity 的向量搜索（`searchByEmbedding`），为后续 sqlite-vss 集成预留接口

### 3.4 Layer 3：Generative Memory（生成式记忆）

**核心理念**：基于积累的知识"生成新的洞察和推荐理由"。

**三种生成能力**：

1. **跨源主题综合**（`generateThemeInsight`）：检测到某主题领域有大量新内容时，综合分析涉及的关键实体与趋势，生成主题洞察
2. **兴趣预测**（`generateInterestPrediction`）：基于 Topic 聚类的趋势变化（rising/declining），预测用户兴趣演化方向
3. **推荐理由生成**（`generateRecommendationReasons`）：为每条推荐生成**双风格理由**——这是透明推荐系统的核心机制

**推荐理由双风格生成**：

- **个人相关性风格**（personal）："因为你关注了 Rust（亲和度 87%）；属于你感兴趣的 Agent、MCP 主题；和你在 forenoon 深度阅读的 3 篇内容相关（平均 5 分钟）"——从 Episodic + Semantic Memory 中提取个人化证据
- **专家判断风格**（expert）："涉及 DeepSeek、OpenAI 等高频关注实体，DeepSeek 和 OpenAI 是高频共现实体；模型发布领域正在升温；来源：张三；摘要：..."——基于 Semantic Memory 中的实体频率、共现关系、趋势分析生成独立的内容评估

**学术参考**：Synapse 框架的激活扩散机制（arXiv 2601.02744）为本层设计提供了跨节点推理的理论基础。Mastra AI 的四层记忆架构（Message / Working / Semantic / Observational）中 Observational Memory 在 LongMemEval 上达到 94.87% 的表现也验证了多层记忆的工程可行性。Zep Temporal Knowledge Graph（arXiv 2501.13956）的双时序模型（每条事实带有效日期范围）启发了本系统的时序设计。

**LLM 集成与回退**（v1.1 新增）：

Generative Memory 已集成 OpenAI 兼容的 LLM API（支持 DeepSeek、智谱 GLM、OpenAI），实现真正的自然语言推理，而非纯模板拼接：

- `enableLLM: true` 配置启用 LLM，通过环境变量读取 API Key
- `generateRecommendationReasonsAsync()`、`generateThemeInsightAsync()`、`generateInterestPredictionAsync()` 三个异步方法先尝试 LLM 生成，失败时透明回退到规则模板
- LLM 调用：单次 chat completion，8 秒超时，返回结构化 JSON（`{personalReason, expertReason}`）
- 推荐理由生成提示词：将内容信号、实体亲和度、主题趋势、用户行为等结构化数据注入 LLM，要求返回简洁的 JSON
- 回退机制对用户完全透明：无论 LLM 是否可用，输出格式始终一致

### 3.5 跨层推理数据流

三层记忆通过 `MemoryManager` 统一编排，数据流如下：

```
用户行为 (save/dismiss/read)
    │
    ├──→ Episodic Memory: 记录行为 + 情境标签 + 来源溯源
    │         │
    │         ├── actionToAffinityDelta() → 亲和度变化量
    │         │
    ├──→ Semantic Memory: 更新实体亲和度 + 建立共现关系
    │         │
    │         ├── autoDiscoverTopics() → 自动发现主题聚类
    │         │       │
    │         │       └── 基于 Episodic 近期行为计算 topic.trend
    │         │
    └──→ Generative Memory: 生成推荐理由 + 主题洞察 + 兴趣预测
              │
              └── generateRecommendations() → 融合三层记忆的推荐结果
                    │
                    ├── scoreContent(): 基于 Semantic Entity userAffinity 评分
                    ├── generateRecommendationReasons(): 双风格理由生成
                    └── evidence: 证据链 (episodic + semantic + generative IDs)
```

**关键交互**：
- Episodic Memory 的行为记录**驱动** Semantic Memory 的亲和度更新
- Semantic Memory 的实体图谱**驱动** Topic 聚类发现与趋势计算
- Generative Memory 综合前两层数据**生成**推荐理由和洞察
- 推荐的 evidence 字段确保每条推荐可追溯到底层记忆条目

---

## 第四章：透明推荐系统

### 4.1 设计动机

现有产品在推荐透明度上存在明显分化：

- **Flipboard**：只提供"个人相关性"解释（"因为你关注了 X"）——简单直观但缺乏独立判断
- **AIHOT**：只提供"专家编辑判断"（"这篇重要因为 Y"）——有独立价值但完全无视个人偏好
- **Google Discover**：几乎没有透明度——推荐理由仅是"为你推荐"
- **YouTube**：提供"不感兴趣"按钮，但 Mozilla 研究证实其几乎不改变推荐——反馈机制形同虚设

**没有产品同时提供两种推荐理由风格并让用户选择。也没有产品提供管道全景可视化 + 原因标签反馈的组合。** 这一调研发现（Facebook WAIST 研究显示 70-80% 正面情绪但可能比问责更具遮掩性；FAccT 2022 "Why Am I Not Seeing It?" 研究表明用户最需要在意外时获得反事实解释）直接驱动了 OpenClaude 透明推荐系统的设计。

### 4.2 双风格 Why This

每条推荐附带两种风格的推荐理由，用户可按 `r` 键实时切换：

**个人相关性风格（默认）**：
> "因为你关注了 Rust（亲和度 87%）；属于你感兴趣的 Agent、MCP 主题；和你在 forenoon 深度阅读的 3 篇内容相关（平均 5 分钟）"

理由来源：Episodic Memory（阅读历史、行为频次）+ Semantic Memory（实体亲和度、主题兴趣度）

**专家判断风格**：
> "涉及 DeepSeek、OpenAI 等高频关注实体，DeepSeek 和 OpenAI 是高频共现实体；模型发布领域正在升温；来源：张三"

理由来源：Semantic Memory（实体频率、共现关系）+ Generative Memory（趋势分析、主题洞察）

**技术实现**：Generative Memory 的 `buildPersonalReason()` 和 `buildExpertReason()` 方法分别从不同的记忆层提取证据，生成结构化的自然语言理由。

### 4.3 证据链追溯

每条推荐（`Recommendation`）包含完整的 `evidence` 字段：

```typescript
evidence: {
  episodicEntryIds: string[];      // 关联的情节记忆条目
  semanticEntityIds: string[];     // 关联的语义实体
  generativeInsightIds: string[];  // 关联的生成式洞察
}
```

在 Control 页面，用户可以看到前 3 条推荐的证据展开视图，包含：推荐分数、个人理由、专家理由、关联的实体数量和情节记忆条目数量。

**Resolved Evidence Panel**（v1.1 新增）：Web 前端提供了懒加载的三列证据解析视图。用户展开推荐卡片时，前端按需调用 `GET /api/recommendations/:id/evidence` 获取完整的记忆条目、实体和洞察数据，以三列色彩编码展示：
- 蓝色列（Episodic）：展示关联的行为记录（操作类型、时间戳）
- 绿色列（Semantic）：展示关联实体（名称、类型、亲和度百分比）
- 琥珀色列（Generative）：展示关联洞察（类型、标题、置信度）

### 4.4 反馈闭环

用户对推荐的多维反馈机制（Web UI 已完整实现）：

| 操作 | Web 按钮 | 效果 |
|------|---------|------|
| 有价值 | "Valuable" | Episodic 记录 positive → 相关实体亲和度提升 |
| 中立 | "Neutral" | Episodic 记录 neutral → 无权重变化 |
| 收藏 | "Save" | Episodic 记录 save → 相关实体亲和度 +0.15 |
| 忽略 | "Dismiss" | Episodic 记录 negative → 相关实体亲和度 -0.1，从列表移除 |
| 切换理由 | 点击理由区域 | 在 personal/expert 风格间切换，无权重变化 |

**原因标签（已实现）**：忽略操作展开为四种细粒度原因选择：
- (a) **已会**（already_know）— 不调权重，标记为已知，降低同主题新颖内容优先级
- (b) **不关心子方向**（not_interested）— 降子方向权重，保留父主题兴趣
- (c) **来源差**（bad_source）— 直接降低该来源的质量评分（qualityScore）
- (d) **暂时不看**（temp_skip）— 记录情境，不持久影响权重，临时降低

### 4.5 为什么推荐理由比纯评分价值高 10 倍

这一判断基于以下证据链：

1. **Mozilla 研究**：YouTube 的二元反馈（点赞/不感兴趣）几乎不改变推荐，因为"不感兴趣"没有区分"已经会了"和"完全不关心这个方向"
2. **Instagram "Your Algorithm" (2025.12)**：首个让用户直接编辑 AI 内部模型的产品——用户可增删兴趣标签。这验证了细粒度反馈的可行性
3. **Spotify 排除口味画像**：预防式而非反应式，有清晰的心理模型
4. **FAccT 2022 "Why Am I Not Seeing It?"**：用户最需要在意外时获得反事实解释，偏好按需提供

OpenClaude 的原因标签设计将二元反馈扩展为四维反馈，每种维度对应不同的算法调整策略，使得单次反馈的信息量从 1 bit 提升到约 2.5 bit（4 种原因 × 3 种操作 = 12 种状态）。

### 4.6 三种算法模式（v1.1 新增）

v1.1 引入了三种推荐算法模式，让用户不仅调参数，还能选择根本不同的推荐策略：

**Adjust 模式（调整算法，默认）**：
- 记忆驱动：保留所有个性化能力——实体亲和度、来源权重、质量评分、反馈学习
- 新鲜度窗口：默认 72 小时，窗口外的内容需达到高分阈值（0.62）才保留
- 旧文保留上限：每轮最多保留 5 条高质量旧文
- 关键词增强：用户可设置关注关键词，匹配的内容获得额外 0.12 boost

**Define 模式（定义算法）**：
- 关键词驱动：用户通过 OPENCLAUDE.md 或算法面板显式指定关注关键词和排除关键词
- 内容必须在标题/摘要/正文中匹配关注关键词才能进入推荐（硬过滤）
- 排除关键词命中的内容直接排除
- 适合冷启动场景：新用户无历史行为时，通过关键词建立初始推荐

**Off 模式（禁用算法）**：
- 纯时间倒序：完全关闭个性化和语义重排
- 仅按发布时间（publishedAt）降序展示新鲜内容
- 仍然应用去重和来源启停过滤
- 适合"只看最新内容"的用例

**技术实现**：`AlgorithmPreferences` 类型定义了完整配置：

```typescript
interface AlgorithmPreferences {
  mode: 'adjust' | 'define' | 'off';
  freshnessWindowHours: number;   // 默认 72
  staleScoreThreshold: number;    // 默认 0.62
  maxStalePerRun: number;         // 默认 5
  focusKeywords: string[];        // Define 模式关注关键词
  excludeKeywords: string[];      // Define 模式排除关键词
}
```

`MemoryManager.collectRecommendationInputs()` 方法根据 `mode` 分支执行不同的评分和过滤逻辑。Web UI 的 `AlgorithmControlPanel` 组件提供三向切换、参数输入和关键词文本区域。

---

## 第五章：内容感知 MCP 插件系统

### 5.1 MCP 协议概述

Model Context Protocol（MCP）是 Anthropic 于 2024 年底提出的开放协议，旨在标准化 AI 应用与外部工具/数据源之间的通信。截至 2026 年 5 月，PulseMCP 平台已收录 13,890+ 个 MCP Server，生态快速扩张。

MCP 的核心概念：
- **Server**：暴露 Tools（可调用的函数）和 Resources（可读取的数据）的服务端
- **Client**：连接 Server 并调用其 Tools/Resources 的客户端
- **Transport**：通信传输层，支持 stdio（子进程管道）和 HTTP（网络）

### 5.2 OpenClaude 的 MCP 使用方式

OpenClaude 选择 **stdio 传输模式**，不使用 Streamable HTTP。理由：
- 本地优先架构不需要网络通信
- stdio 模式更简单、更稳定、延迟更低
- 每个插件作为独立子进程运行，天然实现故障隔离

**MCP Bus**（`@openclaude/mcp-bus`）负责：
- 管理 MCP Client 实例的生命周期（创建、连接、断开）
- 发现 Server 暴露的 Tools 和 Resources
- 路由 Tool 调用请求并返回结果

### 5.3 已实现的 5 个插件

| 插件 | 语言 | 功能 | 关键 Tool |
|------|------|------|-----------|
| **rss-source** | Python | RSS/Atom feed 解析，支持多源批量拉取 | `fetch` → FetchResult |
| **web-scraper** | Python | 基于 Readability 的网页正文提取 | `fetch` → FetchResult |
| **summarizer** | Python | LLM 驱动的内容摘要，支持 map-reduce 策略 | `summarize` → ContentItem[] |
| **deduplicator** | Python | 三级去重引擎（URL + SimHash + Embedding） | `deduplicate` → ContentItem[] + 报告 |
| **push-notifier** | TypeScript | 终端输出 + 文件输出推送 | `notify` → 推送结果 |

每个插件遵循统一的目录结构：

```
plugins/<name>/
├── server.py 或 index.ts    # MCP Server 入口
├── __init__.py               # Python 包标记
├── tests/                    # pytest 单元测试
└── manifest.json             # 插件元数据 (PluginManifest)
```

### 5.4 AIHOT API 集成

除 MCP 插件外，框架还直接集成了 AIHOT（aihot.virxact.com）的公开 REST API：

- **匿名、免费**：无需 token，限流 600 req/min/IP
- **内容接口**：精选条目（`/api/public/items`）、全部条目、关键词搜索
- **日报接口**：最新日报、指定日期日报、日报归档
- **分类体系**：ai-models / ai-products / industry / paper / tip

`AIHOTClient`（`@openclaude/pipeline` 的 source adapter）封装了完整的 API 调用逻辑，`mapAIHOTItems()` 将 AIHOT 的数据格式转换为 OpenClaude 的 `ContentItem` 标准格式。Pipeline Engine 的 `runFromAIHOT()` 方法提供一键拉取+处理+推荐的端到端流程。

**v1.1 增强**：
- **全量分页同步**：`fetchItemsPaginated()` 支持基于 `nextCursor` 的分页获取全部条目，可配置 `pageSize` 和 `maxPages`
- **渠道自动发现**：`discoverChannelsFromItems()` 从 AIHOT 返回内容中按 `source` 字段聚合，生成 `AIHOTChannel` 对象并注册为独立的 `ContentSource` 条目，支持单渠道启停、质量评分和用户权重调参
- **日报接口**：`fetchDaily()` / `fetchDailyByDate()` / `fetchDailies()` 获取 AIHOT 的每日精选推荐和归档
- **规则式实体抽取**：`mapAIHOTItem()` 内置 `KNOWN_ENTITIES` 表（19 个正则模式），从标题和摘要中提取 OpenAI、Anthropic、Claude、MCP、DeepSeek 等关键实体

### 5.5 Agentic Control（v1.1 新增）

v1.1 引入了 Agentic Control 机制，借鉴 Claude Code 的可控工作流设计：

**OPENCLAUDE.md 偏好文件**：
- 项目根目录的 Markdown 文件，用户声明阅读偏好
- 三个 Section（支持中英文标题）："我关注" / "我不想看" / "推荐规则"
- 后端通过 `parsePreferenceSections()` 解析，提取 `focusKeywords`、`excludeKeywords` 和 `recommendationNotes`
- Pipeline 运行时自动合并偏好到 AlgorithmPreferences
- API：`GET /api/preferences/profile`（获取解析结果）、`POST /api/preferences/reload`（重读文件）

**Slash 命令系统**：
- Web 全局命令栏，8 个命令：

| 命令 | 功能 |
|------|------|
| `/help` | 显示可用命令列表 |
| `/adjust` | 切换到 Adjust 模式 |
| `/define [keywords]` | 切换到 Define 模式并设置关注关键词 |
| `/exclude [keywords]` | 添加排除关键词 |
| `/off` | 切换到 Off 模式（关闭算法） |
| `/run [mode]` | 运行 Pipeline（selected/all/search/daily） |
| `/plan [mode]` | 生成干运行计划（不执行） |
| `/prefs` | 显示当前 OPENCLAUDE.md 偏好解析结果 |

- `command-parser.ts` 解析命令输入为类型化的 `ParsedSlashCommand` 联合类型
- 命令结果以 Toast 通知反馈给用户

**Plan-then-Recommend 工作流**：
- `POST /api/pipeline/plan` 生成 `PipelineRunPlan`（不抓取外部内容）
- 计划包含：执行步骤列表（steps[]）、过滤规则（filters[]）、风险提示（risks[]）
- 用户审核计划后，可点击"按计划运行"执行
- 与 Claude Code 的设计对应：OPENCLAUDE.md ↔ CLAUDE.md、Slash 命令 ↔ 命令面板、Plan-then-execute ↔ 任务规划

---

## 第六章：增量式内容处理流水线

### 6.1 十阶段设计

Pipeline Engine（`@openclaude/pipeline`）采用多阶段串联架构，每阶段有明确的输入/输出契约和独立的统计信息：

```
Fetch (外部)
  │
  ▼
Stage 1: clean — 清洗 (去空标题、去空 URL、去 HTML 标签)
  │
  ▼
Stage 2: dedup_url — URL 精确去重 (标准化后 Set 查重)
  │
  ▼
Stage 3: dedup_simhash — SimHash 近似去重 (指纹碰撞检测)
  │
  ▼
Stage 4: dedup_embedding — 向量语义去重 (cosine similarity >= 阈值)
  │
  ▼
Stage 5: summarize — 摘要生成 (截取或 LLM 生成)
  │
  ▼
Stage 6: extract_entities — 实体抽取 (使用预抽取实体)
  │
  ▼
Stage 7: match_memory — 记忆匹配 (内容纳入记忆系统 + Topic 发现 + 洞察生成)
  │
  ▼
Stage 8: generate_recommendation — 推荐生成 (三层记忆融合评分 + 双风格理由 + 算法模式)
  │
  ▼
Stage 9: push — 推送 (预留推送通道)
```

每个阶段通过 `StageProcessor` 类型统一抽象：

```typescript
type StageProcessor = (items: ContentItem[], context: PipelineContext) => Promise<StageOutput>;
```

`StageOutput` 包含处理后的 items、跳过的 items（带原因）、错误列表。`StageResult` 记录每个阶段的输入/输出数量、跳过数量、错误数量、耗时。

### 6.2 三级去重

| 级别 | 方法 | 检测目标 | 实现位置 |
|------|------|----------|----------|
| **Level 1** | URL 精确匹配 | 完全相同的 URL（标准化后） | `stageDedupUrl()` |
| **Level 2** | SimHash 近似匹配 | 高度相似的内容（改标题/换源） | `stageDedupSimhash()` |
| **Level 3** | 语义 Embedding 匹配 | 语义相同但表述不同的内容 | Pipeline Engine `stageDedupEmbedding()` (已实现) |

**URL 标准化**策略：去除 fragment（`#` 后内容）、去除尾部斜杠、保留 query 参数。去重缓存（`seenUrls` / `seenSimhashes`）跨 Pipeline 运行持久化，确保增量拉取时不会重复推荐已处理过的内容。

**Embedding 语义去重实现**（v1.1）：`stageDedupEmbedding()` 阶段使用内存 cosine similarity 计算，配置 `embeddingThreshold`（默认 0.85）。无嵌入向量的内容直接通过；有向量的内容逐条与已保留内容比较，超过阈值视为语义重复。当嵌入数量少于 2 时自动跳过。

### 6.3 Pipeline 全景可视化

Control 页面展示完整的 Pipeline 运行状态：

```
Run: a3f2b1c8 | 50 → 12 推荐 | 347ms
clean: 50       →
dedup url: 47 (-3) →
dedup simhash: 45 (-2) →
summarize: 45   →
extract entities: 45 →
match memory: 45 →
generate recommendation: 12
```

每阶段显示：输出数量、跳过数量（带减号）、错误警告、耗时。用户可直观看到"原始 50 条内容经过层层筛选最终变成 12 条精选推荐"的完整过程。

**统计数据结构**（`PipelineStats`）：
- `runId`：运行唯一标识
- `totalInput` / `totalOutput`：输入/推荐总数
- `stages`：每阶段的 `StageResult` 数组
- `triggeredAt` / `completedAt`：运行时间

### 6.4 渠道来源管理与定时同步（v1.1 新增）

**AIHOT 全量同步**：
- `AIHOTClient.fetchItemsPaginated()` 支持基于游标的分页获取全部条目
- `discoverChannelsFromItems()` 从返回内容中按 `source` 字段聚合，自动发现内容渠道
- 每个渠道注册为独立的 `ContentSource` 条目，写入 SQLite `content_source` 表
- Pipeline 的 `mergeSourcePreferences()` 将渠道与用户已有来源偏好合并

**来源管理**：
- 每个来源支持 `enabled`（布尔值，包含/排除）
- `qualityScore`（0-1，来源内容质量评级，默认 0.8）
- `userWeight`（0.1-2.0，用户定义的来源重要性乘数，默认 1.0）
- 来源评分参与推荐分数计算：`score * (0.7 + qualityScore * 0.3) * userWeight`
- Web UI 的 `SourceManager` 组件提供搜索、过滤、启停开关和质量/权重滑块

**12 小时定时同步**：
- `startScheduledAIHOTSync()` 使用可配置间隔的 `setInterval()` 运行 Pipeline
- 每次运行加载来源偏好和算法偏好，执行完整 Pipeline，持久化结果
- 支持启动时立即运行（`runOnStart`），防并发运行保护（`isRunning` 标志）
- 定时器调用 `.unref()` 不阻塞进程退出

**72 小时时效窗口**：
- `freshnessWindowHours: 72` 默认值，超出窗口的内容默认被过滤
- Adjust/Define 模式：超过窗口的内容需达到 `staleScoreThreshold`（默认 0.62）才保留
- 保留数量受 `maxStalePerRun`（默认 5）限制
- Off 模式：直接排除所有超出窗口的内容
- `publishedAt` 缺失或非法的内容视为旧内容

---

## 第七章：实现

### 7.1 技术选型

| 层 | 技术 | 选择理由 |
|----|------|----------|
| **Agent Core** | TypeScript strict ESM (Node.js 18+) | 与 Claude Code 架构一脉相承，团队最熟悉 |
| **Agent Loop** | 参考 Claude Code query.ts 的 while(true) + tool dispatch 模式 | 成熟的 Agent 执行范式 |
| **MCP Client** | @modelcontextprotocol/sdk | 官方标准协议 SDK |
| **Python 插件** | MCP Python SDK | NLP/ML 生态优势（摘要、嵌入、去重） |
| **本地存储** | SQLite + better-sqlite3 | 零配置、单文件、高性能、数据归用户 |
| **CLI/TUI** | Ink (React for CLI) | 组件化开发、和 Claude Code 一致的终端体验 |
| **构建** | pnpm workspace + tsc | Monorepo 管理、严格类型检查 |
| **测试** | Vitest (TS) + pytest (Python) | 快速执行、mock 友好 |
| **LLM** | DeepSeek API | 成本控制（本次大赛场景下免费额度足够） |

### 7.2 代码统计

| 模块 | 语言 | 代码行数 | 说明 |
|------|------|----------|------|
| `packages/core/` | TypeScript | ~950 | Agent Loop, Tool Router, Session, LLM 封装, Config |
| `packages/memory/` | TypeScript | ~1,900 | Episodic + Semantic + Generative + Manager (含 LLM 集成) |
| `packages/pipeline/` | TypeScript | ~1,200 | 十阶段 Pipeline Engine + AIHOT Adapter + Mapper |
| `packages/storage/` | TypeScript | ~1,480 | SQLite 持久化层 (11 张表) |
| `packages/mcp-bus/` | TypeScript | ~560 | MCP stdio 客户端管理 |
| `packages/cli/` | TypeScript | ~1,280 | Ink TUI 三页交互 (Feed + Memory + Control) |
| `packages/web/src/` | TypeScript/TSX | ~4,740 | React 前端 (19 组件, 3 页面, i18n 224 键) |
| `packages/web/server/` | TypeScript | ~1,660 | Hono REST API (8 路由模块) + Scheduler |
| `shared/types/` | TypeScript | ~810 | 全局接口契约 (9 个类型文件) |
| Python plugins | Python | ~630 | 5 个 MCP Server 插件 |
| **合计 (生产代码)** | — | **~15,200** | 不含 node_modules、dist |

含测试文件与配置：**~15,400 行**（17 个测试文件，66 项测试）。

### 7.3 测试覆盖

项目包含 **66 项单元测试**（17 个测试文件），覆盖核心路径：

- **Memory 模块**：Episodic Memory 的写入/查询/亲和度计算、Semantic Memory 的实体 CRUD/关系建立/向量搜索、Generative Memory 的推荐理由生成、MemoryManager 的跨层交互、算法模式（adjust/define/off）、时效窗口、旧文阈值
- **Pipeline 模块**：十阶段串联执行、AIHOT Client 分页/渠道发现/全量同步、去重逻辑（URL/SimHash/Embedding）、统计收集
- **Storage 模块**：SQLite CRUD 操作（11 张表）
- **MCP Bus 模块**：stdio 客户端连接
- **Web 模块**：i18n 类型安全与翻译完整性、Slash 命令解析（8 个命令）、View Models、算法路由、行为路由、Pipeline 路由、偏好路由、定时调度
- **CLI 模块**：TUI 集成测试
- **插件**：pytest 测试各插件的解析/处理逻辑

测试原则：使用 mock 数据，不依赖外部网络；每个测试独立，无共享可变状态。

### 7.4 Agent Loop 实现

核心执行引擎参考 Claude Code 的 `query.ts` 模式，简化为：

```typescript
for (let round = 0; round < maxToolRounds; round++) {
  1. 组装 context (system prompt + memory + tool results)
  2. 调用 LLM (chat completion, 支持流式)
  3. 解析响应: text response OR tool_call
  4. tool_call → ToolRouter.execute() → 结果追加到 context → 继续
  5. text only → 返回给用户 → done
}
```

支持特性：
- 流式输出（`chatCompletionStream`）与批量输出两种模式
- 工具并行调用（同一轮次内的多个 tool_call 并行执行）
- 事件回调机制（`AgentLoopEvent`）用于 UI 进度展示
- Token 用量统计与工具调用次数追踪

---

## 第八章：未来展望

### 8.1 LLM 深度集成——已完成，持续优化

v1.1 已集成 OpenAI 兼容 LLM API（DeepSeek/GLM/OpenAI），Generative Memory 的推荐理由、主题洞察和兴趣预测均支持 LLM 驱动生成。后续优化方向：
- **提示词工程**：调优推荐理由生成提示词，提升理由的个性化和准确性
- **多轮生成**：支持多轮对话式偏好细化，让用户通过自然语言表达偏好
- **LLM 实体抽取**：替代当前的规则式实体抽取，提升实体识别准确度
- **LLM 摘要生成**：在 Pipeline 摘要阶段接入 LLM，替代当前截取方式

### 8.2 向量搜索——Embedding 去重已完成，持续增强

v1.1 已通过内存 cosine similarity 实现三级去重的第三级。后续增强方向：
- **sqlite-vss 原生向量索引**：替代内存计算，支持 O(log n) 语义搜索
- **实体语义搜索**：基于向量的实体匹配，替代当前的精确子串匹配
- **兴趣画像向量化**：用户兴趣的 centroid 向量表示，用于更精准的推荐匹配

### 8.3 移动客户端

基于 React Native 构建移动端客户端，与本地 Agent Core 通过 HTTP API 通信。保持"本地优先"理念的同时，提供更便捷的移动端阅读体验。

### 8.4 更多内容源

- 微信公众号文章抓取
- GitHub Trending / Issues
- ArXiv 论文预印本
- 播客转录（Whisper + 摘要）

### 8.5 框架泛化

当前以内容聚合为首个应用场景。三层记忆系统的设计为通用的个人数字员工场景预留了扩展空间：
- 日程管理（Episodic 记录日程习惯、Semantic 建立人-事-地关系、Generative 预测日程偏好）
- 学习助手（Episodic 记录学习行为、Semantic 建立知识图谱、Generative 发现知识缺口）
- 代码助手（Episodic 记录编码习惯、Semantic 建立代码知识图谱、Generative 推荐最佳实践）

### 8.6 Agentic Control v2

v1.1 的 Agentic Control（OPENCLAUDE.md + Slash 命令 + Plan-then-recommend）为基础，后续方向：
- 对话式 Agent 界面：通过自然语言与 Agent 交互，替代当前命令式控制
- 自然语言偏好编辑：用户用自然语言描述偏好，Agent 解析并更新算法配置
- 多轮偏好细化：Agent 主动询问澄清用户意图，而非等待被动命令

### 8.7 Web UI 增强

- PWA 支持：离线访问推荐内容
- 响应式移动布局：适配手机浏览器
- 更多可视化：推荐效果对比图、兴趣演化时间线
- 键盘快捷键：Web 版支持与 TUI 一致的键盘操作

---

## 参考文献

[1] Wang, L. et al. "Episodic Memory is the Missing Piece for LLM Agents." arXiv:2502.06975, 2025.

[2] Shinn, N. et al. "Reflexion: Language Agents with Verbal Reinforcement Learning." NeurIPS 2023. arXiv:2303.11366.

[3] Jones, D. et al. "Graphiti: Temporal Knowledge Graphs for LLM Agents." arXiv:2501.13956, 2025.

[4] Synapse: Spreading Activation for Agent Memory. arXiv:2601.02744, 2026.

[5] Mastra AI. "Observational Memory Architecture." LongMemEval Benchmark, 2026. https://www.generative.inc/mastra-ai-the-complete-guide-to-the-typescript-agent-framework-2026

[6] Yao, S. et al. "ReAct: Synergizing Reasoning and Acting in Language Models." ICLR 2023. arXiv:2210.03629.

[7] Burgess, J. & Carah, N. "Why Am I Seeing This? Algorithmic Transparency on Facebook." SAGE Publications, 2024.

[8] Mozilla Foundation. "YouTube's Recommendation Controls Are Ineffective." Via TechCrunch, 2024.

[9] Kunkel, J. et al. "Why Am I Not Seeing It? User Preferences for Counterfactual Explanations." FAccT 2022.

[10] EU Digital Services Act (DSA). Regulation (EU) 2022/2065. Official Journal of the European Union, 2022.

[11] Instagram. "Your Algorithm: Direct Model Editing." Meta Engineering Blog, December 2025.

[12] Spotify Engineering. "Taste Profile Exclusion: Preventive Personalization Control." Spotify Engineering Blog, 2025.

[13] Anthropic. "Building Effective Agents." https://www.anthropic.com/engineering/building-effective-agents

[14] Model Context Protocol Specification. https://spec.modelcontextprotocol.io/

[15] PulseMCP. MCP Server Directory. https://www.pulsemcp.com/servers

---

*本技术报告书为智能体开发大赛参赛材料，基于 OpenClaude v1.1 代码库撰写。PPT 和技术报告之后的功能差异记录见 [docs/work-progress.md](work-progress.md)。*
