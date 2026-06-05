import { describe, expect, it } from 'vitest';
import type { AlgorithmPreferences, ContentItem, Recommendation, SemanticEntity } from '@openclaude/shared';
import {
  buildEntityAffinityMap,
  filterAndSortRecommendationsForView,
} from '../server/recommendation-ranking.js';

const NOW = Date.parse('2026-06-05T12:00:00.000Z');
const BASE_PREFS: AlgorithmPreferences = {
  mode: 'adjust',
  freshnessWindowHours: 72,
  staleScoreThreshold: 0.62,
  maxStalePerRun: 5,
  focusKeywords: [],
  excludeKeywords: [],
  explorationRatio: 0.3,
};

describe('recommendation ranking helper', () => {
  it('sorts briefing by published time without changing scores', () => {
    const older = content({ id: 'older', publishedAt: '2026-06-05T08:00:00.000Z' });
    const newer = content({ id: 'newer', publishedAt: '2026-06-05T11:00:00.000Z' });
    const recommendations = [
      recommendation({ contentId: 'older', score: 0.9 }),
      recommendation({ contentId: 'newer', score: 0.4 }),
    ];

    const ranked = filterAndSortRecommendationsForView({
      recommendations,
      contents: new Map([older, newer].map((item) => [item.id, item])),
      view: 'briefing',
      preferences: BASE_PREFS,
      nowMs: NOW,
    });

    expect(ranked.map((rec) => rec.contentId)).toEqual(['newer', 'older']);
    expect(ranked.find((rec) => rec.contentId === 'older')?.score).toBe(0.9);
  });

  it('uses exploration ratio to lift fresh unknown-entity content', () => {
    const familiar = content({
      id: 'familiar',
      title: 'Claude MCP agent architecture',
      publishedAt: '2026-06-05T02:00:00.000Z',
      entities: [{ name: 'Claude', type: 'tech', confidence: 0.9 }],
    });
    const unknown = content({
      id: 'unknown',
      title: 'New multimodal research direction',
      publishedAt: '2026-06-05T11:30:00.000Z',
      entities: [{ name: 'NovelEntity', type: 'concept', confidence: 0.8 }],
    });
    const recommendations = [
      recommendation({ contentId: 'familiar', score: 0.8 }),
      recommendation({ contentId: 'unknown', score: 0.7 }),
    ];
    const contents = new Map([familiar, unknown].map((item) => [item.id, item]));
    const entityAffinities = buildEntityAffinityMap([
      semanticEntity({ name: 'Claude', userAffinity: 0.9 }),
    ]);

    const fitLike = filterAndSortRecommendationsForView({
      recommendations,
      contents,
      view: 'explore',
      preferences: { ...BASE_PREFS, explorationRatio: 0 },
      entityAffinities,
      nowMs: NOW,
    });
    const exploratory = filterAndSortRecommendationsForView({
      recommendations,
      contents,
      view: 'explore',
      preferences: { ...BASE_PREFS, explorationRatio: 0.8 },
      entityAffinities,
      nowMs: NOW,
    });

    expect(fitLike.map((rec) => rec.contentId)).toEqual(['familiar', 'unknown']);
    expect(exploratory.map((rec) => rec.contentId)).toEqual(['unknown', 'familiar']);
  });
});

function content(overrides: {
  id: string;
  title?: string;
  publishedAt: string;
  entities?: ContentItem['entities'];
}): ContentItem {
  return {
    id: overrides.id,
    title: overrides.title ?? overrides.id,
    content: overrides.title ?? overrides.id,
    summary: overrides.title ?? overrides.id,
    url: `https://example.com/${overrides.id}`,
    sourceId: 'source',
    sourceType: 'api',
    contentType: 'article',
    meta: {
      author: 'Source',
      publishedAt: overrides.publishedAt,
      language: 'en',
      categories: ['demo'],
    },
    fetchedAt: overrides.publishedAt,
    entities: overrides.entities,
    isRead: false,
  };
}

function recommendation(overrides: { contentId: string; score: number }): Recommendation {
  return {
    id: `rec-${overrides.contentId}`,
    contentId: overrides.contentId,
    score: overrides.score,
    personalReason: '',
    expertReason: '',
    activeStyle: 'personal',
    evidence: {
      episodicEntryIds: [],
      semanticEntityIds: [],
      generativeInsightIds: [],
    },
    recommendedAt: '2026-06-05T12:00:00.000Z',
    hasFeedback: false,
  };
}

function semanticEntity(overrides: { name: string; userAffinity: number }): SemanticEntity {
  return {
    id: `entity-${overrides.name}`,
    name: overrides.name,
    type: 'tech',
    frequency: 1,
    lastSeenAt: '2026-06-05T12:00:00.000Z',
    userAffinity: overrides.userAffinity,
    contentIds: [],
  };
}
