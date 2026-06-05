import type {
  ConfidenceMeta,
  ConfidenceSignals,
  ContentItem,
  EpisodicEntry,
  GenerativeInsight,
  LLMUsageRecord,
  SemanticEntity,
  TopicCluster,
} from '@openclaude/shared';
import { createHash, randomUUID } from 'node:crypto';

export interface GenerativeConfig {
  enableLLM: boolean;
  llmEndpoint?: string;
  llmApiKeyEnvVar?: string;
  llmModel?: string;
  llmMaxTokens?: number;
  llmTemperature?: number;
  llmTimeoutMs?: number;
  maxInsights: number;
  onUsage?: (record: LLMUsageRecord) => void | Promise<void>;
}

export interface ConfidenceEvaluationParams {
  insight: GenerativeInsight;
  entities: SemanticEntity[];
  topics: TopicCluster[];
  episodicEntries: EpisodicEntry[];
  contentAffinities: Map<string, number>;
  relationCount: number;
}

export interface ConfidenceEvaluationResult {
  confidence: number;
  signals: ConfidenceSignals;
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
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_tokens_details?: {
      cached_tokens?: number;
    };
  };
}

export class GenerativeMemory {
  private insights: Map<string, GenerativeInsight> = new Map();
  private config: GenerativeConfig;
  private readonly llmCache: Map<string, string> = new Map();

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
    const entityNames = params.relatedEntities.slice(0, 5).map((entity) => entity.name).join('、') || '暂无命名实体';
    const trendLabel: Record<string, string> = { rising: '上升', stable: '稳定', declining: '下降', new: '新增' };
    return {
      id: randomUUID(),
      type: 'theme_synthesis',
      title: `${params.topic.name} 主题综合`,
      content: `${params.topic.name} 在你的本地记忆中逐渐显现。近期内容涉及 ${entityNames}，当前趋势为${trendLabel[params.topic.trend] ?? params.topic.trend}。`,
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
    const risingNames = params.risingTopics.map((topic) => topic.name).join('、') || '暂无上升主题';
    const decliningNames = params.decliningTopics.map((topic) => topic.name).join('、');
    return {
      id: randomUUID(),
      type: 'interest_prediction',
      title: '兴趣趋势预测',
      content: `你的注意力正在向 ${risingNames} 集中。${decliningNames ? `降温主题：${decliningNames}。` : ''}`,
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
      const cacheKey = cacheKeyFor('recommendation_reason', {
        content: pickContentSignals(params.content),
        entities: params.relatedEntities.slice(0, 6).map((entity) => entity.id),
        topics: params.relatedTopics.slice(0, 4).map((topic) => topic.id),
        priorActions: params.relatedEpisodic.slice(0, 5).map((entry) => entry.action),
      });
      const raw = await this.callLLM('recommendation_reason', cacheKey, [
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
      const cacheKey = cacheKeyFor('generative_insight', {
        type,
        topic: pickTopicSignals(params.topic),
        entities: params.relatedEntities.slice(0, 8).map((entity) => entity.id),
        contentIds: params.relatedContents.slice(0, 8).map((content) => content.id),
      });
      const raw = await this.callLLM('generative_insight', cacheKey, [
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
      const cacheKey = cacheKeyFor('generative_insight', {
        risingTopics: params.risingTopics.map((topic) => pickTopicSignals(topic)),
        decliningTopics: params.decliningTopics.map((topic) => pickTopicSignals(topic)),
      });
      const raw = await this.callLLM('generative_insight', cacheKey, [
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

  private async callLLM(
    purpose: LLMUsageRecord['purpose'],
    cacheKey: string,
    messages: Array<{ role: 'system' | 'user'; content: string }>,
  ): Promise<string | undefined> {
    const cached = this.llmCache.get(cacheKey);
    if (cached) return cached;

    const endpoint = this.config.llmEndpoint?.replace(/\/+$/, '');
    const model = this.config.llmModel;
    const apiKeyEnv = this.config.llmApiKeyEnvVar;
    const apiKey = apiKeyEnv ? process.env[apiKeyEnv] : undefined;

    if (!this.config.enableLLM || !endpoint || !model || !apiKey) {
      return undefined;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.llmTimeoutMs ?? 8000);
    const startedAt = Date.now();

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
          max_tokens: Math.min(this.config.llmMaxTokens ?? 220, 500),
          temperature: this.config.llmTemperature ?? 0.3,
        }),
        signal: controller.signal,
      });

      if (!response.ok) return undefined;
      const data = await response.json() as LLMJsonResponse;
      void this.config.onUsage?.({
        purpose,
        provider: detectLLMProvider(endpoint),
        model,
        promptTokens: data.usage?.prompt_tokens ?? 0,
        completionTokens: data.usage?.completion_tokens ?? 0,
        totalTokens: data.usage?.total_tokens ?? 0,
        cachedPromptTokens: data.usage?.prompt_tokens_details?.cached_tokens ?? 0,
        durationMs: Date.now() - startedAt,
      });
      const content = data.choices?.[0]?.message?.content?.trim() || undefined;
      if (content) this.llmCache.set(cacheKey, content);
      return content;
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
    this.llmCache.clear();
  }

  // ── Confidence Evaluation ──────────────────────────────────────

  evaluateInsightConfidenceSync(params: ConfidenceEvaluationParams): ConfidenceEvaluationResult {
    const signals = this.gatherSignals(params);
    const confidence = computeSignalConfidence(signals);
    return { confidence, signals };
  }

  async evaluateInsightConfidence(params: ConfidenceEvaluationParams): Promise<ConfidenceEvaluationResult> {
    const { confidence: baseConfidence, signals } = this.evaluateInsightConfidenceSync(params);
    const calibrated = await this.calibrateWithLLM(params.insight, signals, baseConfidence);
    return { confidence: calibrated, signals };
  }

  private async calibrateWithLLM(
    insight: GenerativeInsight,
    signals: ConfidenceSignals,
    baseConfidence: number,
  ): Promise<number> {
    const messages = [
      {
        role: 'system' as const,
        content: 'You evaluate the quality of a generated insight against supporting data signals. Return only JSON: { "calibrationDelta": number } where the delta is between -0.15 and +0.15. Positive means the insight text aligns well with the signals; negative means it seems speculative or unsupported.',
      },
      {
        role: 'user' as const,
        content: JSON.stringify({
          insight: { type: insight.type, title: insight.title, content: insight.content },
          signals: {
            entityAffinity: round2(signals.entityAffinity),
            topicStrength: round2(signals.topicStrength),
            episodicEvidence: round2(signals.episodicEvidence),
            contentAffinity: round2(signals.contentAffinity),
            relationDensity: round2(signals.relationDensity),
            signalBreadth: round2(signals.signalBreadth),
          },
          baseConfidence: round2(baseConfidence),
        }),
      },
    ];
    const raw = await this.callLLM('confidence_evaluation', cacheKeyFor('confidence_evaluation', { insight: insight.id, signals }), messages);
    if (!raw) return baseConfidence;
    const parsed = parseJsonObject(raw);
    const delta = typeof parsed?.calibrationDelta === 'number' ? parsed.calibrationDelta : 0;
    return clamp01(baseConfidence + Math.max(-0.15, Math.min(0.15, delta)));
  }

  private gatherSignals(params: ConfidenceEvaluationParams): ConfidenceSignals {
    const { insight, entities, topics, episodicEntries, contentAffinities, relationCount } = params;

    // Entity affinity: mean userAffinity of related entities
    const entityAffinity = entities.length > 0
      ? entities.reduce((sum, e) => sum + e.userAffinity, 0) / entities.length
      : 0;

    // Topic strength: mean userInterest + trend bonus
    const topicStrength = topics.length > 0
      ? clamp01(topics.reduce((sum, t) => {
          const bonus = t.trend === 'rising' ? 0.15 : 0;
          return sum + t.userInterest + bonus;
        }, 0) / topics.length)
      : 0;

    // Episodic evidence: count of save/read actions on related content, normalized
    const actionCount = episodicEntries.filter(
      (e) => e.action === 'save' || e.action === 'read',
    ).length;
    const episodicEvidence = clamp01(actionCount / 10);

    // Content affinity: mean of getContentAffinity() scores
    const affinityValues = insight.relatedContentIds
      .map((id) => contentAffinities.get(id))
      .filter((v): v is number => v !== undefined && v > 0);
    const contentAffinity = affinityValues.length > 0
      ? affinityValues.reduce((sum, v) => sum + v, 0) / affinityValues.length
      : 0;

    // Relation density
    const relationDensity = clamp01(relationCount / 8);

    // Signal breadth
    const nonZero = [entityAffinity, topicStrength, episodicEvidence, contentAffinity, relationDensity]
      .filter((v) => v > 0).length;
    const signalBreadth = nonZero / 5;

    return { entityAffinity, topicStrength, episodicEvidence, contentAffinity, relationDensity, signalBreadth };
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

function cacheKeyFor(purpose: LLMUsageRecord['purpose'], value: unknown): string {
  return `${purpose}:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`;
}

function detectLLMProvider(endpoint: string): string {
  if (endpoint.includes('deepseek.com')) return 'DeepSeek';
  if (endpoint.includes('bigmodel.cn')) return 'Zhipu GLM';
  return 'OpenAI-compatible';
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

function computeSignalConfidence(signals: ConfidenceSignals): number {
  return (
    signals.entityAffinity * 0.25 +
    signals.topicStrength * 0.20 +
    signals.episodicEvidence * 0.20 +
    signals.contentAffinity * 0.15 +
    signals.relationDensity * 0.10 +
    signals.signalBreadth * 0.10
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
