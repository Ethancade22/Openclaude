# OpenClaude 系统架构

> 当前实现以 Web 控制台为主入口，CLI/TUI 保留为次级演示和开发入口。

## 1. 总览

OpenClaude 是一个本地优先的个人内容智能体框架。当前代码按三层组织：

| 层级 | 代码位置 | 职责 |
|------|----------|------|
| Apps / Interfaces | `packages/web`, `packages/cli` | 用户入口。Web 是正式入口；CLI/TUI 是次级入口 |
| Domain Capabilities | `packages/pipeline`, `packages/memory`, `packages/core` | 内容流水线、三层记忆、agent 基础能力 |
| Adapters / Infrastructure | `packages/storage`, `packages/mcp-bus`, `plugins`, `shared` | SQLite、本地插件进程、外部内容源适配、共享类型 |

```mermaid
graph TB
    WebClient["Web Client<br/>React + Vite"] --> WebAPI["Hono API<br/>packages/web/server"]
    CLI["CLI/TUI<br/>secondary interface"] --> Pipeline
    CLI --> Memory

    WebAPI --> Pipeline["Pipeline Engine<br/>7-stage processing"]
    WebAPI --> Memory["Memory Manager<br/>episodic + semantic + generative"]
    WebAPI --> MCP["MCP Bus<br/>stdio plugin lifecycle"]
    WebAPI --> Storage["SQLite Storage<br/>better-sqlite3"]

    Pipeline --> Sources["Source Adapters<br/>AIHOT / mock / future adapters"]
    Pipeline --> Memory
    Pipeline --> Storage
    Memory --> Storage
    MCP --> Plugins["MCP Plugins<br/>rss-source / web-scraper / summarizer / deduplicator / push-notifier"]
```

## 2. Package 边界

`packages/web` 是产品主入口：
- `src/`：React 前端页面、组件、API client、i18n。
- `server/`：Hono API、route modules、定时同步 scheduler。
- REST 路径保持稳定：`/api/pipeline`、`/api/recommendations`、`/api/actions`、`/api/memory`、`/api/sources`、`/api/plugins`、`/api/algorithm`、`/api/preferences`。

`packages/pipeline` 是内容处理和外部内容源适配层：
- `PipelineEngine` 编排 fetch、clean、dedup、summarize、entity extraction、memory match、recommendation、push。
- `src/sources/` 放 source adapter；AIHOT client/mapper 属于这里，不再属于 agent core。
- pipeline 只依赖 `@openclaude/memory` 和 `@openclaude/shared`，避免反向依赖 agent core。

`packages/memory` 是三层记忆能力：
- `EpisodicMemory` 记录用户行为和来源溯源。
- `SemanticMemory` 维护实体、关系和主题。
- `GenerativeMemory` 生成双风格推荐理由和洞察。
- `MemoryManager` 是唯一对外协调入口。

`packages/core` 保持轻量：
- Agent loop、tool router、session、LLM adapter、config loader。
- 不承载内容源 adapter，也不承载产品 API。

`packages/storage`、`packages/mcp-bus`、`plugins` 是基础设施：
- storage 封装 SQLite schema 和 CRUD。
- mcp-bus 管理 MCP stdio 插件生命周期。
- plugins 是独立 MCP server，实现 RSS、网页抓取、摘要、去重和推送。

## 3. 关键数据流

Web 运行流水线：

```mermaid
sequenceDiagram
    participant UI as Web Client
    participant API as Hono API
    participant P as PipelineEngine
    participant M as MemoryManager
    participant DB as SQLite
    participant S as Source Adapter

    UI->>API: POST /api/pipeline/run
    API->>DB: load source + algorithm preferences
    API->>P: runFromAIHOT/run mock
    P->>S: fetch content
    P->>P: clean + dedup + summarize + extract entities
    P->>M: ingest + generate recommendations
    API->>M: persist content/recommendations/semantic state
    API->>DB: save pipeline stats + source metadata
    API-->>UI: recommendations + stats + items
```

用户反馈写入记忆：

```mermaid
sequenceDiagram
    participant UI as Web Client
    participant API as Hono API
    participant M as MemoryManager
    participant DB as SQLite

    UI->>API: POST /api/actions
    API->>M: recordAction
    M->>M: update episodic + semantic affinity
    M->>DB: persist action and affinity changes
    API->>DB: mark recommendation feedback when explicit
    API-->>UI: write result
```

## 4. Design Rules

- Web is the product entrypoint; CLI/TUI must not become the source of truth for architecture docs.
- REST API routes are public app interfaces and should stay backwards compatible unless deliberately versioned.
- Source-specific fetch and mapping logic belongs in pipeline source adapters.
- Agent core should remain reusable and should not import product-specific source adapters.
- Shared types live in `shared`; runtime persistence details live in `packages/storage`.
- MCP plugins stay process-isolated and communicate through stdio, not HTTP.
