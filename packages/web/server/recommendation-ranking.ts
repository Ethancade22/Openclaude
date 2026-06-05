import type {
  AlgorithmPreferences,
  ContentItem,
  Recommendation,
  SemanticEntity,
  UserFeedView,
} from '@openclaude/shared';

const FEED_VIEWS: UserFeedView[] = ['briefing', 'fit', 'explore'];

export interface RecommendationRankingOptions {
  recommendations: Recommendation[];
  contents: Map<string, ContentItem>;
  view: UserFeedView;
  preferences: AlgorithmPreferences;
  visitedUrls?: Set<string>;
  entityAffinities?: Map<string, number>;
  nowMs?: number;
}

export function normalizeFeedView(value: string | undefined): UserFeedView {
  return FEED_VIEWS.includes(value as UserFeedView) ? value as UserFeedView : 'briefing';
}

/**
 * 统一评分后的视图策略：只做过滤 + 排序，不改 score。
 *
 * - briefing: freshnessWindowHours 内，按发布时间倒序
 * - fit:      使用 Pipeline 已筛好的 fresh + stale exception 池，按 score 倒序
 * - explore:  freshnessWindowHours 内，排除已访问，按探索分倒序
 */
export function filterAndSortRecommendationsForView(options: RecommendationRankingOptions): Recommendation[] {
  const {
    recommendations,
    contents,
    view,
    preferences,
    visitedUrls = new Set<string>(),
    entityAffinities = new Map<string, number>(),
    nowMs = Date.now(),
  } = options;

  let filtered = recommendations;
  if (view !== 'fit') {
    const windowMs = preferences.freshnessWindowHours * 3_600_000;
    const cutoff = nowMs - windowMs;
    filtered = recommendations.filter((rec) => {
      const content = contents.get(rec.contentId);
      if (!content?.meta?.publishedAt && !content?.fetchedAt) return true;
      const ms = Date.parse(content.meta?.publishedAt ?? content.fetchedAt);
      if (!Number.isFinite(ms)) return true;
      return ms >= cutoff;
    });
  }

  if (view === 'explore') {
    filtered = filtered.filter((rec) => {
      const content = contents.get(rec.contentId);
      return !content || !visitedUrls.has(content.url);
    });
  }

  const ranked = [...filtered];
  if (view === 'briefing') {
    ranked.sort((a, b) => {
      const dateA = Date.parse(contents.get(a.contentId)?.meta?.publishedAt ?? '');
      const dateB = Date.parse(contents.get(b.contentId)?.meta?.publishedAt ?? '');
      return dateB - dateA;
    });
  } else if (view === 'explore') {
    ranked.sort((a, b) => {
      const scoreA = computeExploreScore(a, contents, entityAffinities, preferences.explorationRatio, nowMs);
      const scoreB = computeExploreScore(b, contents, entityAffinities, preferences.explorationRatio, nowMs);
      return scoreB - scoreA;
    });
  } else {
    ranked.sort((a, b) => b.score - a.score);
  }

  return ranked;
}

/**
 * ratio=0 退化为 base score；ratio 越高，越偏好新内容、未知/低亲和实体。
 */
export function computeExploreScore(
  rec: Recommendation,
  contents: Map<string, ContentItem>,
  entityAffinities: Map<string, number>,
  ratio: number,
  nowMs = Date.now(),
): number {
  const content = contents.get(rec.contentId);
  if (!content) return rec.score;

  const publishedAt = content.meta?.publishedAt ?? content.fetchedAt;
  const freshness = computeFreshness(publishedAt, nowMs);

  let maxAffinity = 0;
  let unknownCount = 0;
  if (content.entities) {
    for (const entity of content.entities) {
      const affinity = entityAffinities.get(entity.name.toLowerCase());
      if (affinity === undefined) {
        unknownCount++;
      } else {
        maxAffinity = Math.max(maxAffinity, affinity);
      }
    }
  }

  return rec.score * (1 - ratio * 0.3)
    + freshness * ratio * 0.5
    - maxAffinity * ratio * 0.6
    + unknownCount * ratio * 0.1;
}

export function buildEntityAffinityMap(entities: SemanticEntity[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const entity of entities) {
    map.set(entity.name.toLowerCase(), entity.userAffinity);
  }
  return map;
}

function computeFreshness(value: string | undefined, nowMs: number): number {
  if (!value) return 0;
  const then = Date.parse(value);
  if (!Number.isFinite(then)) return 0;
  const ageHours = Math.max(0, (nowMs - then) / 3_600_000);
  return Math.max(0, 1 - ageHours / 96);
}
