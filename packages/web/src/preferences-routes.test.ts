import { Hono } from 'hono';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import preferenceRoutes from '../server/routes/preferences.js';

describe('preference routes', () => {
  it('returns an empty profile when OPENCLAUDE.md is missing', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'openclaude-prefs-'));
    try {
      const app = new Hono().route('/api/preferences', preferenceRoutes({ rootDir }));
      const res = await app.request('/api/preferences/profile');
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.exists).toBe(false);
      expect(body.focusKeywords).toEqual([]);
      expect(body.excludeKeywords).toEqual([]);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it('parses focus keywords, exclude keywords, and recommendation notes', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'openclaude-prefs-'));
    await writeFile(join(rootDir, 'OPENCLAUDE.md'), [
      '# OPENCLAUDE.md',
      '',
      '## 我关注',
      '- Claude, MCP、Agent',
      '',
      '## 我不想看',
      '- 融资 / 招聘',
      '',
      '## 推荐规则',
      '- 优先最近 72 小时内容',
    ].join('\n'), 'utf8');

    try {
      const app = new Hono().route('/api/preferences', preferenceRoutes({ rootDir }));
      const res = await app.request('/api/preferences/reload', { method: 'POST' });
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.exists).toBe(true);
      expect(body.focusKeywords).toEqual(['Claude', 'MCP', 'Agent']);
      expect(body.excludeKeywords).toEqual(['融资', '招聘']);
      expect(body.recommendationNotes).toEqual(['优先最近 72 小时内容']);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });
});
