
   ____                    _____ _             ____
  / __ \__  ______  __   / ___/(_)___  ____ _/ __ \
 / / / / / / / __ \/ /   \__ \/ / __ \/ __ `/ / / /
/ /_/ / /_/ / / / / /___ ___/ / / / / / /_/ / /_/ /
\___\_\__,_/_/ /_/_____//____/_/_/ /_/\__,_/_____/

```

# OpenClaude

> 本地优先的个人智能体框架 — 三层记忆 + MCP 插件 + 透明推荐

OpenClaude 是一个本地运行的个人 AI 智能体框架，以内容聚合为首个应用场景。通过三层记忆系统理解用户兴趣，MCP 插件生态聚合多源内容，透明推荐让每条推送都有据可查。

---

## 四大创新点

1. **三层记忆架构** — Episodic (情节) + Semantic (语义) + Generative (生成式)，模拟人类认知的级联更新
2. **内容感知 MCP 插件系统** — 5 个 MCP Server 插件 (Python/TypeScript)，通过 stdio 通信，即插即用
3. **增量式内容处理流水线** — 7 阶段处理 + 三级去重 (URL 精确匹配 + SimHash + Embedding)
4. **透明推荐系统** — 双风格 Why This (个人 vs 专家) + 三档反馈 + 管道全景可视化

---

## Quick Start

```bash
# 1. 安装依赖
pnpm install

# 2. 构建项目
pnpm build

# 3. 运行测试
pnpm test
```

**环境变量：**

```bash
export DEEPSEEK_API_KEY="your-api-key-here"
```

---

## AIHOT 全量同步

OpenClaude 默认通过 AIHOT 公开 API 接入内容，不逆向私有接口。普通运行只拉一页精选内容；全量同步会按 `nextCursor` 分页拉取公开 `items`，并把返回条目里的 `source` 聚合成渠道级内容源，写入 SQLite 的 `content_source` 表。

Web 控制台：

1. 打开 Control 页。
2. 在运行面板选择分类或保留全部。
3. 点击 **全量同步**；`最大页数` 留空表示一直拉到 `hasNext=false`，填写数字则作为 Demo 截断。
4. 同步完成后，内容源列表会出现 AIHOT 的原始渠道，可单独启停、调质量分和用户权重。

API 示例：

```bash
curl -X POST http://localhost:3000/api/pipeline/run \
  -H "Content-Type: application/json" \
  -d '{"source":"aihot","mode":"all","fullSync":true,"pageSize":100,"syncChannels":true}'
```

流水线 `fetch` 阶段会在 `meta` 中记录 `pagesFetched`、`channelsDiscovered`、`hasMore` 和 `truncated`，方便 Demo 时解释“全量”是否被页数上限截断。

---

## 架构概览

详细架构文档请参考 [docs/architecture.md](docs/architecture.md)，三层记忆深度设计请参考 [docs/memory-system.md](docs/memory-system.md)，PPT/技术报告之后的功能差异见 [docs/work-progress.md](docs/work-progress.md)。

```
                    Ink TUI (React for CLI)
                 ┌─────────────────────────────┐
                 │  Today Feed │ Memory │ Control │
                 └──────┬──────────┬────────┬───┘
                        │          │        │
            ┌───────────┼──────────┼────────┘
            │           │          │
        Agent Core   Pipeline   Memory Manager
        (LLM + Tools) (7阶段)    (三层记忆)
            │           │          │
            └─────┬─────┴────┬─────┘
                  │          │
              MCP Bus    SQLite
           (stdio 管道)  (本地存储)
                  │
        ┌─────────┼─────────┐
     rss-source  summarizer  push-notifier
     web-scraper deduplicator
```

---

## 技术栈

| 技术 | 用途 |
|------|------|
| **TypeScript strict, ESM** | 框架核心 (Node.js 18+) |
| **Python 3.11+** | MCP Server 插件 |
| **SQLite + better-sqlite3** | 本地存储 |
| **Ink (React for CLI)** | TUI 界面 |
| **MCP stdio** | 插件通信 |
| **pnpm workspace** | Monorepo 管理 |
| **DeepSeek API** | LLM 推理 |
| **Vitest + pytest** | 测试 |

---

## 项目结构

```
openclaude/
├── packages/
│   ├── core/              # Agent Loop + Tool Router + Session
│   ├── memory/            # 三层记忆系统 (核心创新)
│   │   └── src/
│   │       ├── manager.ts         # MemoryManager 统一 API
│   │       ├── episodic.ts        # Layer 1: 情节记忆
│   │       ├── semantic.ts        # Layer 2: 语义记忆
│   │       └── generative.ts      # Layer 3: 生成式记忆
│   ├── pipeline/          # 内容处理流水线编排
│   ├── mcp-bus/           # MCP 客户端管理
│   ├── cli/               # Ink TUI 入口
│   └── storage/           # SQLite 存储层
├── shared/types/          # 共享 TypeScript 类型定义
├── plugins/               # MCP Server 插件 (Python/TS)
│   ├── rss-source/        # RSS + AIHOT 数据源
│   ├── web-scraper/       # 网页抓取
│   ├── summarizer/        # 内容摘要
│   ├── deduplicator/      # 三级去重
│   └── push-notifier/     # 推送通知
├── config/
│   └── default.yaml       # 默认配置
├── docs/                  # 架构与进展文档
│   ├── architecture.md    # 系统架构
│   ├── memory-system.md   # 三层记忆深度设计
│   └── work-progress.md   # 后续功能差异记录
├── OPENCLAUDE.md          # 用户偏好文件
└── CLAUDE.md              # 项目编码规范
```

---

## 配置

配置文件位于 `config/default.yaml`，主要配置项：

```yaml
# LLM 配置
llm:
  endpoint: "https://api.deepseek.com/v1"
  model: "deepseek-chat"
  api_key_env: "DEEPSEEK_API_KEY"

# 数据源
sources:
  aihot:
    enabled: true
    base_url: "https://aihot.virxact.com"
    mode: "selected"
    take: 50

# 流水线配置
pipeline:
  dedup:
    simhash_threshold: 0.9
    embedding_threshold: 0.85
  recommendation:
    max_per_run: 20
    min_score: 0.3
    default_reason_style: "personal"

# 存储路径
storage:
  path: "./data/openclaude.db"
```

---

## 测试

```bash
# TypeScript 测试 (Vitest)
pnpm test                  # 运行全部测试
pnpm test:watch            # 监听模式

# Python 插件测试 (pytest)
cd plugins/rss-source && pytest

# 类型检查
pnpm typecheck

# Lint
pnpm lint

# 完整 CI
pnpm ci                    # build + test + lint
```

---

## License

MIT
