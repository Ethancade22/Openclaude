# CLAUDE.md — OpenClaude Framework

## 项目一句话

本地优先的个人智能体框架——三层记忆系统 + MCP 插件生态 + 透明推荐，以内容聚合为首个应用场景。

## 技术栈

- **TypeScript strict, ESM** (Node.js 18+) — packages/* 全部 TS
- **Python 3.11+** — plugins/* MCP Server 插件
- **SQLite + sqlite-vss** — 本地存储，数据归用户
- **Ink (React for CLI)** — TUI 三页交互
- **MCP stdio** — 插件通信，不搞 HTTP
- **pnpm workspace** — monorepo 管理

## 构建/测试/lint

```bash
pnpm install          # 安装依赖
pnpm build            # 构建
pnpm test             # 运行所有测试
pnpm lint             # lint 检查
npx tsc --noEmit      # 类型检查
cd plugins/rss-source && pytest  # 单个插件测试
```

## 目录结构

```
packages/
  core/        # Agent Loop + Tool Router + Session
  memory/      # 三层记忆系统 (核心创新)
    episodic/  # 情节记忆：用户行为 + 情境标签 + 来源溯源
    semantic/  # 语义记忆：知识图谱 + 向量索引
    generative/# 生成式记忆：跨源分析 + 推荐理由
  pipeline/    # 内容处理流水线编排
  mcp-bus/     # MCP 客户端管理
  cli/         # Ink TUI 入口 (Today Feed / Memory / Control)
  storage/     # SQLite 存储层
shared/types/  # 共享 TypeScript 类型定义 (全局接口契约)
plugins/       # MCP Server 插件 (Python/TS)
config/        # YAML 配置
```

## 编码约定

- TypeScript: camelCase (变量/函数), PascalCase (类/接口/类型), kebab-case (文件名)
- Python: snake_case (变量/函数), PascalCase (类), snake_case (文件名)
- 所有公开 API 必须有完整的 TypeScript 类型定义
- MCP 插件必须实现 `fetch` + `health_check` 两个 Tool
- 输出格式严格遵循 `shared/types/` 中的 ContentItem / FetchResult
- SQLite 查询必须用参数化查询，禁止字符串拼接
- 测试: Vitest (TS), pytest (Python), mock 数据不依赖外部网络

## 常见错误（必须避免）

- [ ] 不要直接用 `new Date()` 做时间，用 `new Date().toISOString()` 保持 ISO 8601
- [ ] Episodic Memory 写入时必须带 context (timeOfDay + dayType)
- [ ] MCP Server 的 fetch 方法必须返回 FetchResult 类型，不能返回裸数组
- [ ] 不要在 packages/ 中引入任何 require() 或 CommonJS，全部 ESM
- [ ] 禁止硬编码 API key，所有密钥从环境变量读取
- [ ] (待积累：犯错两次后加入此处)
