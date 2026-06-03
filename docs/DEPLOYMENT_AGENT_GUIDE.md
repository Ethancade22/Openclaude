# OpenClaude 本地部署 Agent 指南

> 使用场景：伙伴拿到 GitHub 链接后，让自己的 agent 按本文件检查环境、安装依赖、启动 OpenClaude，并确认本地记忆是否连续。

## 1. 先给 Agent 的任务说明

把下面这段发给负责部署的 agent：

```text
请从 GitHub 克隆并部署 OpenClaude。先检查本机环境，再安装 Node/pnpm/Python 依赖，启动 Web 控制台，并用 runtime status 确认 SQLite 本地记忆库路径。不要读取、输出或提交任何 API key、token、.env 或本地数据库内容。
```

## 2. 本机需要安装的环境

必需：

- Git：用于克隆仓库。
- Node.js 18+：推荐 Node.js 20 LTS 或更新 LTS。
- pnpm：用于安装 monorepo 依赖。
- Python 3.11+：用于 Python MCP 插件和插件测试。
- pip：随 Python 安装，用于安装插件依赖。
- 可访问互联网：用于拉取 npm/pip 依赖和 AIHOT 公共内容源。

可能需要：

- C++ 编译工具链：`better-sqlite3` 通常有预编译包；如果安装失败，需要本机编译环境。
  - Windows：Visual Studio Build Tools，勾选 Desktop development with C++。
  - macOS：`xcode-select --install`。
  - Ubuntu/Debian：`sudo apt-get install build-essential python3-dev`。
- SQLite CLI：可选。OpenClaude 会自动创建 SQLite 数据库，不需要手动装 SQLite CLI 才能运行。

可选但推荐：

- `ZHIPUAI_API_KEY`：当前默认 LLM 配置读取这个环境变量。没有配置时，部分生成式记忆/LLM 能力会降级或不可用，但 AIHOT/Mock 推荐流程仍可用于基础演示。

## 3. 克隆项目

```bash
git clone https://github.com/Ethancade22/Openclaude.git openclaude
cd openclaude
```

检查版本：

```bash
git --version
node --version
pnpm --version
python --version
```

如果没有 pnpm：

```bash
corepack enable
corepack prepare pnpm@latest --activate
pnpm --version
```

如果系统没有 Corepack，可使用：

```bash
npm install -g pnpm
```

## 4. 安装依赖

Node/TypeScript 依赖：

```bash
pnpm install
```

Python 插件依赖。推荐先进入虚拟环境，启动 OpenClaude 前保持虚拟环境激活，这样 MCP 插件里的 `python` 命令会使用同一套依赖。

Windows PowerShell：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r plugins/rss-source/requirements.txt
python -m pip install -r plugins/web-scraper/requirements.txt
python -m pip install -r plugins/summarizer/requirements.txt
python -m pip install -r plugins/deduplicator/requirements.txt
```

macOS/Linux：

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r plugins/rss-source/requirements.txt
python -m pip install -r plugins/web-scraper/requirements.txt
python -m pip install -r plugins/summarizer/requirements.txt
python -m pip install -r plugins/deduplicator/requirements.txt
```

## 5. 配置 API Key

不要把 key 写进代码、文档、日志或 Git。

Windows PowerShell：

```powershell
$env:ZHIPUAI_API_KEY="your-api-key"
```

macOS/Linux：

```bash
export ZHIPUAI_API_KEY="your-api-key"
```

如果只是本地看 UI 和跑 Mock，可以先不配置。

## 6. 构建和测试

最小检查：

```bash
pnpm build
pnpm test
python -m pytest plugins
```

Web 专项检查：

```bash
pnpm --filter @openclaude/web build
pnpm --filter @openclaude/web build:server
```

如果 `pnpm install` 在 `better-sqlite3` 处失败，先安装第 2 节的 C++ 编译工具链，再重新执行：

```bash
pnpm install
```

## 7. 启动开发版 Web 控制台

始终在同一个仓库目录启动，避免误用不同数据库。

```bash
cd openclaude
pnpm --filter @openclaude/web dev
```

默认端口：

- 前端：http://localhost:5173
- 后端：http://localhost:3000

如果 5173 被占用，Vite 可能自动切到 5174。以后端 runtime status 为准。

## 8. 验证部署成功

浏览器打开：

```text
http://localhost:5173
```

确认后端状态：

Windows PowerShell：

```powershell
(Invoke-RestMethod http://localhost:3000/api/runtime/status).storage
```

macOS/Linux：

```bash
curl http://localhost:3000/api/runtime/status
```

成功时应看到类似：

```json
{
  "path": "...\openclaude\data\openclaude.db",
  "exists": true,
  "counts": {
    "content": 0,
    "episodic": 0,
    "semanticEntities": 0,
    "topics": 0,
    "recommendations": 0
  }
}
```

首次启动时 counts 可以是 0。点击控制台里的 `Mock` 或 `写入 Demo` 后，counts 应增加。

## 9. 保证记忆连续性的规则

OpenClaude 当前不做登录态，也不做云同步。每个用户的数据保存在本机 SQLite。

默认数据库：

```text
openclaude/data/openclaude.db
```

需要遵守：

- 每次从同一个 clone 目录启动。
- 不要删除 `data/openclaude.db`。
- 不要把同一个人每天换到不同目录或不同 clone 运行。
- 不要随意改 `config/default.yaml` 里的 `storage.path`。
- 如果要迁移电脑，复制整个 `data/` 目录，或至少复制 `data/openclaude.db`。

检查是否连续：

```bash
curl http://localhost:3000/api/runtime/status
```

重点看：

- `storage.path` 是否仍指向同一个项目目录。
- `storage.exists` 是否为 `true`。
- `storage.counts` 是否保留之前的内容、记忆、推荐数量。

## 10. 常见问题

### 页面能打开，但没有推荐

先在控制台点击 `Mock`。如果 Mock 有推荐，说明 UI 和本地存储正常；再检查 AIHOT 网络、分类和日期参数。

### 每次启动像新用户

先查：

```bash
curl http://localhost:3000/api/runtime/status
```

如果 `storage.path` 变了，说明不是登录问题，而是启动目录、clone 目录或配置路径变了。

### Python MCP 插件启动失败

确认虚拟环境已激活，并安装了插件 requirements：

```bash
python -m pip install -r plugins/rss-source/requirements.txt
python -m pip install -r plugins/web-scraper/requirements.txt
python -m pip install -r plugins/summarizer/requirements.txt
python -m pip install -r plugins/deduplicator/requirements.txt
```

### 端口占用

检查 3000 和 5173 是否被占用。Windows：

```powershell
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 3000,5173,5174 }
```

macOS/Linux：

```bash
lsof -i :3000
lsof -i :5173
```

### 不想配置真实 LLM

可以先不设置 `ZHIPUAI_API_KEY`，用 `Mock` 或 AIHOT 基础流程演示。需要生成式记忆或更完整推荐解释时再配置。

## 11. 给 Agent 的最终验收清单

部署 agent 完成后，应向用户报告：

- GitHub 仓库 URL 和本地 clone 路径。
- `node --version`、`pnpm --version`、`python --version`。
- `pnpm install` 是否成功。
- `pnpm build`、`pnpm test`、`python -m pytest plugins` 是否通过。
- 前端实际 URL。
- `/api/runtime/status` 中的 `storage.path`、`storage.exists`、`storage.counts`。
- 是否配置了 `ZHIPUAI_API_KEY`，只报告“已配置/未配置”，不要输出 key。
