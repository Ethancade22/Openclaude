/**
 * MCP Bus — MCP 客户端管理
 *
 * [C→X] 接口定义 by Claude，stdio 连接实现 by Codex
 *
 * 职责：
 * - 管理 MCP Server 插件的生命周期 (start/stop/restart)
 * - 通过 stdio 与 MCP Server 通信
 * - 代理工具调用 (agent → MCP tool → plugin)
 * - 健康检查与错误恢复
 */

import type {
  PluginManifest,
  PluginInstance,
  PluginStatus,
  MCPToolDef,
  ContentSource,
} from '@openclaude/shared';
import type { ToolResult } from '@openclaude/shared';
import { StdioMCPClient } from './stdio-client.js';

/** 插件配置 — 从 config/default.yaml 读取 */
export interface PluginConfig {
  /** 插件名 (对应 manifest.name) */
  name: string;
  /** 启动命令 (如 "python -m plugins.rss_source") */
  command: string;
  /** 启动参数 */
  args?: string[];
  /** 环境变量 */
  env?: Record<string, string>;
  /** 是否启用 */
  enabled: boolean;
}

// ============================================================
// MCPClient — 单个 MCP Server 的客户端连接
// [X] Codex 实现：基于 @modelcontextprotocol/sdk 的 stdio 连接
// ============================================================

export interface MCPClient {
  /** 插件 manifest */
  readonly manifest: PluginManifest;
  /** 当前状态 */
  readonly status: PluginStatus;
  /** 运行时统计 */
  readonly stats: PluginInstance['stats'];

  /** 启动 MCP Server 进程并建立 stdio 连接 */
  start(): Promise<void>;

  /** 停止 MCP Server */
  stop(): Promise<void>;

  /** 健康检查 */
  healthCheck(): Promise<{ healthy: boolean; latencyMs: number; error?: string }>;

  /** 调用插件工具 */
  callTool(toolName: string, args: Record<string, unknown>): Promise<ToolResult>;

  /** 列出插件暴露的工具 */
  listTools(): MCPToolDef[];

  /** 注册为内容源 (如果插件支持) */
  asContentSource?(): ContentSource;
}

// ============================================================
// MCPBus — 管理所有 MCP Client
// [X] Codex 实现
// ============================================================

export class MCPBus {
  private clients: Map<string, MCPClient> = new Map();
  private configs: Map<string, PluginConfig> = new Map();

  /** 注册插件配置 */
  registerPlugin(config: PluginConfig): void {
    if (!config.enabled) return;
    this.configs.set(config.name, config);
  }

  /** 批量注册 */
  registerPlugins(configs: PluginConfig[]): void {
    for (const config of configs) {
      this.registerPlugin(config);
    }
  }

  /** 启动所有已注册插件 */
  async startAll(): Promise<void> {
    const promises = [...this.configs.values()].map((config) =>
      this.startPlugin(config.name),
    );
    await Promise.allSettled(promises);
  }

  /** 启动单个插件 */
  async startPlugin(name: string): Promise<MCPClient> {
    const config = this.configs.get(name);
    if (!config) throw new Error(`Plugin not configured: ${name}`);

    const existing = this.clients.get(name);
    if (existing) return existing;

    const client = new StdioMCPClient(config);
    await client.start();
    this.clients.set(name, client);
    return client;
  }

  /** 停止单个插件 */
  async stopPlugin(name: string): Promise<void> {
    const client = this.clients.get(name);
    if (!client) return;
    await client.stop();
    this.clients.delete(name);
  }

  /** 停止所有插件 */
  async stopAll(): Promise<void> {
    await Promise.allSettled(
      [...this.clients.values()].map((client) => client.stop()),
    );
    this.clients.clear();
  }

  /** 获取插件客户端 */
  getClient(name: string): MCPClient | undefined {
    return this.clients.get(name);
  }

  /** 列出所有已启动的插件 */
  listClients(): MCPClient[] {
    return [...this.clients.values()];
  }

  /** 列出所有已注册但未启动的插件 */
  listPending(): string[] {
    return [...this.configs.keys()].filter(
      (name) => !this.clients.has(name),
    );
  }

  /** 全部健康检查 */
  async healthCheckAll(): Promise<Map<string, { healthy: boolean; latencyMs: number; error?: string }>> {
    const results = new Map<string, { healthy: boolean; latencyMs: number; error?: string }>();
    for (const [name, client] of this.clients) {
      try {
        results.set(name, await client.healthCheck());
      } catch (err) {
        results.set(name, {
          healthy: false,
          latencyMs: 0,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return results;
  }

  /** 按工具名查找提供该工具的插件 */
  findToolProvider(toolName: string): MCPClient | undefined {
    for (const client of this.clients.values()) {
      const tools = client.listTools();
      if (tools.some((t) => t.name === toolName)) {
        return client;
      }
    }
    return undefined;
  }

  /** 代理工具调用 — 找到提供该工具的插件并调用 */
  async callTool(toolName: string, args: Record<string, unknown>): Promise<ToolResult> {
    const client = this.findToolProvider(toolName);
    if (!client) {
      return {
        success: false,
        error: `No plugin provides tool: ${toolName}`,
        displayText: `Error: tool "${toolName}" not found in any plugin`,
      };
    }
    return client.callTool(toolName, args);
  }
}

export { StdioMCPClient } from './stdio-client.js';
