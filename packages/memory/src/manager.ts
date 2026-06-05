/**
 * MemoryManager — 三层记忆统一管理
 */

import { DEFAULT_ALGORITHM_PREFERENCES } from '@openclaude/shared';
import type {
  AlgorithmPreferences,
  ConfidenceMeta,
  EpisodicEntry,
  SemanticEntity,
  GenerativeInsight,
  Recommendation,
  ReasonStyle,
  ContentItem,
  ContentSource,
  UserAction,
  ActionContext,
  MemoryQuery,
  MemoryWriteResult,
  TopicCluster,
} from '@openclaude/shared';
import type { IStorage } from '@openclaude/storage';
import { EpisodicMemory, deriveContext } from './episodic.js';
import { SemanticMemory } from './semantic.js';
import { GenerativeMemory } from './generative.js';
import type { GenerativeConfig, ConfidenceEvaluationParams } from './generative.js';
import { randomUUID } from 'node:crypto';

export class MemoryManager {
  readonly episodic: EpisodicMemory;
  readonly semantic: SemanticMemory;
  readonly generative: GenerativeMemory;
  private storage?: IStorage;

  constructor(generativeConfig?: Partial<GenerativeConfig>, storage?: IStorage) {
    this.episodic = new EpisodicMemory();
    this.semantic = new SemanticMemory();
    this.storage = storage;
    this.generative = new GenerativeMemory({
      ...generativeConfig,
      onUsage: storage
        ? (record) => {
            void storage.saveLLMUsage(record).catch(() => {});
          }
        : generativeConfig?.onUsage,
    });
  }

  /** 从 SQLite 加载已有数据到内存 */
  async loadFromStorage(): Promise<void> {
    if (!this.storage) return;
    await this.storage.init();
    this.clearInMemory();

    const entries = await this.storage.queryEpisodicEntries({ limit: 1000 });
    this.episodic.import(entries);

    const types: Array<'person' | 'org' | 'tech' | 'event' | 'concept' | 'location'> = ['person', 'org', 'tech', 'event', 'concept', 'location'];
    const allEntities: SemanticEntity[] = [];
    for (const type of types) {
      allEntities.push(...await this.storage.listEntitiesByType(type));
    }
    const relations = await this.storage.listRelations();
    const topics = await this.storage.listTopics();
    this.semantic.import({ entities: allEntities, relations, topics });

    const insights = await this.storage.getInsights();
    this.generative.import(insights);
  }

  async reloadFromStorage(): Promise<void> {
    await this.loadFromStorage();
  }

  clearInMemory(): void {
    this.episodic.clear();
    this.semantic.clear();
    this.generative.clear();
  }

  async resetAll(): Promise<void> {
    if (this.storage) {
      await this.storage.clearAll();
    }
    this.clearInMemory();
  }

  /** 持久化用户行为 */
  async persistAction(entry: EpisodicEntry, entities: SemanticEntity[]): Promise<void> {
    if (!this.storage) return;
    await this.storage.saveEpisodicEntry(entry);
    for (const entity of entities) {
      await this.storage.updateEntityAffinity(entity.id, entity.userAffinity);
    }
  }

  /** 持久化内容项 */
  async persistContent(items: ContentItem[]): Promise<void> {
    if (!this.storage) return;
    await this.storage.saveContents(items);
  }

  /** 持久化推荐 */
  async persistRecommendations(recs: Recommendation[]): Promise<void> {
    if (!this.storage) return;
    for (const rec of recs) {
      await this.storage.saveRecommendation(rec);
    }
  }

  async persistSemanticState(): Promise<void> {
    if (!this.storage) return;
    const semantic = this.semantic.export();
    for (const entity of semantic.entities) {
      await this.storage.saveEntity(entity);
    }
    for (const relation of semantic.relations) {
      await this.storage.saveRelation(relation);
    }
    for (const topic of semantic.topics) {
      await this.storage.saveTopic(topic);
    }
    for (const insight of this.generative.export()) {
      await this.storage.saveInsight(insight);
    }
  }

  /** 记录用户行为 — 同时更新三层记忆 */
  recordAction(params: {
    content: ContentItem;
    action: UserAction;
    context?: ActionContext;
    readDurationSec?: number;
    readProgress?: number;
    annotation?: string;
    triggerSource?: EpisodicEntry['triggerSource'];
    sourceTrace?: EpisodicEntry['sourceTrace'];
    engagement?: { readDurationSec?: number; scrollDepth?: number };
  }): MemoryWriteResult {
    const sideEffects: string[] = [];
    const ctx = params.context ?? deriveContext();

    const entry = this.episodic.write({
      contentId: params.content.id,
      action: params.action,
      context: ctx,
      readDurationSec: params.readDurationSec,
      readProgress: params.readProgress,
      annotation: params.annotation,
      triggerSource: params.triggerSource,
      sourceTrace: params.sourceTrace,
    });
    sideEffects.push(`episodic:${entry.id}`);

    if (params.content.entities && params.content.entities.length > 0) {
      this.semantic.importEntities(params.content.entities, params.content.id);
      sideEffects.push('semantic:entities_imported');
    }

    const affinityDelta = this.actionToAffinityDelta(params.action, params.engagement);
    const updatedEntities: SemanticEntity[] = [];
    if (params.content.entities) {
      for (const extracted of params.content.entities) {
        const entity = this.semantic.getEntityByName(extracted.name);
        if (entity) {
          this.semantic.updateAffinity(entity.id, affinityDelta);
          sideEffects.push(`semantic:affinity_updated:${entity.name}`);
          updatedEntities.push(entity);
        }
      }
    }

    // 异步持久化（不阻塞主流程）
    this.persistAction(entry, updatedEntities).catch(() => {});

    return { count: 1, sideEffects, entry };
  }

  /** 浏览深度信号 → 实体亲和度（不写情节记忆，轻量级） */
  recordEngagement(params: {
    content: ContentItem;
    readDurationSec?: number;
    scrollDepth?: number;
  }): void {
    const delta = this.engagementToAffinityDelta(
      params.readDurationSec,
      params.scrollDepth,
    );
    if (delta <= 0 || !params.content.entities) return;
    for (const extracted of params.content.entities) {
      const entity = this.semantic.getEntityByName(extracted.name);
      if (entity) {
        this.semantic.updateAffinity(entity.id, delta);
        this.storage?.updateEntityAffinity(entity.id, entity.userAffinity).catch(() => {});
      }
    }
  }

  /** 处理新内容 — 提取实体 + 建立关系 */
  ingestContent(content: ContentItem): MemoryWriteResult {
    const sideEffects: string[] = [];

    if (content.entities && content.entities.length > 0) {
      const imported = this.semantic.importEntities(content.entities, content.id);
      sideEffects.push(`semantic:${imported.length}_entities`);

      for (let i = 0; i < imported.length; i++) {
        for (let j = i + 1; j < imported.length; j++) {
          this.semantic.addRelation({
            fromEntityId: imported[i].id,
            toEntityId: imported[j].id,
            relationType: 'related_to',
            strength: 0.3,
            evidenceContentId: content.id,
          });
        }
      }
    }

    return { count: 1, sideEffects };
  }

  /** 生成推荐 — 融合三层记忆 */
  generateRecommendations(params: {
    contents: ContentItem[];
    maxCount?: number;
    minScore?: number;
    defaultStyle?: ReasonStyle;
    sourcePreferences?: SourcePreferenceMap;
    algorithmPreferences?: AlgorithmPreferences;
  }): Recommendation[] {
    const defaultStyle = params.defaultStyle ?? 'personal';
    return this.collectRecommendationInputs(params).map((item) => {
      const reasons = item.reasonOverride ?? this.generative.generateRecommendationReasons({
        content: item.content,
        relatedEpisodic: item.episodicEntries,
        relatedEntities: item.entities,
        relatedTopics: item.relatedTopics,
      });
      return this.createRecommendation(item, defaultStyle, reasons);
    });
  }

  async generateRecommendationsAsync(params: {
    contents: ContentItem[];
    maxCount?: number;
    minScore?: number;
    defaultStyle?: ReasonStyle;
    sourcePreferences?: SourcePreferenceMap;
    algorithmPreferences?: AlgorithmPreferences;
  }): Promise<Recommendation[]> {
    const defaultStyle = params.defaultStyle ?? 'personal';
    const inputs = this.collectRecommendationInputs(params);
    const recommendations: Recommendation[] = [];

    for (const item of inputs) {
      const reasons = item.reasonOverride ?? (await this.generative.generateRecommendationReasonsAsync({
        content: item.content,
        relatedEpisodic: item.episodicEntries,
        relatedEntities: item.entities,
        relatedTopics: item.relatedTopics,
      }));
      recommendations.push(this.createRecommendation(item, defaultStyle, reasons));
    }

    return recommendations;
  }

  private collectRecommendationInputs(params: {
    contents: ContentItem[];
    maxCount?: number;
    minScore?: number;
    sourcePreferences?: SourcePreferenceMap;
    algorithmPreferences?: AlgorithmPreferences;
  }): Array<{
    content: ContentItem;
    score: number;
    entityIds: string[];
    episodicEntryIds: string[];
    entities: SemanticEntity[];
    episodicEntries: EpisodicEntry[];
    relatedTopics: TopicCluster[];
    reasonOverride?: { personalReason: string; expertReason: string };
  }> {
    const maxCount = params.maxCount ?? 10;
    const minScore = params.minScore ?? 0.3;
    const preferences = normalizeAlgorithmPreferences(params.algorithmPreferences);
    const nowMs = Date.now();

    const scored: Array<{
      content: ContentItem;
      score: number;
      entityIds: string[];
      episodicEntryIds: string[];
      publishedAtMs?: number;
      reasonOverride?: { personalReason: string; expertReason: string };
    }> = [];
    const fresh: typeof scored = [];
    const stale: typeof scored = [];

    for (const content of params.contents) {
      const sourcePreference = params.sourcePreferences?.get(content.sourceId);
      if (sourcePreference && !sourcePreference.enabled) {
        continue;
      }

      if (preferences.mode === 'off') {
        const publishedAtMs = parsePublishedAtMs(content);
        if (!isWithinFreshnessWindow(publishedAtMs, preferences.freshnessWindowHours, nowMs)) {
          continue;
        }
        scored.push({
          content,
          score: 0.5,
          entityIds: [],
          episodicEntryIds: [],
          publishedAtMs,
          reasonOverride: {
            personalReason: '个性化已关闭；此条按发布时间进入最近内容时间线。',
            expertReason: content.summary ?? '保留基础去重、来源启用和 72 小时时效窗口后展示。',
          },
        });
        continue;
      }

      const result = this.scoreContent(content);
      const keywordMatch = matchKeywordRules(content, preferences);
      if (keywordMatch.excluded) {
        continue;
      }
      if (preferences.mode === 'define' && preferences.focusKeywords.length > 0 && keywordMatch.matchedFocusCount === 0) {
        continue;
      }

      const keywordBoost = preferences.mode === 'adjust' || preferences.mode === 'define'
        ? Math.min(0.3, keywordMatch.matchedFocusCount * 0.12)
        : 0;
      const score = applySourcePreference(Math.min(1, result.score + keywordBoost), sourcePreference);
      if (score >= minScore) {
        const item = { content, ...result, score, publishedAtMs: parsePublishedAtMs(content) };
        if (isWithinFreshnessWindow(item.publishedAtMs, preferences.freshnessWindowHours, nowMs)) {
          fresh.push(item);
        } else if (score >= preferences.staleScoreThreshold) {
          stale.push(item);
        }
      }
    }

    if (preferences.mode === 'off') {
      scored.sort((a, b) => (b.publishedAtMs ?? 0) - (a.publishedAtMs ?? 0));
    } else {
      stale.sort((a, b) => b.score - a.score);
      scored.push(...fresh, ...stale.slice(0, preferences.maxStalePerRun));
      scored.sort((a, b) => b.score - a.score);
    }

    return scored.slice(0, maxCount).map((item) => {
      const entities: SemanticEntity[] = item.entityIds
        .map((id: string) => this.semantic.getEntity(id))
        .filter((e: SemanticEntity | undefined): e is SemanticEntity => e !== undefined);

      const episodicEntries: EpisodicEntry[] = item.episodicEntryIds
        .map((id: string) => this.episodic.getById(id))
        .filter((e: EpisodicEntry | undefined): e is EpisodicEntry => e !== undefined);

      const relatedTopics = this.findRelatedTopics(entities);

      return {
        ...item,
        entities,
        episodicEntries,
        relatedTopics,
        reasonOverride: item.reasonOverride,
      };
    });
  }

  private createRecommendation(
    item: {
      content: ContentItem;
      score: number;
      entityIds: string[];
      episodicEntryIds: string[];
    },
    defaultStyle: ReasonStyle,
    reasons: { personalReason: string; expertReason: string },
  ): Recommendation {
    return {
      id: randomUUID(),
      contentId: item.content.id,
      score: item.score,
      personalReason: reasons.personalReason,
      expertReason: reasons.expertReason,
      activeStyle: defaultStyle,
      evidence: {
        episodicEntryIds: item.episodicEntryIds,
        semanticEntityIds: item.entityIds,
        generativeInsightIds: [],
      },
      recommendedAt: new Date().toISOString(),
      hasFeedback: false,
    };
  }

  /** 综合查询 */
  query(filter: MemoryQuery): {
    episodic: EpisodicEntry[];
    insights: GenerativeInsight[];
  } {
    return {
      episodic: this.episodic.query(filter),
      insights: this.generative.getInsights(),
    };
  }

  /** 批量生成洞察 */
  generateBatchInsights(): GenerativeInsight[] {
    const newInsights: GenerativeInsight[] = [];
    const topics = this.semantic.listTopics();

    for (const topic of topics) {
      if (topic.trend === 'rising') {
        const entities: SemanticEntity[] = topic.entityIds
          .map((id: string) => this.semantic.getEntity(id))
          .filter((e: SemanticEntity | undefined): e is SemanticEntity => e !== undefined);

        const insight = this.generative.generateThemeInsight({
          topic,
          relatedContents: [],
          relatedEntities: entities,
        });
        this.applyConfidenceEvaluationSync(insight);
        newInsights.push(insight);
      }
    }

    const risingTopics = topics.filter((t: TopicCluster) => t.trend === 'rising');
    const decliningTopics = topics.filter((t: TopicCluster) => t.trend === 'declining');
    if (risingTopics.length > 0 || decliningTopics.length > 0) {
      const insight = this.generative.generateInterestPrediction({ risingTopics, decliningTopics });
      this.applyConfidenceEvaluationSync(insight);
      newInsights.push(insight);
    }

    return newInsights;
  }

  async generateBatchInsightsAsync(): Promise<GenerativeInsight[]> {
    const newInsights: GenerativeInsight[] = [];
    const topics = this.semantic.listTopics();

    for (const topic of topics) {
      if (topic.trend === 'rising') {
        const entities: SemanticEntity[] = topic.entityIds
          .map((id: string) => this.semantic.getEntity(id))
          .filter((e: SemanticEntity | undefined): e is SemanticEntity => e !== undefined);

        const insight = await this.generative.generateThemeInsightAsync({
          topic,
          relatedContents: [],
          relatedEntities: entities,
        });
        await this.applyConfidenceEvaluationAsync(insight);
        newInsights.push(insight);
      }
    }

    const risingTopics = topics.filter((t: TopicCluster) => t.trend === 'rising');
    const decliningTopics = topics.filter((t: TopicCluster) => t.trend === 'declining');
    if (risingTopics.length > 0 || decliningTopics.length > 0) {
      const insight = await this.generative.generateInterestPredictionAsync({ risingTopics, decliningTopics });
      await this.applyConfidenceEvaluationAsync(insight);
      newInsights.push(insight);
    }

    return newInsights;
  }

  /** 收集置信度评估所需的信号 */
  private gatherConfidenceSignals(insight: GenerativeInsight): ConfidenceEvaluationParams {
    const entities: SemanticEntity[] = insight.relatedEntityIds
      .map((id) => this.semantic.getEntity(id))
      .filter((e): e is SemanticEntity => e !== undefined);

    const relatedTopics = this.findRelatedTopics(entities);

    const episodicEntries: EpisodicEntry[] = insight.relatedContentIds
      .flatMap((id) => this.episodic.getByContentId(id));

    const contentAffinities = new Map<string, number>();
    for (const id of insight.relatedContentIds) {
      const affinity = this.episodic.getContentAffinity(id);
      if (affinity > 0) contentAffinities.set(id, affinity);
    }

    const entitySet = new Set(insight.relatedEntityIds);
    const relationCount = insight.relatedEntityIds
      .reduce((count, entityId) => count + this.semantic.getRelations(entityId)
        .filter((r) => entitySet.has(r.fromEntityId) && entitySet.has(r.toEntityId))
        .length, 0);

    return { insight, entities, topics: relatedTopics, episodicEntries, contentAffinities, relationCount };
  }

  private applyConfidenceEvaluationSync(insight: GenerativeInsight): void {
    const params = this.gatherConfidenceSignals(insight);
    const { confidence, signals } = this.generative.evaluateInsightConfidenceSync(params);
    const baseConfidence = insight.confidence;
    insight.confidence = confidence;
    insight.confidenceMeta = { signals, llmCalibrated: false, baseConfidence };
  }

  private async applyConfidenceEvaluationAsync(insight: GenerativeInsight): Promise<void> {
    const params = this.gatherConfidenceSignals(insight);
    const { confidence, signals } = await this.generative.evaluateInsightConfidence(params);
    const baseConfidence = insight.confidence;
    insight.confidence = confidence;
    insight.confidenceMeta = { signals, llmCalibrated: true, baseConfidence };
  }

  /** 自动发现 Topic — 从实体中按类型分组创建 TopicCluster */
  autoDiscoverTopics(): void {
    const types: Array<import('@openclaude/shared').EntityType> = ['person', 'org', 'tech', 'concept'];
    for (const type of types) {
      const entities = this.semantic.getEntitiesByType(type);
      if (entities.length < 2) continue;

      const existingTopics = this.semantic.listTopics();
      const existingTopicNames = new Set(existingTopics.map((t) => t.name));

      // 按 userAffinity 分组，高频实体聚成 topic
      const highAffinity = entities.filter((e) => e.userAffinity > 0.6);
      if (highAffinity.length >= 2) {
        const topicName = `${type}_cluster`;
        if (!existingTopicNames.has(topicName)) {
          this.semantic.upsertTopic({
            name: topicName,
            keywords: highAffinity.map((e) => e.name),
            entityIds: highAffinity.map((e) => e.id),
          });
        }
      }
    }

    // 根据 episodic 行为计算 trend
    const topics = this.semantic.listTopics();
    const recentActions = this.episodic.query({
      timeRange: {
        from: new Date(Date.now() - 7 * 86400_000).toISOString(),
        to: new Date().toISOString(),
      },
      limit: 100,
    });

    const recentContentIds = new Set(recentActions.map((a) => a.contentId));
    for (const topic of topics) {
      const topicRecentCount = topic.entityIds.reduce((count, entityId) => {
        const entity = this.semantic.getEntity(entityId);
        if (entity && entity.contentIds) {
          return count + entity.contentIds.filter((id) => recentContentIds.has(id)).length;
        }
        return count;
      }, 0);

      const trend: TopicCluster['trend'] = topicRecentCount > 3 ? 'rising' : topicRecentCount > 0 ? 'stable' : 'declining';
      this.semantic.updateTopicInterest(topic.id, Math.min(1, topic.userInterest + topicRecentCount * 0.05), trend);
    }
  }

  /** 种子演示偏好 — 为演示预填高亲和度实体 */
  seedDemoPreferences(): void {
    const demoPrefs: Array<{ name: string; type: import('@openclaude/shared').EntityType; affinity: number }> = [
      { name: 'Rust', type: 'tech', affinity: 0.87 },
      { name: 'Agent', type: 'concept', affinity: 0.73 },
      { name: 'MCP', type: 'tech', affinity: 0.65 },
      { name: 'OpenAI', type: 'org', affinity: 0.80 },
      { name: 'DeepSeek', type: 'org', affinity: 0.75 },
      { name: 'Claude', type: 'tech', affinity: 0.70 },
      { name: 'SQLite', type: 'tech', affinity: 0.60 },
    ];

    for (const pref of demoPrefs) {
      const existing = this.semantic.getEntityByName(pref.name);
      if (existing) {
        this.semantic.updateAffinity(existing.id, pref.affinity - existing.userAffinity);
      } else {
        const entity = this.semantic.addEntity({
          name: pref.name,
          type: pref.type,
          description: `Demo preference: ${pref.name}`,
        });
        this.semantic.updateAffinity(entity.id, pref.affinity - entity.userAffinity);
      }
    }

    this.autoDiscoverTopics();
  }

  /** 导出全部 */
  exportAll(): {
    episodic: EpisodicEntry[];
    semantic: ReturnType<SemanticMemory['export']>;
    generative: GenerativeInsight[];
  } {
    return {
      episodic: this.episodic.export(),
      semantic: this.semantic.export(),
      generative: this.generative.export(),
    };
  }

  /** 导入全部 */
  importAll(data: {
    episodic: EpisodicEntry[];
    semantic: ReturnType<SemanticMemory['export']>;
    generative: GenerativeInsight[];
  }): void {
    this.clearInMemory();
    this.episodic.import(data.episodic);
    this.semantic.import(data.semantic);
    this.generative.import(data.generative);
  }

  private scoreContent(content: ContentItem): {
    score: number;
    entityIds: string[];
    episodicEntryIds: string[];
  } {
    let score = 0.5;
    const matchedEntityIds: string[] = [];
    const matchedEpisodicIds: string[] = [];

    if (content.entities) {
      for (const extracted of content.entities) {
        const entity = this.semantic.getEntityByName(extracted.name);
        if (entity && entity.userAffinity > 0.5) {
          score += (entity.userAffinity - 0.5) * 0.3;
          matchedEntityIds.push(entity.id);
        }
      }
    }

    const relatedEntries = this.episodic.getByContentId(content.id);
    if (relatedEntries.length > 0) {
      const hasRead = relatedEntries.some((e: EpisodicEntry) => e.action === 'read' || e.action === 'save');
      if (hasRead) score -= 0.3;
      matchedEpisodicIds.push(...relatedEntries.map((e: EpisodicEntry) => e.id));
    }

    return {
      score: Math.max(0, Math.min(1, score)),
      entityIds: matchedEntityIds,
      episodicEntryIds: matchedEpisodicIds,
    };
  }

  private actionToAffinityDelta(
    action: UserAction,
    engagement?: { readDurationSec?: number; scrollDepth?: number },
  ): number {
    const base = ACTION_BASE_DELTA[action] ?? 0;
    if (!engagement) return base;
    // Sigmoid 映射：30 秒以下几乎无加成，60 秒以上逐渐达到 +0.1
    const durationBoost = engagement.readDurationSec
      ? Math.min(0.1, 0.1 / (1 + Math.exp(-0.08 * (engagement.readDurationSec - 30))))
      : 0;
    // 滚动深度加成：滚到底 +0.05
    const scrollBoost = engagement.scrollDepth
      ? Math.min(0.05, engagement.scrollDepth * 0.05)
      : 0;
    return base + durationBoost + scrollBoost;
  }

  /** 纯 engagement → 亲和度增量（无 action base） */
  private engagementToAffinityDelta(readDurationSec?: number, scrollDepth?: number): number {
    const durationBoost = readDurationSec
      ? Math.min(0.12, 0.12 / (1 + Math.exp(-0.06 * (readDurationSec - 20))))
      : 0;
    const scrollBoost = scrollDepth
      ? Math.min(0.06, scrollDepth * 0.06)
      : 0;
    return durationBoost + scrollBoost;
  }

  private findRelatedTopics(entities: SemanticEntity[]): TopicCluster[] {
    const entitySet = new Set(entities.map((e) => e.id));
    return this.semantic.listTopics().filter((topic: TopicCluster) =>
      topic.entityIds.some((id: string) => entitySet.has(id)),
    );
  }
}

type SourcePreference = Pick<ContentSource, 'enabled' | 'qualityScore' | 'userWeight'>;
type SourcePreferenceMap = Map<string, SourcePreference>;

function normalizeAlgorithmPreferences(preferences?: AlgorithmPreferences): AlgorithmPreferences {
  return {
    mode: preferences?.mode ?? DEFAULT_ALGORITHM_PREFERENCES.mode,
    freshnessWindowHours: clampNumber(
      preferences?.freshnessWindowHours,
      DEFAULT_ALGORITHM_PREFERENCES.freshnessWindowHours,
      1,
      168,
    ),
    staleScoreThreshold: clampNumber(
      preferences?.staleScoreThreshold,
      DEFAULT_ALGORITHM_PREFERENCES.staleScoreThreshold,
      0,
      1,
    ),
    maxStalePerRun: Math.floor(clampNumber(
      preferences?.maxStalePerRun,
      DEFAULT_ALGORITHM_PREFERENCES.maxStalePerRun,
      0,
      20,
    )),
    focusKeywords: normalizeKeywords(preferences?.focusKeywords),
    excludeKeywords: normalizeKeywords(preferences?.excludeKeywords),
    explorationRatio: clampNumber(
      preferences?.explorationRatio,
      DEFAULT_ALGORITHM_PREFERENCES.explorationRatio,
      0,
      1,
    ),
  };
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const numberValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numberValue)) return fallback;
  return Math.min(Math.max(numberValue, min), max);
}

function normalizeKeywords(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => item.toLowerCase()))];
}

function parsePublishedAtMs(content: ContentItem): number | undefined {
  if (!content.meta.publishedAt) return undefined;
  const value = Date.parse(content.meta.publishedAt);
  return Number.isFinite(value) ? value : undefined;
}

function isWithinFreshnessWindow(publishedAtMs: number | undefined, windowHours: number, nowMs: number): boolean {
  if (publishedAtMs === undefined) return false;
  return nowMs - publishedAtMs <= windowHours * 60 * 60 * 1000;
}

function matchKeywordRules(content: ContentItem, preferences: AlgorithmPreferences): {
  excluded: boolean;
  matchedFocusCount: number;
} {
  const haystack = contentSearchText(content);
  const excludeKeywords = normalizeKeywords(preferences.excludeKeywords);
  if (excludeKeywords.some((keyword) => haystack.includes(keyword))) {
    return { excluded: true, matchedFocusCount: 0 };
  }

  const focusKeywords = normalizeKeywords(preferences.focusKeywords);
  return {
    excluded: false,
    matchedFocusCount: focusKeywords.filter((keyword) => haystack.includes(keyword)).length,
  };
}

function contentSearchText(content: ContentItem): string {
  return [
    content.title,
    content.summary,
    content.content,
    content.sourceId,
    content.sourceType,
    content.meta.author,
    ...(content.meta.categories ?? []),
    ...(content.entities ?? []).map((entity) => entity.name),
  ]
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join('\n')
    .toLowerCase();
}

function applySourcePreference(score: number, sourcePreference?: SourcePreference): number {
  if (!sourcePreference) return score;
  const qualityMultiplier = 0.7 + sourcePreference.qualityScore * 0.3;
  return Math.max(0, Math.min(1, score * qualityMultiplier * sourcePreference.userWeight));
}

const ACTION_BASE_DELTA: Record<UserAction, number> = {
  save: 0.15,
  share: 0.15,
  read: 0.1,
  annotate: 0.08,
  view: 0.02,
  click: 0.02,
  dismiss: -0.1,
  skip: -0.1,
};
