/**
 * @openclaude/core — Agent Loop + Tool Router + Session
 */

export { runAgentLoop } from './agent-loop.js';
export type {
  AgentLoopConfig,
  AgentLoopEvent,
  AgentLoopResult,
} from './agent-loop.js';

export { ToolRouter } from './tool-router.js';

export { SessionManager } from './session.js';

export {
  chatCompletion,
  chatCompletionStream,
  toLLMMessages,
  toLLMTools,
} from './llm.js';
export type {
  LLMConfig,
  LLMMessage,
  LLMToolDef,
  LLMToolCall,
  LLMResponse,
  StreamEvent,
  ChatCompletionOptions,
} from './llm.js';

export { loadConfig, resolveStoragePath } from './config.js';
export type {
  AppConfig,
  LLMConfig as AppConfigLLM,
  AgentConfig,
  SourceConfig,
  MemoryConfig,
  PipelineConfig as AppConfigPipeline,
  StorageConfig,
  TUIConfig,
  PluginConfig,
} from './config.js';
