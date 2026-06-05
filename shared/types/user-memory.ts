import type { UserPreferenceProfile } from './preferences.js';

export type UserFeedView = 'briefing' | 'fit' | 'explore';

export const USER_FEED_VIEWS: UserFeedView[] = ['briefing', 'fit', 'explore'];

export type MemoryDiffKind = 'save' | 'unsave' | 'move' | 'positive_feedback' | 'negative_feedback' | 'neutral_feedback' | 'preference_change';

export type MemoryDiffScope = 'article' | 'entity' | 'topic' | 'source';

export type MemoryDiffMetric =
  | 'saved'
  | 'saved_category'
  | 'user_affinity'
  | 'user_interest'
  | 'quality_score'
  | 'user_weight';

export type MemoryDiffValue = string | number | boolean;

export interface MemoryDiffChange {
  scope: MemoryDiffScope;
  metric: MemoryDiffMetric;
  target: string;
  before?: MemoryDiffValue;
  after?: MemoryDiffValue;
  delta?: number;
}

export interface MemoryDiff {
  kind: MemoryDiffKind;
  changes: MemoryDiffChange[];
}

export interface UserArticleMemory {
  url: string;
  title: string;
  domain: string;
  sourceId?: string;
  sourceName?: string;
  summary?: string;
  topics: string[];
  entities: string[];
  firstSeenAt: string;
  lastSeenAt: string;
  visitCount: number;
  activeTimeMs: number;
  visibleTimeMs: number;
  maxScrollDepth: number;
  contentId?: string;
  savedAt?: string;
  savedCategory?: string;
}

export interface UserArticleSaveRequest {
  url: string;
  title?: string;
  domain?: string;
  sourceId?: string;
  sourceName?: string;
  summary?: string;
  topics?: string[];
  entities?: string[];
  contentId?: string;
  saved?: boolean;
  savedCategory?: string;
}

export interface UserMemoryResponse {
  articles: UserArticleMemory[];
  savedArticles: UserArticleMemory[];
  savedCategories: string[];
  domains: string[];
  profile: UserPreferenceProfile;
}
