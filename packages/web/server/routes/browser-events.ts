import { Hono } from 'hono';
import type { BrowserEventBatch, BrowserReadingEvent, ContentItem } from '@openclaude/shared';
import type { IStorage } from '@openclaude/storage';
import type { MemoryManager } from '@openclaude/memory';

export interface BrowserEventState {
  storage: IStorage;
  memory?: MemoryManager;
}

export default function browserEventRoutes(state: BrowserEventState): Hono {
  const router = new Hono();

  router.post('/', async (c) => {
    const body = await c.req.json<BrowserEventBatch>().catch(() => undefined);
    const events = normalizeBatch(body);
    if (events.length === 0) {
      return c.json({ error: 'No valid browser events' }, 400);
    }

    await state.storage.saveBrowserEvents(events);

    // leave 事件带 engagement 信号 → 更新实体亲和度
    if (state.memory) {
      for (const event of events.filter((e) => e.eventType === 'leave' && e.activeTimeMs > 0)) {
        const content = await resolveUrlToContent(event.url, state.storage);
        if (content?.entities?.length) {
          state.memory.recordEngagement({
            content,
            readDurationSec: Math.round(event.activeTimeMs / 1000),
            scrollDepth: event.maxScrollDepth,
          });
        }
      }
    }

    return c.json({ accepted: events.length });
  });

  return router;
}

async function resolveUrlToContent(url: string, storage: IStorage): Promise<ContentItem | null> {
  const articles = await storage.listUserArticles({ limit: 500 }).catch(() => []);
  const match = articles.find((a) => a.url === url);
  if (!match?.contentId) return null;
  return storage.getContent(match.contentId).then((content) => content ?? null).catch(() => null);
}

function normalizeBatch(body: BrowserEventBatch | undefined): BrowserReadingEvent[] {
  if (!body || !Array.isArray(body.events)) return [];

  return body.events
    .slice(0, 50)
    .map(normalizeEvent)
    .filter((event): event is BrowserReadingEvent => event !== undefined);
}

function normalizeEvent(event: unknown): BrowserReadingEvent | undefined {
  if (!event || typeof event !== 'object') return undefined;
  const raw = event as Partial<BrowserReadingEvent>;
  if (!raw.visitId || typeof raw.visitId !== 'string') return undefined;
  if (!raw.url || typeof raw.url !== 'string') return undefined;
  if (!raw.enteredAt || typeof raw.enteredAt !== 'string') return undefined;
  if (!['enter', 'heartbeat', 'leave'].includes(String(raw.eventType))) return undefined;

  const url = parseUrl(raw.url);
  if (!url) return undefined;

  return {
    id: typeof raw.id === 'string' ? raw.id.slice(0, 160) : undefined,
    visitId: raw.visitId.slice(0, 120),
    eventType: raw.eventType as BrowserReadingEvent['eventType'],
    url: url.href.slice(0, 2048),
    title: typeof raw.title === 'string' ? raw.title.slice(0, 240) : undefined,
    domain: url.hostname.slice(0, 180),
    enteredAt: raw.enteredAt,
    leftAt: typeof raw.leftAt === 'string' ? raw.leftAt : undefined,
    activeTimeMs: clampInt(raw.activeTimeMs, 0, 86_400_000),
    visibleTimeMs: clampInt(raw.visibleTimeMs, 0, 86_400_000),
    maxScrollDepth: clampNumber(raw.maxScrollDepth, 0, 1),
    source: 'browser_extension',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

function parseUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
}

function clampInt(value: unknown, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.floor(Math.max(min, Math.min(max, parsed)));
}

function clampNumber(value: unknown, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}
