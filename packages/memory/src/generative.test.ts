import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContentItem, EpisodicEntry, SemanticEntity, TopicCluster, GenerativeInsight } from '@openclaude/shared';
import { GenerativeMemory } from './generative.js';
import type { ConfidenceEvaluationParams } from './generative.js';

function createContent(overrides: Partial<ContentItem> = {}): ContentItem {
  const now = new Date().toISOString();
  return {
    id: 'content-1',
    title: 'Rust Agents',
    content: 'A long article about Rust, Tokio, and agent frameworks.',
    url: 'https://example.com/rust-agents',
    sourceId: 'mock',
    sourceType: 'api',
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
    ],
    ...overrides,
  };
}

const rustEntity = (): SemanticEntity => ({
  id: 'entity-1',
  name: 'Rust',
  type: 'tech',
  frequency: 3,
  lastSeenAt: new Date().toISOString(),
  userAffinity: 0.8,
  contentIds: ['content-1'],
});

afterEach(() => {
  delete process.env.ZHIPU_API_KEY_TEST;
  vi.unstubAllGlobals();
});

describe('GenerativeMemory LLM integration', () => {
  it('falls back to local templates when the configured LLM key is missing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const memory = new GenerativeMemory({
      enableLLM: true,
      llmEndpoint: 'https://open.bigmodel.cn/api/paas/v4',
      llmModel: 'glm-5',
      llmApiKeyEnvVar: 'ZHIPU_API_KEY_TEST',
      maxInsights: 10,
    });

    const reasons = await memory.generateRecommendationReasonsAsync({
      content: createContent(),
      relatedEpisodic: [],
      relatedEntities: [rustEntity()],
      relatedTopics: [],
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(reasons.personalReason).toContain('Rust');
  });

  it('calls the Zhipu OpenAI-compatible chat completions endpoint when configured', async () => {
    process.env.ZHIPU_API_KEY_TEST = 'test-key';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            personalReason: 'Personal GLM reason',
            expertReason: 'Expert GLM reason',
          }),
        },
      }],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const memory = new GenerativeMemory({
      enableLLM: true,
      llmEndpoint: 'https://open.bigmodel.cn/api/paas/v4',
      llmModel: 'glm-5',
      llmApiKeyEnvVar: 'ZHIPU_API_KEY_TEST',
      maxInsights: 10,
    });

    const reasons = await memory.generateRecommendationReasonsAsync({
      content: createContent(),
      relatedEpisodic: [],
      relatedEntities: [],
      relatedTopics: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://open.bigmodel.cn/api/paas/v4/chat/completions');
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'glm-5' });
    expect(reasons).toEqual({
      personalReason: 'Personal GLM reason',
      expertReason: 'Expert GLM reason',
    });
  });
});

describe('GenerativeMemory confidence evaluation', () => {
  function makeInsight(overrides: Partial<GenerativeInsight> = {}): GenerativeInsight {
    return {
      id: 'insight-1',
      type: 'theme_synthesis',
      title: 'Test insight',
      content: 'A test insight about Rust.',
      relatedEntityIds: ['entity-1'],
      relatedContentIds: ['content-1'],
      confidence: 0.7,
      generatedAt: new Date().toISOString(),
      ...overrides,
    };
  }

  function makeParams(overrides: Partial<ConfidenceEvaluationParams> = {}): ConfidenceEvaluationParams {
    return {
      insight: makeInsight(),
      entities: [rustEntity()],
      topics: [{
        id: 'topic-1',
        name: 'Rust ecosystem',
        keywords: ['rust', 'systems'],
        entityIds: ['entity-1'],
        contentIds: ['content-1'],
        userInterest: 0.8,
        trend: 'rising',
      }],
      episodicEntries: [{
        id: 'ep-1',
        contentId: 'content-1',
        action: 'save',
        context: { timeOfDay: 'morning', dayType: 'weekday', timestamp: new Date().toISOString() },
        triggerSource: 'feed_browse',
        sourceTrace: {},
      }],
      contentAffinities: new Map([['content-1', 0.75]]),
      relationCount: 3,
      ...overrides,
    };
  }

  it('computes deterministic confidence from signals (sync)', () => {
    const memory = new GenerativeMemory({ maxInsights: 10 });
    const params = makeParams();
    const result = memory.evaluateInsightConfidenceSync(params);

    expect(result.confidence).toBeGreaterThan(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
    expect(result.signals.entityAffinity).toBeCloseTo(0.8, 1);
    expect(result.signals.topicStrength).toBeCloseTo(0.95, 1); // 0.8 + 0.15 rising bonus
    expect(result.signals.episodicEvidence).toBeCloseTo(0.1, 1); // 1 action / 10
    expect(result.signals.contentAffinity).toBeCloseTo(0.75, 1);
    expect(result.signals.relationDensity).toBeCloseTo(0.375, 2); // 3 / 8
    expect(result.signals.signalBreadth).toBe(1); // all 5 non-zero → 5/5
  });

  it('produces zero signals when no data is available', () => {
    const memory = new GenerativeMemory({ maxInsights: 10 });
    const result = memory.evaluateInsightConfidenceSync({
      insight: makeInsight({ relatedEntityIds: [], relatedContentIds: [] }),
      entities: [],
      topics: [],
      episodicEntries: [],
      contentAffinities: new Map(),
      relationCount: 0,
    });

    // Only signalBreadth contributes (0/5 = 0), so overall is 0
    expect(result.confidence).toBe(0);
    expect(result.signals.entityAffinity).toBe(0);
    expect(result.signals.topicStrength).toBe(0);
    expect(result.signals.episodicEvidence).toBe(0);
    expect(result.signals.contentAffinity).toBe(0);
    expect(result.signals.relationDensity).toBe(0);
    expect(result.signals.signalBreadth).toBe(0);
  });

  it('computes partial signals when only some data is available', () => {
    const memory = new GenerativeMemory({ maxInsights: 10 });
    const result = memory.evaluateInsightConfidenceSync({
      insight: makeInsight({ relatedEntityIds: ['entity-1'], relatedContentIds: [] }),
      entities: [rustEntity()],
      topics: [],
      episodicEntries: [],
      contentAffinities: new Map(),
      relationCount: 0,
    });

    // entityAffinity = 0.8, all others 0, signalBreadth = 1/5 = 0.2
    const expected = 0.8 * 0.25 + 0.2 * 0.10; // 0.20 + 0.02 = 0.22
    expect(result.confidence).toBeCloseTo(expected, 2);
    expect(result.signals.signalBreadth).toBeCloseTo(0.2, 1);
  });

  it('calls LLM for calibration when enabled', async () => {
    process.env.ZHIPU_API_KEY_TEST = 'test-key';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      choices: [{
        message: { content: JSON.stringify({ calibrationDelta: 0.1 }) },
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const memory = new GenerativeMemory({
      enableLLM: true,
      llmEndpoint: 'https://open.bigmodel.cn/api/paas/v4',
      llmModel: 'glm-5',
      llmApiKeyEnvVar: 'ZHIPU_API_KEY_TEST',
      maxInsights: 10,
    });

    const params = makeParams();
    const { confidence: baseConfidence } = memory.evaluateInsightConfidenceSync(params);
    const result = await memory.evaluateInsightConfidence(params);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.confidence).toBeCloseTo(baseConfidence + 0.1, 4);
  });

  it('clamps LLM calibration delta to [-0.15, +0.15]', async () => {
    process.env.ZHIPU_API_KEY_TEST = 'test-key';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      choices: [{
        message: { content: JSON.stringify({ calibrationDelta: 0.5 }) },
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const memory = new GenerativeMemory({
      enableLLM: true,
      llmEndpoint: 'https://open.bigmodel.cn/api/paas/v4',
      llmModel: 'glm-5',
      llmApiKeyEnvVar: 'ZHIPU_API_KEY_TEST',
      maxInsights: 10,
    });

    const params = makeParams();
    const { confidence: baseConfidence } = memory.evaluateInsightConfidenceSync(params);
    const result = await memory.evaluateInsightConfidence(params);

    // Delta should be clamped to +0.15
    expect(result.confidence).toBeCloseTo(baseConfidence + 0.15, 4);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });

  it('falls back to base confidence when LLM is unavailable', async () => {
    // No API key configured
    const memory = new GenerativeMemory({
      enableLLM: true,
      llmEndpoint: 'https://open.bigmodel.cn/api/paas/v4',
      llmModel: 'glm-5',
      llmApiKeyEnvVar: 'NONEXISTENT_KEY',
      maxInsights: 10,
    });

    const params = makeParams();
    const syncResult = memory.evaluateInsightConfidenceSync(params);
    const asyncResult = await memory.evaluateInsightConfidence(params);

    expect(asyncResult.confidence).toBe(syncResult.confidence);
  });
});
