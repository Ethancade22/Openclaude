import { describe, expect, it } from 'vitest';
import { EpisodicMemory, GenerativeMemory, MemoryManager, SemanticMemory } from '@openclaude/memory';
import type { ActionContext, ContentItem, TopicCluster } from '@openclaude/shared';

const context: ActionContext = {
  timeOfDay: 'morning',
  dayType: 'weekday',
  timestamp: '2026-05-15T09:00:00.000Z',
};

function createContent(overrides: Partial<ContentItem> = {}): ContentItem {
  const now = new Date().toISOString();
  return {
    id: 'content-1',
    title: 'Rust Agents',
    content: 'A long article about Rust, Tokio, and agent frameworks.',
    url: 'https://example.com/rust-agents',
    sourceId: 'rss-hn',
    sourceType: 'rss',
    contentType: 'article',
    meta: {
      author: 'OpenClaude',
      publishedAt: now,
      language: 'en',
    },
    fetchedAt: now,
    isRead: false,
    entities: [
      { name: 'Rust', type: 'tech', confidence: 0.95 },
      { name: 'Tokio', type: 'tech', confidence: 0.9 },
    ],
    ...overrides,
  };
}

describe('Episodic Memory', () => {
  it('supports write and getById', () => {
    const memory = new EpisodicMemory();
    const entry = memory.write({
      contentId: 'content-1',
      action: 'read',
      context,
      readDurationSec: 120,
      readProgress: 0.9,
    });

    expect(memory.getById(entry.id)).toEqual(entry);
  });

  it('returns multiple entries by content id', () => {
    const memory = new EpisodicMemory();
    memory.write({ contentId: 'content-1', action: 'view', context });
    memory.write({ contentId: 'content-1', action: 'save', context });

    expect(memory.getByContentId('content-1')).toHaveLength(2);
  });

  it('filters queries by time range and actions', () => {
    const memory = new EpisodicMemory();
    memory.write({ contentId: 'content-1', action: 'read', context });
    memory.write({
      contentId: 'content-2',
      action: 'dismiss',
      context: { ...context, timestamp: '2026-05-16T09:00:00.000Z' },
    });

    expect(memory.query({
      timeRange: {
        from: '2026-05-15T00:00:00.000Z',
        to: '2026-05-15T23:59:59.999Z',
      },
    })).toHaveLength(1);
    expect(memory.query({ actions: ['dismiss'] })).toHaveLength(1);
  });

  it('computes recent stats and content affinity', () => {
    const memory = new EpisodicMemory();
    const recentContext = { ...context, timestamp: new Date().toISOString() };
    memory.write({ contentId: 'content-1', action: 'read', context: recentContext, readDurationSec: 60, readProgress: 1 });
    memory.write({ contentId: 'content-1', action: 'save', context: recentContext });

    const stats = memory.getRecentStats();
    expect(stats.totalActions).toBe(2);
    expect(stats.readCount).toBe(1);
    expect(stats.saveCount).toBe(1);
    expect(memory.getContentAffinity('content-1')).toBeGreaterThan(0.5);
  });
});

describe('Semantic Memory', () => {
  it('adds and retrieves entities with duplicate-name merging', () => {
    const memory = new SemanticMemory();
    const first = memory.addEntity({ name: 'Rust', type: 'tech', contentId: 'content-1' });
    const second = memory.addEntity({ name: 'Rust', type: 'tech', contentId: 'content-2' });

    expect(memory.getEntity(first.id)).toEqual(second);
    expect(second.frequency).toBe(2);
    expect(second.contentIds).toEqual(['content-1', 'content-2']);
  });

  it('imports extracted entities and clamps affinity', () => {
    const memory = new SemanticMemory();
    const imported = memory.importEntities([
      { name: 'SQLite', type: 'tech', confidence: 0.9 },
      { name: 'Local-first', type: 'concept', confidence: 0.8 },
    ], 'content-1');

    memory.updateAffinity(imported[0].id, 10);
    expect(memory.getEntity(imported[0].id)?.userAffinity).toBe(1);
    memory.updateAffinity(imported[0].id, -10);
    expect(memory.getEntity(imported[0].id)?.userAffinity).toBe(0);
  });

  it('handles relations, related entities, topics, and fuzzy search', () => {
    const memory = new SemanticMemory();
    const rust = memory.addEntity({ name: 'Rust', type: 'tech' });
    const tokio = memory.addEntity({ name: 'Tokio', type: 'tech' });
    const relation = memory.addRelation({
      fromEntityId: rust.id,
      toEntityId: tokio.id,
      relationType: 'related_to',
      evidenceContentId: 'content-1',
    });

    const topic = memory.upsertTopic({
      name: 'Rust Ecosystem',
      keywords: ['rust', 'async'],
      entityIds: [rust.id, tokio.id],
    });

    expect(memory.getRelations(rust.id)).toEqual([relation]);
    expect(memory.getRelatedEntities(rust.id)[0].entity.name).toBe('Tokio');
    expect(memory.listTopics()).toEqual([topic]);
    expect(memory.searchEntities('rus')).toMatchObject([{ name: 'Rust' }]);
  });
});

describe('Generative Memory', () => {
  it('generates dual-style recommendation reasons', () => {
    const memory = new GenerativeMemory();
    const reasons = memory.generateRecommendationReasons({
      content: createContent(),
      relatedEpisodic: [],
      relatedEntities: [{
        id: 'entity-1',
        name: 'Rust',
        type: 'tech',
        frequency: 3,
        lastSeenAt: new Date().toISOString(),
        userAffinity: 0.8,
        contentIds: ['content-1'],
      }],
      relatedTopics: [{
        id: 'topic-1',
        name: 'Rust Ecosystem',
        keywords: ['rust'],
        entityIds: ['entity-1'],
        contentIds: ['content-1'],
        userInterest: 0.7,
        trend: 'rising',
      }],
    });

    expect(reasons.personalReason).toContain('Rust');
    expect(reasons.expertReason).toContain('Rust');
  });

  it('generates theme insight and interest prediction', () => {
    const memory = new GenerativeMemory();
    const topic: TopicCluster = {
      id: 'topic-1',
      name: 'Agent Memory',
      keywords: ['memory'],
      entityIds: ['entity-1'],
      contentIds: ['content-1'],
      userInterest: 0.8,
      trend: 'rising',
    };

    const theme = memory.generateThemeInsight({
      topic,
      relatedContents: [createContent()],
      relatedEntities: [{
        id: 'entity-1',
        name: 'Memory',
        type: 'concept',
        frequency: 1,
        lastSeenAt: new Date().toISOString(),
        userAffinity: 0.7,
        contentIds: ['content-1'],
      }],
    });
    const prediction = memory.generateInterestPrediction({
      risingTopics: [topic],
      decliningTopics: [],
    });

    expect(theme.type).toBe('theme_synthesis');
    expect(prediction.type).toBe('interest_prediction');
    expect(memory.getInsights()).toHaveLength(2);
  });

});

describe('MemoryManager', () => {
  it('records actions into episodic and semantic memory', () => {
    const manager = new MemoryManager();
    const result = manager.recordAction({
      content: createContent(),
      action: 'read',
      context,
      readDurationSec: 90,
    });

    expect(result.count).toBe(1);
    expect(manager.episodic.size).toBe(1);
    expect(manager.semantic.getEntityByName('Rust')?.userAffinity).toBeGreaterThan(0.5);
  });

  it('ingests content and creates entity relations', () => {
    const manager = new MemoryManager();
    const result = manager.ingestContent(createContent());
    const rust = manager.semantic.getEntityByName('Rust');

    expect(result.sideEffects).toContain('semantic:2_entities');
    expect(rust).toBeDefined();
    expect(manager.semantic.getRelations(rust!.id)).toHaveLength(1);
  });

  it('generates recommendations and supports export/import', () => {
    const manager = new MemoryManager();
    const content = createContent();
    manager.ingestContent(content);
    const rust = manager.semantic.getEntityByName('Rust')!;
    manager.semantic.updateAffinity(rust.id, 0.4);

    const recommendations = manager.generateRecommendations({
      contents: [content],
      minScore: 0.1,
    });

    expect(recommendations).toHaveLength(1);
    expect(recommendations[0].contentId).toBe(content.id);

    const exported = manager.exportAll();
    const restored = new MemoryManager();
    restored.importAll(exported);

    expect(restored.semantic.getEntityByName('Rust')).toMatchObject({ name: 'Rust' });
  });
});
