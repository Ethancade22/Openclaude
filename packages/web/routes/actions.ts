import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
import type { MemoryManager } from '@openclaude/memory';
import type { IStorage } from '@openclaude/storage';
import type {
  ContentItem,
  DismissReason,
  FeedbackRating,
  Recommendation,
  SemanticEntity,
  TopicCluster,
  UserAction,
  UserFeedback,
} from '@openclaude/shared';

export interface ActionState {
  memory: MemoryManager;
  storage: IStorage;
  latestRecommendations: Recommendation[];
  latestItems: ContentItem[];
}

interface ActionRequestBody {
  recommendationId: string;
  contentId: string;
  action?: 'save' | 'dismiss' | 'click';
  rating?: FeedbackRating;
  dismissReason?: DismissReason;
  comment?: string;
}

export default function actionRoutes(state: ActionState): Hono {
  const router = new Hono();

  router.post('/', async (c) => {
    const body = await c.req.json<ActionRequestBody>().catch(() => undefined);
    if (!body?.contentId) {
      return c.json({ error: 'Missing required field: contentId' }, 400);
    }

    const content = await findContent(state, body.contentId);
    if (!content) {
      return c.json({ error: 'Content not found' }, 404);
    }

    const hasExplicitFeedback = isExplicitFeedback(body);
    const rating = hasExplicitFeedback ? body.rating ?? ratingFromAction(body.action) : undefined;
    const userAction = actionFromRequest(body.action, rating);
    const memoryWrite = state.memory.recordAction({
      content,
      action: userAction,
      triggerSource: 'recommendation',
      sourceTrace: { recommendationId: body.recommendationId },
    });

    if (memoryWrite.entry) {
      await state.storage.saveEpisodicEntry(memoryWrite.entry);
    }

    let feedback: UserFeedback | null = null;
    if (rating) {
      await applyFeedbackAdjustments(state, content, rating, body.dismissReason);

      feedback = {
        id: randomUUID(),
        recommendationId: body.recommendationId ?? '',
        contentId: body.contentId,
        rating,
        dismissReason: rating === 'negative' ? body.dismissReason : undefined,
        comment: body.comment?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      const recommendation = state.latestRecommendations.find((rec) => rec.id === body.recommendationId)
        ?? (await state.storage.getRecommendations(100)).find((rec) => rec.id === body.recommendationId);
      if (recommendation) {
        recommendation.hasFeedback = true;
        await state.storage.markRecommendationFeedback(recommendation.id, feedback);
        const inMemory = state.latestRecommendations.find((rec) => rec.id === recommendation.id);
        if (inMemory) inMemory.hasFeedback = true;
      }
    }

    if (userAction === 'read' || userAction === 'click') {
      await state.storage.markAsRead(body.contentId);
    }

    await state.memory.persistSemanticState();

    return c.json({
      feedback,
      memoryWriteResult: {
        count: memoryWrite.count,
        sideEffects: memoryWrite.sideEffects,
      },
    });
  });

  return router;
}

function ratingFromAction(action: ActionRequestBody['action']): FeedbackRating {
  if (action === 'save') return 'positive';
  if (action === 'dismiss') return 'negative';
  return 'neutral';
}

function isExplicitFeedback(body: ActionRequestBody): boolean {
  return body.rating !== undefined || body.action === 'save' || body.action === 'dismiss';
}

function actionFromRequest(action: ActionRequestBody['action'], rating?: FeedbackRating): UserAction {
  if (action === 'click') return 'read';
  if (action === 'save' || rating === 'positive') return 'save';
  if (action === 'dismiss' || rating === 'negative') return 'dismiss';
  return 'view';
}

async function findContent(state: ActionState, id: string): Promise<ContentItem | undefined> {
  return state.latestItems.find((item) => item.id === id) ?? await state.storage.getContent(id);
}

async function applyFeedbackAdjustments(
  state: ActionState,
  content: ContentItem,
  rating: FeedbackRating,
  dismissReason?: DismissReason,
): Promise<void> {
  const entityDelta = getEntityDelta(rating, dismissReason);
  const topicDelta = getTopicDelta(rating, dismissReason);
  const updatedEntities: SemanticEntity[] = [];

  for (const extracted of content.entities ?? []) {
    const entity = state.memory.semantic.getEntityByName(extracted.name);
    if (!entity) continue;
    state.memory.semantic.updateAffinity(entity.id, entityDelta);
    const updated = state.memory.semantic.getEntity(entity.id);
    if (updated) updatedEntities.push(updated);
  }

  const updatedEntityIds = new Set(updatedEntities.map((entity) => entity.id));
  const topics = state.memory.semantic.listTopics();
  for (const topic of topics) {
    if (
      topic.contentIds.includes(content.id) ||
      topic.entityIds.some((id) => updatedEntityIds.has(id))
    ) {
      updateTopic(state, topic, topicDelta);
    }
  }

  const source = await state.storage.getContentSource(content.sourceId);
  if (!source) return;

  if (rating === 'positive') {
    await state.storage.updateContentSource(source.id, {
      qualityScore: clamp01(source.qualityScore + 0.03),
      userWeight: clampWeight(source.userWeight + 0.05),
    });
  } else if (dismissReason === 'bad_source') {
    await state.storage.updateContentSource(source.id, {
      qualityScore: clamp01(source.qualityScore - 0.12),
      userWeight: clampWeight(source.userWeight - 0.2),
    });
  }
}

function updateTopic(state: ActionState, topic: TopicCluster, delta: number): void {
  const interest = clamp01(topic.userInterest + delta);
  const trend: TopicCluster['trend'] =
    delta > 0.05 ? 'rising' : delta < -0.08 ? 'declining' : topic.trend === 'new' ? 'stable' : topic.trend;
  state.memory.semantic.updateTopicInterest(topic.id, interest, trend);
}

function getEntityDelta(rating: FeedbackRating, dismissReason?: DismissReason): number {
  if (rating === 'positive') return 0.12;
  if (rating === 'neutral') return 0.02;
  switch (dismissReason) {
    case 'already_know': return -0.04;
    case 'not_interested': return -0.14;
    case 'bad_source': return -0.02;
    case 'temp_skip': return 0;
    default: return -0.08;
  }
}

function getTopicDelta(rating: FeedbackRating, dismissReason?: DismissReason): number {
  if (rating === 'positive') return 0.1;
  if (rating === 'neutral') return 0.01;
  switch (dismissReason) {
    case 'already_know': return -0.03;
    case 'not_interested': return -0.12;
    case 'bad_source':
    case 'temp_skip':
      return 0;
    default:
      return -0.06;
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function clampWeight(value: number): number {
  return Math.max(0.1, Math.min(2, value));
}
