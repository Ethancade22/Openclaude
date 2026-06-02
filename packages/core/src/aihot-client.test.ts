import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AIHOTClient,
  discoverChannelsFromItems,
  getAIHOTSourceId,
  inferAIHOTSourceType,
} from './aihot-client.js';
import { mapAIHOTItem } from './aihot-mapper.js';
import type { AIHOTItem } from './aihot-client.js';

const item = (overrides: Partial<AIHOTItem> = {}): AIHOTItem => ({
  id: overrides.id ?? 'item-1',
  title: overrides.title ?? 'OpenAI ships a new agent tool',
  title_en: null,
  url: overrides.url ?? 'https://example.com/item-1',
  source: overrides.source ?? 'OpenAI：官网动态（RSS · 排除企业/客户案例）',
  publishedAt: overrides.publishedAt ?? '2026-05-18T00:00:00.000Z',
  summary: overrides.summary ?? 'A short AIHOT summary.',
  category: overrides.category ?? 'ai-products',
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AIHOTClient pagination', () => {
  it('fetches all pages until hasNext is false', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        count: 1,
        hasNext: true,
        nextCursor: 'cursor-2',
        items: [item({ id: 'page-1' })],
      }))
      .mockResolvedValueOnce(jsonResponse({
        count: 1,
        hasNext: false,
        nextCursor: null,
        items: [item({ id: 'page-2', source: 'X：Berry Xia (@berryxia)' })],
      }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new AIHOTClient({ baseUrl: 'https://aihot.test' });
    const result = await client.fetchItemsPaginated({ mode: 'all', pageSize: 100 });

    expect(result.items.map((entry) => entry.id)).toEqual(['page-1', 'page-2']);
    expect(result.pagesFetched).toBe(2);
    expect(result.truncated).toBe(false);
    expect(fetchMock.mock.calls[1][0]).toContain('cursor=cursor-2');
  });

  it('marks a max-page stop as truncated when another cursor remains', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      count: 1,
      hasNext: true,
      nextCursor: 'cursor-2',
      items: [item()],
    })));

    const client = new AIHOTClient({ baseUrl: 'https://aihot.test' });
    const result = await client.fetchItemsPaginated({ mode: 'all', pageSize: 50, maxPages: 1 });

    expect(result.pagesFetched).toBe(1);
    expect(result.hasNext).toBe(true);
    expect(result.nextCursor).toBe('cursor-2');
    expect(result.truncated).toBe(true);
  });

  it('stops when the API reports hasNext without a cursor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      count: 1,
      hasNext: true,
      nextCursor: null,
      items: [item()],
    })));

    const client = new AIHOTClient({ baseUrl: 'https://aihot.test' });
    const result = await client.fetchItemsPaginated({ mode: 'all' });

    expect(result.pagesFetched).toBe(1);
    expect(result.hasNext).toBe(false);
    expect(result.truncated).toBe(false);
  });

  it('throws on API errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', {
      status: 500,
      statusText: 'Server Error',
    })));

    const client = new AIHOTClient({ baseUrl: 'https://aihot.test' });
    await expect(client.fetchItemsPage({ mode: 'all' })).rejects.toThrow('AIHOT API 500');
  });
});

describe('AIHOT channel mapping', () => {
  it('creates stable channel ids from source names', () => {
    expect(getAIHOTSourceId('X：Berry Xia (@berryxia)'))
      .toBe(getAIHOTSourceId('  X：Berry Xia (@berryxia)  '));
    expect(getAIHOTSourceId('X：Berry Xia (@berryxia)')).toMatch(/^aihot-src-[a-f0-9]{12}$/);
  });

  it('discovers channels and infers source types', () => {
    const channels = discoverChannelsFromItems([
      item({ id: 'a', source: 'IT之家（RSS）', publishedAt: '2026-05-18T00:00:00.000Z' }),
      item({ id: 'b', source: 'IT之家（RSS）', publishedAt: '2026-05-19T00:00:00.000Z' }),
      item({ id: 'c', source: 'X：Berry Xia (@berryxia)' }),
    ]);

    expect(channels).toHaveLength(2);
    expect(channels[0]).toMatchObject({ displayName: 'IT之家（RSS）', sourceType: 'rss', itemCount: 2 });
    expect(channels[0].latestPublishedAt).toBe('2026-05-19T00:00:00.000Z');
    expect(inferAIHOTSourceType('X：Berry Xia (@berryxia)')).toBe('web');
  });

  it('maps AIHOT items to channel-level source ids while preserving author', () => {
    const source = 'OpenAI：官网动态（RSS · 排除企业/客户案例）';
    const mapped = mapAIHOTItem(item({ source }));

    expect(mapped.sourceId).toBe(getAIHOTSourceId(source));
    expect(mapped.sourceType).toBe('rss');
    expect(mapped.meta.author).toBe(source);
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
