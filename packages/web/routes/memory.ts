import { Hono } from 'hono';
import type { MemoryManager } from '@openclaude/memory';
import type { PipelineEngine } from '@openclaude/pipeline';
import type { IStorage } from '@openclaude/storage';
import type {
  ContentItem,
  ContentSource,
  EntityType,
  Recommendation,
  SemanticEntity,
  TopicCluster,
  UserAction,
} from '@openclaude/shared';

interface AppState {
  memory: MemoryManager;
  pipeline: PipelineEngine;
  storage: IStorage;
  latestRecommendations: Recommendation[];
  latestItems: ContentItem[];
}

const ENTITY_TYPES: EntityType[] = ['person', 'org', 'tech', 'event', 'concept', 'location'];

export default function memoryRoutes(state: AppState): Hono {
  const router = new Hono();

  router.get('/stats', async (c) => {
    const [episodicCount, entityCount, relationCount, topics, insightCount, recent] = await Promise.all([
      state.storage.getEpisodicCount(),
      state.storage.getEntityCount(),
      state.storage.getRelationCount(),
      state.storage.listTopics(),
      state.storage.getInsightCount(),
      state.storage.queryEpisodicEntries({ limit: 1000 }),
    ]);

    return c.json({
      episodicCount,
      semanticEntityCount: entityCount,
      semanticRelationCount: relationCount,
      topicCount: topics.length,
      generativeInsightCount: insightCount,
      oldestEntry: recent.at(-1)?.context.timestamp ?? null,
      newestEntry: recent[0]?.context.timestamp ?? null,
    });
  });

  router.get('/topics', async (c) => {
    const topics = await state.storage.listTopics();
    return c.json({ topics });
  });

  router.patch('/topics/:id', async (c) => {
    const { id } = c.req.param();
    const body: { userInterest?: number; trend?: TopicCluster['trend'] } =
      await c.req.json<{ userInterest?: number; trend?: TopicCluster['trend'] }>().catch(() => ({}));
    const topic = await state.storage.getTopic(id);
    if (!topic) return c.json({ error: 'Topic not found' }, 404);

    const userInterest = clamp01(body.userInterest ?? topic.userInterest);
    const trend = body.trend ?? topic.trend;
    state.memory.semantic.updateTopicInterest(id, userInterest, trend);
    await state.storage.updateTopicInterest(id, userInterest, trend);
    return c.json({ ...topic, userInterest, trend });
  });

  router.get('/entities', async (c) => {
    const limit = Number(c.req.query('limit') ?? 30);
    const type = c.req.query('type') as EntityType | undefined;
    const query = c.req.query('q')?.toLowerCase().trim();
    const entities = await listEntities(state, type);
    const filtered = query
      ? entities.filter((entity) => entity.name.toLowerCase().includes(query))
      : entities;

    filtered.sort((a, b) => (b.userAffinity ?? 0) - (a.userAffinity ?? 0) || b.frequency - a.frequency);
    return c.json({ entities: filtered.slice(0, Math.min(Math.max(limit, 1), 100)) });
  });

  router.patch('/entities/:id', async (c) => {
    const { id } = c.req.param();
    const body: { userAffinity?: number } =
      await c.req.json<{ userAffinity?: number }>().catch(() => ({}));
    const entity = await state.storage.getEntity(id);
    if (!entity) return c.json({ error: 'Entity not found' }, 404);

    const userAffinity = clamp01(body.userAffinity ?? entity.userAffinity);
    const inMemory = state.memory.semantic.getEntity(id);
    if (inMemory) {
      state.memory.semantic.updateAffinity(id, userAffinity - inMemory.userAffinity);
    }
    await state.storage.updateEntityAffinity(id, userAffinity);
    return c.json({ ...entity, userAffinity });
  });

  router.get('/actions', async (c) => {
    const limit = Number(c.req.query('limit') ?? 30);
    const action = c.req.query('action') as UserAction | undefined;
    const query = c.req.query('q')?.toLowerCase().trim();
    let actions = await state.storage.queryEpisodicEntries({
      actions: action ? [action] : undefined,
      limit: Math.min(Math.max(limit, 1), 100),
    });

    const contents = await state.storage.getContents([...new Set(actions.map((entry) => entry.contentId))]);
    const contentById = new Map(contents.map((content) => [content.id, content]));
    if (query) {
      actions = actions.filter((entry) => {
        const content = contentById.get(entry.contentId);
        return content?.title.toLowerCase().includes(query) || entry.action.includes(query);
      });
    }

    return c.json({ actions, contents });
  });

  router.delete('/entries/:id', async (c) => {
    const { id } = c.req.param();
    await state.storage.deleteEpisodicEntry(id);
    await state.memory.reloadFromStorage();
    return c.json({ success: true });
  });

  router.get('/insights', async (c) => {
    const type = c.req.query('type');
    const insights = await state.storage.getInsights(type);
    return c.json({ insights });
  });

  router.get('/graph', async (c) => {
    const [entities, topics, relations, sources] = await Promise.all([
      listEntities(state),
      state.storage.listTopics(),
      state.storage.listRelations(300),
      state.storage.listContentSources(),
    ]);

    return c.json({
      nodes: [
        ...entities.map((entity) => ({
          id: entity.id,
          label: entity.name,
          kind: 'entity' as const,
          type: entity.type,
          weight: entity.userAffinity,
          frequency: entity.frequency,
        })),
        ...topics.map((topic) => ({
          id: topic.id,
          label: topic.name,
          kind: 'topic' as const,
          trend: topic.trend,
          weight: topic.userInterest,
        })),
        ...sources.map((source) => ({
          id: source.id,
          label: source.displayName,
          kind: 'source' as const,
          type: source.sourceType,
          weight: source.userWeight,
        })),
      ],
      edges: [
        ...relations.map((relation) => ({
          from: relation.fromEntityId,
          to: relation.toEntityId,
          kind: relation.relationType,
          weight: relation.strength,
          evidenceContentIds: relation.evidenceContentIds,
        })),
        ...topicEdges(topics),
      ],
    });
  });

  router.delete('/', async (c) => {
    await state.memory.resetAll();
    state.pipeline.resetDedupCache();
    state.latestRecommendations = [];
    state.latestItems = [];
    await ensureDefaultSources(state.storage);
    return c.json({ success: true, message: 'All local memory data cleared' });
  });

  router.post('/seed', async (c) => {
    state.memory.seedDemoPreferences();
    await state.memory.persistSemanticState();
    await ensureDefaultSources(state.storage);
    const exported = state.memory.exportAll();
    return c.json({
      success: true,
      message: 'Demo preferences seeded',
      topics: exported.semantic.topics.length,
      entities: exported.semantic.entities.length,
    });
  });

  return router;
}

async function listEntities(state: AppState, type?: EntityType): Promise<SemanticEntity[]> {
  const types = type ? [type] : ENTITY_TYPES;
  const entities: SemanticEntity[] = [];
  for (const entityType of types) {
    entities.push(...await state.storage.listEntitiesByType(entityType));
  }
  return entities;
}

function topicEdges(topics: TopicCluster[]): Array<{ from: string; to: string; kind: string; weight: number }> {
  return topics.flatMap((topic) =>
    topic.entityIds.map((entityId) => ({
      from: topic.id,
      to: entityId,
      kind: 'contains',
      weight: topic.userInterest,
    })),
  );
}

async function ensureDefaultSources(storage: IStorage): Promise<void> {
  const defaults: ContentSource[] = [
    {
      id: 'aihot',
      pluginName: 'aihot-api',
      displayName: 'AIHOT Public Feed',
      sourceType: 'api',
      description: 'Public AI news feed used by the OpenClaude Reader demo.',
      feedUrl: 'https://aihot.virxact.com/api/public/items',
      refreshIntervalMs: 3600000,
      qualityScore: 0.82,
      enabled: true,
      userWeight: 1,
    },
    {
      id: 'mock',
      pluginName: 'mock-source',
      displayName: 'Demo Mock Source',
      sourceType: 'api',
      description: 'Local demo articles for offline pipeline runs.',
      refreshIntervalMs: 0,
      qualityScore: 0.75,
      enabled: true,
      userWeight: 1,
    },
  ];
  for (const source of defaults) {
    if (!await storage.getContentSource(source.id)) {
      await storage.saveContentSource(source);
    }
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
