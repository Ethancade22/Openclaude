# OpenClaude 系统架构文档

> 本地优先的个人智能体框架 — 三层记忆 + MCP 插件 + 透明推荐

---

## 目录

1. [系统架构总览](#1-系统架构总览)
2. [Monorepo 结构](#2-monorepo-结构)
3. [三层记忆数据流](#3-三层记忆数据流)
4. [流水线架构](#4-流水线架构)
5. [MCP 插件生态](#5-mcp-插件生态)
6. [CLI TUI 层](#6-cli-tui-层)
7. [存储层](#7-存储层)
8. [数据源](#8-数据源)

---

## 1. 系统架构总览

```mermaid
graph TB
    subgraph TUI["Ink TUI (React for CLI)"]
        Feed["Today Feed<br/>内容流 + 推荐卡片"]
        MemPage["Memory<br/>记忆可视化"]
        Ctrl["Control<br/>流水线 + 插件管理"]
    end

    subgraph Core["Agent Core"]
        AgentLoop["Agent Loop<br/>LLM 对话 + 工具路由"]
        Session["Session Manager<br/>会话状态管理"]
    end

    subgraph Pipeline["Pipeline 编排"]
        Orchestrator["Pipeline Orchestrator<br/>7 阶段增量处理"]
        Scheduler["Scheduler<br/>定时/手动触发"]
    end

    subgraph Memory["三层记忆系统"]
        E["Episodic Memory<br/>情节记忆"]
        S["Semantic Memory<br/>语义记忆"]
        G["Generative Memory<br/>生成式记忆"]
    end

    subgraph MCP["MCP Bus"]
        Bus["MCP Client Manager<br/>stdio 进程管理"]
    end

    subgraph Plugins["MCP 插件 (Python/TS)"]
        RSS["rss-source"]
        Scraper["web-scraper"]
        Summ["summarizer"]
        Dedup["deduplicator"]
        Push["push-notifier"]
    end

    subgraph Storage["Storage Layer"]
        SQLite["SQLite<br/>better-sqlite3"]
    end

    subgraph External["外部数据源"]
        AIHOT["AIHOT API<br/>aihot.virxact.com"]
        RSSFeed["RSS Feeds"]
    end

    TUI --> Core
    TUI --> Memory
    TUI --> Pipeline
    Core --> Memory
    Core --> MCP
    Pipeline --> Memory
    Pipeline --> MCP
    MCP --> Bus
    Bus --> RSS
    Bus --> Scraper
    Bus --> Summ
    Bus --> Dedup
    Bus --> Push
    RSS --> AIHOT
    RSS --> RSSFeed
    Memory --> SQLite
    Pipeline --> SQLite
    Core --> SQLite
```

### 核心设计原则

| 原则 | 说明 |
|------|------|
| **Local-first** | 所有数据存储在本地 SQLite，不依赖云服务 |
| **MCP stdio** | 插件通过 stdio 管道通信，不搞 HTTP |
| **增量处理** | 三级去重 (URL 精确匹配 + SimHash + Embedding)，只处理新内容 |
| **透明推荐** | 双风格 Why This + 三档反馈 + 管道可视化 |
| **用户数据主权** | 支持完整 export/import，数据归用户所有 |

---

## 2. Monorepo 结构

pnpm workspace 管理 7 个 TypeScript 包 + 1 个共享类型包 + 5 个 MCP 插件：

```
openclaude/
├── packages/
│   ├── core/            # Agent Loop + Tool Router + Session
│   │   └── src/
│   │       ├── agent-loop.ts      # while(!done) { LLM → parse → tool }
│   │       ├── tool-router.ts     # 工具注册 + 路由
│   │       └── session.ts         # 会话状态管理
│   │
│   ├── memory/          # 三层记忆系统 (核心创新)
│   │   └── src/
│   │       ├── manager.ts         # MemoryManager 统一 API
│   │       ├── episodic.ts        # Layer 1: 情节记忆
│   │       ├── semantic.ts        # Layer 2: 语义记忆
│   │       └── generative.ts      # Layer 3: 生成式记忆
│   │
│   ├── pipeline/        # 内容处理流水线编排
│   │   └── src/
│   │       ├── orchestrator.ts    # 7 阶段增量处理
│   │       └── scheduler.ts       # 定时 + 手动触发
│   │
│   ├── mcp-bus/         # MCP 客户端管理
│   │   └── src/
│   │       └── mcp-client.ts      # stdio 进程管理
│   │
│   ├── cli/             # Ink TUI 入口
│   │   └── src/
│   │       ├── app.tsx            # Ink 入口
│   │       ├── pages/
│   │       │   ├── today-feed.tsx # 内容流 + 推荐卡片
│   │       │   ├── memory.tsx     # 记忆可视化
│   │       │   └── control.tsx    # 流水线 + 插件管理
│   │       └── components/
│   │
│   └── storage/         # SQLite 存储层
│       └── src/
│           └── sqlite-storage.ts  # better-sqlite3 封装
│
├── shared/types/        # 共享 TypeScript 类型定义
│   ├── agent.ts         # Agent Loop + Session 类型
│   ├── content.ts       # ContentItem, FetchResult
│   ├── feedback.ts      # 三档反馈 + 权重调整
│   ├── mcp.ts           # 插件清单 + 工具定义
│   ├── memory.ts        # 三层记忆全部类型
│   └── pipeline.ts      # 流水线阶段 + 统计
│
├── plugins/             # MCP Server 插件 (Python/TS)
│   ├── rss-source/      # RSS + AIHOT 数据源
│   ├── web-scraper/     # 网页抓取
│   ├── summarizer/      # 内容摘要生成
│   ├── deduplicator/    # 三级去重
│   └── push-notifier/   # 推送通知
│
└── config/
    └── default.yaml     # 默认配置文件
```

### 包依赖关系

```mermaid
graph LR
    CLI["cli"] --> Core["core"]
    CLI --> Pipeline["pipeline"]
    CLI --> Memory["memory"]
    Core --> Memory
    Core --> MCPBus["mcp-bus"]
    Pipeline --> Memory
    Pipeline --> MCPBus
    Memory --> Storage["storage"]
    Pipeline --> Storage
    Core --> Storage

    CLI -.-> Shared["shared/types"]
    Core -.-> Shared
    Memory -.-> Shared
    Pipeline -.-> Shared
    MCPBus -.-> Shared
    Storage -.-> Shared
```

---

## 3. 三层记忆数据流

这是 OpenClaude 的核心创新。三层记忆不是独立模块，而是通过 `MemoryManager.recordAction()` 形成级联更新。

```mermaid
flowchart TB
    subgraph Input["用户行为 / 新内容"]
        Action["用户行为<br/>view / read / save / share / dismiss"]
        Content["新内容<br/>ContentItem"]
    end

    subgraph L1["Layer 1: Episodic Memory (情节记忆)"]
        E1["记录行为 + 情境标签<br/>ActionContext: timeOfDay, dayType"]
        E2["存储 triggerSource<br/>recommendation / search / feed_browse"]
        E3["来源溯源 sourceTrace<br/>recommendationId, fromContentId"]
    end

    subgraph L2["Layer 2: Semantic Memory (语义记忆)"]
        S1["实体抽取 + 去重<br/>nameIndex 防重复"]
        S2["知识图谱关系<br/>co-occurrence → related_to"]
        S3["用户关注度更新<br/>userAffinity += affinityDelta"]
        S4["Topic 自动发现<br/>高亲和度实体聚类"]
    end

    subgraph L3["Layer 3: Generative Memory (生成式记忆)"]
        G1["主题综合 theme_synthesis"]
        G2["兴趣预测 interest_prediction"]
        G3["推荐理由生成<br/>双风格 Why This"]
    end

    subgraph Output["输出"]
        Rec["Recommendation<br/>personalReason + expertReason"]
        Insight["GenerativeInsight<br/>跨源分析洞察"]
    end

    Action --> E1
    Action --> E2
    Action --> E3
    Content --> S1
    E3 -->|"实体出现"| S1
    S1 -->|"共现关系"| S2
    E1 -->|"行为强度"| S3
    S3 -->|"高亲和度聚类"| S4
    S4 -->|"趋势主题"| G1
    S4 -->|"兴趣变化"| G2
    S2 -->|"实体匹配"| G3
    S3 -->|"亲和度"| G3
    E3 -->|"行为证据"| G3
    G3 --> Rec
    G1 --> Insight
    G2 --> Insight
```

### 三层记忆对比

| 维度 | Episodic (情节) | Semantic (语义) | Generative (生成式) |
|------|-----------------|-----------------|---------------------|
| **记录什么** | 用户行为 + 情境 | 实体 + 关系 + 主题 | 跨源洞察 + 推荐理由 |
| **数据结构** | EpisodicEntry | SemanticEntity + TopicCluster | GenerativeInsight + Recommendation |
| **更新触发** | 每次用户行为 | 内容实体抽取 + 行为反馈 | Topic 趋势变化 + 推荐生成 |
| **查询方式** | 时间/行为/时段过滤 | 名称/类型/向量检索 | 类型/置信度过滤 |
| **持久化** | SQLite episodic_entries | SQLite entities + relations | SQLite insights + recommendations |
| **核心算法** | 行为计分 getContentAffinity | 余弦相似度 + 亲和度衰减 | 双风格理由生成 |

---

## 4. 流水线架构

### 7 阶段增量处理

```mermaid
flowchart LR
    subgraph S1["Stage 1"]
        Fetch["fetch<br/>MCP 插件拉取"]
    end

    subgraph S2["Stage 2"]
        Clean["clean<br/>格式标准化"]
    end

    subgraph S3["Stage 3"]
        DedupURL["dedup_url<br/>URL 精确匹配"]
    end

    subgraph S4["Stage 4"]
        DedupSim["dedup_simhash<br/>SimHash 近似去重"]
    end

    subgraph S5["Stage 5"]
        Summary["summarize<br/>LLM 摘要生成"]
    end

    subgraph S6["Stage 6"]
        Extract["extract_entities<br/>实体抽取"]
        Match["match_memory<br/>三层记忆匹配"]
    end

    subgraph S7["Stage 7"]
        Rec["generate_recommendation<br/>双风格推荐生成"]
        Push["push<br/>推送通知"]
    end

    Fetch --> Clean --> DedupURL --> DedupSim --> Summary --> Extract --> Match --> Rec --> Push

    Match -.->|"读取"| Memory["三层记忆"]
    Rec -.->|"写入"| Memory
```

### 各阶段详解

| 阶段 | 输入 | 处理逻辑 | 输出 |
|------|------|----------|------|
| **fetch** | MCP 插件配置 | 调用 rss-source / web-scraper 的 fetch 工具 | `FetchResult<ContentItem[]>` |
| **clean** | 原始 ContentItem | HTML → 纯文本，统一字段，补全 meta | 清洗后 ContentItem |
| **dedup_url** | 清洗后内容 | URL 精确匹配，已有 URL 直接跳过 | 新 URL 内容 |
| **dedup_simhash** | 新 URL 内容 | SimHash 指纹比对 (阈值 0.9) | 去重后内容 |
| **summarize** | 去重后内容 | LLM 生成摘要 (max 200 字, concise 风格) | 带 summary 的 ContentItem |
| **extract_entities** | 摘要内容 | 实体抽取 (person/org/tech/event/concept/location) | 带 entities 的 ContentItem |
| **match_memory** | 带实体的内容 | MemoryManager.ingestContent() → 三层记忆匹配 | 评分结果 |
| **generate_recommendation** | 评分结果 | MemoryManager.generateRecommendations() | Recommendation[] |
| **push** | 推荐列表 | 调用 push-notifier 插件 | 用户通知 |

### 管道可视化

每个阶段都产生 `StageResult`，包含 inputCount / outputCount / skippedCount / errorCount / durationMs，在 TUI Control 页面实时展示流水线全景。

---

## 5. MCP 插件生态

```mermaid
graph TB
    subgraph Bus["MCP Bus (stdio 进程管理)"]
        Manager["PluginManager"]
    end

    subgraph Plugins["5 个 MCP Server 插件"]
        direction TB
        RSS["rss-source<br/>Python<br/>─────────────<br/>Tools: fetch, health_check<br/>数据: AIHOT API + RSS Feeds"]
        Scraper["web-scraper<br/>Python<br/>─────────────<br/>Tools: fetch, health_check<br/>数据: URL 网页抓取"]
        Summ["summarizer<br/>Python<br/>─────────────<br/>Tools: fetch, health_check<br/>能力: LLM 摘要生成"]
        Dedup["deduplicator<br/>Python<br/>─────────────<br/>Tools: fetch, health_check<br/>能力: SimHash + Embedding"]
        Push["push-notifier<br/>TypeScript<br/>─────────────<br/>Tools: fetch, health_check<br/>能力: 系统通知推送"]
    end

    Manager -->|"stdio"| RSS
    Manager -->|"stdio"| Scraper
    Manager -->|"stdio"| Summ
    Manager -->|"stdio"| Dedup
    Manager -->|"stdio"| Push

    RSS -->|"FetchResult"| Bus
    Scraper -->|"FetchResult"| Bus
    Summ -->|"FetchResult"| Bus
    Dedup -->|"FetchResult"| Bus
    Push -->|"FetchResult"| Bus
```

### 插件接口契约

每个 MCP 插件必须实现：

| 接口 | 说明 |
|------|------|
| `fetch(params)` | 拉取/处理内容，返回 `FetchResult` |
| `health_check()` | 健康检查，返回插件状态 |
| `PluginManifest` | 启动时提供的元数据 (name, tools, resources) |

### 插件配置 (config/default.yaml)

```yaml
plugins:
  - name: "rss-source"
    command: "python"
    args: ["plugins/rss-source"]
    enabled: true
    config:
      feeds:
        - name: "Hacker News"
          url: "https://hnrss.org/newest"
        - name: "AI News"
          url: "https://news.ycombinator.com/rss"
```

---

## 6. CLI TUI 层

基于 Ink (React for CLI) 构建，三页 Tab 交互：

```mermaid
graph TB
    App["App.tsx<br/>Ink 入口"]

    subgraph Pages["三页 Tab"]
        Feed["Today Feed<br/>──────────<br/>· 推荐内容流<br/>· Why This 卡片<br/>· 双风格切换<br/>· 三档反馈"]
        MemPage["Memory<br/>──────────<br/>· 实体知识图谱<br/>· 主题聚类<br/>· 行为时间线<br/>· 兴趣趋势"]
        Ctrl["Control<br/>──────────<br/>· 流水线状态<br/>· 管道可视化<br/>· 插件管理<br/>· 手动触发"]
    end

    App --> Feed
    App --> MemPage
    App --> Ctrl
```

### TUI 关键交互

| 页面 | 功能 | 数据源 |
|------|------|--------|
| **Today Feed** | 展示推荐内容，双风格 Why This，三档反馈 (positive/negative/neutral) | Recommendation + Episodic |
| **Memory** | 实体知识图谱可视化，兴趣趋势图，行为时间线 | SemanticEntity + TopicCluster + GenerativeInsight |
| **Control** | 流水线运行状态，管道全景图，插件启停，手动触发 | PipelineStats + PluginInstance |

---

## 7. 存储层

SQLite + better-sqlite3，单文件数据库 (`data/openclaude.db`)。

### 核心表

| 表名 | 用途 | 关键字段 |
|------|------|----------|
| `episodic_entries` | 情节记忆 | id, content_id, action, context_json, trigger_source |
| `entities` | 语义实体 | id, name, type, frequency, user_affinity, embedding |
| `relations` | 实体关系 | from_entity_id, to_entity_id, relation_type, strength |
| `topic_clusters` | 主题聚类 | id, name, keywords_json, user_interest, trend |
| `contents` | 内容缓存 | id, title, url, summary, simhash, entities_json |
| `recommendations` | 推荐记录 | id, content_id, score, personal_reason, expert_reason |
| `insights` | 生成式洞察 | id, type, title, content, confidence |
| `feedback` | 用户反馈 | id, recommendation_id, rating, dismiss_reason |

### 设计约束

- 所有查询使用参数化查询，禁止字符串拼接
- Embedding 向量使用 sqlite-vss 扩展进行相似度检索
- 支持完整的数据 export/import (JSON 格式)

---

## 8. 数据源

### AIHOT API

AIHOT (aihot.virxact.com) 是主要的内容数据源，提供 AI 领域精选内容。

实现策略：

- 普通运行调用 `/api/public/items` 单页拉取，适合快速 Demo。
- 全量同步按 `nextCursor` 分页，直到 `hasNext=false`；如果 UI 设置 `maxPages`，流水线统计会标记 `truncated=true`。
- AIHOT 返回的每个 `item.source` 会被聚合成渠道级 `ContentSource`，例如 `aihot-src-<hash>`，用于单独启停、调质量分和接收 `bad_source` 反馈。
- Feed 卡片仍显示原始来源名，存储在 `ContentItem.meta.author`。

配置示例：
```yaml
sources:
  aihot:
    enabled: true
    base_url: "https://aihot.virxact.com"
    mode: "selected"    # selected | all
    take: 50
```

### RSS Feeds

通过 rss-source 插件订阅 RSS 源，支持任意 RSS/Atom feed。

### 数据流向

```
AIHOT API ──→ rss-source 插件 ──→ Pipeline ──→ 三层记忆 ──→ 推荐
RSS Feeds ───→ rss-source 插件 ──↗
Web URLs ────→ web-scraper 插件 ─↗
```
