import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContentItem, SemanticEntity } from '@openclaude/shared';
import { GenerativeMemory } from './generative.js';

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
      llmModel: 'glm-4-flash',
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
      llmModel: 'glm-4-flash',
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
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'glm-4-flash' });
    expect(reasons).toEqual({
      personalReason: 'Personal GLM reason',
      expertReason: 'Expert GLM reason',
    });
  });
});
