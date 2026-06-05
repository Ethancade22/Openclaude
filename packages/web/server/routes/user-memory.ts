import { Hono } from 'hono';
import type { IStorage } from '@openclaude/storage';
import type { UserArticleSaveRequest, UserMemoryResponse } from '@openclaude/shared';
import { loadUserPreferenceProfile } from './preferences.js';

export interface UserMemoryState {
  storage: IStorage;
  preferenceRootDir: string;
}

export default function userMemoryRoutes(state: UserMemoryState): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    const limit = clampInt(c.req.query('limit'), 1, 200, 100);
    const savedOnly = c.req.query('savedOnly') === 'true';
    const category = normalizeOptional(c.req.query('category'));
    const q = normalizeOptional(c.req.query('q'));
    const [profile, articles] = await Promise.all([
      loadUserPreferenceProfile(state.preferenceRootDir),
      state.storage.listUserArticles({ limit, savedOnly, category, q }),
    ]);

    const savedArticles = articles.filter((article) => Boolean(article.savedAt));
    const response: UserMemoryResponse = {
      articles,
      savedArticles,
      savedCategories: unique(savedArticles.map((article) => article.savedCategory ?? '收藏')),
      domains: unique(articles.map((article) => article.domain)),
      profile,
    };
    return c.json(response);
  });

  router.post('/save', async (c) => {
    const body = await c.req.json<UserArticleSaveRequest>().catch(() => undefined);
    if (!body?.url) {
      return c.json({ error: 'Missing required field: url' }, 400);
    }

    try {
      const article = await state.storage.upsertUserArticle({
        url: body.url,
        title: body.title,
        domain: body.domain,
        sourceId: body.sourceId,
        sourceName: body.sourceName,
        summary: body.summary,
        topics: body.topics,
        entities: body.entities,
        contentId: body.contentId,
        saved: body.saved ?? true,
        savedCategory: body.saved === false ? undefined : body.savedCategory ?? '收藏',
      });
      return c.json({ article });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  return router;
}

function normalizeOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function clampInt(value: string | undefined, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(parsed)));
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
