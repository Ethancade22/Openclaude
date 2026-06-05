# OpenClaude LLM Context

> Purpose: this file is a compact project briefing for GPT/Claude/Codex-style agents that cannot read the whole repository. Read this first before making architectural or implementation decisions.

Last updated: 2026-06-03

## 1. One-sentence Project Description

OpenClaude is a local-first personal AI agent framework for content aggregation and transparent recommendations. Its first product surface is a Web reader console that fetches AI/news content, processes it through a pipeline, updates a three-layer memory system, and explains why each item is recommended.

The project is both:
- a framework demo: agent core, memory, pipeline, MCP plugin bus, local storage;
- a product demo: OpenClaude Reader, a Web console for AIHOT/RSS/mock content recommendations.

## 2. Product Narrative

OpenClaude's core idea is: "give the recommendation algorithm back to the user."

Unlike platform-controlled feeds, OpenClaude keeps data local in SQLite, exposes the recommendation pipeline, records user feedback as auditable memory, and lets users adjust source and algorithm preferences.

The four intended innovation points are:
- Three-layer memory: episodic, semantic, generative.
- Content-aware MCP plugin system.
- Incremental content pipeline with multi-stage deduplication.
- Transparent recommendations: dual Why This reasons, feedback labels, and pipeline visualization.

## 3. Current Architecture

Current primary interface: Web console.

Secondary interface: CLI/TUI, kept for demos and development, not the main architecture source of truth.

Layered structure:

| Layer | Paths | Responsibility |
|------|-------|----------------|
| Apps / Interfaces | `packages/web`, `packages/cli` | Web product entrypoint and secondary CLI |
| Domain Capabilities | `packages/pipeline`, `packages/memory`, `packages/core` | Content processing, memory, agent primitives |
| Adapters / Infrastructure | `packages/storage`, `packages/mcp-bus`, `plugins`, `shared` | SQLite, MCP stdio, source/plugin adapters, shared types |

Important boundary rule:
- Web owns HTTP/API/UI composition.
- Pipeline owns content processing and source adapters such as AIHOT.
- Memory owns user behavior, semantic graph, and recommendation evidence.
- Core owns reusable agent primitives only; do not put product-specific source adapters in core.
- Storage owns persistence details and schema.
- Shared owns public TypeScript types.

## 4. Repository Map

```text
openclaude/
├── packages/
│   ├── web/
│   │   ├── src/                 # React + Vite frontend
│   │   └── server/              # Hono API, routes, scheduler
│   ├── pipeline/
│   │   └── src/
│   │       ├── index.ts         # PipelineEngine and public exports
│   │       └── sources/         # AIHOT client/mapper and future source adapters
│   ├── memory/
│   │   └── src/
│   │       ├── manager.ts       # MemoryManager facade
│   │       ├── episodic.ts      # User actions and source trace
│   │       ├── semantic.ts      # Entities, relations, topic clusters
│   │       └── generative.ts    # Recommendation explanations and insights
│   ├── core/                    # Agent loop, tools, sessions, LLM, config
│   ├── storage/                 # SQLite storage implementation
│   ├── mcp-bus/                 # MCP stdio client/lifecycle
│   └── cli/                     # Secondary Ink TUI
├── shared/                      # Shared TypeScript types
├── plugins/                     # MCP servers: RSS, scraper, summarizer, dedup, push
├── config/default.yaml          # Runtime defaults
├── docs/architecture.md         # Current architecture overview
├── docs/memory-system.md        # Memory design details
├── README.md                    # Human-facing overview
├── OPENCLAUDE.md                # User preference file consumed by the app
└── CLAUDE.md                    # Local coding/project guidance
```

## 5. Runtime Data Flow

Pipeline run:

1. Web UI calls `POST /api/pipeline/run`.
2. Hono route loads content-source preferences, algorithm preferences, and `OPENCLAUDE.md` user preferences.
3. Pipeline fetches content from AIHOT or mock data.
4. Pipeline stages clean, deduplicate, summarize, extract entities, match memory, generate recommendations, and push.
5. Memory ingests content and produces recommendation evidence/reasons.
6. Web route persists content, recommendations, semantic state, source metadata, and pipeline stats to SQLite.
7. UI renders feed cards, pipeline visualization, source controls, and memory views.

Feedback run:

1. Web UI calls `POST /api/actions`.
2. Route maps UI action/feedback into a memory action.
3. `MemoryManager.recordAction()` updates episodic memory and semantic affinity.
4. Explicit feedback marks the recommendation as handled in storage.

## 6. Public API Surface

Do not rename these routes casually:

```text
/api/pipeline
/api/recommendations
/api/actions
/api/memory
/api/sources
/api/plugins
/api/algorithm
/api/preferences
```

Source-specific AIHOT types are exported from `@openclaude/pipeline`, not `@openclaude/core`.

`@openclaude/core` should remain reusable and product-agnostic.

## 7. Key Concepts

Content item:
- Defined in `shared/types/content.ts`.
- Represents an article/news item with source metadata, optional summary, and extracted entities.

Recommendation:
- Defined in `shared/types/memory.ts`.
- Includes score, personal reason, expert reason, active style, and evidence IDs.

Three-layer memory:
- Episodic: user did X with content Y under context Z.
- Semantic: entities, relations, user affinity, topic clusters.
- Generative: insights and transparent recommendation explanations.

Pipeline stats:
- Defined in `shared/types/pipeline.ts`.
- Used by the Web Control page to show stage-by-stage counts.

Content source:
- Stored in SQLite.
- User can enable/disable, adjust quality score, and adjust source weight.

## 8. Development Commands

Install:

```powershell
pnpm install
```

Run Web console:

```powershell
pnpm --filter @openclaude/web dev
```

Fast relevant checks:

```powershell
pnpm --filter @openclaude/web build:server
pnpm --filter @openclaude/web build
pnpm test
pnpm build
```

Root scripts:

```powershell
pnpm build
pnpm test
pnpm lint
pnpm ci
```

## 9. How To Navigate For Common Tasks

If changing Web UI:
- Start in `packages/web/src/App.tsx`.
- Page components live in `packages/web/src/pages`.
- Reusable UI components live in `packages/web/src/components`.
- API client lives in `packages/web/src/api.ts`.

If changing Web API:
- Start in `packages/web/server/index.ts`.
- Route modules live in `packages/web/server/routes`.
- Tests are still under `packages/web/src/*-routes.test.ts`.

If changing recommendation or pipeline behavior:
- Start in `packages/pipeline/src/index.ts`.
- AIHOT adapter lives in `packages/pipeline/src/sources`.
- Shared pipeline types live in `shared/types/pipeline.ts`.

If changing memory behavior:
- Start in `packages/memory/src/manager.ts`.
- Then inspect `episodic.ts`, `semantic.ts`, or `generative.ts`.
- Storage-backed behavior must be checked against `packages/storage/src/sqlite-storage.ts`.

If changing persistence:
- Start in `packages/storage/src/index.ts` for interface/schema intent.
- Implement in `packages/storage/src/sqlite-storage.ts`.
- Update `packages/storage/src/sqlite-storage.test.ts`.

If changing MCP/plugin behavior:
- TS bus is in `packages/mcp-bus`.
- Python plugins are under `plugins/*`.
- Keep MCP stdio; do not introduce HTTP plugin communication unless explicitly requested.

## 10. Design Invariants

- Local-first: all durable user data belongs in local SQLite by default.
- Do not add telemetry, analytics, or hidden network calls.
- Do not paste secrets or `.env` values into code, docs, logs, or tests.
- Keep REST API compatibility unless the task explicitly asks for a breaking change.
- Keep source adapters out of `@openclaude/core`.
- Keep Web as the primary product entrypoint in docs and architecture.
- Prefer small, reviewable diffs.
- Add or update tests for behavior changes.
- Do not change SQLite schema casually; if schema changes are needed, document migration impact.
- Keep comments sparse and only where intent is non-obvious.

## 11. Current Known State

As of this context file:

- Web server code is organized under `packages/web/server`.
- React frontend remains under `packages/web/src`.
- AIHOT source adapter is organized under `packages/pipeline/src/sources`.
- `@openclaude/pipeline` exports AIHOT types and helpers.
- `@openclaude/core` no longer exports AIHOT client/mapper.
- Architecture docs describe Web as the primary entrypoint.

Recent verification commands:

```powershell
pnpm --filter @openclaude/web build:server
pnpm --filter @openclaude/web build
pnpm test
pnpm build
```

The latest observed test result was 16 test files and 63 tests passing.

## 12. Suggested Prompt For Another LLM

Use this when handing the project to another model:

```text
You are working in the OpenClaude repository. First read LLM_CONTEXT.md, README.md, docs/architecture.md, and the specific files related to the task. Do not scan the whole repo unless necessary.

OpenClaude is a local-first personal content agent. Web is the primary interface. The main boundaries are: packages/web for React + Hono API, packages/pipeline for content processing and source adapters, packages/memory for three-layer memory, packages/core for reusable agent primitives, packages/storage for SQLite, packages/mcp-bus plus plugins for MCP stdio.

Keep changes small, preserve REST routes, keep AIHOT/source adapters in pipeline, keep core product-agnostic, and run the fastest relevant pnpm checks after changes.
```

## 13. Git and PR Workflow

OpenClaude uses GitHub Flow and Conventional Commits.

- Start every repo task with `git status -sb`; inspect the diff before staging.
- If currently on `main`, create a short type-prefixed branch such as `feat/web-light-theme`, `fix/storage-path-resolution`, or `docs/git-workflow-guide`.
- Use commit messages in the form `type(scope): short summary`, for example `feat(web): add light theme toggle`, `fix(storage): resolve database path`, or `docs(git): add workflow guide`.
- Prefer branch + PR over direct pushes to `main`, unless the user explicitly asks to push to `main`.
- In mixed worktrees, stage only target files. Do not use blind `git add -A` unless the full worktree is confirmed in scope.
- Never commit `.env`, API keys, tokens, `*.db-wal`, `*.db-shm`, local SQLite runtime state, logs, or unrelated generated files.
- PRs should include Summary, Why, Validation, and Risks / Rollback. Use `.github/pull_request_template.md` when available.
