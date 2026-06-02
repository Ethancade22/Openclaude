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

export { AIHOTClient } from './aihot-client.js';
export type {
  AIHOTChannel,
  AIHOTClientConfig,
  AIHOTItem,
  AIHOTCategory,
  AIHOTItemsResponse,
  AIHOTItemsPageParams,
  AIHOTPaginatedItemsParams,
  AIHOTPaginatedItemsResponse,
  AIHOTDailyResponse,
  AIHOTDailySection,
  AIHOTDailiesResponse,
} from './aihot-client.js';
export {
  discoverChannelsFromItems,
  getAIHOTSourceId,
  inferAIHOTSourceType,
  normalizeAIHOTSourceName,
} from './aihot-client.js';

export { mapAIHOTItem, mapAIHOTItems } from './aihot-mapper.js';

export { loadConfig } from './config.js';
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
