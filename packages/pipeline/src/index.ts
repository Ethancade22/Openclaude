/**
 * Pipeline Engine — 增量式内容处理流水线
 *
 * fetch → clean → dedup → summarize → extract_entities → match_memory → generate_recommendation → push
 *
 * 每个阶段暴露统计信息用于管道全景可视化。
 */

import { DEFAULT_ALGORITHM_PREFERENCES } from '@openclaude/shared';
import type {
  ContentItem,
  FetchResult,
  PipelineStage,
  StageResult,
  PipelineStats,
  PipelineConfig,
  Recommendation,
  ReasonStyle,
  ContentSource,
  AlgorithmPreferences,
} from '@openclaude/shared';
import { MemoryManager } from '@openclaude/memory';
import { AIHOTClient, discoverChannelsFromItems } from './sources/aihot-client.js';
import { mapAIHOTItems } from './sources/aihot-mapper.js';
import type { AIHOTCategory, AIHOTChannel, AIHOTDailyResponse } from './sources/aihot-client.js';
import { createHash, randomUUID } from 'node:crypto';

export {
  AIHOTClient,
  discoverChannelsFromItems,
  getAIHOTSourceId,
  inferAIHOTSourceType,
  normalizeAIHOTSourceName,
} from './sources/aihot-client.js';
export type {
  AIHOTCategory,
  AIHOTChannel,
  AIHOTClientConfig,
  AIHOTDailyResponse,
  AIHOTDailySection,
  AIHOTDailiesResponse,
  AIHOTItem,
  AIHOTItemsPageParams,
  AIHOTItemsResponse,
  AIHOTPaginatedItemsParams,
  AIHOTPaginatedItemsResponse,
} from './sources/aihot-client.js';
export { mapAIHOTItem, mapAIHOTItems } from './sources/aihot-mapper.js';

/** 流水线阶段处理器 */
export type StageProcessor = (
  items: ContentItem[],
  context: PipelineContext,
) => Promise<StageOutput>;

/** 阶段处理输出 */
export interface StageOutput {
  /** 处理后的内容 */
  items: ContentItem[];
  /** 跳过的内容 ID → 原因 */
  skipped: Map<string, string>;
  /** 错误列表 */
  errors: Array<{ contentId?: string; error: string }>;
  meta?: Record<string, unknown>;
}

/** 流水线运行上下文 */
export interface PipelineContext {
  /** 源 ID → FetchResult */
  fetchResults: Map<string, FetchResult>;
  /** 记忆管理器 */
  memory: MemoryManager;
  /** 配置 */
  config: PipelineConfig;
  /** 推荐结果 (最后阶段填充) */
  recommendations: Recommendation[];
  sourcePreferences?: Map<string, Pick<ContentSource, 'enabled' | 'qualityScore' | 'userWeight'>>;
  algorithmPreferences: AlgorithmPreferences;
}

export interface PipelineRunOptions {
  sourcePreferences?: ContentSource[];
  algorithmPreferences?: AlgorithmPreferences;
  fetchMeta?: Record<string, unknown>;
}

export interface PipelineRunOutput {
  recommendations: Recommendation[];
  stats: PipelineStats;
  items: ContentItem[];
}

export interface AIHOTPipelineRunOutput extends PipelineRunOutput {
  channels?: AIHOTChannel[];
  syncMeta?: {
    pagesFetched: number;
    channelsDiscovered: number;
    hasMore: boolean;
    truncated: boolean;
  };
}

/** 默认配置 */
const DEFAULT_CONFIG: PipelineConfig = {
  dedup: {
    urlExactMatch: true,
    simhashThreshold: 0.9,
    embeddingThreshold: 0.85,
  },
  summary: {
    maxLength: 200,
    style: 'concise',
  },
  recommendation: {
    maxPerRun: 20,
    minScore: 0.3,
    defaultReasonStyle: 'personal',
    algorithm: DEFAULT_ALGORITHM_PREFERENCES,
  },
  schedule: {
    intervalMs: 43200000, // 12 hours
    dailyMaxPush: 50,
  },
};

export class PipelineEngine {
  private config: PipelineConfig;
  private memory: MemoryManager;
  /** 已处理过的 URL 集合 (用于去重) */
  private seenUrls: Set<string> = new Set();
  /** 已处理过的 SimHash 集合 */
  private seenSimhashes: Set<string> = new Set();
  /** 最近运行统计 */
  private lastStats: PipelineStats | null = null;

  constructor(memory: MemoryManager, config?: Partial<PipelineConfig>) {
    this.config = mergePipelineConfig(config);
    this.memory = memory;
  }

  /** 执行完整流水线 */
  async run(
    fetchResults: FetchResult[],
    options: PipelineRunOptions = {},
  ): Promise<PipelineRunOutput> {
    const runId = randomUUID();
    const startedAt = new Date().toISOString();

    const context: PipelineContext = {
      fetchResults: new Map(fetchResults.map((r) => [r.meta.sourceId, r])),
      memory: this.memory,
      config: this.config,
      recommendations: [],
      sourcePreferences: toSourcePreferenceMap(options.sourcePreferences),
      algorithmPreferences: options.algorithmPreferences ?? this.config.recommendation.algorithm,
    };

    const stages: StageResult[] = [];
    let currentItems: ContentItem[] = fetchResults.flatMap((r) => r.items);
    const totalInput = currentItems.length;

    stages.push({
      stage: 'fetch',
      inputCount: fetchResults.length,
      outputCount: currentItems.length,
      skippedCount: fetchResults.filter((result) => !result.success).length,
      errorCount: fetchResults.filter((result) => result.error).length,
      durationMs: 0,
      meta: {
        sources: fetchResults.map((result) => result.meta.sourceId),
        hasMore: fetchResults.some((result) => result.meta.hasMore),
        ...options.fetchMeta,
      },
    });

    // Stage 1: Clean
    const cleanResult = await this.executeStage('clean', currentItems, context, this.stageClean);
    stages.push(cleanResult.stats);
    currentItems = cleanResult.items;

    // Stage 2: URL Dedup
    const urlDedupResult = await this.executeStage('dedup_url', currentItems, context, this.stageDedupUrl);
    stages.push(urlDedupResult.stats);
    currentItems = urlDedupResult.items;

    // Stage 3: SimHash Dedup
    const simhashResult = await this.executeStage('dedup_simhash', currentItems, context, this.stageDedupSimhash);
    stages.push(simhashResult.stats);
    currentItems = simhashResult.items;
    const embeddingResult = await this.executeStage('dedup_embedding', currentItems, context, this.stageDedupEmbedding);
    stages.push(embeddingResult.stats);
    currentItems = embeddingResult.items;

    // Stage 4: Summarize (simplified — no LLM in first version)
    const summarizeResult = await this.executeStage('summarize', currentItems, context, this.stageSummarize);
    stages.push(summarizeResult.stats);
    currentItems = summarizeResult.items;

    // Stage 5: Extract Entities (simplified — use pre-extracted entities)
    const entityResult = await this.executeStage('extract_entities', currentItems, context, this.stageExtractEntities);
    stages.push(entityResult.stats);
    currentItems = entityResult.items;

    // Stage 6: Match Memory — 纳入记忆系统
    const matchResult = await this.executeStage('match_memory', currentItems, context, this.stageMatchMemory);
    stages.push(matchResult.stats);
    currentItems = matchResult.items;

    // Stage 7: Generate Recommendations
    const recResult = await this.executeStage('generate_recommendation', currentItems, context, this.stageGenerateRecommendation);
    stages.push(recResult.stats);
    context.recommendations = recResult.recommendations ?? [];

    const pushResult = await this.executeStage('push', currentItems, context, this.stagePush);
    stages.push(pushResult.stats);

    const completedAt = new Date().toISOString();

    this.lastStats = {
      runId,
      triggeredAt: startedAt,
      completedAt,
      isRunning: false,
      stages,
      totalInput,
      totalOutput: context.recommendations.length,
    };

    return {
      recommendations: context.recommendations,
      stats: this.lastStats,
      items: currentItems,
    };
  }

  /** 从 AIHOT API 拉数据并运行 pipeline */
  async runFromAIHOT(params?: {
    mode?: 'selected' | 'all' | 'search' | 'daily';
    category?: AIHOTCategory;
    since?: string;
    take?: number;
    query?: string;
    date?: string;
    fullSync?: boolean;
    pageSize?: number;
    maxPages?: number;
    syncChannels?: boolean;
    sourcePreferences?: ContentSource[];
    algorithmPreferences?: AlgorithmPreferences;
    /** 查询已入库 URL 的回调，用于在 pipeline 入口前去重 */
    getExistingUrls?: (urls: string[]) => Promise<Set<string>>;
  }): Promise<AIHOTPipelineRunOutput> {
    const client = new AIHOTClient();
    const mode = params?.mode ?? 'selected';

    if (mode === 'daily') {
      const daily = params?.date
        ? await client.fetchDailyByDate(params.date)
        : await client.fetchDaily();
      const fetchResult = toFetchResult(mapAIHOTDaily(daily), 'aihot-daily', false);
      const { recommendations, stats, items } = await this.run([fetchResult], {
        sourcePreferences: params?.sourcePreferences,
        algorithmPreferences: params?.algorithmPreferences,
      });
      return { recommendations, stats, items };
    }

    const itemParams = {
      category: params?.category,
      since: params?.since,
      take: params?.take,
    };

    const response = params?.fullSync
      ? await client.fetchItemsPaginated({
          mode: mode === 'search' ? 'selected' : mode === 'selected' ? 'selected' : 'all',
          category: params.category,
          since: params.since,
          q: params.query?.trim() || undefined,
          pageSize: params.pageSize ?? params.take ?? 100,
          maxPages: params.maxPages,
        })
      : mode === 'search' && params?.query
        ? await client.search(params.query, { ...itemParams, mode: 'selected' })
        : mode === 'all'
          ? await client.fetchAll(itemParams)
          : await client.fetchSelected(itemParams);

    const allItems = mapAIHOTItems(response.items);

    // 入口前去重：过滤已在数据库中的 URL
    let items = allItems;
    if (params?.getExistingUrls && allItems.length > 0) {
      const existingUrls = await params.getExistingUrls(allItems.map((i) => i.url));
      items = allItems.filter((item) => !existingUrls.has(normalizeUrl(item.url)));
    }

    const channels = params?.syncChannels === false ? [] : discoverChannelsFromItems(response.items);
    const syncMeta = {
      pagesFetched: 'pagesFetched' in response ? Number(response.pagesFetched) : 1,
      channelsDiscovered: channels.length,
      hasMore: response.hasNext,
      truncated: 'truncated' in response ? Boolean(response.truncated) : false,
    };
    const fetchResult = toFetchResult(items, 'aihot', response.hasNext);
    const { recommendations, stats, items: processedItems } = await this.run([fetchResult], {
      sourcePreferences: mergeSourcePreferences(params?.sourcePreferences ?? [], channels),
      algorithmPreferences: params?.algorithmPreferences,
      fetchMeta: syncMeta,
    });
    return { recommendations, stats, items: processedItems, channels, syncMeta };
  }

  /** 获取最近运行统计 */
  getStats(): PipelineStats | null {
    return this.lastStats;
  }

  // ===== Stage Processors =====

  private async executeStage(
    stage: PipelineStage,
    items: ContentItem[],
    context: PipelineContext,
    processor: StageProcessor,
  ): Promise<{ items: ContentItem[]; stats: StageResult; recommendations?: Recommendation[] }> {
    const start = Date.now();
    const output = await processor.call(this, items, context);
    const durationMs = Date.now() - start;

    const stats: StageResult = {
      stage,
      inputCount: items.length,
      outputCount: output.items.length,
      skippedCount: output.skipped.size,
      errorCount: output.errors.length,
      durationMs,
      meta: output.meta,
    };

    return { items: output.items, stats, recommendations: (output as StageOutput & { recommendations?: Recommendation[] }).recommendations };
  }

  private async stageClean(items: ContentItem[], _context: PipelineContext): Promise<StageOutput> {
    const skipped = new Map<string, string>();
    const errors: Array<{ contentId?: string; error: string }> = [];

    const cleaned = items.filter((item) => {
      if (!item.title || item.title.trim().length === 0) {
        skipped.set(item.id, 'empty_title');
        return false;
      }
      if (!item.url || item.url.trim().length === 0) {
        skipped.set(item.id, 'empty_url');
        return false;
      }
      return true;
    }).map((item) => ({
      ...item,
      content: item.content?.replace(/<[^>]*>/g, '').trim() ?? '',
    }));

    return { items: cleaned, skipped, errors };
  }

  private async stageDedupUrl(items: ContentItem[], _context: PipelineContext): Promise<StageOutput> {
    const skipped = new Map<string, string>();
    const seen = new Set<string>();

    const deduped = items.filter((item) => {
      const normalizedUrl = normalizeUrl(item.url);
      if (this.seenUrls.has(normalizedUrl) || seen.has(normalizedUrl)) {
        skipped.set(item.id, 'duplicate_url');
        return false;
      }
      seen.add(normalizedUrl);
      this.seenUrls.add(normalizedUrl);
      return true;
    });

    return { items: deduped, skipped, errors: [] };
  }

  private async stageDedupSimhash(items: ContentItem[], _context: PipelineContext): Promise<StageOutput> {
    const skipped = new Map<string, string>();

    const deduped = items.filter((item) => {
      if (!item.simhash) return true;
      if (this.seenSimhashes.has(item.simhash)) {
        skipped.set(item.id, 'duplicate_simhash');
        return false;
      }
      this.seenSimhashes.add(item.simhash);
      return true;
    });

    return { items: deduped, skipped, errors: [] };
  }

  private async stageDedupEmbedding(items: ContentItem[], context: PipelineContext): Promise<StageOutput> {
    const withEmbedding = items.filter((item) => item.embedding && item.embedding.length > 0);
    if (!context.config.dedup.embeddingThreshold || withEmbedding.length < 2) {
      return {
        items,
        skipped: new Map(),
        errors: [],
        meta: {
          status: 'skipped',
          reason: withEmbedding.length < 2 ? 'not_enough_embeddings' : 'embedding_dedup_disabled',
        },
      };
    }

    const skipped = new Map<string, string>();
    const kept: ContentItem[] = [];
    for (const item of items) {
      if (!item.embedding) {
        kept.push(item);
        continue;
      }
      const duplicate = kept.find((candidate) =>
        candidate.embedding && cosineSimilarity(candidate.embedding, item.embedding!) >= context.config.dedup.embeddingThreshold,
      );
      if (duplicate) {
        skipped.set(item.id, `duplicate_embedding:${duplicate.id}`);
      } else {
        kept.push(item);
      }
    }

    return { items: kept, skipped, errors: [] };
  }

  private async stageSummarize(items: ContentItem[], _context: PipelineContext): Promise<StageOutput> {
    // 首版简化：截取前 N 字符作为摘要
    const maxLen = this.config.summary.maxLength;
    const summarized = items.map((item) => ({
      ...item,
      summary: item.summary ?? (item.content.length > maxLen
        ? item.content.slice(0, maxLen) + '...'
        : item.content),
    }));
    return { items: summarized, skipped: new Map(), errors: [] };
  }

  private async stageExtractEntities(items: ContentItem[], _context: PipelineContext): Promise<StageOutput> {
    // 首版：使用 content 中已有的 entities，无则留空
    const processed = items.map((item) => ({
      ...item,
      entities: item.entities ?? [],
    }));
    return { items: processed, skipped: new Map(), errors: [] };
  }

  private async stageMatchMemory(items: ContentItem[], context: PipelineContext): Promise<StageOutput> {
    // 将内容纳入记忆系统
    for (const item of items) {
      context.memory.ingestContent(item);
    }
    // 自动发现 Topic + 生成洞察
    context.memory.autoDiscoverTopics();
    await context.memory.generateBatchInsightsAsync();
    return { items, skipped: new Map(), errors: [] };
  }

  private async stageGenerateRecommendation(items: ContentItem[], context: PipelineContext): Promise<StageOutput & { recommendations: Recommendation[] }> {
    const recommendations = await context.memory.generateRecommendationsAsync({
      contents: items,
      maxCount: context.config.recommendation.maxPerRun,
      minScore: context.config.recommendation.minScore,
      defaultStyle: context.config.recommendation.defaultReasonStyle as ReasonStyle,
      sourcePreferences: context.sourcePreferences,
      algorithmPreferences: context.algorithmPreferences,
    });

    return { items, skipped: new Map(), errors: [], recommendations };
  }

  private async stagePush(items: ContentItem[], context: PipelineContext): Promise<StageOutput> {
    return {
      items,
      skipped: new Map(),
      errors: [],
      meta: {
        status: 'skipped',
        reason: 'push_notifier_not_attached',
        recommendationCount: context.recommendations.length,
      },
    };
  }

  /** 重置去重缓存 */
  resetDedupCache(): void {
    this.seenUrls.clear();
    this.seenSimhashes.clear();
  }
}

/** URL 标准化 (去尾斜杠、fragment、query 排序等) */
function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return url;
  }
}

function toSourcePreferenceMap(
  sources: ContentSource[] | undefined,
): Map<string, Pick<ContentSource, 'enabled' | 'qualityScore' | 'userWeight'>> | undefined {
  if (!sources || sources.length === 0) return undefined;
  return new Map(sources.map((source) => [
    source.id,
    {
      enabled: source.enabled,
      qualityScore: source.qualityScore,
      userWeight: source.userWeight,
    },
  ]));
}

function mergePipelineConfig(config?: Partial<PipelineConfig>): PipelineConfig {
  return {
    dedup: { ...DEFAULT_CONFIG.dedup, ...config?.dedup },
    summary: { ...DEFAULT_CONFIG.summary, ...config?.summary },
    recommendation: {
      ...DEFAULT_CONFIG.recommendation,
      ...config?.recommendation,
      algorithm: {
        ...DEFAULT_CONFIG.recommendation.algorithm,
        ...config?.recommendation?.algorithm,
      },
    },
    schedule: { ...DEFAULT_CONFIG.schedule, ...config?.schedule },
  };
}

function mergeSourcePreferences(existingSources: ContentSource[], channels: AIHOTChannel[]): ContentSource[] {
  if (channels.length === 0) return existingSources;
  const byId = new Map(existingSources.map((source) => [source.id, source]));

  for (const channel of channels) {
    if (!byId.has(channel.id)) {
      byId.set(channel.id, channelToContentSource(channel));
    }
  }

  return [...byId.values()];
}

function channelToContentSource(channel: AIHOTChannel): ContentSource {
  return {
    id: channel.id,
    pluginName: 'aihot-api',
    displayName: channel.displayName,
    sourceType: channel.sourceType,
    description: `AIHOT channel discovered from ${channel.itemCount} item${channel.itemCount === 1 ? '' : 's'} in the latest sync.`,
    feedUrl: 'https://aihot.virxact.com/api/public/items',
    refreshIntervalMs: 3600000,
    lastFetchedAt: channel.latestPublishedAt,
    qualityScore: defaultQualityScore(channel.sourceType),
    enabled: true,
    userWeight: 1,
  };
}

function defaultQualityScore(sourceType: ContentSource['sourceType']): number {
  if (sourceType === 'rss') return 0.82;
  if (sourceType === 'web') return 0.76;
  return 0.8;
}

function toFetchResult(items: ContentItem[], sourceId: string, hasMore: boolean): FetchResult {
  return {
    success: true,
    items,
    meta: {
      sourceId,
      fetchedAt: new Date().toISOString(),
      newCount: items.length,
      dedupedCount: items.length,
      hasMore,
    },
  };
}

function mapAIHOTDaily(daily: AIHOTDailyResponse): ContentItem[] {
  const sectionItems = daily.sections.flatMap((section) =>
    section.items.map((item) => ({
      id: stableId(`aihot-daily:${daily.date}:${section.label}:${item.sourceUrl}:${item.title}`),
      title: item.title,
      content: item.summary,
      summary: item.summary,
      url: item.sourceUrl,
      sourceId: 'aihot',
      sourceType: 'api' as const,
      contentType: 'article' as const,
      meta: {
        author: item.sourceName,
        publishedAt: daily.generatedAt,
        language: 'zh',
        categories: ['daily', section.label],
      },
      fetchedAt: new Date().toISOString(),
      entities: [],
      isRead: false,
    })),
  );

  const flashes = daily.flashes.map((flash) => ({
    id: stableId(`aihot-flash:${daily.date}:${flash.sourceUrl}:${flash.title}`),
    title: flash.title,
    content: flash.title,
    summary: flash.title,
    url: flash.sourceUrl,
    sourceId: 'aihot',
    sourceType: 'api' as const,
    contentType: 'article' as const,
    meta: {
      author: flash.sourceName,
      publishedAt: flash.publishedAt,
      language: 'zh',
      categories: ['daily', 'flash'],
    },
    fetchedAt: new Date().toISOString(),
    entities: [],
    isRead: false,
  }));

  return [...sectionItems, ...flashes];
}

function stableId(value: string): string {
  return createHash('sha1').update(value).digest('hex');
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dot / denominator;
}
