import { Hono } from 'hono';
import type { MemoryManager } from '@openclaude/memory';
import type { PipelineEngine } from '@openclaude/pipeline';
import type { IStorage } from '@openclaude/storage';
import type {
  ContentItem,
  Recommendation,
  UserFeedView,
} from '@openclaude/shared';
import { loadAlgorithmPreferences } from './algorithm.js';
import {
  buildEntityAffinityMap,
  filterAndSortRecommendationsForView,
  normalizeFeedView,
} from '../recommendation-ranking.js';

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
    const view = normalizeFeedView(c.req.query('view'));
    const baseRecommendations = await state.storage.getRecommendations(200).catch(() => []);
    const contents = await hydrateContents(state, baseRecommendations);
    const recommendations = await rankRecommendationsForView(state, baseRecommendations, contents, view);

    if (!includeContent) {
      return c.json({ recommendations });
    }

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

async function rankRecommendationsForView(
  state: RecommendationState,
  recommendations: Recommendation[],
  contents: ContentItem[],
  view: UserFeedView,
): Promise<Recommendation[]> {
  if (recommendations.length === 0) return [];
  const contentById = new Map(contents.map((item) => [item.id, item]));
  const userArticles = await state.storage.listUserArticles({ limit: 500 }).catch(() => []);
  const visitedUrls = new Set(userArticles.map((a) => a.url));

  // 从 config 表读取 AlgorithmPreferences（和 Control 页面共享同一份数据）
  const preferences = await loadAlgorithmPreferences(state.storage);

  // 构建实体亲和度映射（explore 排序需要）
  const entityAffinities = buildEntityAffinityMap(state.memory.semantic.export().entities);

  return filterAndSortRecommendationsForView({
    recommendations,
    contents: contentById,
    view,
    preferences,
    visitedUrls,
    entityAffinities,
  });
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
