import { Hono } from 'hono';
import { AIHOTClient } from '@openclaude/pipeline';

const client = new AIHOTClient();

export default function aihotDailyRoutes(): Hono {
  const router = new Hono();

  // GET /api/aihot/daily — latest daily
  // GET /api/aihot/daily?date=2024-06-04 — specific date
  router.get('/daily', async (c) => {
    const date = c.req.query('date');
    try {
      const daily = date
        ? await client.fetchDailyByDate(date)
        : await client.fetchDaily();
      return c.json(daily);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  });

  // GET /api/aihot/dailies?take=7 — daily archive list
  router.get('/dailies', async (c) => {
    const take = Math.min(Number(c.req.query('take') ?? 14), 30);
    try {
      const dailies = await client.fetchDailies(take);
      return c.json(dailies);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  });

  // GET /api/aihot/search?q=...&category=...&take=...
  router.get('/search', async (c) => {
    const q = c.req.query('q')?.trim();
    if (!q) {
      return c.json({ error: 'Missing query parameter: q' }, 400);
    }
    const category = c.req.query('category') as 'ai-models' | 'ai-products' | 'industry' | 'paper' | 'tip' | undefined;
    const take = Math.min(Number(c.req.query('take') ?? 30), 100);
    try {
      const result = await client.search(q, { category, take, mode: 'all' });
      console.log(`[aihot/search] q="${q}" mode=all count=${result.count}`);
      return c.json(result);
    } catch (err) {
      console.error(`[aihot/search] FAILED q="${q}":`, err instanceof Error ? err.message : err);
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  });

  return router;
}
