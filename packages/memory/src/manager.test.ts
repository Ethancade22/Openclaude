import { describe, expect, it } from 'vitest';
import { MemoryManager } from './manager.js';
import type { ContentItem, ContentSource } from '@openclaude/shared';

describe('MemoryManager source-aware recommendations', () => {
  it('filters disabled sources from recommendations', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const content = testContent({ sourceId: 'aihot-src-disabled' });

    const recs = memory.generateRecommendations({
      contents: [content],
      minScore: 0,
      sourcePreferences: new Map([
        ['aihot-src-disabled', sourcePreference({ id: 'aihot-src-disabled', enabled: false })],
      ]),
    });

    expect(recs).toHaveLength(0);
  });

  it('applies source quality and user weight to recommendation score', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const high = testContent({ id: 'high', url: 'https://example.com/high', sourceId: 'high-source' });
    const low = testContent({ id: 'low', url: 'https://example.com/low', sourceId: 'low-source' });

    const recs = memory.generateRecommendations({
      contents: [low, high],
      minScore: 0,
      sourcePreferences: new Map([
        ['high-source', sourcePreference({ id: 'high-source', qualityScore: 1, userWeight: 2 })],
        ['low-source', sourcePreference({ id: 'low-source', qualityScore: 0, userWeight: 0.1 })],
      ]),
    });

    expect(recs).toHaveLength(2);
    expect(recs[0].contentId).toBe('high');
    expect(recs[0].score).toBeGreaterThan(recs[1].score);
    expect(recs[1].score).toBeLessThan(0.1);
  });
});

describe('MemoryManager algorithm preferences', () => {
  it('keeps fresh content and filters stale low-score content by default', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const fresh = testContent({ id: 'fresh', url: 'https://example.com/fresh' });
    const stale = testContent({
      id: 'stale',
      url: 'https://example.com/stale',
      meta: { author: 'AIHOT', publishedAt: hoursAgo(96), language: 'en' },
    });

    const recs = memory.generateRecommendations({
      contents: [stale, fresh],
      minScore: 0,
      algorithmPreferences: {
        mode: 'adjust',
        freshnessWindowHours: 72,
        staleScoreThreshold: 0.62,
        maxStalePerRun: 5,
        focusKeywords: [],
        excludeKeywords: [],
        explorationRatio: 0.3,
      },
    });

    expect(recs.map((rec) => rec.contentId)).toEqual(['fresh']);
  });

  it('keeps only the highest-scoring stale exceptions up to the configured cap', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const staleItems = Array.from({ length: 7 }, (_, index) => testContent({
      id: `stale-${index}`,
      url: `https://example.com/stale-${index}`,
      sourceId: 'trusted',
      meta: { author: 'AIHOT', publishedAt: hoursAgo(96), language: 'en' },
    }));

    const recs = memory.generateRecommendations({
      contents: staleItems,
      maxCount: 20,
      minScore: 0,
      sourcePreferences: new Map([
        ['trusted', sourcePreference({ id: 'trusted', qualityScore: 1, userWeight: 2 })],
      ]),
      algorithmPreferences: {
        mode: 'adjust',
        freshnessWindowHours: 72,
        staleScoreThreshold: 0.62,
        maxStalePerRun: 5,
        focusKeywords: [],
        excludeKeywords: [],
        explorationRatio: 0.3,
      },
    });

    expect(recs).toHaveLength(5);
    expect(recs.every((rec) => rec.score >= 0.62)).toBe(true);
  });

  it('requires focus keywords and filters exclude keywords in define mode', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const matching = testContent({
      id: 'matching',
      title: 'Claude agents adopt MCP tools',
      url: 'https://example.com/matching',
    });
    const adjacent = testContent({
      id: 'adjacent',
      title: 'General AI product update',
      url: 'https://example.com/adjacent',
    });
    const excluded = testContent({
      id: 'excluded',
      title: 'Claude funding update',
      url: 'https://example.com/excluded',
    });

    const recs = memory.generateRecommendations({
      contents: [adjacent, excluded, matching],
      minScore: 0,
      algorithmPreferences: {
        mode: 'define',
        freshnessWindowHours: 72,
        staleScoreThreshold: 0.62,
        maxStalePerRun: 5,
        focusKeywords: ['Claude', 'MCP'],
        excludeKeywords: ['funding'],
        explorationRatio: 0.3,
      },
    });

    expect(recs.map((rec) => rec.contentId)).toEqual(['matching']);
    expect(recs[0].score).toBeGreaterThan(0.5);
  });

  it('applies keyword boosts and exclusions in adjust mode', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const matching = testContent({
      id: 'matching',
      title: 'Claude agents adopt MCP tools',
      url: 'https://example.com/adjust-matching',
    });
    const adjacent = testContent({
      id: 'adjacent',
      title: 'General AI product update',
      url: 'https://example.com/adjust-adjacent',
    });
    const excluded = testContent({
      id: 'excluded',
      title: 'Claude 招聘 update',
      url: 'https://example.com/adjust-excluded',
    });

    const recs = memory.generateRecommendations({
      contents: [adjacent, excluded, matching],
      minScore: 0,
      algorithmPreferences: {
        mode: 'adjust',
        freshnessWindowHours: 72,
        staleScoreThreshold: 0.62,
        maxStalePerRun: 5,
        focusKeywords: ['Claude', 'MCP'],
        excludeKeywords: ['招聘'],
        explorationRatio: 0.3,
      },
    });

    expect(recs.map((rec) => rec.contentId)).toEqual(['matching', 'adjacent']);
    expect(recs[0].score).toBeGreaterThan(recs[1].score);
  });

  it('orders enabled fresh content chronologically when the algorithm is off', () => {
    const memory = new MemoryManager({ enableLLM: false });
    const older = testContent({
      id: 'older',
      url: 'https://example.com/older',
      meta: { author: 'AIHOT', publishedAt: hoursAgo(12), language: 'en' },
    });
    const newer = testContent({
      id: 'newer',
      url: 'https://example.com/newer',
      meta: { author: 'AIHOT', publishedAt: hoursAgo(1), language: 'en' },
    });
    const stale = testContent({
      id: 'stale',
      url: 'https://example.com/off-stale',
      meta: { author: 'AIHOT', publishedAt: hoursAgo(96), language: 'en' },
    });

    const recs = memory.generateRecommendations({
      contents: [older, stale, newer],
      minScore: 0.9,
      algorithmPreferences: {
        mode: 'off',
        freshnessWindowHours: 72,
        staleScoreThreshold: 0.62,
        maxStalePerRun: 5,
        focusKeywords: [],
        excludeKeywords: [],
        explorationRatio: 0.3,
      },
    });

    expect(recs.map((rec) => rec.contentId)).toEqual(['newer', 'older']);
    expect(recs.every((rec) => rec.score === 0.5)).toBe(true);
  });
});

function testContent(overrides: Partial<ContentItem> = {}): ContentItem {
  const now = new Date().toISOString();
  return {
    id: 'content-1',
    title: 'AIHOT source scoring',
    content: 'A short item about AI agents.',
    summary: 'A short item about AI agents.',
    url: 'https://example.com/source-scoring',
    sourceId: 'aihot-src-default',
    sourceType: 'api',
    contentType: 'article',
    meta: { author: 'AIHOT', publishedAt: now, language: 'en' },
    fetchedAt: now,
    entities: [],
    isRead: false,
    ...overrides,
  };
}

function sourcePreference(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    id: 'source',
    pluginName: 'aihot-api',
    displayName: 'AIHOT Source',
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

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}
