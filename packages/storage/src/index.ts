/**
 * Storage — SQLite 存储层
 *
 * [C→X] 接口定义 by Claude，better-sqlite3 实现由 Codex 完成
 *
 * 职责：
 * - SQLite 数据库初始化 + Schema 管理
 * - 内容 CRUD (ContentItem)
 * - 记忆持久化 (EpisodicEntry, SemanticEntity, SemanticRelation, TopicCluster)
 * - 推荐记录 CRUD
 * - 配置读写
 * - 事务支持
 */

import type {
  BrowserReadingEvent,
  ContentItem,
  ContentSource,
  EpisodicEntry,
  LLMUsageRecord,
  SemanticEntity,
  SemanticRelation,
  TopicCluster,
  GenerativeInsight,
  Recommendation,
  UserArticleMemory,
  UserArticleSaveRequest,
  UserFeedback,
  PipelineStats,
} from '@openclaude/shared';

// ============================================================
// Storage 接口 — 所有方法必须用参数化查询，禁止字符串拼接
// [X] Codex 实现：基于 better-sqlite3
// ============================================================

export interface IStorage {
  /** 初始化数据库 (创建表、索引) */
  init(): Promise<void>;

  /** 关闭连接 */
  close(): void;

  // ===== Content =====

  saveContent(item: ContentItem): Promise<void>;
  saveContents(items: ContentItem[]): Promise<void>;
  getContent(id: string): Promise<ContentItem | undefined>;
  getContentByUrl(url: string): Promise<ContentItem | undefined>;
  getContents(ids: string[]): Promise<ContentItem[]>;
  getContentsBySource(sourceId: string, limit?: number): Promise<ContentItem[]>;
  markAsRead(id: string): Promise<void>;
  getContentCount(): Promise<number>;
  getExistingUrls(urls: string[]): Promise<Set<string>>;

  // ===== Content Source =====

  saveContentSource(source: ContentSource): Promise<void>;
  getContentSource(id: string): Promise<ContentSource | undefined>;
  listContentSources(): Promise<ContentSource[]>;
  updateContentSource(id: string, updates: Partial<ContentSource>): Promise<void>;
  deleteContentSource(id: string): Promise<void>;

  // ===== Episodic Memory =====

  saveEpisodicEntry(entry: EpisodicEntry): Promise<void>;
  getEpisodicEntries(contentId: string): Promise<EpisodicEntry[]>;
  getEpisodicEntriesByIds(ids: string[]): Promise<EpisodicEntry[]>;
  queryEpisodicEntries(filter: {
    fromTime?: string;
    toTime?: string;
    actions?: string[];
    limit?: number;
  }): Promise<EpisodicEntry[]>;
  deleteEpisodicEntry(id: string): Promise<void>;
  getEpisodicCount(): Promise<number>;

  // ===== Semantic Memory =====

  saveEntity(entity: SemanticEntity): Promise<void>;
  getEntity(id: string): Promise<SemanticEntity | undefined>;
  getEntities(ids: string[]): Promise<SemanticEntity[]>;
  getEntityByName(name: string): Promise<SemanticEntity | undefined>;
  listEntitiesByType(type: string): Promise<SemanticEntity[]>;
  updateEntityAffinity(id: string, affinity: number): Promise<void>;
  getEntityCount(): Promise<number>;

  saveRelation(relation: SemanticRelation): Promise<void>;
  getRelations(entityId: string): Promise<SemanticRelation[]>;
  listRelations(limit?: number): Promise<SemanticRelation[]>;
  getRelationCount(): Promise<number>;

  saveTopic(topic: TopicCluster): Promise<void>;
  getTopic(id: string): Promise<TopicCluster | undefined>;
  listTopics(): Promise<TopicCluster[]>;
  updateTopicInterest(id: string, interest: number, trend: string): Promise<void>;

  // ===== Generative Memory =====

  saveInsight(insight: GenerativeInsight): Promise<void>;
  getInsightsByIds(ids: string[]): Promise<GenerativeInsight[]>;
  getInsights(type?: string): Promise<GenerativeInsight[]>;
  getInsightCount(): Promise<number>;

  // ===== Recommendations =====

  saveRecommendation(rec: Recommendation): Promise<void>;
  getRecommendations(limit?: number): Promise<Recommendation[]>;
  markRecommendationFeedback(id: string, feedback: UserFeedback): Promise<void>;

  // ===== Browser Events =====

  saveBrowserEvents(events: BrowserReadingEvent[]): Promise<void>;
  listBrowserEvents(limit?: number): Promise<BrowserReadingEvent[]>;

  // ===== User Article Memory =====

  upsertUserArticle(article: UserArticleSaveRequest): Promise<UserArticleMemory>;
  listUserArticles(filter?: {
    savedOnly?: boolean;
    category?: string;
    q?: string;
    limit?: number;
  }): Promise<UserArticleMemory[]>;

  // ===== LLM Usage =====

  saveLLMUsage(record: LLMUsageRecord): Promise<void>;
  listLLMUsage(limit?: number): Promise<LLMUsageRecord[]>;

  // ===== Pipeline Stats =====

  savePipelineStats(stats: PipelineStats): Promise<void>;
  getLatestPipelineStats(): Promise<PipelineStats | undefined>;
  listPipelineStats(limit?: number): Promise<PipelineStats[]>;

  // ===== Config =====

  getConfig(key: string): Promise<string | undefined>;
  setConfig(key: string, value: string): Promise<void>;

  // ===== Bulk Operations =====

  /** 在事务中执行批量操作 */
  transaction<T>(fn: () => Promise<T>): Promise<T>;

  /** 清除所有数据 (保留表结构) */
  clearAll(): Promise<void>;
}

// ============================================================
// Schema — SQLite 建表语句
// Codex 实现时参考此 Schema
// ============================================================

export const SCHEMA = `
-- 内容表
CREATE TABLE IF NOT EXISTS content (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  summary TEXT,
  url TEXT NOT NULL UNIQUE,
  source_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'article',
  meta_json TEXT DEFAULT '{}',
  fetched_at TEXT NOT NULL,
  simhash TEXT,
  embedding_json TEXT,
  entities_json TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_content_source ON content(source_id);
CREATE INDEX IF NOT EXISTS idx_content_fetched ON content(fetched_at);

-- 内容源表
CREATE TABLE IF NOT EXISTS content_source (
  id TEXT PRIMARY KEY,
  plugin_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  description TEXT DEFAULT '',
  feed_url TEXT,
  refresh_interval_ms INTEGER NOT NULL DEFAULT 3600000,
  last_fetched_at TEXT,
  quality_score REAL NOT NULL DEFAULT 0.5,
  enabled INTEGER NOT NULL DEFAULT 1,
  user_weight REAL NOT NULL DEFAULT 1.0
);

-- 情节记忆表
CREATE TABLE IF NOT EXISTS episodic_entry (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL,
  action TEXT NOT NULL,
  time_of_day TEXT NOT NULL,
  day_type TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  device TEXT,
  read_duration_sec INTEGER,
  read_progress REAL,
  annotation TEXT,
  trigger_source TEXT NOT NULL DEFAULT 'manual',
  source_trace_json TEXT DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_episodic_content ON episodic_entry(content_id);
CREATE INDEX IF NOT EXISTS idx_episodic_time ON episodic_entry(timestamp);

-- 语义实体表
CREATE TABLE IF NOT EXISTS semantic_entity (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  description TEXT,
  embedding_json TEXT,
  frequency INTEGER NOT NULL DEFAULT 1,
  last_seen_at TEXT NOT NULL,
  user_affinity REAL NOT NULL DEFAULT 0.5,
  content_ids_json TEXT DEFAULT '[]',
  attributes_json TEXT DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_entity_type ON semantic_entity(type);
CREATE INDEX IF NOT EXISTS idx_entity_affinity ON semantic_entity(user_affinity);

-- 语义关系表
CREATE TABLE IF NOT EXISTS semantic_relation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_entity_id TEXT NOT NULL,
  to_entity_id TEXT NOT NULL,
  relation_type TEXT NOT NULL,
  strength REAL NOT NULL DEFAULT 0.5,
  evidence_content_ids_json TEXT DEFAULT '[]',
  established_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_relation_from ON semantic_relation(from_entity_id);
CREATE INDEX IF NOT EXISTS idx_relation_to ON semantic_relation(to_entity_id);

-- 主题聚类表
CREATE TABLE IF NOT EXISTS topic (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  keywords_json TEXT DEFAULT '[]',
  centroid_json TEXT,
  entity_ids_json TEXT DEFAULT '[]',
  content_ids_json TEXT DEFAULT '[]',
  user_interest REAL NOT NULL DEFAULT 0.5,
  trend TEXT NOT NULL DEFAULT 'new'
);

-- 生成式洞察表
CREATE TABLE IF NOT EXISTS generative_insight (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  related_entity_ids_json TEXT DEFAULT '[]',
  related_content_ids_json TEXT DEFAULT '[]',
  confidence REAL NOT NULL DEFAULT 0.5,
  generated_at TEXT NOT NULL
);

-- 推荐表
CREATE TABLE IF NOT EXISTS recommendation (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL,
  score REAL NOT NULL,
  personal_reason TEXT NOT NULL DEFAULT '',
  expert_reason TEXT NOT NULL DEFAULT '',
  active_style TEXT NOT NULL DEFAULT 'personal',
  evidence_json TEXT DEFAULT '{}',
  recommended_at TEXT NOT NULL,
  has_feedback INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rec_score ON recommendation(score DESC);

-- 反馈表
CREATE TABLE IF NOT EXISTS user_feedback (
  id TEXT PRIMARY KEY,
  recommendation_id TEXT NOT NULL,
  content_id TEXT NOT NULL,
  rating TEXT NOT NULL,
  dismiss_reason TEXT,
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 浏览器阅读行为事件表：只保存元数据，不保存正文
CREATE TABLE IF NOT EXISTS browser_event (
  id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT,
  domain TEXT NOT NULL,
  entered_at TEXT NOT NULL,
  left_at TEXT,
  active_time_ms INTEGER NOT NULL DEFAULT 0,
  visible_time_ms INTEGER NOT NULL DEFAULT 0,
  max_scroll_depth REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'browser_extension',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_browser_event_visit ON browser_event(visit_id);
CREATE INDEX IF NOT EXISTS idx_browser_event_domain ON browser_event(domain);

-- 用户文章记忆库：只保存文章元数据与行为聚合，不保存外部正文
CREATE TABLE IF NOT EXISTS user_articles (
  url TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  domain TEXT NOT NULL,
  source_id TEXT,
  source_name TEXT,
  summary TEXT,
  topics_json TEXT DEFAULT '[]',
  entities_json TEXT DEFAULT '[]',
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 0,
  active_time_ms INTEGER NOT NULL DEFAULT 0,
  visible_time_ms INTEGER NOT NULL DEFAULT 0,
  max_scroll_depth REAL NOT NULL DEFAULT 0,
  content_id TEXT,
  saved_at TEXT,
  saved_category TEXT
);

CREATE INDEX IF NOT EXISTS idx_user_articles_saved ON user_articles(saved_at);
CREATE INDEX IF NOT EXISTS idx_user_articles_domain ON user_articles(domain);
CREATE INDEX IF NOT EXISTS idx_user_articles_last_seen ON user_articles(last_seen_at);

-- LLM 调用用量表：用于追踪 token 与缓存命中
CREATE TABLE IF NOT EXISTS llm_usage (
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  cached_prompt_tokens INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_llm_usage_created ON llm_usage(created_at);

-- Pipeline 统计表
CREATE TABLE IF NOT EXISTS pipeline_stats (
  run_id TEXT PRIMARY KEY,
  triggered_at TEXT NOT NULL,
  completed_at TEXT,
  is_running INTEGER NOT NULL DEFAULT 0,
  stages_json TEXT DEFAULT '[]',
  total_input INTEGER NOT NULL DEFAULT 0,
  total_output INTEGER NOT NULL DEFAULT 0
);

-- 配置键值表
CREATE TABLE IF NOT EXISTS config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
` as const;

/**
 * JSON 序列化辅助 — 数组/对象字段存为 TEXT
 * Codex 实现时使用这些辅助函数处理 JSON 字段
 */
export function jsonArrayField<T>(items: T[]): string {
  return JSON.stringify(items);
}

export function parseJsonArrayField<T>(json: string): T[] {
  try {
    return JSON.parse(json) as T[];
  } catch {
    return [];
  }
}

export function jsonRecordField(record: Record<string, string>): string {
  return JSON.stringify(record);
}

export function parseJsonRecordField(json: string): Record<string, string> {
  try {
    return JSON.parse(json) as Record<string, string>;
  } catch {
    return {};
  }
}

export { SqliteStorage } from './sqlite-storage.js';
