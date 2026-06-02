import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type {
  ContentSource,
  MCPToolDef,
  MCPToolParam,
  PluginInstance,
  PluginManifest,
  PluginStatus,
  ToolResult,
} from '@openclaude/shared';
import type { MCPClient, PluginConfig } from './index.js';

type JsonSchemaProperty = {
  type?: unknown;
  description?: unknown;
  default?: unknown;
};

type JsonObjectSchema = {
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
};

type CallToolContent =
  | { type: 'text'; text: string }
  | { type: 'resource'; resource: { text?: string; uri?: string } }
  | { type: string };

export class StdioMCPClient implements MCPClient {
  private client: Client;
  private transport: StdioClientTransport | null = null;
  private pluginManifest: PluginManifest;
  private pluginStatus: PluginStatus = 'stopped';
  private pluginStats: PluginInstance['stats'] = {
    totalCalls: 0,
    successCalls: 0,
    failedCalls: 0,
    avgResponseMs: 0,
  };
  private tools: MCPToolDef[] = [];
  private lastError: string | undefined;

  constructor(private readonly config: PluginConfig) {
    this.client = new Client({
      name: 'openclaude-mcp-bus',
      version: '0.1.0',
    });
    this.pluginManifest = {
      name: config.name,
      displayName: config.name,
      version: '0.0.0',
      description: `MCP plugin ${config.name}`,
      language: 'python',
      tools: [],
      resources: [],
    };
  }

  get manifest(): PluginManifest {
    return this.pluginManifest;
  }

  get status(): PluginStatus {
    return this.pluginStatus;
  }

  get stats(): PluginInstance['stats'] {
    return this.pluginStats;
  }

  async start(): Promise<void> {
    this.pluginStatus = 'starting';
    this.lastError = undefined;
    this.transport = new StdioClientTransport({
      command: this.config.command,
      args: this.config.args,
      env: this.config.env,
      stderr: 'pipe',
    });
    this.transport.onclose = () => {
      if (this.pluginStatus !== 'stopping' && this.pluginStatus !== 'stopped') {
        this.pluginStatus = 'error';
        this.lastError = 'MCP transport closed unexpectedly';
      }
    };
    this.transport.onerror = (error) => {
      this.pluginStatus = 'error';
      this.lastError = error.message;
    };

    await this.client.connect(this.transport);
    const listed = await this.client.listTools();
    this.tools = listed.tools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? '',
      parameters: schemaToParams(tool.inputSchema as JsonObjectSchema),
    }));

    const serverVersion = this.client.getServerVersion();
    this.pluginManifest = {
      name: this.config.name,
      displayName: serverVersion?.name ?? this.config.name,
      version: serverVersion?.version ?? '0.0.0',
      description: `MCP plugin ${this.config.name}`,
      language: 'python',
      tools: this.tools,
      resources: [],
    };
    this.pluginStatus = 'running';
  }

  async stop(): Promise<void> {
    this.pluginStatus = 'stopping';
    await this.client.close();
    this.pluginStatus = 'stopped';
  }

  async healthCheck(): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    if (this.pluginStatus !== 'running') {
      return {
        healthy: false,
        latencyMs: 0,
        error: this.lastError ?? `Plugin is ${this.pluginStatus}`,
      };
    }

    const result = await this.callTool('health_check', {});
    const latencyMs = Date.now() - start;
    if (!result.success) {
      return { healthy: false, latencyMs, error: result.error };
    }

    const data = result.data;
    const healthy = isRecord(data) && typeof data.healthy === 'boolean'
      ? data.healthy
      : true;
    return { healthy, latencyMs };
  }

  async callTool(toolName: string, args: Record<string, unknown>): Promise<ToolResult> {
    const start = Date.now();
    this.pluginStats.totalCalls += 1;
    try {
      const result = await this.client.callTool({ name: toolName, arguments: args });
      const toolResult = toToolResult(result);
      this.recordCall(Date.now() - start, toolResult.success);
      return toolResult;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.pluginStatus = 'error';
      this.lastError = message;
      this.recordCall(Date.now() - start, false);
      return {
        success: false,
        error: message,
        displayText: `Error calling ${toolName}: ${message}`,
      };
    }
  }

  listTools(): MCPToolDef[] {
    return [...this.tools];
  }

  asContentSource(): ContentSource {
    const meta = this.pluginManifest.contentSourceMeta;
    return {
      id: this.pluginManifest.name,
      pluginName: this.pluginManifest.name,
      displayName: this.pluginManifest.displayName,
      sourceType: this.pluginManifest.name.includes('web') ? 'web' : 'rss',
      description: meta?.topicDescription ?? this.pluginManifest.description,
      refreshIntervalMs: meta?.defaultRefreshIntervalMs ?? 3600000,
      qualityScore: 0.5,
      enabled: true,
      userWeight: 1,
    };
  }

  private recordCall(durationMs: number, success: boolean): void {
    if (success) this.pluginStats.successCalls += 1;
    else this.pluginStats.failedCalls += 1;
    const total = this.pluginStats.totalCalls;
    this.pluginStats.avgResponseMs =
      ((this.pluginStats.avgResponseMs * (total - 1)) + durationMs) / total;
  }
}

function schemaToParams(schema: JsonObjectSchema): MCPToolParam[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([name, prop]) => ({
    name,
    type: schemaTypeToParamType(prop.type),
    required: required.has(name),
    description: typeof prop.description === 'string' ? prop.description : '',
    default: prop.default,
  }));
}

function schemaTypeToParamType(type: unknown): MCPToolParam['type'] {
  if (type === 'string' || type === 'number' || type === 'boolean' || type === 'object' || type === 'array') {
    return type;
  }
  if (Array.isArray(type)) {
    const first = type.find((item): item is MCPToolParam['type'] =>
      item === 'string' || item === 'number' || item === 'boolean' || item === 'object' || item === 'array',
    );
    return first ?? 'object';
  }
  return 'object';
}

function toToolResult(result: Awaited<ReturnType<Client['callTool']>>): ToolResult {
  if ('toolResult' in result) {
    return {
      success: true,
      data: result.toolResult,
      displayText: displayUnknown(result.toolResult),
    };
  }

  const displayText = result.content
    .map((item) => contentToText(item as CallToolContent))
    .filter((text) => text.length > 0)
    .join('\n');
  const data = result.structuredContent ?? parseDisplayJson(displayText) ?? result;
  return {
    success: !result.isError,
    data,
    error: result.isError ? displayText : undefined,
    displayText,
  };
}

function contentToText(content: CallToolContent): string {
  if (content.type === 'text' && 'text' in content) return content.text;
  if (content.type === 'resource' && 'resource' in content) {
    return content.resource.text ?? content.resource.uri ?? '';
  }
  return '';
}

function parseDisplayJson(text: string): unknown | undefined {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function displayUnknown(value: unknown): string {
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
