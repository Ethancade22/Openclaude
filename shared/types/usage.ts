/**
 * Token usage telemetry for LLM calls.
 */

export interface LLMUsageRecord {
  id?: string;
  purpose: 'recommendation_reason' | 'daily_summary' | 'generative_insight' | 'agent_loop' | 'confidence_evaluation';
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedPromptTokens: number;
  durationMs: number;
  createdAt?: string;
}
