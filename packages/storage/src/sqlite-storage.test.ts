import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { SqliteStorage } from './sqlite-storage.js';
import type {
  BrowserReadingEvent,
  ContentItem,
  ContentSource,
  EpisodicEntry,
  GenerativeInsight,
  PipelineStats,
  Recommendation,
  SemanticEntity,
  SemanticRelation,
  TopicCluster,
  UserFeedback,
  LLMUsageRecord,
} from '@openclaude/shared';

let storage: SqliteStorage | undefined;
let tempDir: string | undefined;

async function createStorage(): Promise<SqliteStorage> {
  tempDir = mkdtempSync(join(tmpdir(), 'openclaude-storage-'));
  storage = new SqliteStorage(join(tempDir, 'test.db'));
  await storage.init();
  return storage;
}

afterEach(() => {
  storage?.close();
  storage = undefined;
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

function testContent(overrides: Partial<ContentItem> = {}): ContentItem {
  const now = new Date().toISOString();
  return {
    id: 'content-1',
    title: 'SQLite Storage Test',
    content: 'Content about SQLite, Rust, and local-first agents.',
    summary: 'Content summary',
    url: 'https://example.com/storage-test',
    sourceId: 'rss-hn',
    sourceType: 'rss',
    contentType: 'article',
    meta: {
      author: 'OpenClaude',
      publishedAt: now,
      language: 'en',
      categories: ['storage', 'agent'],
    },
    fetchedAt: now,
    simhash: 'abc123',
    embedding: [0.1, 0.2, 0.3],
    entities: [
      { name: 'SQLite', type: 'tech', confidence: 0.98 },
      { name: 'local-first', type: 'concept', confidence: 0.9 },
    ],
    isRead: false,
    ...overrides,
  };
}

describe('SqliteStorage', () => {
  it('persists content and sources with JSON fields', async () => {
    const db = await createStorage();
    const source: ContentSource = {
      id: 'rss-hn',
      pluginName: 'rss-source',
      displayName: 'Hacker News',
      sourceType: 'rss',
      description: 'HN feed',
      feedUrl: 'https://hnrss.org/newest',
      refreshIntervalMs: 3600000,
      lastFetchedAt: new Date().toISOString(),
      qualityScore: 0.8,
      enabled: true,
      userWeight: 1.2,
    };

    await db.saveContentSource(source);
    await db.updateContentSource(source.id, { displayName: 'HN', enabled: false });

    const savedSource = await db.getContentSource(source.id);
    expect(savedSource).toMatchObject({ displayName: 'HN', enabled: false, feedUrl: source.feedUrl });
    expect(await db.listContentSources()).toHaveLength(1);

    const first = testContent();
    const second = testContent({
      id: 'content-2',
      title: 'Second Item',
      url: 'https://example.com/second',
      embedding: [0.4, 0.5],
    });

    await db.saveContent(first);
    await db.saveContents([second]);
    await db.markAsRead(first.id);

    const saved = await db.getContent(first.id);
    expect(saved).toMatchObject({
      id: first.id,
      title: first.title,
      isRead: true,
      meta: first.meta,
      embedding: first.embedding,
      entities: first.entities,
    });
    expect(await db.getContentCount()).toBe(2);
    expect(await db.getContentsBySource('rss-hn')).toHaveLength(2);
    expect((await db.getContents(['content-2', 'content-1', 'missing'])).map((item) => item.id))
      .toEqual(['content-2', 'content-1']);

    await db.deleteContentSource(source.id);
    expect(await db.listContentSources()).toHaveLength(0);
  });

  it('persists episodic entries and supports filtered queries', async () => {
    const db = await createStorage();
    const entry: EpisodicEntry = {
      id: 'episode-1',
      contentId: 'content-1',
      action: 'read',
      context: {
        timeOfDay: 'morning',
        dayType: 'weekday',
        timestamp: '2026-05-15T01:00:00.000Z',
        device: 'desktop',
      },
      readDurationSec: 90,
      readProgress: 0.75,
      annotation: 'Worth saving',
      triggerSource: 'recommendation',
      sourceTrace: { recommendationId: 'rec-1', fromContentId: 'content-0' },
    };

    await db.saveEpisodicEntry(entry);

    expect(await db.getEpisodicCount()).toBe(1);
    expect(await db.getEpisodicEntries(entry.contentId)).toEqual([entry]);
    expect(await db.getEpisodicEntriesByIds([entry.id, 'missing'])).toEqual([entry]);
    expect(await db.queryEpisodicEntries({
      fromTime: '2026-05-15T00:00:00.000Z',
      toTime: '2026-05-15T02:00:00.000Z',
      actions: ['read'],
      limit: 1,
    })).toEqual([entry]);

    await db.deleteEpisodicEntry(entry.id);
    expect(await db.getEpisodicCount()).toBe(0);
  });

  it('persists semantic, generative, recommendation, pipeline, and config data', async () => {
    const db = await createStorage();
    const now = new Date().toISOString();
    const entity: SemanticEntity = {
      id: 'entity-1',
      name: 'SQLite',
      type: 'tech',
      description: 'Embedded database',
      embedding: [0.1, 0.2],
      frequency: 3,
      lastSeenAt: now,
      userAffinity: 0.7,
      contentIds: ['content-1'],
      attributes: { ecosystem: 'local-first' },
    };
    const relation: SemanticRelation = {
      fromEntityId: 'entity-1',
      toEntityId: 'entity-2',
      relationType: 'related_to',
      strength: 0.6,
      evidenceContentIds: ['content-1'],
      establishedAt: now,
    };
    const topic: TopicCluster = {
      id: 'topic-1',
      name: 'Local-first storage',
      keywords: ['sqlite', 'local-first'],
      centroid: [0.3, 0.4],
      entityIds: ['entity-1'],
      contentIds: ['content-1'],
      userInterest: 0.65,
      trend: 'rising',
    };
    const insight: GenerativeInsight = {
      id: 'insight-1',
      type: 'theme_synthesis',
      title: 'Storage theme',
      content: 'You are reading more local-first storage content.',
      relatedEntityIds: ['entity-1'],
      relatedContentIds: ['content-1'],
      confidence: 0.8,
      generatedAt: now,
    };
    const recommendation: Recommendation = {
      id: 'rec-1',
      contentId: 'content-1',
      score: 0.9,
      personalReason: 'Matches your SQLite interest.',
      expertReason: 'Important local-first infrastructure topic.',
      activeStyle: 'personal',
      evidence: {
        episodicEntryIds: ['episode-1'],
        semanticEntityIds: ['entity-1'],
        generativeInsightIds: ['insight-1'],
      },
      recommendedAt: now,
      hasFeedback: false,
    };
    const feedback: UserFeedback = {
      id: 'feedback-1',
      recommendationId: 'rec-1',
      contentId: 'content-1',
      rating: 'positive',
      comment: 'Useful',
      createdAt: now,
    };
    const stats: PipelineStats = {
      runId: 'run-1',
      triggeredAt: now,
      completedAt: now,
      isRunning: false,
      stages: [{
        stage: 'clean',
        inputCount: 2,
        outputCount: 2,
        skippedCount: 0,
        errorCount: 0,
        durationMs: 5,
        meta: { mode: 'test' },
      }],
      totalInput: 2,
      totalOutput: 1,
    };

    await db.saveEntity(entity);
    await db.updateEntityAffinity(entity.id, 0.9);
    await db.saveRelation(relation);
    await db.saveTopic(topic);
    await db.updateTopicInterest(topic.id, 0.8, 'stable');
    await db.saveInsight(insight);
    await db.saveRecommendation(recommendation);
    await db.markRecommendationFeedback(recommendation.id, feedback);
    await db.savePipelineStats(stats);
    await db.setConfig('llm.model', 'glm-5');

    expect(await db.getEntity(entity.id)).toMatchObject({ ...entity, userAffinity: 0.9 });
    expect(await db.getEntities([entity.id, 'missing'])).toMatchObject([{ id: entity.id }]);
    expect(await db.getEntityByName(entity.name)).toMatchObject({ id: entity.id });
    expect(await db.listEntitiesByType('tech')).toHaveLength(1);
    expect(await db.getEntityCount()).toBe(1);
    expect(await db.getRelations(entity.id)).toEqual([relation]);
    expect(await db.listRelations(5)).toEqual([relation]);
    expect(await db.getRelationCount()).toBe(1);
    expect(await db.getTopic(topic.id)).toMatchObject({ ...topic, userInterest: 0.8, trend: 'stable' });
    expect(await db.listTopics()).toHaveLength(1);
    expect(await db.getInsights('theme_synthesis')).toEqual([insight]);
    expect(await db.getInsightsByIds([insight.id, 'missing'])).toEqual([insight]);
    expect(await db.getInsightCount()).toBe(1);
    expect(await db.getRecommendations(1)).toMatchObject([{ id: recommendation.id, hasFeedback: true }]);
    expect(await db.getLatestPipelineStats()).toEqual(stats);
    expect(await db.listPipelineStats(5)).toEqual([stats]);
    expect(await db.getConfig('llm.model')).toBe('glm-5');
  });

  it('rolls back failed transactions and can clear all data', async () => {
    const db = await createStorage();

    await expect(db.transaction(async () => {
      await db.saveContent(testContent());
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect(await db.getContentCount()).toBe(0);

    await db.saveContent(testContent());
    await db.setConfig('demo', 'enabled');
    expect(await db.getContentCount()).toBe(1);

    await db.clearAll();
    expect(await db.getContentCount()).toBe(0);
    expect(await db.getConfig('demo')).toBeUndefined();
  });

  it('persists browser metadata events and LLM token usage', async () => {
    const db = await createStorage();
    const now = new Date().toISOString();
    const event: BrowserReadingEvent = {
      id: 'event-1',
      visitId: 'visit-1',
      eventType: 'leave',
      url: 'https://example.com/article',
      title: 'Article title',
      domain: 'example.com',
      enteredAt: now,
      leftAt: now,
      activeTimeMs: 12000,
      visibleTimeMs: 15000,
      maxScrollDepth: 0.8,
      source: 'browser_extension',
      createdAt: now,
    };
    const usage: LLMUsageRecord = {
      id: 'usage-1',
      purpose: 'recommendation_reason',
      provider: 'OpenAI-compatible',
      model: 'glm-5',
      promptTokens: 100,
      completionTokens: 30,
      totalTokens: 130,
      cachedPromptTokens: 20,
      durationMs: 250,
      createdAt: now,
    };

    await db.saveBrowserEvents([event]);
    await db.saveLLMUsage(usage);
    await db.upsertUserArticle({
      url: 'https://example.com/saved',
      title: 'Saved article',
      domain: 'example.com',
      summary: 'Short structured summary',
      topics: ['AI'],
      entities: ['OpenClaude'],
      saved: true,
      savedCategory: '产品',
    });

    expect(await db.listBrowserEvents(5)).toEqual([event]);
    expect(await db.listLLMUsage(5)).toEqual([usage]);
    expect(await db.listUserArticles({ limit: 5 })).toEqual(expect.arrayContaining([
      expect.objectContaining({
        url: 'https://example.com/article',
        title: 'Article title',
        visitCount: 1,
        activeTimeMs: 12000,
        maxScrollDepth: 0.8,
      }),
      expect.objectContaining({
        url: 'https://example.com/saved',
        title: 'Saved article',
        savedCategory: '产品',
        savedAt: expect.any(String),
      }),
    ]));
    expect(await db.listUserArticles({ savedOnly: true })).toEqual([
      expect.objectContaining({ url: 'https://example.com/saved' }),
    ]);
  });

  it('parses the default YAML configuration', () => {
    const configText = readFileSync(new URL('../../../config/default.yaml', import.meta.url), 'utf8');
    const config = parse(configText) as {
      llm: { endpoint: string; model: string; api_key_env: string };
      plugins: Array<{ name: string; command: string; enabled: boolean }>;
      storage: { path: string };
    };

    expect(config.llm.endpoint).toBe('https://open.bigmodel.cn/api/paas/v4');
    expect(config.llm.model).toBe('glm-5');
    expect(config.llm.api_key_env).toBe('ZHIPUAI_API_KEY');
    expect(config.plugins[0]).toMatchObject({ name: 'rss-source', command: 'python', enabled: true });
    expect(config.storage.path).toBe('./data/openclaude.db');
  });
});
