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
    const payload = await res.json();
    expect(payload).toMatchObject({ feedback: null });
    expect(payload.memoryDiff).toBeUndefined();
    expect(state.memory.recordAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'read' }));
    expect(state.storage.markAsRead).toHaveBeenCalledWith('content-1');
    expect(state.storage.upsertUserArticle).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://example.com/item',
      title: 'Item',
    }));
    expect(state.storage.upsertUserArticle.mock.calls[0][0]).not.toHaveProperty('saved');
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
    await expect(res.json()).resolves.toMatchObject({
      feedback: { rating: 'positive' },
      memoryDiff: {
        kind: 'positive_feedback',
        changes: expect.arrayContaining([
          expect.objectContaining({
            scope: 'source',
            metric: 'quality_score',
            target: 'Source',
            before: 0.8,
            after: 0.83,
          }),
          expect.objectContaining({
            scope: 'source',
            metric: 'user_weight',
            target: 'Source',
            before: 1,
            after: 1.05,
          }),
        ]),
      },
    });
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

  it('returns article-only memory diff for save without consuming feedback controls', async () => {
    const state = createState();
    const app = new Hono().route('/api/actions', actionRoutes(state as unknown as Parameters<typeof actionRoutes>[0]));

    const res = await app.request('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recommendationId: 'rec-1', contentId: 'content-1', action: 'save' }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      feedback: null,
      memoryDiff: {
        kind: 'save',
        changes: [
          expect.objectContaining({
            scope: 'article',
            metric: 'saved',
            target: 'Item',
            after: true,
          }),
          expect.objectContaining({
            scope: 'article',
            metric: 'saved_category',
            target: 'Item',
            after: '收藏',
          }),
        ],
      },
    });
    expect(state.storage.upsertUserArticle).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Item',
      saved: true,
      savedCategory: '收藏',
    }));
    expect(state.storage.markRecommendationFeedback).not.toHaveBeenCalled();
    expect(state.latestRecommendations[0].hasFeedback).toBe(false);
  });

  it('supports content drafts for open tracking without recommendation rows', async () => {
    const state = createState();
    const app = new Hono().route('/api/actions', actionRoutes(state as unknown as Parameters<typeof actionRoutes>[0]));

    const res = await app.request('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'click',
        contentDraft: draftPayload(),
      }),
    });

    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload).toMatchObject({ feedback: null });
    expect(payload.memoryDiff).toBeUndefined();
    expect(state.storage.saveContent).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Daily Item',
      url: 'https://example.com/daily',
    }));
    const savedContentId = state.storage.saveContent.mock.calls[0][0].id;
    expect(state.storage.markAsRead).toHaveBeenCalledWith(savedContentId);
    expect(state.storage.upsertUserArticle).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Daily Item',
      contentId: savedContentId,
    }));
    expect(state.storage.markRecommendationFeedback).not.toHaveBeenCalled();
  });

  it.each([
    ['positive' as const, undefined, 'positive_feedback'],
    ['negative' as const, 'not_interested', 'negative_feedback'],
  ])('supports %s feedback for content drafts without marking recommendations', async (rating, dismissReason, diffKind) => {
    const state = createState();
    const app = new Hono().route('/api/actions', actionRoutes(state as unknown as Parameters<typeof actionRoutes>[0]));

    const res = await app.request('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating,
        dismissReason,
        contentDraft: draftPayload(),
      }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      feedback: { rating },
      memoryDiff: { kind: diffKind },
    });
    expect(state.storage.saveContent).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Daily Item',
    }));
    expect(state.storage.markRecommendationFeedback).not.toHaveBeenCalled();
    expect(state.latestRecommendations[0].hasFeedback).toBe(false);
  });

  it('reuses existing content when a draft URL is already stored', async () => {
    const state = createState();
    state.storage.getContentByUrl = vi.fn(async (url: string) => url === 'https://example.com/daily'
      ? {
          ...content(),
          id: 'existing-daily',
          title: 'Existing Daily Item',
          url: 'https://example.com/daily',
        }
      : undefined);
    const app = new Hono().route('/api/actions', actionRoutes(state as unknown as Parameters<typeof actionRoutes>[0]));

    const res = await app.request('/api/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: 'positive',
        contentDraft: draftPayload(),
      }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      feedback: { rating: 'positive', contentId: 'existing-daily' },
      memoryDiff: { kind: 'positive_feedback' },
    });
    expect(state.storage.saveContent).toHaveBeenCalledWith(expect.objectContaining({
      id: 'existing-daily',
      url: 'https://example.com/daily',
      title: 'Daily Item',
    }));
    expect(state.storage.markRecommendationFeedback).not.toHaveBeenCalled();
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
      getContentByUrl: vi.fn(async () => undefined),
      saveContent: vi.fn(),
      saveEpisodicEntry: vi.fn(),
      getRecommendations: vi.fn(async () => [recommendation]),
      markRecommendationFeedback: vi.fn(),
      markAsRead: vi.fn(),
      upsertUserArticle: vi.fn(),
      getContentSource: vi.fn(async (id: string) => id === 'source-1' ? source : undefined),
      updateContentSource: vi.fn(),
    },
    latestRecommendations: [recommendation],
    latestItems: [content()],
  };
}

function draftPayload() {
  return {
    title: 'Daily Item',
    url: 'https://example.com/daily',
    sourceId: 'aihot',
    sourceName: 'AIHOT',
    summary: 'A short summary',
    publishedAt: '2026-06-04T00:00:00.000Z',
    categories: ['daily'],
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
