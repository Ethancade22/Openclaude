/**
 * Agent types — Agent Loop + Session
 *
 * 参考 claude-code-diy 的 query.ts 模式：
 * while (!done) { 组装 context → 调用 LLM → 解析响应 → 执行 tool 或返回 }
 */

/** 消息角色 */
export type MessageRole =
  | 'system'
  | 'user'
  | 'assistant'
  | 'tool';

/** 工具调用请求 */
export interface ToolCall {
  /** 调用 ID */
  id: string;
  /** 工具名 */
  name: string;
  /** 工具参数 */
  arguments: Record<string, unknown>;
}

/** Agent 消息 */
export interface AgentMessage {
  /** 角色 */
  role: MessageRole;
  /** 文本内容 */
  content: string;
  /** 工具调用 (仅 assistant 消息) */
  toolCalls?: ToolCall[];
  /** 工具调用结果 ID (仅 tool 消息) */
  toolCallId?: string;
  /** 时间戳 (ISO 8601) */
  timestamp: string;
}

/** Agent 工具定义 */
export interface AgentTool {
  /** 工具名 (全局唯一) */
  name: string;
  /** 工具描述 */
  description: string;
  /** 参数 JSON Schema */
  parameters: Record<string, unknown>;
  /** 执行函数 */
  execute: (args: Record<string, unknown>) => Promise<ToolResult>;
}

/** 工具执行结果 */
export interface ToolResult {
  /** 是否成功 */
  success: boolean;
  /** 结果数据 */
  data?: unknown;
  /** 错误信息 */
  error?: string;
  /** 结果展示文本 (用于 LLM context) */
  displayText: string;
}

/** Agent Loop 运行状态 */
export type AgentStatus =
  | 'idle'
  | 'thinking'
  | 'tool_executing'
  | 'responding'
  | 'error';

/** Agent Loop 配置 */
export interface AgentConfig {
  /** LLM API endpoint */
  llmEndpoint: string;
  /** LLM 模型名 */
  llmModel: string;
  /** API key 环境变量名 */
  apiKeyEnvVar: string;
  /** 最大 tool 调用轮数 */
  maxToolRounds: number;
  /** 系统提示词模板 */
  systemPromptTemplate: string;
}

/** 会话状态 */
export interface Session {
  /** 会话 ID */
  id: string;
  /** 会话消息历史 */
  messages: AgentMessage[];
  /** 当前状态 */
  status: AgentStatus;
  /** 创建时间 (ISO 8601) */
  createdAt: string;
  /** 最后活动时间 (ISO 8601) */
  lastActiveAt: string;
  /** 会话元数据 */
  meta: {
    /** 关联的用户 ID (单用户系统默认为 'default') */
    userId: string;
    /** 会话类型 */
    type: 'chat' | 'pipeline_run' | 'memory_query';
    /** 标签 */
    tags?: string[];
  };
}
