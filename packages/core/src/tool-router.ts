/**
 * Tool Router — 工具注册与分发
 *
 * 参考 claude-code-diy 的 Tool.ts + tools.ts 模式，简化为：
 * - 注册工具 (register)
 * - 查找工具 (find)
 * - 执行工具 (execute)
 * - 列出所有工具 (list)
 */

import type { AgentTool, ToolResult } from '@openclaude/shared';

export class ToolRouter {
  private tools: Map<string, AgentTool> = new Map();

  /** 注册一个工具 */
  register(tool: AgentTool): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool already registered: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
  }

  /** 批量注册 */
  registerAll(tools: AgentTool[]): void {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  /** 注销工具 */
  unregister(name: string): boolean {
    return this.tools.delete(name);
  }

  /** 按名称查找 */
  find(name: string): AgentTool | undefined {
    return this.tools.get(name);
  }

  /** 列出所有已注册工具 */
  list(): AgentTool[] {
    return [...this.tools.values()];
  }

  /** 执行工具调用 */
  async execute(
    name: string,
    args: Record<string, unknown>,
  ): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return {
        success: false,
        error: `Unknown tool: ${name}`,
        displayText: `Error: tool "${name}" not found`,
      };
    }

    try {
      return await tool.execute(args);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: message,
        displayText: `Tool "${name}" error: ${message}`,
      };
    }
  }

  /** 批量执行工具调用 (并行) */
  async executeBatch(
    calls: Array<{ name: string; args: Record<string, unknown> }>,
  ): Promise<ToolResult[]> {
    return Promise.all(calls.map((c) => this.execute(c.name, c.args)));
  }

  /** 是否有已注册的工具 */
  get size(): number {
    return this.tools.size;
  }
}
