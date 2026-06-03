import { Hono } from 'hono';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import pipelineRoutes from '../server/routes/pipeline.js';
import type { ContentItem, ContentSource, PipelineStats } from '@openclaude/shared';

describe('pipeline routes', () => {
  it('keeps the ordinary AIHOT run path as selected single-page mode', async () => {
    const state = createState();
    const app = new Hono().route('/api/pipeline', pipelineRoutes(state as unknown as Parameters<typeof pipelineRoutes>[0]));

    await app.request('/api/pipeline/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'aihot' }),
    });

    expect(state.pipeline.runFromAIHOT).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'selected',
      fullSync: false,
      sourcePreferences: expect.any(Array),
      algorithmPreferences: expect.objectContaining({ mode: 'adjust', freshnessWindowHours: 72 }),
    }));
  });

  it('passes full-sync options and registers discovered AIHOT channels', async () => {
    const state = createState();
    const app = new Hono().route('/api/pipeline', pipelineRoutes(state as unknown as Parameters<typeof pipelineRoutes>[0]));

    const res = await app.request('/api/pipeline/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'aihot',
        fullSync: true,
        pageSize: 100,
        maxPages: 2,
      }),
    });

    expect(res.status).toBe(200);
    expect(state.pipeline.runFromAIHOT).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'all',
      fullSync: true,
      pageSize: 100,
      maxPages: 2,
      syncChannels: true,
      algorithmPreferences: expect.objectContaining({ mode: 'adjust' }),
    }));
    expect(await state.storage.getContentSource('aihot-src-test')).toMatchObject({
      id: 'aihot-src-test',
      displayName: 'AIHOT Test Channel',
      enabled: true,
      userWeight: 1,
    });
  });

  it('creates a pipeline plan without fetching AIHOT content', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'openclaude-plan-'));
    await writeFile(join(rootDir, 'OPENCLAUDE.md'), [
      '## 我关注',
      '- Claude',
      '## 我不想看',
      '- 招聘',
    ].join('\n'), 'utf8');

    try {
      const state = createState({ preferenceRootDir: rootDir });
      const app = new Hono().route('/api/pipeline', pipelineRoutes(state as unknown as Parameters<typeof pipelineRoutes>[0]));

      const res = await app.request('/api/pipeline/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'aihot', mode: 'selected', take: 20 }),
      });
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(state.pipeline.runFromAIHOT).not.toHaveBeenCalled();
      expect(body.options).toMatchObject({ source: 'aihot', mode: 'selected', take: 20 });
      expect(body.algorithmPreferences).toMatchObject({ mode: 'adjust', freshnessWindowHours: 72 });
      expect(body.algorithmPreferences.focusKeywords).toContain('Claude');
      expect(body.algorithmPreferences.excludeKeywords).toContain('招聘');
      expect(body.steps.length).toBeGreaterThan(0);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });
});

function createState(options: { preferenceRootDir?: string } = {}) {
  const sourceMap = new Map<string, ContentSource>([
    ['aihot', source({ id: 'aihot', displayName: 'AIHOT Public Feed' })],
  ]);
  const pipelineResult = {
    recommendations: [],
    stats: stats(),
    items: [content()],
    channels: [{
      id: 'aihot-src-test',
      sourceName: 'AIHOT Test Channel',
      displayName: 'AIHOT Test Channel',
      sourceType: 'rss' as const,
      itemCount: 2,
    }],
  };

  return {
    memory: {
      persistContent: vi.fn(),
      persistRecommendations: vi.fn(),
      persistSemanticState: vi.fn(),
    },
    pipeline: {
      runFromAIHOT: vi.fn().mockResolvedValue(pipelineResult),
      resetDedupCache: vi.fn(),
    },
    storage: {
      listContentSources: vi.fn(async () => [...sourceMap.values()]),
      getContentSource: vi.fn(async (id: string) => sourceMap.get(id)),
      saveContentSource: vi.fn(async (item: ContentSource) => {
        sourceMap.set(item.id, item);
      }),
      getConfig: vi.fn(async () => undefined),
      setConfig: vi.fn(),
      updateContentSource: vi.fn(async (id: string, updates: Partial<ContentSource>) => {
        const current = sourceMap.get(id);
        if (current) sourceMap.set(id, { ...current, ...updates });
      }),
      savePipelineStats: vi.fn(),
    },
    latestRecommendations: [],
    latestItems: [],
    preferenceRootDir: options.preferenceRootDir,
  };
}

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    id: 'source',
    pluginName: 'aihot-api',
    displayName: 'Source',
    sourceType: 'api',
    description: '',
    feedUrl: 'https://aihot.virxact.com/api/public/items',
    refreshIntervalMs: 3600000,
    qualityScore: 0.8,
    enabled: true,
    userWeight: 1,
    ...overrides,
  };
}

function content(): ContentItem {
  return {
    id: 'content-1',
    title: 'AIHOT item',
    content: 'AIHOT content',
    url: 'https://example.com/aihot',
    sourceId: 'aihot-src-test',
    sourceType: 'rss',
    contentType: 'article',
    meta: { author: 'AIHOT Test Channel' },
    fetchedAt: new Date().toISOString(),
    isRead: false,
  };
}

function stats(): PipelineStats {
  const now = new Date().toISOString();
  return {
    runId: 'run-1',
    triggeredAt: now,
    completedAt: now,
    isRunning: false,
    stages: [{
      stage: 'fetch',
      inputCount: 1,
      outputCount: 1,
      skippedCount: 0,
      errorCount: 0,
      durationMs: 0,
      meta: {
        pagesFetched: 1,
        channelsDiscovered: 1,
        hasMore: false,
        truncated: false,
      },
    }],
    totalInput: 1,
    totalOutput: 0,
  };
}
