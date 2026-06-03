import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import actionRoutes from '../server/routes/actions.js';
import type { ContentItem, ContentSource, Recommendation } from '@openclaude/shared';

describe('action routes', () => {
  it('records article opens without consuming feedback controls', async () => {
    const state = createState();
    const app = new Hono().route('/api/actions', actionRoutes(state as unknown as Parameters<typeof actionRoutes>[0]));

    const res = await app.request('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recommendationId: 'rec-1', contentId: 'content-1', action: 'click' }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ feedback: null });
    expect(state.memory.recordAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'read' }));
    expect(state.storage.markAsRead).toHaveBeenCalledWith('content-1');
    expect(state.storage.markRecommendationFeedback).not.toHaveBeenCalled();
    expect(state.storage.updateContentSource).not.toHaveBeenCalled();
    expect(state.latestRecommendations[0].hasFeedback).toBe(false);
  });

  it('marks recommendations only for explicit feedback', async () => {
    const state = createState();
    const app = new Hono().route('/api/actions', actionRoutes(state as unknown as Parameters<typeof actionRoutes>[0]));

    const res = await app.request('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recommendationId: 'rec-1', contentId: 'content-1', rating: 'positive' }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ feedback: { rating: 'positive' } });
    expect(state.memory.recordAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'save' }));
    expect(state.storage.markRecommendationFeedback).toHaveBeenCalledWith('rec-1', expect.objectContaining({
      rating: 'positive',
      recommendationId: 'rec-1',
    }));
    expect(state.storage.updateContentSource).toHaveBeenCalledTimes(1);
    const [sourceId, updates] = state.storage.updateContentSource.mock.calls[0];
    expect(sourceId).toBe('source-1');
    expect(updates.qualityScore).toBeCloseTo(0.83);
    expect(updates.userWeight).toBeCloseTo(1.05);
    expect(state.latestRecommendations[0].hasFeedback).toBe(true);
  });
});

function createState() {
  const source = contentSource();
  const recommendation = rec();

  return {
    memory: {
      recordAction: vi.fn(() => ({
        count: 1,
        sideEffects: ['episodic:entry-1'],
        entry: { id: 'entry-1', contentId: 'content-1', action: 'read' },
      })),
      persistSemanticState: vi.fn(),
      semantic: {
        getEntityByName: vi.fn(),
        updateAffinity: vi.fn(),
        getEntity: vi.fn(),
        listTopics: vi.fn(() => []),
        updateTopicInterest: vi.fn(),
      },
    },
    storage: {
      getContent: vi.fn(async (id: string) => id === 'content-1' ? content() : undefined),
      saveEpisodicEntry: vi.fn(),
      getRecommendations: vi.fn(async () => [recommendation]),
      markRecommendationFeedback: vi.fn(),
      markAsRead: vi.fn(),
      getContentSource: vi.fn(async (id: string) => id === 'source-1' ? source : undefined),
      updateContentSource: vi.fn(),
    },
    latestRecommendations: [recommendation],
    latestItems: [content()],
  };
}

function content(): ContentItem {
  return {
    id: 'content-1',
    title: 'Item',
    content: 'Article body',
    url: 'https://example.com/item',
    sourceId: 'source-1',
    sourceType: 'api',
    contentType: 'article',
    meta: {},
    fetchedAt: '2026-05-31T00:00:00.000Z',
    isRead: false,
  };
}

function rec(): Recommendation {
  return {
    id: 'rec-1',
    contentId: 'content-1',
    score: 0.8,
    personalReason: 'Personal reason',
    expertReason: 'Expert reason',
    activeStyle: 'personal',
    evidence: {
      episodicEntryIds: [],
      semanticEntityIds: [],
      generativeInsightIds: [],
    },
    recommendedAt: '2026-05-31T00:00:00.000Z',
    hasFeedback: false,
  };
}

function contentSource(): ContentSource {
  return {
    id: 'source-1',
    pluginName: 'aihot-api',
    displayName: 'Source',
    sourceType: 'api',
    description: '',
    feedUrl: 'https://example.com/feed',
    refreshIntervalMs: 43200000,
    qualityScore: 0.8,
    enabled: true,
    userWeight: 1,
  };
}
