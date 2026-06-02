import Database from 'better-sqlite3';
import type {
  ContentItem,
  ContentSource,
  EpisodicEntry,
  GenerativeInsight,
  PipelineStats,
  Recommendation,
  SemanticEntity,
  SemanticRelation,
  TopicCluster,
  UserFeedback,
} from '@openclaude/shared';
import type { IStorage } from './index.js';
import { SCHEMA } from './index.js';

type CountRow = { count: number };

type ContentRow = {
  id: string;
  title: string;
  content: string;
  summary: string | null;
  url: string;
  source_id: string;
  source_type: ContentItem['sourceType'];
  content_type: ContentItem['contentType'];
  meta_json: string | null;
  fetched_at: string;
  simhash: string | null;
  embedding_json: string | null;
  entities_json: string | null;
  is_read: number;
};

type ContentSourceRow = {
  id: string;
  plugin_name: string;
  display_name: string;
  source_type: ContentSource['sourceType'];
  description: string;
  feed_url: string | null;
  refresh_interval_ms: number;
  last_fetched_at: string | null;
  quality_score: number;
  enabled: number;
  user_weight: number;
};

type EpisodicRow = {
  id: string;
  content_id: string;
  action: EpisodicEntry['action'];
  time_of_day: EpisodicEntry['context']['timeOfDay'];
  day_type: EpisodicEntry['context']['dayType'];
  timestamp: string;
  device: string | null;
  read_duration_sec: number | null;
  read_progress: number | null;
  annotation: string | null;
  trigger_source: EpisodicEntry['triggerSource'];
  source_trace_json: string | null;
};

type EntityRow = {
  id: string;
  name: string;
  type: SemanticEntity['type'];
  description: string | null;
  embedding_json: string | null;
  frequency: number;
  last_seen_at: string;
  user_affinity: number;
  content_ids_json: string | null;
  attributes_json: string | null;
};

type RelationRow = {
  from_entity_id: string;
  to_entity_id: string;
  relation_type: SemanticRelation['relationType'];
  strength: number;
  evidence_content_ids_json: string | null;
  established_at: string;
};

type TopicRow = {
  id: string;
  name: string;
  keywords_json: string | null;
  centroid_json: string | null;
  entity_ids_json: string | null;
  content_ids_json: string | null;
  user_interest: number;
  trend: TopicCluster['trend'];
};

type InsightRow = {
  id: string;
  type: GenerativeInsight['type'];
  title: string;
  content: string;
  related_entity_ids_json: string | null;
  related_content_ids_json: string | null;
  confidence: number;
  generated_at: string;
};

type RecommendationRow = {
  id: string;
  content_id: string;
  score: number;
  personal_reason: string;
  expert_reason: string;
  active_style: Recommendation['activeStyle'];
  evidence_json: string | null;
  recommended_at: string;
  has_feedback: number;
};

type PipelineStatsRow = {
  run_id: string;
  triggered_at: string;
  completed_at: string | null;
  is_running: number;
  stages_json: string | null;
  total_input: number;
  total_output: number;
};

function toJson(value: unknown): string {
  return JSON.stringify(value);
}

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function optionalJson<T>(value: string | null | undefined): T | undefined {
  if (!value) return undefined;
  try {
    return JSON.parse(value) as T;
  } catch {
    return undefined;
  }
}

function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}

function placeholders(values: unknown[]): string {
  return values.map(() => '?').join(', ');
}

export class SqliteStorage implements IStorage {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
  }

  async init(): Promise<void> {
    this.db.exec(SCHEMA);
    this.ensureColumn('content', 'embedding_json', 'TEXT');
    this.ensureColumn('content', 'entities_json', 'TEXT');
    this.ensureColumn('episodic_entry', 'device', 'TEXT');
    this.ensureColumn('semantic_entity', 'embedding_json', 'TEXT');
    this.ensureColumn('topic', 'centroid_json', 'TEXT');
  }

  close(): void {
    this.db.close();
  }

  async saveContent(item: ContentItem): Promise<void> {
    this.db.prepare(`
      INSERT INTO content (
        id, title, content, summary, url, source_id, source_type, content_type,
        meta_json, fetched_at, simhash, embedding_json, entities_json, is_read
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        content = excluded.content,
        summary = excluded.summary,
        url = excluded.url,
        source_id = excluded.source_id,
        source_type = excluded.source_type,
        content_type = excluded.content_type,
        meta_json = excluded.meta_json,
        fetched_at = excluded.fetched_at,
        simhash = excluded.simhash,
        embedding_json = excluded.embedding_json,
        entities_json = excluded.entities_json,
        is_read = excluded.is_read
    `).run(
      item.id,
      item.title,
      item.content,
      item.summary ?? null,
      item.url,
      item.sourceId,
      item.sourceType,
      item.contentType,
      toJson(item.meta),
      item.fetchedAt,
      item.simhash ?? null,
      item.embedding ? toJson(item.embedding) : null,
      item.entities ? toJson(item.entities) : null,
      boolToInt(item.isRead),
    );
  }

  async saveContents(items: ContentItem[]): Promise<void> {
    await this.transaction(async () => {
      for (const item of items) {
        await this.saveContent(item);
      }
    });
  }

  async getContent(id: string): Promise<ContentItem | undefined> {
    const row = this.db.prepare('SELECT * FROM content WHERE id = ?').get(id) as ContentRow | undefined;
    return row ? mapContent(row) : undefined;
  }

  async getContents(ids: string[]): Promise<ContentItem[]> {
    if (ids.length === 0) return [];
    const rows = this.db.prepare(
      `SELECT * FROM content WHERE id IN (${placeholders(ids)})`,
    ).all(...ids) as ContentRow[];
    const byId = new Map(rows.map((row) => [row.id, mapContent(row)]));
    return ids.map((id) => byId.get(id)).filter((item): item is ContentItem => item !== undefined);
  }

  async getContentsBySource(sourceId: string, limit = 50): Promise<ContentItem[]> {
    const rows = this.db.prepare(
      'SELECT * FROM content WHERE source_id = ? ORDER BY fetched_at DESC LIMIT ?',
    ).all(sourceId, limit) as ContentRow[];
    return rows.map(mapContent);
  }

  async markAsRead(id: string): Promise<void> {
    this.db.prepare('UPDATE content SET is_read = 1 WHERE id = ?').run(id);
  }

  async getContentCount(): Promise<number> {
    return this.count('content');
  }

  async saveContentSource(source: ContentSource): Promise<void> {
    this.db.prepare(`
      INSERT INTO content_source (
        id, plugin_name, display_name, source_type, description, feed_url,
        refresh_interval_ms, last_fetched_at, quality_score, enabled, user_weight
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        plugin_name = excluded.plugin_name,
        display_name = excluded.display_name,
        source_type = excluded.source_type,
        description = excluded.description,
        feed_url = excluded.feed_url,
        refresh_interval_ms = excluded.refresh_interval_ms,
        last_fetched_at = excluded.last_fetched_at,
        quality_score = excluded.quality_score,
        enabled = excluded.enabled,
        user_weight = excluded.user_weight
    `).run(
      source.id,
      source.pluginName,
      source.displayName,
      source.sourceType,
      source.description,
      source.feedUrl ?? null,
      source.refreshIntervalMs,
      source.lastFetchedAt ?? null,
      source.qualityScore,
      boolToInt(source.enabled),
      source.userWeight,
    );
  }

  async getContentSource(id: string): Promise<ContentSource | undefined> {
    const row = this.db.prepare('SELECT * FROM content_source WHERE id = ?').get(id) as ContentSourceRow | undefined;
    return row ? mapContentSource(row) : undefined;
  }

  async listContentSources(): Promise<ContentSource[]> {
    const rows = this.db.prepare('SELECT * FROM content_source ORDER BY display_name ASC').all() as ContentSourceRow[];
    return rows.map(mapContentSource);
  }

  async updateContentSource(id: string, updates: Partial<ContentSource>): Promise<void> {
    const existing = await this.getContentSource(id);
    if (!existing) return;
    await this.saveContentSource({ ...existing, ...updates, id });
  }

  async deleteContentSource(id: string): Promise<void> {
    this.db.prepare('DELETE FROM content_source WHERE id = ?').run(id);
  }

  async saveEpisodicEntry(entry: EpisodicEntry): Promise<void> {
    this.db.prepare(`
      INSERT INTO episodic_entry (
        id, content_id, action, time_of_day, day_type, timestamp, device,
        read_duration_sec, read_progress, annotation, trigger_source, source_trace_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        content_id = excluded.content_id,
        action = excluded.action,
        time_of_day = excluded.time_of_day,
        day_type = excluded.day_type,
        timestamp = excluded.timestamp,
        device = excluded.device,
        read_duration_sec = excluded.read_duration_sec,
        read_progress = excluded.read_progress,
        annotation = excluded.annotation,
        trigger_source = excluded.trigger_source,
        source_trace_json = excluded.source_trace_json
    `).run(
      entry.id,
      entry.contentId,
      entry.action,
      entry.context.timeOfDay,
      entry.context.dayType,
      entry.context.timestamp,
      entry.context.device ?? null,
      entry.readDurationSec ?? null,
      entry.readProgress ?? null,
      entry.annotation ?? null,
      entry.triggerSource,
      toJson(entry.sourceTrace),
    );
  }

  async getEpisodicEntries(contentId: string): Promise<EpisodicEntry[]> {
    const rows = this.db.prepare(
      'SELECT * FROM episodic_entry WHERE content_id = ? ORDER BY timestamp DESC',
    ).all(contentId) as EpisodicRow[];
    return rows.map(mapEpisodicEntry);
  }

  async getEpisodicEntriesByIds(ids: string[]): Promise<EpisodicEntry[]> {
    if (ids.length === 0) return [];
    const rows = this.db.prepare(
      `SELECT * FROM episodic_entry WHERE id IN (${placeholders(ids)})`,
    ).all(...ids) as EpisodicRow[];
    const byId = new Map(rows.map((row) => [row.id, mapEpisodicEntry(row)]));
    return ids.map((id) => byId.get(id)).filter((entry): entry is EpisodicEntry => entry !== undefined);
  }

  async queryEpisodicEntries(filter: {
    fromTime?: string;
    toTime?: string;
    actions?: string[];
    limit?: number;
  }): Promise<EpisodicEntry[]> {
    const rows = this.db.prepare('SELECT * FROM episodic_entry ORDER BY timestamp DESC').all() as EpisodicRow[];
    let entries = rows.map(mapEpisodicEntry);
    if (filter.fromTime) {
      entries = entries.filter((entry) => entry.context.timestamp >= filter.fromTime!);
    }
    if (filter.toTime) {
      entries = entries.filter((entry) => entry.context.timestamp <= filter.toTime!);
    }
    if (filter.actions && filter.actions.length > 0) {
      const actions = new Set(filter.actions);
      entries = entries.filter((entry) => actions.has(entry.action));
    }
    return entries.slice(0, filter.limit ?? entries.length);
  }

  async deleteEpisodicEntry(id: string): Promise<void> {
    this.db.prepare('DELETE FROM episodic_entry WHERE id = ?').run(id);
  }

  async getEpisodicCount(): Promise<number> {
    return this.count('episodic_entry');
  }

  async saveEntity(entity: SemanticEntity): Promise<void> {
    this.db.prepare(`
      INSERT INTO semantic_entity (
        id, name, type, description, embedding_json, frequency, last_seen_at,
        user_affinity, content_ids_json, attributes_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        type = excluded.type,
        description = excluded.description,
        embedding_json = excluded.embedding_json,
        frequency = excluded.frequency,
        last_seen_at = excluded.last_seen_at,
        user_affinity = excluded.user_affinity,
        content_ids_json = excluded.content_ids_json,
        attributes_json = excluded.attributes_json
    `).run(
      entity.id,
      entity.name,
      entity.type,
      entity.description ?? null,
      entity.embedding ? toJson(entity.embedding) : null,
      entity.frequency,
      entity.lastSeenAt,
      entity.userAffinity,
      toJson(entity.contentIds),
      toJson(entity.attributes ?? {}),
    );
  }

  async getEntity(id: string): Promise<SemanticEntity | undefined> {
    const row = this.db.prepare('SELECT * FROM semantic_entity WHERE id = ?').get(id) as EntityRow | undefined;
    return row ? mapEntity(row) : undefined;
  }

  async getEntities(ids: string[]): Promise<SemanticEntity[]> {
    if (ids.length === 0) return [];
    const rows = this.db.prepare(
      `SELECT * FROM semantic_entity WHERE id IN (${placeholders(ids)})`,
    ).all(...ids) as EntityRow[];
    const byId = new Map(rows.map((row) => [row.id, mapEntity(row)]));
    return ids.map((id) => byId.get(id)).filter((entity): entity is SemanticEntity => entity !== undefined);
  }

  async getEntityByName(name: string): Promise<SemanticEntity | undefined> {
    const row = this.db.prepare('SELECT * FROM semantic_entity WHERE name = ?').get(name) as EntityRow | undefined;
    return row ? mapEntity(row) : undefined;
  }

  async listEntitiesByType(type: string): Promise<SemanticEntity[]> {
    const rows = this.db.prepare(
      'SELECT * FROM semantic_entity WHERE type = ? ORDER BY user_affinity DESC, frequency DESC',
    ).all(type) as EntityRow[];
    return rows.map(mapEntity);
  }

  async updateEntityAffinity(id: string, affinity: number): Promise<void> {
    this.db.prepare('UPDATE semantic_entity SET user_affinity = ? WHERE id = ?').run(affinity, id);
  }

  async getEntityCount(): Promise<number> {
    return this.count('semantic_entity');
  }

  async saveRelation(relation: SemanticRelation): Promise<void> {
    this.db.prepare(`
      INSERT INTO semantic_relation (
        from_entity_id, to_entity_id, relation_type, strength,
        evidence_content_ids_json, established_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      relation.fromEntityId,
      relation.toEntityId,
      relation.relationType,
      relation.strength,
      toJson(relation.evidenceContentIds),
      relation.establishedAt,
    );
  }

  async getRelations(entityId: string): Promise<SemanticRelation[]> {
    const rows = this.db.prepare(`
      SELECT * FROM semantic_relation
      WHERE from_entity_id = ? OR to_entity_id = ?
      ORDER BY established_at DESC
    `).all(entityId, entityId) as RelationRow[];
    return rows.map(mapRelation);
  }

  async listRelations(limit = 200): Promise<SemanticRelation[]> {
    const rows = this.db.prepare(`
      SELECT * FROM semantic_relation
      ORDER BY established_at DESC
      LIMIT ?
    `).all(limit) as RelationRow[];
    return rows.map(mapRelation);
  }

  async getRelationCount(): Promise<number> {
    return this.count('semantic_relation');
  }

  async saveTopic(topic: TopicCluster): Promise<void> {
    this.db.prepare(`
      INSERT INTO topic (
        id, name, keywords_json, centroid_json, entity_ids_json,
        content_ids_json, user_interest, trend
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        keywords_json = excluded.keywords_json,
        centroid_json = excluded.centroid_json,
        entity_ids_json = excluded.entity_ids_json,
        content_ids_json = excluded.content_ids_json,
        user_interest = excluded.user_interest,
        trend = excluded.trend
    `).run(
      topic.id,
      topic.name,
      toJson(topic.keywords),
      topic.centroid ? toJson(topic.centroid) : null,
      toJson(topic.entityIds),
      toJson(topic.contentIds),
      topic.userInterest,
      topic.trend,
    );
  }

  async getTopic(id: string): Promise<TopicCluster | undefined> {
    const row = this.db.prepare('SELECT * FROM topic WHERE id = ?').get(id) as TopicRow | undefined;
    return row ? mapTopic(row) : undefined;
  }

  async listTopics(): Promise<TopicCluster[]> {
    const rows = this.db.prepare('SELECT * FROM topic ORDER BY user_interest DESC, name ASC').all() as TopicRow[];
    return rows.map(mapTopic);
  }

  async updateTopicInterest(id: string, interest: number, trend: string): Promise<void> {
    this.db.prepare('UPDATE topic SET user_interest = ?, trend = ? WHERE id = ?').run(interest, trend, id);
  }

  async saveInsight(insight: GenerativeInsight): Promise<void> {
    this.db.prepare(`
      INSERT INTO generative_insight (
        id, type, title, content, related_entity_ids_json,
        related_content_ids_json, confidence, generated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        type = excluded.type,
        title = excluded.title,
        content = excluded.content,
        related_entity_ids_json = excluded.related_entity_ids_json,
        related_content_ids_json = excluded.related_content_ids_json,
        confidence = excluded.confidence,
        generated_at = excluded.generated_at
    `).run(
      insight.id,
      insight.type,
      insight.title,
      insight.content,
      toJson(insight.relatedEntityIds),
      toJson(insight.relatedContentIds),
      insight.confidence,
      insight.generatedAt,
    );
  }

  async getInsightsByIds(ids: string[]): Promise<GenerativeInsight[]> {
    if (ids.length === 0) return [];
    const rows = this.db.prepare(
      `SELECT * FROM generative_insight WHERE id IN (${placeholders(ids)})`,
    ).all(...ids) as InsightRow[];
    const byId = new Map(rows.map((row) => [row.id, mapInsight(row)]));
    return ids.map((id) => byId.get(id)).filter((insight): insight is GenerativeInsight => insight !== undefined);
  }

  async getInsights(type?: string): Promise<GenerativeInsight[]> {
    const rows = type
      ? this.db.prepare('SELECT * FROM generative_insight WHERE type = ? ORDER BY generated_at DESC').all(type) as InsightRow[]
      : this.db.prepare('SELECT * FROM generative_insight ORDER BY generated_at DESC').all() as InsightRow[];
    return rows.map(mapInsight);
  }

  async getInsightCount(): Promise<number> {
    return this.count('generative_insight');
  }

  async saveRecommendation(rec: Recommendation): Promise<void> {
    this.db.prepare(`
      INSERT INTO recommendation (
        id, content_id, score, personal_reason, expert_reason, active_style,
        evidence_json, recommended_at, has_feedback
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        content_id = excluded.content_id,
        score = excluded.score,
        personal_reason = excluded.personal_reason,
        expert_reason = excluded.expert_reason,
        active_style = excluded.active_style,
        evidence_json = excluded.evidence_json,
        recommended_at = excluded.recommended_at,
        has_feedback = excluded.has_feedback
    `).run(
      rec.id,
      rec.contentId,
      rec.score,
      rec.personalReason,
      rec.expertReason,
      rec.activeStyle,
      toJson(rec.evidence),
      rec.recommendedAt,
      boolToInt(rec.hasFeedback),
    );
  }

  async getRecommendations(limit = 20): Promise<Recommendation[]> {
    const rows = this.db.prepare(
      'SELECT * FROM recommendation ORDER BY score DESC, recommended_at DESC LIMIT ?',
    ).all(limit) as RecommendationRow[];
    return rows.map(mapRecommendation);
  }

  async markRecommendationFeedback(id: string, feedback: UserFeedback): Promise<void> {
    await this.transaction(async () => {
      this.db.prepare(`
        INSERT INTO user_feedback (
          id, recommendation_id, content_id, rating, dismiss_reason, comment, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          recommendation_id = excluded.recommendation_id,
          content_id = excluded.content_id,
          rating = excluded.rating,
          dismiss_reason = excluded.dismiss_reason,
          comment = excluded.comment,
          created_at = excluded.created_at
      `).run(
        feedback.id,
        feedback.recommendationId,
        feedback.contentId,
        feedback.rating,
        feedback.dismissReason ?? null,
        feedback.comment ?? null,
        feedback.createdAt,
      );
      this.db.prepare('UPDATE recommendation SET has_feedback = 1 WHERE id = ?').run(id);
    });
  }

  async savePipelineStats(stats: PipelineStats): Promise<void> {
    this.db.prepare(`
      INSERT INTO pipeline_stats (
        run_id, triggered_at, completed_at, is_running, stages_json,
        total_input, total_output
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(run_id) DO UPDATE SET
        triggered_at = excluded.triggered_at,
        completed_at = excluded.completed_at,
        is_running = excluded.is_running,
        stages_json = excluded.stages_json,
        total_input = excluded.total_input,
        total_output = excluded.total_output
    `).run(
      stats.runId,
      stats.triggeredAt,
      stats.completedAt ?? null,
      boolToInt(stats.isRunning),
      toJson(stats.stages),
      stats.totalInput,
      stats.totalOutput,
    );
  }

  async getLatestPipelineStats(): Promise<PipelineStats | undefined> {
    const row = this.db.prepare(
      'SELECT * FROM pipeline_stats ORDER BY triggered_at DESC LIMIT 1',
    ).get() as PipelineStatsRow | undefined;
    return row ? mapPipelineStats(row) : undefined;
  }

  async listPipelineStats(limit = 20): Promise<PipelineStats[]> {
    const rows = this.db.prepare(
      'SELECT * FROM pipeline_stats ORDER BY triggered_at DESC LIMIT ?',
    ).all(limit) as PipelineStatsRow[];
    return rows.map(mapPipelineStats);
  }

  async getConfig(key: string): Promise<string | undefined> {
    const row = this.db.prepare('SELECT value FROM config WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value;
  }

  async setConfig(key: string, value: string): Promise<void> {
    this.db.prepare(`
      INSERT INTO config (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, value);
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async clearAll(): Promise<void> {
    this.db.exec(`
      DELETE FROM user_feedback;
      DELETE FROM recommendation;
      DELETE FROM generative_insight;
      DELETE FROM topic;
      DELETE FROM semantic_relation;
      DELETE FROM semantic_entity;
      DELETE FROM episodic_entry;
      DELETE FROM content_source;
      DELETE FROM content;
      DELETE FROM pipeline_stats;
      DELETE FROM config;
    `);
  }

  private count(table: string): number {
    const row = this.db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as CountRow;
    return row.count;
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const rows = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!rows.some((row) => row.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
}

function mapContent(row: ContentRow): ContentItem {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    summary: row.summary ?? undefined,
    url: row.url,
    sourceId: row.source_id,
    sourceType: row.source_type,
    contentType: row.content_type,
    meta: parseJson(row.meta_json, {}),
    fetchedAt: row.fetched_at,
    simhash: row.simhash ?? undefined,
    embedding: optionalJson<number[]>(row.embedding_json),
    entities: optionalJson<ContentItem['entities']>(row.entities_json),
    isRead: Boolean(row.is_read),
  };
}

function mapContentSource(row: ContentSourceRow): ContentSource {
  return {
    id: row.id,
    pluginName: row.plugin_name,
    displayName: row.display_name,
    sourceType: row.source_type,
    description: row.description,
    feedUrl: row.feed_url ?? undefined,
    refreshIntervalMs: row.refresh_interval_ms,
    lastFetchedAt: row.last_fetched_at ?? undefined,
    qualityScore: row.quality_score,
    enabled: Boolean(row.enabled),
    userWeight: row.user_weight,
  };
}

function mapEpisodicEntry(row: EpisodicRow): EpisodicEntry {
  return {
    id: row.id,
    contentId: row.content_id,
    action: row.action,
    context: {
      timeOfDay: row.time_of_day,
      dayType: row.day_type,
      timestamp: row.timestamp,
      device: row.device ?? undefined,
    },
    readDurationSec: row.read_duration_sec ?? undefined,
    readProgress: row.read_progress ?? undefined,
    annotation: row.annotation ?? undefined,
    triggerSource: row.trigger_source,
    sourceTrace: parseJson(row.source_trace_json, {}),
  };
}

function mapEntity(row: EntityRow): SemanticEntity {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    description: row.description ?? undefined,
    embedding: optionalJson<number[]>(row.embedding_json),
    frequency: row.frequency,
    lastSeenAt: row.last_seen_at,
    userAffinity: row.user_affinity,
    contentIds: parseJson(row.content_ids_json, []),
    attributes: parseJson(row.attributes_json, {}),
  };
}

function mapRelation(row: RelationRow): SemanticRelation {
  return {
    fromEntityId: row.from_entity_id,
    toEntityId: row.to_entity_id,
    relationType: row.relation_type,
    strength: row.strength,
    evidenceContentIds: parseJson(row.evidence_content_ids_json, []),
    establishedAt: row.established_at,
  };
}

function mapTopic(row: TopicRow): TopicCluster {
  return {
    id: row.id,
    name: row.name,
    keywords: parseJson(row.keywords_json, []),
    centroid: optionalJson<number[]>(row.centroid_json),
    entityIds: parseJson(row.entity_ids_json, []),
    contentIds: parseJson(row.content_ids_json, []),
    userInterest: row.user_interest,
    trend: row.trend,
  };
}

function mapInsight(row: InsightRow): GenerativeInsight {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    content: row.content,
    relatedEntityIds: parseJson(row.related_entity_ids_json, []),
    relatedContentIds: parseJson(row.related_content_ids_json, []),
    confidence: row.confidence,
    generatedAt: row.generated_at,
  };
}

function mapRecommendation(row: RecommendationRow): Recommendation {
  return {
    id: row.id,
    contentId: row.content_id,
    score: row.score,
    personalReason: row.personal_reason,
    expertReason: row.expert_reason,
    activeStyle: row.active_style,
    evidence: parseJson(row.evidence_json, {
      episodicEntryIds: [],
      semanticEntityIds: [],
      generativeInsightIds: [],
    }),
    recommendedAt: row.recommended_at,
    hasFeedback: Boolean(row.has_feedback),
  };
}

function mapPipelineStats(row: PipelineStatsRow): PipelineStats {
  return {
    runId: row.run_id,
    triggeredAt: row.triggered_at,
    completedAt: row.completed_at ?? undefined,
    isRunning: Boolean(row.is_running),
    stages: parseJson(row.stages_json, []),
    totalInput: row.total_input,
    totalOutput: row.total_output,
  };
}
