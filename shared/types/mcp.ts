/**
 * MCP types — MCP 插件系统
 *
 * 每个 MCP Server 插件必须实现 fetch + health_check 两个 Tool，
 * 并通过 PluginManifest 描述自身的元数据。
 */

/** MCP 工具参数定义 */
export interface MCPToolParam {
  /** 参数名 */
  name: string;
  /** 参数类型 */
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  /** 是否必填 */
  required: boolean;
  /** 参数描述 */
  description: string;
  /** 默认值 */
  default?: unknown;
}

/** MCP 工具定义 */
export interface MCPToolDef {
  /** 工具名 (在插件内唯一) */
  name: string;
  /** 工具描述 */
  description: string;
  /** 参数列表 */
  parameters: MCPToolParam[];
}

/** MCP 资源定义 */
export interface MCPResourceDef {
  /** 资源 URI */
  uri: string;
  /** 资源名称 */
  name: string;
  /** 资源描述 */
  description: string;
  /** MIME 类型 */
  mimeType?: string;
}

/** 插件清单 — 每个 MCP Server 启动时提供的元数据 */
export interface PluginManifest {
  /** 插件名 (kebab-case, 唯一标识) */
  name: string;
  /** 显示名称 */
  displayName: string;
  /** 版本 (semver) */
  version: string;
  /** 插件描述 */
  description: string;
  /** 实现语言 */
  language: 'python' | 'typescript';
  /** 暴露的工具列表 */
  tools: MCPToolDef[];
  /** 暴露的资源列表 */
  resources: MCPResourceDef[];
  /** 内容源元数据 (可选，仅内容源插件提供) */
  contentSourceMeta?: {
    /** 默认更新频率 (毫秒) */
    defaultRefreshIntervalMs: number;
    /** 支持的内容类型 */
    supportedContentTypes: string[];
    /** 内容主题描述 */
    topicDescription: string;
  };
}

/** MCP 插件运行时状态 */
export type PluginStatus =
  | 'starting'
  | 'running'
  | 'stopping'
  | 'stopped'
  | 'error';

/** MCP 插件实例 — 运行时信息 */
export interface PluginInstance {
  /** 插件 manifest */
  manifest: PluginManifest;
  /** 运行状态 */
  status: PluginStatus;
  /** 进程 PID */
  pid?: number;
  /** 启动时间 (ISO 8601) */
  startedAt?: string;
  /** 最后一次健康检查时间 */
  lastHealthCheck?: string;
  /** 错误信息 */
  lastError?: string;
  /** 调用统计 */
  stats: {
    /** 总调用次数 */
    totalCalls: number;
    /** 成功次数 */
    successCalls: number;
    /** 失败次数 */
    failedCalls: number;
    /** 平均响应时间 (ms) */
    avgResponseMs: number;
  };
}
