import { Hono } from 'hono';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import userMemoryRoutes from '../server/routes/user-memory.js';

let tempDir: string | undefined;

afterEach(() => {
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe('user memory routes', () => {
  it('returns article memory with OPENCLAUDE.md profile', async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'openclaude-user-memory-'));
    writeFileSync(join(tempDir, 'OPENCLAUDE.md'), [
      '# OPENCLAUDE.md',
      '## Focus',
      '- agent memory, AI products',
      '## Exclude',
      '- crypto spam',
      '## Recommendation Rules',
      '- prefer concise evidence',
    ].join('\n'));

    const storage = {
      listUserArticles: vi.fn().mockResolvedValue([
        {
          url: 'https://example.com/a',
          title: 'Agent memory article',
          domain: 'example.com',
          topics: ['agent memory'],
          entities: ['OpenClaude'],
          firstSeenAt: '2026-06-04T00:00:00.000Z',
          lastSeenAt: '2026-06-04T00:00:00.000Z',
          visitCount: 1,
          activeTimeMs: 1000,
          visibleTimeMs: 1000,
          maxScrollDepth: 0.5,
          savedAt: '2026-06-04T00:00:00.000Z',
          savedCategory: '产品',
        },
      ]),
    };
    const app = new Hono().route('/api/user-memory', userMemoryRoutes({ storage, preferenceRootDir: tempDir } as unknown as Parameters<typeof userMemoryRoutes>[0]));

    const res = await app.request('/api/user-memory');
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.savedArticles).toHaveLength(1);
    expect(body.savedCategories).toEqual(['产品']);
    expect(body.profile.exists).toBe(true);
    expect(body.profile.focusKeywords).toContain('agent memory');
  });

  it('saves article metadata without requiring article body text', async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'openclaude-user-memory-'));
    const article = {
      url: 'https://example.com/saved',
      title: 'Saved',
      domain: 'example.com',
      topics: [],
      entities: [],
      firstSeenAt: '2026-06-04T00:00:00.000Z',
      lastSeenAt: '2026-06-04T00:00:00.000Z',
      visitCount: 0,
      activeTimeMs: 0,
      visibleTimeMs: 0,
      maxScrollDepth: 0,
      savedAt: '2026-06-04T00:00:00.000Z',
      savedCategory: '收藏',
    };
    const storage = {
      upsertUserArticle: vi.fn().mockResolvedValue(article),
    };
    const app = new Hono().route('/api/user-memory', userMemoryRoutes({ storage, preferenceRootDir: tempDir } as unknown as Parameters<typeof userMemoryRoutes>[0]));

    const res = await app.request('/api/user-memory/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://example.com/saved',
        title: 'Saved',
        content: 'must not be required',
      }),
    });

    expect(res.status).toBe(200);
    expect(storage.upsertUserArticle).toHaveBeenCalledWith(expect.not.objectContaining({ content: expect.any(String) }));
    await expect(res.json()).resolves.toEqual({ article });
  });
});
