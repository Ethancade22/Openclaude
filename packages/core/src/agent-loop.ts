/**
 * Agent Loop — 核心执行引擎
 *
 * 参考 claude-code-diy 的 query.ts while(true) 模式，简化为：
 *   while (!done) {
 *     1. 组装 context (system prompt + memory + tool results)
 *     2. 调用 LLM
 *     3. 解析响应: text response OR tool_call
 *     4. tool_call → 执行 tool → 结果追加到 context → 继续
 *     5. text only → 返回给用户 → done
 *   }
 */

import type {
  AgentMessage,
  ToolResult as SharedToolResult,
} from '@openclaude/shared';
import type { LLMConfig, LLMResponse } from './llm.js';
import {
  chatCompletionStream,
  chatCompletion,
  toLLMMessages,
  toLLMTools,
} from './llm.js';
import { ToolRouter } from './tool-router.js';

/** Agent Loop 事件 — 外部可以订阅这些事件来显示进度 */
export type AgentLoopEvent =
  | { type: 'thinking' }
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; name: string; id: string }
  | { type: 'tool_call_result'; name: string; result: SharedToolResult }
  | { type: 'response'; content: string }
  | { type: 'error'; error: string };

/** Agent Loop 运行结果 */
export interface AgentLoopResult {
  /** 最终文本响应 */
  content: string;
  /** 消息历史 (含本次交互) */
  messages: AgentMessage[];
  /** 总 token 用量 */
  totalUsage: {
    promptTokens: number;
    completionTokens: number;
  };
  /** 工具调用次数 */
  toolCallCount: number;
}

/** Agent Loop 配置 (基于 AgentConfig 扩展) */
export interface AgentLoopConfig {
  /** LLM 配置 */
  llm: LLMConfig;
  /** 系统提示词 */
  systemPrompt: string;
  /** 最大 tool 调用轮数 */
  maxToolRounds: number;
  /** 是否流式 */
  stream?: boolean;
  /** AbortSignal */
  signal?: AbortSignal;
}

/**
 * Agent Loop — 核心循环
 *
 * @param messages - 对话历史 (不含 system prompt)
 * @param config - 运行配置
 * @param toolRouter - 工具路由器
 * @param onEvent - 事件回调 (用于 UI 更新)
 * @returns 最终结果
 */
export async function runAgentLoop(
  messages: AgentMessage[],
  config: AgentLoopConfig,
  toolRouter: ToolRouter,
  onEvent?: (event: AgentLoopEvent) => void,
): Promise<AgentLoopResult> {
  const allMessages = [...messages];
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let toolCallCount = 0;

  for (let round = 0; round < config.maxToolRounds; round++) {
    onEvent?.({ type: 'thinking' });

    // 1. 组装 LLM 消息
    const llmMessages = [
      { role: 'system' as const, content: config.systemPrompt },
      ...toLLMMessages(allMessages),
    ];

    const llmTools =
      toolRouter.size > 0 ? toLLMTools(toolRouter.list()) : undefined;

    let response: LLMResponse;

    if (config.stream) {
      // 流式模式：收集事件，最终组装完整响应
      const toolCalls: Map<number, { id: string; name: string; arguments: Record<string, unknown> }> = new Map();

      for await (const event of chatCompletionStream(config.llm, {
        messages: llmMessages,
        tools: llmTools,
        signal: config.signal,
      })) {
        if (event.type === 'text_delta') {
          onEvent?.({ type: 'text_delta', text: event.text });
        } else if (event.type === 'tool_call') {
          toolCalls.set(toolCalls.size, {
            id: event.toolCall.id,
            name: event.toolCall.name,
            arguments: event.toolCall.arguments,
          });
        } else if (event.type === 'done') {
          response = event.response;
        }
      }

      response = response!;
    } else {
      // 非流式模式
      response = await chatCompletion(config.llm, {
        messages: llmMessages,
        tools: llmTools,
        signal: config.signal,
      });
    }

    totalPromptTokens += response.usage.promptTokens;
    totalCompletionTokens += response.usage.completionTokens;

    // 2. 构造 assistant 消息
    const assistantMsg: AgentMessage = {
      role: 'assistant',
      content: response.content ?? '',
      toolCalls: response.toolCalls.length > 0 ? response.toolCalls : undefined,
      timestamp: new Date().toISOString(),
    };
    allMessages.push(assistantMsg);

    // 3. 如果没有 tool calls → 返回
    if (response.toolCalls.length === 0) {
      onEvent?.({ type: 'response', content: response.content ?? '' });
      break;
    }

    // 4. 执行所有 tool calls
    toolCallCount += response.toolCalls.length;

    for (const toolCall of response.toolCalls) {
      onEvent?.({
        type: 'tool_call_start',
        name: toolCall.name,
        id: toolCall.id,
      });

      const result = await toolRouter.execute(toolCall.name, toolCall.arguments);

      onEvent?.({
        type: 'tool_call_result',
        name: toolCall.name,
        result,
      });

      // 追加 tool result 消息
      const toolMsg: AgentMessage = {
        role: 'tool',
        content: result.displayText,
        toolCallId: toolCall.id,
        timestamp: new Date().toISOString(),
      };
      allMessages.push(toolMsg);
    }

    // 5. 继续循环 (LLM 会根据 tool results 继续推理)
  }

  const finalContent =
    allMessages.filter((m) => m.role === 'assistant').pop()?.content ?? '';

  return {
    content: finalContent,
    messages: allMessages,
    totalUsage: {
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
    },
    toolCallCount,
  };
}
