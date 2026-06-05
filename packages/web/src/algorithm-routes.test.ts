import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import algorithmRoutes from '../server/routes/algorithm.js';

describe('algorithm routes', () => {
  it('returns default preferences when no config has been saved', async () => {
    const state = createState();
    const app = new Hono().route('/api/algorithm', algorithmRoutes(state as unknown as Parameters<typeof algorithmRoutes>[0]));

    const res = await app.request('/api/algorithm');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      mode: 'adjust',
      freshnessWindowHours: 72,
      staleScoreThreshold: 0.62,
      maxStalePerRun: 5,
      focusKeywords: [],
      excludeKeywords: [],
    });
  });

  it('validates and persists algorithm preferences', async () => {
    const state = createState();
    const app = new Hono().route('/api/algorithm', algorithmRoutes(state as unknown as Parameters<typeof algorithmRoutes>[0]));

    const res = await app.request('/api/algorithm', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'define',
        focusKeywords: 'Claude\nMCP',
        excludeKeywords: ['funding'],
        freshnessWindowHours: 48,
        staleScoreThreshold: 0.7,
        maxStalePerRun: 3,
      }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      mode: 'define',
      focusKeywords: ['Claude', 'MCP'],
      excludeKeywords: ['funding'],
      freshnessWindowHours: 48,
      staleScoreThreshold: 0.7,
      maxStalePerRun: 3,
    });
    expect(state.storage.setConfig).toHaveBeenCalledWith(
      'algorithm.preferences',
      expect.stringContaining('"mode":"define"'),
    );
  });

  it('rejects invalid preferences', async () => {
    const state = createState();
    const app = new Hono().route('/api/algorithm', algorithmRoutes(state as unknown as Parameters<typeof algorithmRoutes>[0]));

    const res = await app.request('/api/algorithm', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'unknown',
        freshnessWindowHours: 0,
        staleScoreThreshold: 2,
      }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: 'Invalid algorithm preferences',
      issues: expect.arrayContaining([
        'mode must be adjust, define, or off',
        'freshnessWindowHours must be between 1 and 168',
        'staleScoreThreshold must be between 0 and 1',
      ]),
    });
  });
});

function createState() {
  const config = new Map<string, string>();
  return {
    storage: {
      getConfig: vi.fn(async (key: string) => config.get(key)),
      setConfig: vi.fn(async (key: string, value: string) => {
        config.set(key, value);
      }),
      saveEpisodicEntry: vi.fn(async () => {}),
    },
    memory: {
      episodic: {
        write: vi.fn(() => ({
          id: 'test-episodic-id',
          contentId: '__preference_change__',
          action: 'annotate',
          context: { timeOfDay: 'morning', dayType: 'weekday', timestamp: new Date().toISOString() },
          annotation: 'focus_keywords_changed',
          triggerSource: 'manual',
          sourceTrace: {},
        })),
      },
      semantic: {
        getEntityByName: vi.fn(() => undefined),
      },
      autoDiscoverTopics: vi.fn(),
      generateBatchInsightsAsync: vi.fn(async () => []),
      persistSemanticState: vi.fn(async () => {}),
    },
  };
}
