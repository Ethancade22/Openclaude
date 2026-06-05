import { Hono } from 'hono';
import { createHash, randomUUID } from 'node:crypto';
import type { MemoryManager } from '@openclaude/memory';
import type { IStorage } from '@openclaude/storage';
import type {
  ContentItem,
  DismissReason,
  FeedbackRating,
  MemoryDiff,
  MemoryDiffChange,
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
  recommendationId?: string;
  contentId?: string;
  contentDraft?: {
    title: string;
    url: string;
    sourceId: string;
    sourceName: string;
    summary?: string;
    publishedAt?: string;
    categories?: string[];
  };
  action?: 'save' | 'dismiss' | 'click' | 'view';
  rating?: FeedbackRating;
  dismissReason?: DismissReason;
  comment?: string;
  readDurationSec?: number;
}

export default function actionRoutes(state: ActionState): Hono {
  const router = new Hono();

  router.post('/', async (c) => {
    const body = await c.req.json<ActionRequestBody>().catch(() => undefined);
    if (!body || (!body.contentId && !body.contentDraft)) {
      return c.json({ error: 'Missing required field: contentId or contentDraft' }, 400);
    }

    const content = await resolveActionContent(state, body);
    if (!content) {
      return c.json({ error: 'Content not found' }, 404);
    }

    const hasExplicitFeedback = isExplicitFeedback(body);
    const rating = hasExplicitFeedback ? body.rating ?? ratingFromAction(body.action) : undefined;
    const userAction = actionFromRequest(body.action, rating);
    const memoryWrite = state.memory.recordAction({
      content,
      action: userAction,
      triggerSource: actionTriggerSource(body),
      sourceTrace: { recommendationId: body.recommendationId },
      readDurationSec: body.readDurationSec,
      engagement: body.readDurationSec ? { readDurationSec: body.readDurationSec } : undefined,
    });

    if (memoryWrite.entry) {
      await state.storage.saveEpisodicEntry(memoryWrite.entry);
    }

    // Save action: record episodic + user article, but do NOT set hasFeedback
    // so the user can still give explicit rating feedback (more/less like this)
    if (body.action === 'save') {
      await state.storage.upsertUserArticle({
        ...contentToUserArticle(content),
        saved: true,
        savedCategory: '收藏',
      });

      await state.memory.persistSemanticState();

      return c.json({
        feedback: null,
        memoryWriteResult: {
          count: memoryWrite.count,
          sideEffects: memoryWrite.sideEffects,
        },
        memoryDiff: buildSaveMemoryDiff(content),
      });
    }

    let feedback: UserFeedback | null = null;
    let memoryDiff: MemoryDiff | undefined;
    if (rating) {
      const changes = await applyFeedbackAdjustments(state, content, rating, body.dismissReason);
      memoryDiff = {
        kind: rating === 'positive'
          ? 'positive_feedback'
          : rating === 'negative'
            ? 'negative_feedback'
            : 'neutral_feedback',
        changes,
      };

      feedback = {
        id: randomUUID(),
        recommendationId: body.recommendationId ?? '',
        contentId: content.id,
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
      await state.storage.markAsRead(content.id);
    }

    if (userAction === 'read' || userAction === 'click' || userAction === 'view') {
      await state.storage.upsertUserArticle({
        ...contentToUserArticle(content),
      });
    }

    await state.memory.persistSemanticState();

    return c.json({
      feedback,
      memoryWriteResult: {
        count: memoryWrite.count,
        sideEffects: memoryWrite.sideEffects,
      },
      memoryDiff,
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
  return body.rating !== undefined || body.action === 'dismiss';
}

function actionFromRequest(action: ActionRequestBody['action'], rating?: FeedbackRating): UserAction {
  if (action === 'click') return 'read';
  if (action === 'view') return 'view';
  if (action === 'save' || rating === 'positive') return 'save';
  if (action === 'dismiss' || rating === 'negative') return 'dismiss';
  return 'view';
}

function actionTriggerSource(body: ActionRequestBody): 'recommendation' | 'search' | 'feed_browse' | 'manual' {
  if (body.recommendationId) return 'recommendation';
  if (body.contentDraft?.categories?.some((category) => category.toLowerCase() === 'search')) return 'search';
  if (body.contentDraft) return 'feed_browse';
  return 'manual';
}

function contentToUserArticle(content: ContentItem): {
  url: string;
  title: string;
  domain?: string;
  sourceId: string;
  sourceName?: string;
  summary?: string;
  topics: string[];
  entities: string[];
  contentId: string;
} {
  return {
    url: content.url,
    title: content.title,
    domain: parseDomain(content.url),
    sourceId: content.sourceId,
    sourceName: content.meta?.author,
    summary: content.summary,
    topics: content.meta?.categories ?? [],
    entities: (content.entities ?? []).map((entity) => entity.name),
    contentId: content.id,
  };
}

function parseDomain(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

async function findContent(state: ActionState, id: string): Promise<ContentItem | undefined> {
  return state.latestItems.find((item) => item.id === id) ?? await state.storage.getContent(id);
}

async function findContentByUrl(state: ActionState, url: string): Promise<ContentItem | undefined> {
  const normalizedUrl = normalizeUrl(url);
  return state.latestItems.find((item) => normalizeUrl(item.url) === normalizedUrl)
    ?? await state.storage.getContentByUrl(normalizedUrl);
}

async function resolveActionContent(
  state: ActionState,
  body: ActionRequestBody,
): Promise<ContentItem | undefined> {
  if (body.contentId) {
    return findContent(state, body.contentId);
  }
  if (!body.contentDraft) {
    return undefined;
  }

  const draft = toDraftContent(body.contentDraft);
  const existing = await findContent(state, draft.id) ?? await findContentByUrl(state, draft.url);
  const merged = existing ? mergeDraftContent(existing, draft) : draft;
  await state.storage.saveContent(merged);
  const existingIndex = state.latestItems.findIndex((item) => item.id === merged.id);
  if (existingIndex >= 0) {
    state.latestItems[existingIndex] = merged;
  } else {
    state.latestItems.unshift(merged);
  }
  return merged;
}

function toDraftContent(draft: NonNullable<ActionRequestBody['contentDraft']>): ContentItem {
  const url = normalizeUrl(draft.url);
  const now = new Date().toISOString();
  return {
    id: stableContentId(draft.sourceId, url, draft.title),
    title: draft.title.trim() || url,
    content: draft.summary?.trim() || draft.title.trim(),
    summary: draft.summary?.trim() || undefined,
    url,
    sourceId: draft.sourceId.trim() || 'manual',
    sourceType: 'api',
    contentType: 'article',
    meta: {
      author: draft.sourceName.trim(),
      publishedAt: draft.publishedAt,
      categories: uniqueStrings(draft.categories ?? []),
      language: inferLanguage(draft.title, draft.summary),
    },
    fetchedAt: now,
    entities: [],
    isRead: false,
  };
}

function mergeDraftContent(existing: ContentItem, draft: ContentItem): ContentItem {
  return {
    ...existing,
    title: draft.title,
    content: draft.content,
    summary: draft.summary,
    url: draft.url,
    sourceId: draft.sourceId,
    sourceType: draft.sourceType,
    contentType: draft.contentType,
    meta: {
      ...existing.meta,
      ...draft.meta,
      categories: draft.meta.categories?.length ? draft.meta.categories : existing.meta.categories,
      publishedAt: draft.meta.publishedAt ?? existing.meta.publishedAt,
      author: draft.meta.author ?? existing.meta.author,
      language: draft.meta.language ?? existing.meta.language,
    },
    fetchedAt: existing.fetchedAt,
    isRead: existing.isRead,
  };
}

async function applyFeedbackAdjustments(
  state: ActionState,
  content: ContentItem,
  rating: FeedbackRating,
  dismissReason?: DismissReason,
): Promise<MemoryDiffChange[]> {
  const entityDelta = getEntityDelta(rating, dismissReason);
  const topicDelta = getTopicDelta(rating, dismissReason);
  const updatedEntities: SemanticEntity[] = [];
  const changes: MemoryDiffChange[] = [];

  for (const extracted of content.entities ?? []) {
    const entity = state.memory.semantic.getEntityByName(extracted.name);
    if (!entity) continue;
    const before = entity.userAffinity;
    state.memory.semantic.updateAffinity(entity.id, entityDelta);
    const updated = state.memory.semantic.getEntity(entity.id);
    if (!updated) continue;
    updatedEntities.push(updated);
    changes.push({
      scope: 'entity',
      metric: 'user_affinity',
      target: updated.name,
      before: roundMetric(before),
      after: roundMetric(updated.userAffinity),
      delta: roundMetric(updated.userAffinity - before),
    });
  }

  const updatedEntityIds = new Set(updatedEntities.map((entity) => entity.id));
  const topics = state.memory.semantic.listTopics();
  for (const topic of topics) {
    if (
      topic.contentIds.includes(content.id) ||
      topic.entityIds.some((id) => updatedEntityIds.has(id))
    ) {
      const topicChange = updateTopic(state, topic, topicDelta);
      if (topicChange) {
        changes.push({
          scope: 'topic',
          metric: 'user_interest',
          target: topic.name,
          before: roundMetric(topicChange.before),
          after: roundMetric(topicChange.after),
          delta: roundMetric(topicChange.after - topicChange.before),
        });
      }
    }
  }

  const source = await state.storage.getContentSource(content.sourceId);
  if (!source) return changes;

  if (rating === 'positive') {
    const nextQualityScore = clamp01(source.qualityScore + 0.03);
    const nextUserWeight = clampWeight(source.userWeight + 0.05);
    await state.storage.updateContentSource(source.id, {
      qualityScore: nextQualityScore,
      userWeight: nextUserWeight,
    });
    changes.push({
      scope: 'source',
      metric: 'quality_score',
      target: source.displayName,
      before: roundMetric(source.qualityScore),
      after: roundMetric(nextQualityScore),
      delta: roundMetric(nextQualityScore - source.qualityScore),
    });
    changes.push({
      scope: 'source',
      metric: 'user_weight',
      target: source.displayName,
      before: roundMetric(source.userWeight),
      after: roundMetric(nextUserWeight),
      delta: roundMetric(nextUserWeight - source.userWeight),
    });
  } else if (dismissReason === 'bad_source') {
    const nextQualityScore = clamp01(source.qualityScore - 0.12);
    const nextUserWeight = clampWeight(source.userWeight - 0.2);
    await state.storage.updateContentSource(source.id, {
      qualityScore: nextQualityScore,
      userWeight: nextUserWeight,
    });
    changes.push({
      scope: 'source',
      metric: 'quality_score',
      target: source.displayName,
      before: roundMetric(source.qualityScore),
      after: roundMetric(nextQualityScore),
      delta: roundMetric(nextQualityScore - source.qualityScore),
    });
    changes.push({
      scope: 'source',
      metric: 'user_weight',
      target: source.displayName,
      before: roundMetric(source.userWeight),
      after: roundMetric(nextUserWeight),
      delta: roundMetric(nextUserWeight - source.userWeight),
    });
  }

  return changes;
}

function updateTopic(
  state: ActionState,
  topic: TopicCluster,
  delta: number,
): { before: number; after: number } | undefined {
  if (delta === 0) return undefined;
  const interest = clamp01(topic.userInterest + delta);
  const trend: TopicCluster['trend'] =
    delta > 0.05 ? 'rising' : delta < -0.08 ? 'declining' : topic.trend === 'new' ? 'stable' : topic.trend;
  state.memory.semantic.updateTopicInterest(topic.id, interest, trend);
  return { before: topic.userInterest, after: interest };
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

function buildSaveMemoryDiff(content: ContentItem): MemoryDiff {
  return {
    kind: 'save',
    changes: [
      {
        scope: 'article',
        metric: 'saved',
        target: content.title,
        after: true,
      },
      {
        scope: 'article',
        metric: 'saved_category',
        target: content.title,
        after: '收藏',
      },
    ],
  };
}

function roundMetric(value: number): number {
  return Math.round(value * 100) / 100;
}

function stableContentId(sourceId: string, url: string, title: string): string {
  return createHash('sha1')
    .update(`${sourceId}:${url}:${title}`)
    .digest('hex');
}

function normalizeUrl(value: string): string {
  try {
    return new URL(value).href;
  } catch {
    return value;
  }
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function inferLanguage(title: string, summary?: string): 'zh' | 'en' {
  return /[\u4e00-\u9fff]/.test(`${title} ${summary ?? ''}`) ? 'zh' : 'en';
}
