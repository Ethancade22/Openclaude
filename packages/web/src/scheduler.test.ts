import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startScheduledAIHOTSync } from '../server/scheduler.js';
import type { ContentItem, ContentSource, PipelineStats } from '@openclaude/shared';

describe('scheduled AIHOT sync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs AIHOT sync on the configured interval and persists the result', async () => {
    const state = createState();
    const task = startScheduledAIHOTSync(state as unknown as Parameters<typeof startScheduledAIHOTSync>[0], {
      enabled: true,
      intervalMs: 1000,
      mode: 'selected',
      take: 50,
      logger: silentLogger(),
    });

    await vi.advanceTimersByTimeAsync(1000);

    expect(state.pipeline.runFromAIHOT).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'selected',
      take: 50,
      sourcePreferences: expect.any(Array),
      algorithmPreferences: expect.objectContaining({ mode: 'adjust', freshnessWindowHours: 72 }),
    }));
    expect(state.memory.persistContent).toHaveBeenCalledWith([expect.objectContaining({ id: 'aihot-item' })]);
    expect(state.storage.savePipelineStats).toHaveBeenCalledWith(expect.objectContaining({ runId: 'run-1' }));

    task?.stop();
  });

  it('skips interval ticks while a previous sync is still running', async () => {
    const deferred = createDeferred();
    const state = createState(deferred.promise);
    const task = startScheduledAIHOTSync(state as unknown as Parameters<typeof startScheduledAIHOTSync>[0], {
      enabled: true,
      intervalMs: 1000,
      mode: 'selected',
      take: 50,
      logger: silentLogger(),
    });

    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);

    expect(state.pipeline.runFromAIHOT).toHaveBeenCalledTimes(1);

    deferred.resolve(createPipelineResult());
    await vi.runOnlyPendingTimersAsync();
    task?.stop();
  });
});

function createState(runResult: Promise<ReturnType<typeof createPipelineResult>> = Promise.resolve(createPipelineResult())) {
  const sourceMap = new Map<string, ContentSource>([
    ['aihot', source()],
  ]);

  return {
    memory: {
      persistContent: vi.fn(),
      persistRecommendations: vi.fn(),
      persistSemanticState: vi.fn(),
    },
    pipeline: {
      runFromAIHOT: vi.fn(async () => runResult),
    },
    storage: {
      listContentSources: vi.fn(async () => [...sourceMap.values()]),
      getContentSource: vi.fn(async (id: string) => sourceMap.get(id)),
      updateContentSource: vi.fn(async (id: string, updates: Partial<ContentSource>) => {
        const current = sourceMap.get(id);
        if (current) sourceMap.set(id, { ...current, ...updates });
      }),
      getConfig: vi.fn(async () => undefined),
      saveContentSource: vi.fn(),
      savePipelineStats: vi.fn(),
    },
    latestRecommendations: [],
    latestItems: [],
  };
}

function createPipelineResult(): { recommendations: []; stats: PipelineStats; items: ContentItem[] } {
  return {
    recommendations: [],
    stats: {
      runId: 'run-1',
      triggeredAt: '2026-05-20T00:00:00.000Z',
      completedAt: '2026-05-20T00:00:01.000Z',
      isRunning: false,
      stages: [],
      totalInput: 1,
      totalOutput: 1,
    },
    items: [content()],
  };
}

function createDeferred() {
  let resolve!: (value: ReturnType<typeof createPipelineResult>) => void;
  const promise = new Promise<ReturnType<typeof createPipelineResult>>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function source(): ContentSource {
  return {
    id: 'aihot',
    pluginName: 'aihot-api',
    displayName: 'AIHOT Public Feed',
    sourceType: 'api',
    description: '',
    feedUrl: 'https://aihot.virxact.com/api/public/items',
    refreshIntervalMs: 43200000,
    qualityScore: 0.82,
    enabled: true,
    userWeight: 1,
  };
}

function content(): ContentItem {
  return {
    id: 'aihot-item',
    title: 'AIHOT item',
    content: 'AIHOT content',
    url: 'https://example.com/aihot',
    sourceId: 'aihot',
    sourceType: 'api',
    contentType: 'article',
    meta: {},
    fetchedAt: '2026-05-20T00:00:00.000Z',
    isRead: false,
  };
}

function silentLogger() {
  return {
    error: vi.fn(),
    log: vi.fn(),
    warn: vi.fn(),
  };
}
