/**
 * LLM Client — OpenAI-compatible chat completions client.
 *
 * 支持流式和非流式两种模式，Agent Loop 使用流式。
 */

import type { AgentMessage, ToolCall } from '@openclaude/shared';

export interface LLMConfig {
  endpoint: string;
  model: string;
  apiKey: string;
  maxTokens?: number;
  temperature?: number;
}

export interface ChatCompletionOptions {
  messages: LLMMessage[];
  tools?: LLMToolDef[];
  maxTokens?: number;
  temperature?: number;
  promptCacheKey?: string;
  signal?: AbortSignal;
}

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: LLMToolCall[];
  tool_call_id?: string;
}

export interface LLMToolDef {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface LLMToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LLMResponse {
  content: string | null;
  toolCalls: ToolCall[];
  finishReason: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cachedPromptTokens: number;
  };
}

/** 流式事件 */
export type StreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; toolCall: ToolCall }
  | { type: 'done'; response: LLMResponse };

/** 非流式调用 */
export async function chatCompletion(
  config: LLMConfig,
  options: ChatCompletionOptions,
): Promise<LLMResponse> {
  const url = `${config.endpoint}/chat/completions`;
  const body = {
    model: config.model,
    messages: options.messages,
    max_tokens: options.maxTokens ?? config.maxTokens ?? 4096,
    temperature: options.temperature ?? config.temperature ?? 0.7,
    ...(options.promptCacheKey ? { prompt_cache_key: options.promptCacheKey } : {}),
    ...(options.tools && options.tools.length > 0
      ? { tools: options.tools, tool_choice: 'auto' }
      : {}),
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`LLM API error ${resp.status}: ${text}`);
  }

  const data = await resp.json();
  const choice = data.choices[0];

  return {
    content: choice.message.content ?? null,
    toolCalls: (choice.message.tool_calls ?? []).map(
      (tc: LLMToolCall): ToolCall => ({
        id: tc.id,
        name: tc.function.name,
        arguments: JSON.parse(tc.function.arguments),
      }),
    ),
    finishReason: choice.finish_reason,
    usage: {
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
      totalTokens: data.usage?.total_tokens ?? 0,
      cachedPromptTokens: data.usage?.prompt_tokens_details?.cached_tokens ?? 0,
    },
  };
}

/** 流式调用 (AsyncGenerator) */
export async function* chatCompletionStream(
  config: LLMConfig,
  options: ChatCompletionOptions,
): AsyncGenerator<StreamEvent> {
  const url = `${config.endpoint}/chat/completions`;
  const body = {
    model: config.model,
    messages: options.messages,
    max_tokens: options.maxTokens ?? config.maxTokens ?? 4096,
    temperature: options.temperature ?? config.temperature ?? 0.7,
    stream: true,
    ...(options.promptCacheKey ? { prompt_cache_key: options.promptCacheKey } : {}),
    ...(options.tools && options.tools.length > 0
      ? { tools: options.tools, tool_choice: 'auto' }
      : {}),
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: options.signal,
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`LLM API error ${resp.status}: ${text}`);
  }

  let content = '';
  const toolCalls: Map<number, ToolCall> = new Map();
  let finishReason = '';
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, cachedPromptTokens: 0 };

  const reader = resp.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data: ')) continue;
      const data = trimmed.slice(6);
      if (data === '[DONE]') {
        yield {
          type: 'done',
          response: {
            content: content || null,
            toolCalls: [...toolCalls.values()],
            finishReason,
            usage,
          },
        };
        return;
      }

      try {
        const chunk = JSON.parse(data);
        const delta = chunk.choices?.[0]?.delta;
        if (!delta) continue;

        // Text delta
        if (delta.content) {
          content += delta.content;
          yield { type: 'text_delta', text: delta.content };
        }

        // Tool call deltas
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index;
            if (!toolCalls.has(idx)) {
              toolCalls.set(idx, {
                id: tc.id ?? '',
                name: tc.function?.name ?? '',
                arguments: {},
              });
            }
            const existing = toolCalls.get(idx)!;
            if (tc.id) existing.id = tc.id;
            if (tc.function?.name) existing.name = tc.function.name;
            if (tc.function?.arguments) {
              try {
                existing.arguments = JSON.parse(tc.function.arguments);
              } catch {
                // Partial JSON — will be completed in later chunks
              }
            }
            yield { type: 'tool_call', toolCall: existing };
          }
        }

        if (chunk.choices?.[0]?.finish_reason) {
          finishReason = chunk.choices[0].finish_reason;
        }
        if (chunk.usage) {
          usage = {
            promptTokens: chunk.usage.prompt_tokens ?? 0,
            completionTokens: chunk.usage.completion_tokens ?? 0,
            totalTokens: chunk.usage.total_tokens ?? 0,
            cachedPromptTokens: chunk.usage.prompt_tokens_details?.cached_tokens ?? 0,
          };
        }
      } catch {
        // Skip malformed JSON chunks
      }
    }
  }
}

/** AgentMessage → LLMMessage 转换 */
export function toLLMMessages(messages: AgentMessage[]): LLMMessage[] {
  return messages.map((msg): LLMMessage => {
    if (msg.role === 'assistant' && msg.toolCalls?.length) {
      return {
        role: 'assistant',
        content: msg.content || null,
        tool_calls: msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function' as const,
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments),
          },
        })),
      };
    }
    if (msg.role === 'tool') {
      return {
        role: 'tool',
        content: msg.content,
        tool_call_id: msg.toolCallId ?? '',
      };
    }
    return {
      role: msg.role,
      content: msg.content,
    };
  });
}

/** AgentTool → LLMToolDef 转换 */
export function toLLMTools(tools: import('@openclaude/shared').AgentTool[]): LLMToolDef[] {
  return tools.map((tool) => ({
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}
