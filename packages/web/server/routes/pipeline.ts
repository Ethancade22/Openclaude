import { Hono } from 'hono';
import type { MemoryManager } from '@openclaude/memory';
import type { AIHOTCategory, AIHOTChannel, PipelineEngine } from '@openclaude/pipeline';
import type { IStorage } from '@openclaude/storage';
import type {
  ContentItem,
  ContentSource,
  FetchResult,
  PipelineStats,
  Recommendation,
  AlgorithmPreferences,
  PipelineRunPlan,
  UserPreferenceProfile,
} from '@openclaude/shared';
import { loadAlgorithmPreferences, normalizeAlgorithmPreferences } from './algorithm.js';
import { loadUserPreferenceProfile } from './preferences.js';
import { randomUUID } from 'node:crypto';

export interface PipelineState {
  memory: MemoryManager;
  pipeline: PipelineEngine;
  storage: IStorage;
  latestRecommendations: Recommendation[];
  latestItems: ContentItem[];
  preferenceRootDir?: string;
}

interface PipelineRunRequest {
  source?: 'aihot' | 'mock';
  mode?: 'selected' | 'all' | 'search' | 'daily';
  category?: AIHOTCategory;
  query?: string;
  take?: number;
  date?: string;
  fullSync?: boolean;
  pageSize?: number;
  maxPages?: number;
  syncChannels?: boolean;
  algorithmPreferences?: AlgorithmPreferences;
}

export default function pipelineRoutes(state: PipelineState): Hono {
  const router = new Hono();

  const getExistingUrls = (urls: string[]) => state.storage.getExistingUrls(urls);

  router.post('/run', async (c) => {
    try {
      const body: PipelineRunRequest = await c.req.json<PipelineRunRequest>().catch(() => ({} as PipelineRunRequest));
      const sourcePreferences = await state.storage.listContentSources();
      const preferenceProfile = await loadUserPreferenceProfile(state.preferenceRootDir);
      const algorithmPreferences = body.algorithmPreferences
        ? mergeAlgorithmPreferencesWithProfile(normalizeAlgorithmPreferences(body.algorithmPreferences), preferenceProfile)
        : mergeAlgorithmPreferencesWithProfile(await loadAlgorithmPreferences(state.storage), preferenceProfile);
      const mode = body.mode ?? (body.fullSync ? 'all' : body.query ? 'search' : 'selected');
      const result = body.source === 'mock'
        ? await runMockPipeline(state, sourcePreferences, algorithmPreferences)
        : await state.pipeline.runFromAIHOT({
            mode,
            category: body.category,
            query: body.query?.trim() || undefined,
            take: clampTake(body.take),
            date: body.date?.trim() || undefined,
            fullSync: body.fullSync ?? false,
            pageSize: clampPageSize(body.pageSize),
            maxPages: clampMaxPages(body.maxPages),
            syncChannels: body.syncChannels ?? true,
            sourcePreferences,
            algorithmPreferences,
            getExistingUrls,
          });

      await persistPipelineResult(state, result);
      return c.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pipeline run failed';
      console.error('[pipeline/run] FAILED:', message);
      return c.json({ error: message }, 500);
    }
  });

  router.post('/plan', async (c) => {
    try {
      const body: PipelineRunRequest = await c.req.json<PipelineRunRequest>().catch(() => ({} as PipelineRunRequest));
      const preferenceProfile = await loadUserPreferenceProfile(state.preferenceRootDir);
      const algorithmPreferences = body.algorithmPreferences
        ? mergeAlgorithmPreferencesWithProfile(normalizeAlgorithmPreferences(body.algorithmPreferences), preferenceProfile)
        : mergeAlgorithmPreferencesWithProfile(await loadAlgorithmPreferences(state.storage), preferenceProfile);
      const plan = createPipelineRunPlan(body, algorithmPreferences, preferenceProfile);
      return c.json(plan);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pipeline plan failed';
      return c.json({ error: message }, 500);
    }
  });

  router.post('/run-mock', async (c) => {
    try {
      const preferenceProfile = await loadUserPreferenceProfile(state.preferenceRootDir);
      const result = await runMockPipeline(
        state,
        await state.storage.listContentSources(),
        mergeAlgorithmPreferencesWithProfile(await loadAlgorithmPreferences(state.storage), preferenceProfile),
      );
      await persistPipelineResult(state, result);
      return c.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Mock pipeline run failed';
      return c.json({ error: message }, 500);
    }
  });

  router.get('/stats', async (c) => {
    const stats = state.pipeline.getStats() ?? await state.storage.getLatestPipelineStats();
    return c.json(stats ?? emptyStats());
  });

  router.get('/runs', async (c) => {
    const limit = Number(c.req.query('limit') ?? 20);
    const runs = await state.storage.listPipelineStats(Math.min(Math.max(limit, 1), 100));
    return c.json({ runs });
  });

  router.post('/backfill', async (c) => {
    try {
      const sourcePreferences = await state.storage.listContentSources();
      const preferenceProfile = await loadUserPreferenceProfile(state.preferenceRootDir);
      const algorithmPreferences = mergeAlgorithmPreferencesWithProfile(
        await loadAlgorithmPreferences(state.storage),
        preferenceProfile,
      );
      const result = await state.pipeline.runFromAIHOT({
        mode: 'all',
        fullSync: true,
        pageSize: 100,
        syncChannels: true,
        sourcePreferences,
        algorithmPreferences,
        getExistingUrls,
      });

      await persistPipelineResult(state, result);
      return c.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Backfill failed';
      console.error('[pipeline/backfill] FAILED:', message);
      return c.json({ error: message }, 500);
    }
  });

  return router;
}

export function mergeAlgorithmPreferencesWithProfile(
  preferences: AlgorithmPreferences,
  profile: UserPreferenceProfile,
): AlgorithmPreferences {
  if (preferences.mode === 'off') return preferences;
  return {
    ...preferences,
    focusKeywords: unique([...profile.focusKeywords, ...preferences.focusKeywords]),
    excludeKeywords: unique([...profile.excludeKeywords, ...preferences.excludeKeywords]),
  };
}

function createPipelineRunPlan(
  request: PipelineRunRequest,
  algorithmPreferences: AlgorithmPreferences,
  preferenceProfile: UserPreferenceProfile,
): PipelineRunPlan {
  const source = request.source ?? 'aihot';
  const mode = request.mode ?? (request.fullSync ? 'all' : request.query ? 'search' : 'selected');
  const take = clampTake(request.take);
  const options: PipelineRunPlan['options'] = {
    source,
    mode,
    category: request.category,
    query: request.query?.trim() || undefined,
    take,
    date: request.date?.trim() || undefined,
    fullSync: request.fullSync ?? false,
    pageSize: clampPageSize(request.pageSize),
    maxPages: clampMaxPages(request.maxPages),
    syncChannels: request.syncChannels ?? true,
  };

  return {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    options,
    algorithmPreferences,
    preferenceProfile,
    summary: `Plan ${mode} run with ${algorithmPreferences.mode} algorithm and ${algorithmPreferences.freshnessWindowHours}h freshness window.`,
    steps: [
      source === 'mock' ? 'Use local mock content without external fetch.' : `Fetch AIHOT ${mode} content.`,
      'Clean content and remove duplicate URLs, SimHash matches, and embedding duplicates when available.',
      'Summarize content and extract entities for memory matching.',
      algorithmPreferences.mode === 'off'
        ? 'Sort fresh enabled-source content by publishedAt without personalization.'
        : 'Score content with memory, source preferences, OPENCLAUDE.md keywords, and algorithm settings.',
      'Persist processed content, recommendations, semantic memory, source metadata, and pipeline stats after execution.',
    ],
    filters: [
      `Freshness window: ${algorithmPreferences.freshnessWindowHours} hours.`,
      algorithmPreferences.mode === 'off'
        ? 'Algorithm off: ignore personalization and stale high-score exceptions.'
        : `Stale exception: score >= ${algorithmPreferences.staleScoreThreshold}, max ${algorithmPreferences.maxStalePerRun}.`,
      algorithmPreferences.focusKeywords.length > 0
        ? `Focus keywords: ${algorithmPreferences.focusKeywords.join(', ')}.`
        : 'No focus keywords configured.',
      algorithmPreferences.excludeKeywords.length > 0
        ? `Exclude keywords: ${algorithmPreferences.excludeKeywords.join(', ')}.`
        : 'No exclude keywords configured.',
    ],
    risks: [
      preferenceProfile.exists ? 'OPENCLAUDE.md preferences will affect adjust/define scoring.' : 'OPENCLAUDE.md is missing; only stored algorithm preferences apply.',
      source === 'aihot' ? 'AIHOT availability and source publishedAt metadata affect freshness.' : 'Mock run uses local demo content only.',
    ],
  };
}

async function runMockPipeline(
  state: PipelineState,
  sourcePreferences: ContentSource[] = [],
  algorithmPreferences?: AlgorithmPreferences,
): Promise<{ recommendations: Recommendation[]; stats: PipelineStats; items: ContentItem[] }> {
  state.pipeline.resetDedupCache();
  const mockItems = createMockContents();
  const fetchResult: FetchResult = {
    success: true,
    items: mockItems,
    meta: {
      sourceId: 'mock',
      fetchedAt: new Date().toISOString(),
      newCount: mockItems.length,
      dedupedCount: mockItems.length,
      hasMore: false,
    },
  };
  return state.pipeline.run([fetchResult], { sourcePreferences, algorithmPreferences });
}

export async function persistPipelineResult(
  state: PipelineState,
  result: { recommendations: Recommendation[]; stats: PipelineStats; items: ContentItem[]; channels?: AIHOTChannel[] },
): Promise<void> {
  const existingRecIds = new Set(state.latestRecommendations.map((r) => r.id));
  const newRecs = result.recommendations.filter((r) => !existingRecIds.has(r.id));
  state.latestRecommendations = [...state.latestRecommendations, ...newRecs];

  const existingItemIds = new Set(state.latestItems.map((i) => i.id));
  const newItems = result.items.filter((i) => !existingItemIds.has(i.id));
  state.latestItems = [...state.latestItems, ...newItems];
  await state.memory.persistContent(result.items);
  await state.memory.persistRecommendations(result.recommendations);
  await state.memory.persistSemanticState();
  await state.storage.savePipelineStats(result.stats);
  await upsertAIHOTChannels(state.storage, result.channels ?? []);

  const sourceIds = new Set(result.items.map((item) => item.sourceId));
  for (const sourceId of sourceIds) {
    const source = await state.storage.getContentSource(sourceId);
    if (source) {
      await state.storage.updateContentSource(sourceId, { lastFetchedAt: new Date().toISOString() });
    }
  }
}

function clampTake(value: number | undefined): number {
  if (!value || Number.isNaN(value)) return 50;
  return Math.min(Math.max(Math.floor(value), 1), 100);
}

function clampPageSize(value: number | undefined): number | undefined {
  if (!value || Number.isNaN(value)) return undefined;
  return Math.min(Math.max(Math.floor(value), 1), 100);
}

function clampMaxPages(value: number | undefined): number | undefined {
  if (!value || Number.isNaN(value)) return undefined;
  return Math.min(Math.max(Math.floor(value), 1), 100);
}

async function upsertAIHOTChannels(storage: IStorage, channels: AIHOTChannel[]): Promise<void> {
  const fetchedAt = new Date().toISOString();
  for (const channel of channels) {
    const existing = await storage.getContentSource(channel.id);
    await storage.saveContentSource({
      id: channel.id,
      pluginName: 'aihot-api',
      displayName: channel.displayName,
      sourceType: channel.sourceType,
      description: `AIHOT channel discovered from ${channel.itemCount} item${channel.itemCount === 1 ? '' : 's'} in the latest sync.`,
      feedUrl: 'https://aihot.virxact.com/api/public/items',
      refreshIntervalMs: existing?.refreshIntervalMs ?? 3600000,
      lastFetchedAt: fetchedAt,
      qualityScore: existing?.qualityScore ?? defaultQualityScore(channel.sourceType),
      enabled: existing?.enabled ?? true,
      userWeight: existing?.userWeight ?? 1,
    });
  }
}

function defaultQualityScore(sourceType: ContentSource['sourceType']): number {
  if (sourceType === 'rss') return 0.82;
  if (sourceType === 'web') return 0.76;
  return 0.8;
}

function unique(items: string[]): string[] {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))];
}

function emptyStats(): PipelineStats {
  const now = new Date().toISOString();
  return {
    runId: '',
    triggeredAt: now,
    completedAt: now,
    isRunning: false,
    stages: [],
    totalInput: 0,
    totalOutput: 0,
  };
}

function createMockContents(): ContentItem[] {
  const now = new Date().toISOString();
  const mockData: Array<{
    title: string;
    content: string;
    url: string;
    categories: string[];
    author: string;
    entities: Array<{ name: string; type: 'person' | 'org' | 'tech' | 'concept' }>;
  }> = [
    {
      title: 'Rust async runtime work lands in the local-first stack',
      content: 'A new async runtime design improves IO scheduling and memory behavior for local-first agents. It keeps compatibility with the tokio ecosystem while making structured concurrency easier to inspect.',
      url: 'https://example.com/rust-2026-async',
      categories: ['ai-products'],
      author: 'Protocol Weekly',
      entities: [
        { name: 'Rust', type: 'tech' },
        { name: 'tokio', type: 'tech' },
        { name: 'Agent', type: 'concept' },
      ],
    },
    {
      title: 'OpenAI agent tooling shifts toward observable tool calls',
      content: 'New agent runtime patterns emphasize traceable tool calls, replayable sessions, and clearer state transitions. The change matters for teams building reliable local assistants.',
      url: 'https://example.com/openai-agent-observability',
      categories: ['ai-products'],
      author: 'AI Systems Review',
      entities: [
        { name: 'OpenAI', type: 'org' },
        { name: 'Agent', type: 'concept' },
      ],
    },
    {
      title: 'DeepSeek MoE notes highlight efficient recommendation reasoning',
      content: 'DeepSeek published notes on routing and expert balancing. The ideas are relevant for low-cost recommendation reasoning inside personal knowledge agents.',
      url: 'https://example.com/deepseek-moe-routing',
      categories: ['ai-models'],
      author: 'Model Notes',
      entities: [
        { name: 'DeepSeek', type: 'org' },
        { name: 'MoE', type: 'tech' },
      ],
    },
    {
      title: 'MCP servers become the default content-source boundary',
      content: 'More teams are wrapping RSS, search, scraping, and notification features as MCP servers so agents can discover capabilities without bespoke integrations.',
      url: 'https://example.com/mcp-content-source-boundary',
      categories: ['industry'],
      author: 'MCP Radar',
      entities: [
        { name: 'MCP', type: 'tech' },
        { name: 'RSS', type: 'tech' },
      ],
    },
    {
      title: 'SQLite remains the practical default for local agent memory',
      content: 'SQLite keeps showing up in local-first agent designs because it is inspectable, fast enough, and easy to back up. The tradeoff is careful schema and JSON field handling.',
      url: 'https://example.com/sqlite-local-agent-memory',
      categories: ['tip'],
      author: 'Local Stack',
      entities: [
        { name: 'SQLite', type: 'tech' },
        { name: 'local-first', type: 'concept' },
      ],
    },
  ];

  return mockData.map((item, index) => ({
    id: `mock-${index + 1}`,
    title: item.title,
    content: item.content,
    summary: item.content.slice(0, 160),
    url: item.url,
    sourceId: 'mock',
    sourceType: 'api',
    contentType: 'article',
    meta: {
      author: item.author,
      publishedAt: now,
      readingTimeMin: Math.max(1, Math.ceil(item.content.length / 500)),
      language: 'en',
      categories: item.categories,
    },
    fetchedAt: now,
    isRead: false,
    entities: item.entities.map((entity) => ({
      ...entity,
      confidence: 0.9,
    })),
  }));
}
