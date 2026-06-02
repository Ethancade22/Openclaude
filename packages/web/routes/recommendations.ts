import { Hono } from 'hono';
import type { MemoryManager } from '@openclaude/memory';
import type { PipelineEngine } from '@openclaude/pipeline';
import type { IStorage } from '@openclaude/storage';
import type {
  ContentItem,
  Recommendation,
} from '@openclaude/shared';

export interface RecommendationState {
  memory: MemoryManager;
  pipeline: PipelineEngine;
  storage: IStorage;
  latestRecommendations: Recommendation[];
  latestItems: ContentItem[];
}

export default function recommendationRoutes(state: RecommendationState): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    const includeContent = c.req.query('includeContent') === 'true';
    const recommendations = state.latestRecommendations.length > 0
      ? state.latestRecommendations
      : await state.storage.getRecommendations(50).catch(() => []);

    if (!includeContent) {
      return c.json({ recommendations });
    }

    const contents = await hydrateContents(state, recommendations);
    return c.json({ recommendations, contents });
  });

  router.get('/:id/evidence', async (c) => {
    const { id } = c.req.param();
    const recommendation = await findRecommendation(state, id);
    if (!recommendation) {
      return c.json({ error: 'Recommendation not found' }, 404);
    }

    const [content, episodic, semanticEntities, generativeInsights] = await Promise.all([
      findContent(state, recommendation.contentId),
      state.storage.getEpisodicEntriesByIds(recommendation.evidence.episodicEntryIds),
      state.storage.getEntities(recommendation.evidence.semanticEntityIds),
      state.storage.getInsightsByIds(recommendation.evidence.generativeInsightIds),
    ]);

    return c.json({
      recommendation,
      content,
      evidence: {
        episodic,
        semanticEntities,
        generativeInsights,
      },
    });
  });

  router.post('/:id/toggle', async (c) => {
    const { id } = c.req.param();
    const recommendation = await findRecommendation(state, id);
    if (!recommendation) {
      return c.json({ error: 'Recommendation not found' }, 404);
    }

    recommendation.activeStyle = recommendation.activeStyle === 'personal' ? 'expert' : 'personal';
    await state.storage.saveRecommendation(recommendation);
    const inMemory = state.latestRecommendations.find((rec) => rec.id === id);
    if (inMemory) {
      inMemory.activeStyle = recommendation.activeStyle;
    }
    return c.json(recommendation);
  });

  return router;
}

async function hydrateContents(
  state: RecommendationState,
  recommendations: Recommendation[],
): Promise<ContentItem[]> {
  const ids = [...new Set(recommendations.map((rec) => rec.contentId))];
  const memoryItems = state.latestItems.filter((item) => ids.includes(item.id));
  const missingIds = ids.filter((id) => !memoryItems.some((item) => item.id === id));
  const storedItems = await state.storage.getContents(missingIds);
  return [...memoryItems, ...storedItems];
}

async function findRecommendation(
  state: RecommendationState,
  id: string,
): Promise<Recommendation | undefined> {
  const inMemory = state.latestRecommendations.find((rec) => rec.id === id);
  if (inMemory) return inMemory;
  const stored = await state.storage.getRecommendations(100);
  return stored.find((rec) => rec.id === id);
}

async function findContent(
  state: RecommendationState,
  id: string,
): Promise<ContentItem | undefined> {
  return state.latestItems.find((item) => item.id === id) ?? await state.storage.getContent(id);
}
