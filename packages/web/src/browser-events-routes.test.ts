import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import browserEventRoutes from '../server/routes/browser-events.js';

describe('browser event routes', () => {
  it('accepts structured reading metadata only', async () => {
    const storage = { saveBrowserEvents: vi.fn() };
    const app = new Hono().route('/api/browser-events', browserEventRoutes({ storage } as unknown as Parameters<typeof browserEventRoutes>[0]));

    const res = await app.request('/api/browser-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client: { extensionVersion: '0.1.0', browser: 'chrome_mv3' },
        events: [{
          visitId: 'visit-1',
          eventType: 'leave',
          url: 'https://example.com/article',
          title: 'Article',
          domain: 'spoofed.test',
          enteredAt: '2026-06-04T00:00:00.000Z',
          leftAt: '2026-06-04T00:00:10.000Z',
          activeTimeMs: 9000,
          visibleTimeMs: 10000,
          maxScrollDepth: 1.2,
          source: 'browser_extension',
          content: 'must not be persisted',
        }],
      }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ accepted: 1 });
    expect(storage.saveBrowserEvents).toHaveBeenCalledWith([expect.objectContaining({
      domain: 'example.com',
      maxScrollDepth: 1,
      source: 'browser_extension',
    })]);
    expect(storage.saveBrowserEvents.mock.calls[0][0][0]).not.toHaveProperty('content');
  });

  it('rejects empty or invalid batches', async () => {
    const storage = { saveBrowserEvents: vi.fn() };
    const app = new Hono().route('/api/browser-events', browserEventRoutes({ storage } as unknown as Parameters<typeof browserEventRoutes>[0]));

    const res = await app.request('/api/browser-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: [{ url: 'file:///tmp/article.html' }] }),
    });

    expect(res.status).toBe(400);
    expect(storage.saveBrowserEvents).not.toHaveBeenCalled();
  });
});
