import type {
  ContentItem,
  ContentSource,
  DismissReason,
  EpisodicEntry,
  FeedbackRating,
  GenerativeInsight,
  AlgorithmPreferences,
  MemoryDiff,
  PipelineStats,
  PipelineRunPlan,
  Recommendation,
  SemanticEntity,
  TopicCluster,
  UserPreferenceProfile,
  UserFeedback,
  UserArticleSaveRequest,
  UserFeedView,
  UserMemoryResponse,
} from '@openclaude/shared';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export interface PipelineRunOptions {
  source?: 'aihot' | 'mock';
  mode?: 'selected' | 'all' | 'search' | 'daily';
  category?: 'ai-models' | 'ai-products' | 'industry' | 'paper' | 'tip';
  query?: string;
  take?: number;
  date?: string;
  fullSync?: boolean;
  pageSize?: number;
  maxPages?: number;
  syncChannels?: boolean;
  algorithmPreferences?: AlgorithmPreferences;
}

export interface PipelineRunResult {
  recommendations: Recommendation[];
  stats: PipelineStats;
  items: ContentItem[];
  channels?: Array<{
    id: string;
    sourceName: string;
    displayName: string;
    sourceType: ContentSource['sourceType'];
    itemCount: number;
    latestPublishedAt?: string;
  }>;
  syncMeta?: {
    pagesFetched: number;
    channelsDiscovered: number;
    hasMore: boolean;
    truncated: boolean;
  };
}

export function runPipeline(options: PipelineRunOptions = {}): Promise<PipelineRunResult> {
  return request<PipelineRunResult>('/api/pipeline/run', {
    method: 'POST',
    body: JSON.stringify({ source: 'aihot', ...options }),
  });
}

export function runMockPipeline(): Promise<PipelineRunResult> {
  return request<PipelineRunResult>('/api/pipeline/run-mock', { method: 'POST' });
}

export function backfillPipeline(): Promise<PipelineRunResult> {
  return request<PipelineRunResult>('/api/pipeline/backfill', { method: 'POST' });
}

export function getAlgorithmPreferences(): Promise<AlgorithmPreferences> {
  return request<AlgorithmPreferences>('/api/algorithm');
}

export function updateAlgorithmPreferences(preferences: AlgorithmPreferences): Promise<AlgorithmPreferences> {
  return request<AlgorithmPreferences>('/api/algorithm', {
    method: 'PUT',
    body: JSON.stringify(preferences),
  });
}

export function getPreferenceProfile(): Promise<UserPreferenceProfile> {
  return request<UserPreferenceProfile>('/api/preferences/profile');
}

export function reloadPreferenceProfile(): Promise<UserPreferenceProfile> {
  return request<UserPreferenceProfile>('/api/preferences/reload', { method: 'POST' });
}

export function createPipelinePlan(options: PipelineRunOptions = {}): Promise<PipelineRunPlan> {
  return request<PipelineRunPlan>('/api/pipeline/plan', {
    method: 'POST',
    body: JSON.stringify({ source: 'aihot', ...options }),
  });
}

export function getPipelineStats(): Promise<PipelineStats> {
  return request<PipelineStats>('/api/pipeline/stats');
}

export function getPipelineRuns(limit = 20): Promise<{ runs: PipelineStats[] }> {
  return request<{ runs: PipelineStats[] }>(`/api/pipeline/runs?limit=${limit}`);
}

export interface RecommendationsResponse {
  recommendations: Recommendation[];
  contents?: ContentItem[];
}

export function getRecommendations(includeContent = true, view: UserFeedView = 'briefing'): Promise<RecommendationsResponse> {
  return request<RecommendationsResponse>(`/api/recommendations?includeContent=${includeContent ? 'true' : 'false'}&view=${view}`);
}

export interface EvidenceResponse {
  recommendation: Recommendation;
  content?: ContentItem;
  evidence: {
    episodic: EpisodicEntry[];
    semanticEntities: SemanticEntity[];
    generativeInsights: GenerativeInsight[];
  };
}

export function getRecommendationEvidence(id: string): Promise<EvidenceResponse> {
  return request<EvidenceResponse>(`/api/recommendations/${id}/evidence`);
}

export function toggleStyle(id: string): Promise<Recommendation> {
  return request<Recommendation>(`/api/recommendations/${id}/toggle`, { method: 'POST' });
}

export interface ActionContentDraft {
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  summary?: string;
  publishedAt?: string;
  categories?: string[];
}

export interface ActionPayload {
  recommendationId?: string;
  contentId?: string;
  contentDraft?: ActionContentDraft;
  action?: 'save' | 'dismiss' | 'click' | 'view';
  rating?: FeedbackRating;
  dismissReason?: DismissReason;
  comment?: string;
  readDurationSec?: number;
}

export type ActionTarget = Pick<ActionPayload, 'recommendationId' | 'contentId' | 'contentDraft'>;

export interface ActionResult {
  feedback: UserFeedback | null;
  memoryWriteResult?: { count: number; sideEffects: string[] };
  memoryDiff?: MemoryDiff;
}

export function recordAction(data: ActionPayload): Promise<ActionResult> {
  return request<ActionResult>('/api/actions', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export interface MemoryStatsResponse {
  episodicCount: number;
  semanticEntityCount: number;
  semanticRelationCount: number;
  topicCount: number;
  generativeInsightCount: number;
  oldestEntry: string | null;
  newestEntry: string | null;
}

export function getMemoryStats(): Promise<MemoryStatsResponse> {
  return request<MemoryStatsResponse>('/api/memory/stats');
}

export function getTopics(): Promise<{ topics: TopicCluster[] }> {
  return request<{ topics: TopicCluster[] }>('/api/memory/topics');
}

export function updateTopic(
  id: string,
  data: { userInterest?: number; trend?: TopicCluster['trend'] },
): Promise<TopicCluster> {
  return request<TopicCluster>(`/api/memory/topics/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function getEntities(params: { limit?: number; type?: string; q?: string } = {}): Promise<{ entities: SemanticEntity[] }> {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.type) qs.set('type', params.type);
  if (params.q) qs.set('q', params.q);
  const suffix = qs.toString() ? `?${qs}` : '';
  return request<{ entities: SemanticEntity[] }>(`/api/memory/entities${suffix}`);
}

export function updateEntity(id: string, data: { userAffinity?: number }): Promise<SemanticEntity> {
  return request<SemanticEntity>(`/api/memory/entities/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export interface RecentActionsResponse {
  actions: EpisodicEntry[];
  contents?: ContentItem[];
}

export function getRecentActions(params: { limit?: number; action?: string; q?: string } = {}): Promise<RecentActionsResponse> {
  const qs = new URLSearchParams();
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.action) qs.set('action', params.action);
  if (params.q) qs.set('q', params.q);
  const suffix = qs.toString() ? `?${qs}` : '';
  return request<RecentActionsResponse>(`/api/memory/actions${suffix}`);
}

export function deleteMemoryEntry(id: string): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/api/memory/entries/${id}`, { method: 'DELETE' });
}

export function getInsights(): Promise<{ insights: GenerativeInsight[] }> {
  return request<{ insights: GenerativeInsight[] }>('/api/memory/insights');
}

export interface MemoryGraphNode {
  id: string;
  label: string;
  kind: 'entity' | 'topic' | 'source';
  type?: string;
  trend?: TopicCluster['trend'];
  weight: number;
  frequency?: number;
}

export interface MemoryGraphEdge {
  from: string;
  to: string;
  kind: string;
  weight: number;
  evidenceContentIds?: string[];
}

export function getMemoryGraph(): Promise<{ nodes: MemoryGraphNode[]; edges: MemoryGraphEdge[] }> {
  return request<{ nodes: MemoryGraphNode[]; edges: MemoryGraphEdge[] }>('/api/memory/graph');
}

export function getUserMemory(limit = 100): Promise<UserMemoryResponse> {
  return request<UserMemoryResponse>(`/api/user-memory?limit=${limit}`);
}

export function saveUserArticle(data: UserArticleSaveRequest): Promise<{ article: UserMemoryResponse['articles'][number] }> {
  return request<{ article: UserMemoryResponse['articles'][number] }>('/api/user-memory/save', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function clearMemory(): Promise<{ success: boolean; message: string }> {
  return request('/api/memory', { method: 'DELETE' });
}

export function seedDemo(): Promise<{ success: boolean; message: string; topics: number; entities: number }> {
  return request('/api/memory/seed', { method: 'POST' });
}

export function getSources(): Promise<{ sources: ContentSource[] }> {
  return request<{ sources: ContentSource[] }>('/api/sources');
}

export function updateSource(id: string, data: Partial<ContentSource>): Promise<ContentSource> {
  return request<ContentSource>(`/api/sources/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export interface PluginInfo {
  name: string;
  command: string;
  args?: string[];
  enabled: boolean;
  status: string;
  pending: boolean;
  manifest?: { displayName?: string; description?: string; version?: string };
  stats?: {
    totalCalls: number;
    successCalls: number;
    failedCalls: number;
    avgResponseMs: number;
  };
  health: { healthy: boolean; latencyMs: number; error?: string } | null;
}

export function getPlugins(): Promise<{ plugins: PluginInfo[] }> {
  return request<{ plugins: PluginInfo[] }>('/api/plugins');
}

export function pluginAction(name: string, action: 'start' | 'stop' | 'restart' | 'health'): Promise<unknown> {
  return request(`/api/plugins/${name}/${action}`, { method: 'POST' });
}

export interface RuntimeStatus {
  llm: {
    enabled: boolean;
    provider: string;
    endpoint: string;
    model: string;
    apiKeyEnv: string;
    configured: boolean;
  };
  storage: {
    path: string;
    exists: boolean;
    counts: {
      content: number;
      episodic: number;
      semanticEntities: number;
      topics: number;
      recommendations: number;
      browserEvents: number;
      userArticles: number;
      llmUsage: number;
    };
  };
}

export function getRuntimeStatus(): Promise<RuntimeStatus> {
  return request<RuntimeStatus>('/api/runtime/status');
}

// --- AIHOT Daily & Search ---

export interface AIHOTDailyItem {
  title: string;
  summary: string;
  sourceUrl: string;
  sourceName: string;
}

export interface AIHOTDailySection {
  label: string;
  items: AIHOTDailyItem[];
}

export interface AIHOTFlash {
  title: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
}

export interface AIHOTDailyResponse {
  date: string;
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  lead: { title: string; leadParagraph: string } | null;
  sections: AIHOTDailySection[];
  flashes: AIHOTFlash[];
}

export interface AIHOTDailyArchiveItem {
  date: string;
  generatedAt: string;
  leadTitle: string;
}

export interface AIHOTDailiesResponse {
  count: number;
  items: AIHOTDailyArchiveItem[];
}

export interface AIHOTSearchItem {
  id: string;
  title: string;
  title_en: string | null;
  url: string;
  source: string;
  publishedAt: string | null;
  summary: string | null;
  category: string | null;
}

export interface AIHOTSearchResponse {
  count: number;
  hasNext: boolean;
  nextCursor: string | null;
  items: AIHOTSearchItem[];
}

export function getAIHOTDaily(date?: string): Promise<AIHOTDailyResponse> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return request<AIHOTDailyResponse>(`/api/aihot/daily${qs}`);
}

export function getAIHOTDailies(take = 14): Promise<AIHOTDailiesResponse> {
  return request<AIHOTDailiesResponse>(`/api/aihot/dailies?take=${take}`);
}

export function searchAIHOT(query: string, category?: string, take = 30): Promise<AIHOTSearchResponse> {
  const qs = new URLSearchParams({ q: query, take: String(take) });
  if (category) qs.set('category', category);
  return request<AIHOTSearchResponse>(`/api/aihot/search?${qs}`);
}
