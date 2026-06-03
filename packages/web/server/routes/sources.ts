import { Hono } from 'hono';
import type { IStorage } from '@openclaude/storage';
import type { ContentSource, SourceType } from '@openclaude/shared';

interface AppState {
  storage: IStorage;
}

export default function sourceRoutes(state: AppState): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    const sources = await state.storage.listContentSources();
    return c.json({ sources });
  });

  router.post('/', async (c) => {
    const body: Partial<ContentSource> = await c.req.json<Partial<ContentSource>>().catch(() => ({}));
    if (!body.id || !body.displayName) {
      return c.json({ error: 'Missing required fields: id, displayName' }, 400);
    }

    const source: ContentSource = {
      id: body.id,
      pluginName: body.pluginName ?? `${body.id}-source`,
      displayName: body.displayName,
      sourceType: (body.sourceType ?? 'rss') as SourceType,
      description: body.description ?? '',
      feedUrl: body.feedUrl,
      refreshIntervalMs: body.refreshIntervalMs ?? 0,
      lastFetchedAt: body.lastFetchedAt,
      qualityScore: body.qualityScore ?? 0.6,
      enabled: body.enabled ?? true,
      userWeight: body.userWeight ?? 1,
    };
    await state.storage.saveContentSource(source);
    return c.json(source, 201);
  });

  router.patch('/:id', async (c) => {
    const { id } = c.req.param();
    const body: Partial<ContentSource> = await c.req.json<Partial<ContentSource>>().catch(() => ({}));
    const existing = await state.storage.getContentSource(id);
    if (!existing) return c.json({ error: 'Source not found' }, 404);

    const updates: Partial<ContentSource> = { ...body, id };
    if (body.qualityScore !== undefined) updates.qualityScore = clamp01(body.qualityScore);
    if (body.userWeight !== undefined) updates.userWeight = clampWeight(body.userWeight);
    await state.storage.updateContentSource(id, updates);
    const updated = await state.storage.getContentSource(id);
    return c.json(updated);
  });

  router.delete('/:id', async (c) => {
    const { id } = c.req.param();
    await state.storage.deleteContentSource(id);
    return c.json({ success: true });
  });

  return router;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function clampWeight(value: number): number {
  return Math.max(0.1, Math.min(2, value));
}
