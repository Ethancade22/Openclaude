import type {
  ContentItem,
  EpisodicEntry,
  GenerativeInsight,
  SemanticEntity,
  TopicCluster,
} from '@openclaude/shared';
import { randomUUID } from 'node:crypto';

export interface GenerativeConfig {
  enableLLM: boolean;
  llmEndpoint?: string;
  llmApiKeyEnvVar?: string;
  llmModel?: string;
  llmMaxTokens?: number;
  llmTemperature?: number;
  llmTimeoutMs?: number;
  maxInsights: number;
}

export interface RecommendationReasonParams {
  content: ContentItem;
  relatedEpisodic: EpisodicEntry[];
  relatedEntities: SemanticEntity[];
  relatedTopics: TopicCluster[];
}

interface LLMJsonResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

export class GenerativeMemory {
  private insights: Map<string, GenerativeInsight> = new Map();
  private config: GenerativeConfig;

  constructor(config?: Partial<GenerativeConfig>) {
    this.config = {
      enableLLM: false,
      llmMaxTokens: 500,
      llmTemperature: 0.3,
      llmTimeoutMs: 8000,
      maxInsights: 10,
      ...config,
    };
  }

  generateThemeInsight(params: {
    topic: TopicCluster;
    relatedContents: ContentItem[];
    relatedEntities: SemanticEntity[];
  }): GenerativeInsight {
    const insight = this.buildThemeInsight(params);
    this.insights.set(insight.id, insight);
    return insight;
  }

  async generateThemeInsightAsync(params: {
    topic: TopicCluster;
    relatedContents: ContentItem[];
    relatedEntities: SemanticEntity[];
  }): Promise<GenerativeInsight> {
    const generated = await this.tryGenerateInsightWithLLM('theme_synthesis', params);
    const insight = generated ?? this.buildThemeInsight(params);
    this.insights.set(insight.id, insight);
    return insight;
  }

  generateInterestPrediction(params: {
    risingTopics: TopicCluster[];
    decliningTopics: TopicCluster[];
  }): GenerativeInsight {
    const insight = this.buildInterestPrediction(params);
    this.insights.set(insight.id, insight);
    return insight;
  }

  async generateInterestPredictionAsync(params: {
    risingTopics: TopicCluster[];
    decliningTopics: TopicCluster[];
  }): Promise<GenerativeInsight> {
    const generated = await this.tryGeneratePredictionWithLLM(params);
    const insight = generated ?? this.buildInterestPrediction(params);
    this.insights.set(insight.id, insight);
    return insight;
  }

  generateRecommendationReasons(params: RecommendationReasonParams): { personalReason: string; expertReason: string } {
    return this.buildRecommendationReasons(params);
  }

  async generateRecommendationReasonsAsync(
    params: RecommendationReasonParams,
  ): Promise<{ personalReason: string; expertReason: string }> {
    const generated = await this.tryGenerateReasonsWithLLM(params);
    return generated ?? this.buildRecommendationReasons(params);
  }

  private buildThemeInsight(params: {
    topic: TopicCluster;
    relatedContents: ContentItem[];
    relatedEntities: SemanticEntity[];
  }): GenerativeInsight {
    const entityNames = params.relatedEntities.slice(0, 5).map((entity) => entity.name).join(', ') || 'no named entities yet';
    return {
      id: randomUUID(),
      type: 'theme_synthesis',
      title: `${params.topic.name} theme synthesis`,
      content: `${params.topic.name} is becoming visible in your local memory. Recent content touches ${entityNames}, and the current trend is ${params.topic.trend}.`,
      relatedEntityIds: params.topic.entityIds,
      relatedContentIds: params.relatedContents.slice(0, 10).map((content) => content.id),
      confidence: 0.7,
      generatedAt: new Date().toISOString(),
    };
  }

  private buildInterestPrediction(params: {
    risingTopics: TopicCluster[];
    decliningTopics: TopicCluster[];
  }): GenerativeInsight {
    const risingNames = params.risingTopics.map((topic) => topic.name).join(', ') || 'no rising topics';
    const decliningNames = params.decliningTopics.map((topic) => topic.name).join(', ');
    return {
      id: randomUUID(),
      type: 'interest_prediction',
      title: 'Interest trend prediction',
      content: `Your attention is rising around ${risingNames}.${decliningNames ? ` Cooling topics: ${decliningNames}.` : ''}`,
      relatedEntityIds: params.risingTopics.flatMap((topic) => topic.entityIds),
      relatedContentIds: [],
      confidence: 0.6,
      generatedAt: new Date().toISOString(),
    };
  }

  private buildRecommendationReasons(params: RecommendationReasonParams): { personalReason: string; expertReason: string } {
    return {
      personalReason: this.buildPersonalReason(params.content, params.relatedEntities, params.relatedTopics, params.relatedEpisodic),
      expertReason: this.buildExpertReason(params.content, params.relatedEntities, params.relatedTopics),
    };
  }

  private async tryGenerateReasonsWithLLM(
    params: RecommendationReasonParams,
  ): Promise<{ personalReason: string; expertReason: string } | undefined> {
    try {
      const raw = await this.callLLM([
        {
          role: 'system',
          content: [
            'You write concise, transparent recommendation explanations for a local-first reader demo.',
            'Return only compact JSON with keys personalReason and expertReason.',
            'Use the same language as the content title or summary when obvious.',
          ].join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: 'Generate two one-sentence reasons.',
            content: pickContentSignals(params.content),
            relatedEntities: params.relatedEntities.slice(0, 6).map((entity) => ({
              name: entity.name,
              type: entity.type,
              frequency: entity.frequency,
              userAffinity: entity.userAffinity,
            })),
            relatedTopics: params.relatedTopics.slice(0, 4).map((topic) => ({
              name: topic.name,
              trend: topic.trend,
              userInterest: topic.userInterest,
            })),
            priorActions: params.relatedEpisodic.slice(0, 5).map((entry) => entry.action),
          }),
        },
      ]);

      const parsed = parseJsonObject(raw);
      const personalReason = typeof parsed?.personalReason === 'string' ? parsed.personalReason.trim() : '';
      const expertReason = typeof parsed?.expertReason === 'string' ? parsed.expertReason.trim() : '';
      if (!personalReason || !expertReason) return undefined;
      return { personalReason, expertReason };
    } catch {
      return undefined;
    }
  }

  private async tryGenerateInsightWithLLM(
    type: GenerativeInsight['type'],
    params: {
      topic: TopicCluster;
      relatedContents: ContentItem[];
      relatedEntities: SemanticEntity[];
    },
  ): Promise<GenerativeInsight | undefined> {
    try {
      const raw = await this.callLLM([
        {
          role: 'system',
          content: 'You synthesize local reading-memory insights. Return only JSON with title, content, and confidence from 0 to 1.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            type,
            topic: {
              name: params.topic.name,
              trend: params.topic.trend,
              userInterest: params.topic.userInterest,
              keywords: params.topic.keywords,
            },
            entities: params.relatedEntities.slice(0, 8).map((entity) => ({
              name: entity.name,
              type: entity.type,
              userAffinity: entity.userAffinity,
            })),
            contentTitles: params.relatedContents.slice(0, 8).map((content) => content.title),
          }),
        },
      ]);
      const parsed = parseJsonObject(raw);
      const title = typeof parsed?.title === 'string' ? parsed.title.trim() : '';
      const content = typeof parsed?.content === 'string' ? parsed.content.trim() : '';
      const confidence = typeof parsed?.confidence === 'number' ? clamp01(parsed.confidence) : 0.7;
      if (!title || !content) return undefined;
      return {
        id: randomUUID(),
        type,
        title,
        content,
        relatedEntityIds: params.topic.entityIds,
        relatedContentIds: params.relatedContents.slice(0, 10).map((contentItem) => contentItem.id),
        confidence,
        generatedAt: new Date().toISOString(),
      };
    } catch {
      return undefined;
    }
  }

  private async tryGeneratePredictionWithLLM(params: {
    risingTopics: TopicCluster[];
    decliningTopics: TopicCluster[];
  }): Promise<GenerativeInsight | undefined> {
    try {
      const raw = await this.callLLM([
        {
          role: 'system',
          content: 'You predict a reader interest trend from local memory topics. Return only JSON with title, content, and confidence from 0 to 1.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            risingTopics: params.risingTopics.map((topic) => pickTopicSignals(topic)),
            decliningTopics: params.decliningTopics.map((topic) => pickTopicSignals(topic)),
          }),
        },
      ]);
      const parsed = parseJsonObject(raw);
      const title = typeof parsed?.title === 'string' ? parsed.title.trim() : '';
      const content = typeof parsed?.content === 'string' ? parsed.content.trim() : '';
      const confidence = typeof parsed?.confidence === 'number' ? clamp01(parsed.confidence) : 0.6;
      if (!title || !content) return undefined;
      return {
        id: randomUUID(),
        type: 'interest_prediction',
        title,
        content,
        relatedEntityIds: params.risingTopics.flatMap((topic) => topic.entityIds),
        relatedContentIds: [],
        confidence,
        generatedAt: new Date().toISOString(),
      };
    } catch {
      return undefined;
    }
  }

  private async callLLM(messages: Array<{ role: 'system' | 'user'; content: string }>): Promise<string | undefined> {
    const endpoint = this.config.llmEndpoint?.replace(/\/+$/, '');
    const model = this.config.llmModel;
    const apiKeyEnv = this.config.llmApiKeyEnvVar;
    const apiKey = apiKeyEnv ? process.env[apiKeyEnv] : undefined;

    if (!this.config.enableLLM || !endpoint || !model || !apiKey) {
      return undefined;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.llmTimeoutMs ?? 8000);

    try {
      const response = await fetch(`${endpoint}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: this.config.llmMaxTokens ?? 500,
          temperature: this.config.llmTemperature ?? 0.3,
        }),
        signal: controller.signal,
      });

      if (!response.ok) return undefined;
      const data = await response.json() as LLMJsonResponse;
      return data.choices?.[0]?.message?.content?.trim() || undefined;
    } finally {
      clearTimeout(timeout);
    }
  }

  private buildPersonalReason(
    content: ContentItem,
    entities: SemanticEntity[],
    topics: TopicCluster[],
    episodic: EpisodicEntry[],
  ): string {
    const reasons: string[] = [];
    const highAffinity = entities.filter((entity) => entity.userAffinity > 0.55).slice(0, 3);
    const relatedTopics = topics.filter((topic) => topic.userInterest > 0.5).slice(0, 2);

    if (highAffinity.length > 0) {
      reasons.push(`It matches your interest in ${highAffinity.map((entity) => `${entity.name} (${Math.round(entity.userAffinity * 100)}%)`).join(', ')}`);
    }
    if (relatedTopics.length > 0) {
      reasons.push(`It belongs to ${relatedTopics.map((topic) => topic.name).join(', ')}, a topic cluster already present in your memory`);
    }

    const saves = episodic.filter((entry) => entry.action === 'save');
    const reads = episodic.filter((entry) => entry.action === 'read' || entry.action === 'click');
    if (saves.length > 0) {
      reasons.push(`It is close to ${saves.length} item${saves.length === 1 ? '' : 's'} you saved before`);
    } else if (reads.length > 0) {
      reasons.push(`It is connected to ${reads.length} prior reading action${reads.length === 1 ? '' : 's'}`);
    }

    if (content.meta.categories?.length) {
      reasons.push(`Source category: ${content.meta.categories[0]}`);
    }

    return reasons.length > 0
      ? `${reasons.join('; ')}.`
      : `This is new ${content.sourceType} content that may help broaden your local feed.`;
  }

  private buildExpertReason(
    content: ContentItem,
    entities: SemanticEntity[],
    topics: TopicCluster[],
  ): string {
    const parts: string[] = [];
    const recurringEntities = entities.filter((entity) => entity.frequency > 1).slice(0, 3);
    const risingTopics = topics.filter((topic) => topic.trend === 'rising').slice(0, 2);

    if (recurringEntities.length > 0) {
      parts.push(`It mentions recurring entities: ${recurringEntities.map((entity) => entity.name).join(', ')}`);
    }
    if (risingTopics.length > 0) {
      parts.push(`${risingTopics.map((topic) => topic.name).join(', ')} is trending upward in the memory graph`);
    }
    if (content.meta.author) {
      parts.push(`Source: ${content.meta.author}`);
    }
    if (content.summary) {
      parts.push(`Summary signal: ${content.summary.slice(0, 90)}${content.summary.length > 90 ? '...' : ''}`);
    }

    return parts.length > 0
      ? `${parts.join('; ')}.`
      : 'This item expands the current corpus and passed the local filtering pipeline.';
  }

  getInsights(type?: GenerativeInsight['type']): GenerativeInsight[] {
    const all = [...this.insights.values()];
    if (type) return all.filter((insight) => insight.type === type);
    return all;
  }

  getInsight(id: string): GenerativeInsight | undefined {
    return this.insights.get(id);
  }

  export(): GenerativeInsight[] {
    return [...this.insights.values()];
  }

  import(insights: GenerativeInsight[]): void {
    for (const insight of insights) this.insights.set(insight.id, insight);
  }

  clear(): void {
    this.insights.clear();
  }

  get size(): number {
    return this.insights.size;
  }
}

function pickContentSignals(content: ContentItem): Record<string, unknown> {
  return {
    title: content.title,
    summary: content.summary,
    sourceType: content.sourceType,
    author: content.meta.author,
    categories: content.meta.categories,
    language: content.meta.language,
  };
}

function pickTopicSignals(topic: TopicCluster): Record<string, unknown> {
  return {
    name: topic.name,
    keywords: topic.keywords,
    userInterest: topic.userInterest,
    trend: topic.trend,
  };
}

function parseJsonObject(raw: string | undefined): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return undefined;

  try {
    const parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : undefined;
  } catch {
    return undefined;
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
