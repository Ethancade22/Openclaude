import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  buildEntityAffinityMap,
  filterAndSortRecommendationsForView,
} from '../server/recommendation-ranking.ts';

type SourceType = 'rss' | 'web' | 'api' | 'file' | 'manual';
type ContentType = 'article' | 'tweet' | 'paper' | 'video' | 'podcast' | 'note';
type EntityType = 'person' | 'org' | 'tech' | 'event' | 'concept' | 'location';
type AlgorithmMode = 'adjust' | 'define' | 'off';
type FeedView = 'briefing' | 'fit' | 'explore';

interface ContentItem {
  id: string;
  title: string;
  content: string;
  summary?: string;
  url: string;
  sourceId: string;
  sourceType: SourceType;
  contentType: ContentType;
  meta: {
    author?: string;
    publishedAt?: string;
    readingTimeMin?: number;
    language?: string;
    categories?: string[];
    coverImage?: string;
  };
  fetchedAt: string;
  simhash?: string;
  embedding?: number[];
  entities?: Array<{ name: string; type: EntityType; confidence: number }>;
  isRead: boolean;
}

interface ContentSource {
  id: string;
  pluginName: string;
  displayName: string;
  sourceType: SourceType;
  description: string;
  feedUrl?: string;
  refreshIntervalMs: number;
  lastFetchedAt?: string;
  qualityScore: number;
  enabled: boolean;
  userWeight: number;
}

interface Recommendation {
  id: string;
  contentId: string;
  score: number;
  personalReason: string;
  expertReason: string;
  activeStyle: 'personal' | 'expert';
  evidence: {
    episodicEntryIds: string[];
    semanticEntityIds: string[];
    generativeInsightIds: string[];
  };
  recommendedAt: string;
  hasFeedback: boolean;
}

interface AlgorithmPreferences {
  mode: AlgorithmMode;
  freshnessWindowHours: number;
  staleScoreThreshold: number;
  maxStalePerRun: number;
  focusKeywords: string[];
  excludeKeywords: string[];
  explorationRatio: number;
}

interface PreferenceProfile {
  exists: boolean;
  focusKeywords: string[];
  excludeKeywords: string[];
  recommendationNotes: string[];
}

interface DisplayItem {
  rank: number;
  id: string;
  contentId: string;
  title: string;
  score: number;
  sourceId: string;
  sourceName: string;
  sourceType: SourceType;
  publishedAt?: string;
  ageHours?: number;
  categories: string[];
  entities: string[];
  matchedFocus: string[];
  matchedExclude: string[];
  reason: string;
}

interface ExperimentGroupResult {
  label: string;
  view: FeedView;
  algorithmPreferences: AlgorithmPreferences;
  stats: unknown;
  items: DisplayItem[];
  metrics: {
    sourceMix: Record<string, number>;
    sourceTypeMix: Record<string, number>;
    ageBuckets: Record<string, number>;
    focusHits: Record<string, number>;
    excludeHits: Record<string, number>;
  };
}

interface ExperimentResult {
  num: number;
  title: string;
  why: string;
  groups: ExperimentGroupResult[];
  comparison: {
    overlapAtTop: Record<string, number>;
    notes: string[];
    pass: boolean;
  };
}

interface RuntimeModules {
  PipelineEngine: new (memory: unknown, config?: unknown) => {
    run: (fetchResults: unknown[], options?: unknown) => Promise<{ recommendations: Recommendation[]; stats: unknown; items: ContentItem[] }>;
  };
  MemoryManager: new (config?: unknown, storage?: unknown) => {
    importAll: (data: unknown) => void;
    exportAll: () => {
      episodic: unknown[];
      semantic: { entities: Array<{ name: string; userAffinity: number }>; relations: unknown[]; topics: unknown[] };
      generative: unknown[];
    };
    recordAction: (params: unknown) => { entry?: unknown; sideEffects: string[]; count: number };
    semantic: {
      export: () => { entities: Array<{ name: string; userAffinity: number }>; relations: unknown[]; topics: unknown[] };
      getEntityByName: (name: string) => { id: string; name: string; userAffinity: number } | undefined;
      getEntity: (id: string) => { id: string; name: string; userAffinity: number } | undefined;
      updateAffinity: (id: string, delta: number) => void;
    };
  };
  SqliteStorage: new (dbPath: string) => {
    init: () => Promise<void>;
    close: () => void;
    setConfig: (key: string, value: string) => Promise<void>;
    saveRecommendation: (rec: Recommendation) => Promise<void>;
    savePipelineStats: (stats: unknown) => Promise<void>;
    updateContentSource: (id: string, updates: Partial<ContentSource>) => Promise<void>;
    saveEntity: (entity: unknown) => Promise<void>;
    saveRelation: (relation: unknown) => Promise<void>;
    saveTopic: (topic: unknown) => Promise<void>;
  };
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(__dirname, '..');
const REPO_ROOT = resolve(WEB_ROOT, '..', '..');
const requireFromStorage = createRequire(resolve(REPO_ROOT, 'packages', 'storage', 'package.json'));
const Database = requireFromStorage('better-sqlite3') as new (path: string, options?: { readonly?: boolean }) => {
  prepare: (sql: string) => {
    all: (...params: unknown[]) => unknown[];
  };
  close: () => void;
};
const DEFAULT_DB = resolve(REPO_ROOT, 'data', 'openclaude.db');
const OUT_DIR = resolve(WEB_ROOT, 'docs', 'algorithm-experiments');
const DEMO_SCREENSHOT_NUMBERS = [1, 2, 3, 7, 8];
const DEFAULT_PREFS: AlgorithmPreferences = {
  mode: 'adjust',
  freshnessWindowHours: 72,
  staleScoreThreshold: 0.62,
  maxStalePerRun: 5,
  focusKeywords: [],
  excludeKeywords: [],
  explorationRatio: 0.3,
};

const FOCUS_A = ['Claude', 'MCP', 'Agent'];
const FOCUS_B = ['模型', '论文', '多模态', '研究'];
const EXCLUDE_TERMS = ['融资', '招聘', '发布', '上线', '推出'];

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const poolSize = numberArg(args, 'pool', 180);
  const topN = numberArg(args, 'top', 8);
  const dbPath = resolve(String(args.db ?? DEFAULT_DB));
  const writeDb = Boolean(args['write-db']);
  const skipScreenshots = Boolean(args['skip-screenshots']);

  mkdirSync(OUT_DIR, { recursive: true });
  const backupDir = backupDatabase(dbPath);
  const runtime = await loadRuntimeModules();
  const profile = loadPreferenceProfile(resolve(REPO_ROOT, 'OPENCLAUDE.md'));
  const { contents, sources } = loadDatabaseState(dbPath);
  const samplePool = buildSamplePool(contents, poolSize);
  const baselineMemory = await loadBaselineMemory(runtime, dbPath);
  const visitedUrls = loadVisitedUrls(dbPath);

  if (samplePool.length < Math.min(40, poolSize)) {
    throw new Error(`Sample pool too small: ${samplePool.length}. Run AIHOT sync first.`);
  }

  const runContext = {
    runtime,
    baselineMemory,
    samplePool,
    sources,
    profile,
    visitedUrls,
    topN,
  };

  const experiments: ExperimentResult[] = [];
  experiments.push(await runComparison(1, '三模式对比：Adjust vs Define vs Off', '说明用户可以自动学习、手动定义，也可以关闭个性化。', [
    group('Adjust（项目偏好 + 记忆）', { mode: 'adjust' }, 'fit'),
    group('Define（Claude / MCP / Agent）', { mode: 'define', focusKeywords: FOCUS_A, excludeKeywords: ['融资', '招聘'] }, 'fit'),
    group('Off（纯时间线）', { mode: 'off' }, 'fit'),
  ], runContext, {
    requireDifferent: true,
  }));

  experiments.push(await runComparison(2, '关注主题对比：工程 Agent vs 模型研究', '说明 Define 模式中关注主题会改变内容分发。', [
    group('A：Claude / MCP / Agent', { mode: 'define', focusKeywords: FOCUS_A }, 'fit'),
    group('B：模型 / 论文 / 多模态 / 研究', { mode: 'define', focusKeywords: FOCUS_B }, 'fit'),
  ], runContext));

  experiments.push(await runComparison(3, '排除规则：清洗融资/招聘/发布类内容', '说明用户可以显式拒绝某类信息进入入口。', [
    group('无排除', { mode: 'define', focusKeywords: ['AI', 'Agent', '模型', 'Claude'], excludeKeywords: [] }, 'fit'),
    group('排除融资/招聘/发布', { mode: 'define', focusKeywords: ['AI', 'Agent', '模型', 'Claude'], excludeKeywords: EXCLUDE_TERMS }, 'fit'),
  ], runContext, {
    requiredRemovedTerms: EXCLUDE_TERMS,
  }));

  experiments.push(await runComparison(4, '探索比例：0% vs 20% vs 40%', '说明 OpenClaude 可以主动调节破圈程度，回应信息茧房问题。', [
    group('0%（纯贴合）', { mode: 'adjust', explorationRatio: 0 }, 'explore', undefined, 'familiarEngineering'),
    group('20%（轻探索）', { mode: 'adjust', explorationRatio: 0.2 }, 'explore', undefined, 'familiarEngineering'),
    group('40%（强探索）', { mode: 'adjust', explorationRatio: 0.4 }, 'explore', undefined, 'familiarEngineering'),
  ], runContext, {
    requireDifferent: true,
  }));

  experiments.push(await runComparison(5, '新鲜度窗口：24h vs 72h vs 7d', '说明推荐控制不仅是兴趣，还包括用户想看多新的内容。', [
    group('24h（新闻流）', { mode: 'adjust', freshnessWindowHours: 24 }, 'briefing'),
    group('72h（默认）', { mode: 'adjust', freshnessWindowHours: 72 }, 'briefing'),
    group('7d（高密度回看）', { mode: 'adjust', freshnessWindowHours: 168 }, 'briefing'),
  ], runContext));

  experiments.push(await runComparison(6, '旧文阈值：保留高价值旧文 vs 关闭', '说明日报不是热搜榜，而是新鲜度 + 价值判断 + 兴趣。', [
    group('旧文例外开启（≥0.65，最多 5）', { mode: 'adjust', freshnessWindowHours: 24, staleScoreThreshold: 0.65, maxStalePerRun: 5 }, 'fit'),
    group('旧文例外关闭（最多 0）', { mode: 'adjust', freshnessWindowHours: 24, staleScoreThreshold: 0.65, maxStalePerRun: 0 }, 'fit'),
  ], runContext));

  experiments.push(await runComparison(7, '来源权重：深度源 vs 快讯源', '说明信息入口不只按主题控制，也能按渠道控制。', [
    group('技术博客/论文源优先', { mode: 'adjust' }, 'fit', 'technical'),
    group('X/快讯源优先', { mode: 'adjust' }, 'fit', 'social'),
  ], runContext, {
    requireDifferent: true,
  }));

  experiments.push(await runFeedbackExperiment(runContext));

  const summary = buildSummary(experiments, samplePool, contents, sources, profile, backupDir, writeDb);
  const jsonPath = resolve(OUT_DIR, 'experiments.json');
  const reportPath = resolve(OUT_DIR, 'report.html');
  writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf8');
  writeFileSync(reportPath, renderReport(summary), 'utf8');

  if (writeDb) {
    await persistExperimentResults(runtime, dbPath, experiments, summary.demo8Persistence);
  }

  const screenshots = skipScreenshots ? [] : captureScreenshots(reportPath, DEMO_SCREENSHOT_NUMBERS);
  summary.screenshots = screenshots;
  writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf8');

  console.log(`Backup: ${backupDir}`);
  console.log(`Sample pool: ${samplePool.length} real AIHOT items`);
  console.log(`JSON: ${jsonPath}`);
  console.log(`HTML: ${reportPath}`);
  if (screenshots.length > 0) {
    console.log(`Screenshots: ${OUT_DIR}`);
  }
}

function parseArgs(args: string[]): Record<string, string | boolean> {
  const parsed: Record<string, string | boolean> = {};
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = args[index + 1];
    if (!next || next.startsWith('--')) {
      parsed[key] = true;
    } else {
      parsed[key] = next;
      index++;
    }
  }
  return parsed;
}

function numberArg(args: Record<string, string | boolean>, key: string, fallback: number): number {
  const value = args[key];
  const parsed = typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : fallback;
}

async function loadRuntimeModules(): Promise<RuntimeModules> {
  const pipelinePath = resolve(REPO_ROOT, 'packages', 'pipeline', 'dist', 'index.js');
  const memoryPath = resolve(REPO_ROOT, 'packages', 'memory', 'dist', 'index.js');
  const storagePath = resolve(REPO_ROOT, 'packages', 'storage', 'dist', 'index.js');
  for (const path of [pipelinePath, memoryPath, storagePath]) {
    if (!existsSync(path)) {
      throw new Error(`Missing built workspace package: ${path}. Run pnpm build before the experiment script.`);
    }
  }

  const pipeline = await import(pathToFileURL(pipelinePath).href);
  const memory = await import(pathToFileURL(memoryPath).href);
  const storage = await import(pathToFileURL(storagePath).href);
  return {
    PipelineEngine: pipeline.PipelineEngine,
    MemoryManager: memory.MemoryManager,
    SqliteStorage: storage.SqliteStorage,
  };
}

function backupDatabase(dbPath: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = resolve(dirname(dbPath), 'backups', `algorithm-demo-${stamp}`);
  mkdirSync(backupDir, { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    const source = `${dbPath}${suffix}`;
    if (existsSync(source)) {
      copyFileSync(source, resolve(backupDir, `openclaude.db${suffix}`));
    }
  }
  return backupDir;
}

async function loadBaselineMemory(runtime: RuntimeModules, dbPath: string): Promise<unknown> {
  const storage = new runtime.SqliteStorage(dbPath);
  await storage.init();
  const memory = new runtime.MemoryManager({ enableLLM: false }, storage);
  await (memory as unknown as { loadFromStorage: () => Promise<void> }).loadFromStorage();
  const exported = memory.exportAll();
  storage.close();
  return exported;
}

function loadDatabaseState(dbPath: string): { contents: ContentItem[]; sources: ContentSource[] } {
  const db = new Database(dbPath, { readonly: true });
  try {
    const contentRows = db.prepare('SELECT * FROM content ORDER BY fetched_at DESC').all() as Array<Record<string, unknown>>;
    const sourceRows = db.prepare('SELECT * FROM content_source ORDER BY display_name ASC').all() as Array<Record<string, unknown>>;
    return {
      contents: contentRows.map(mapContentRow).filter((item) => item.sourceId.startsWith('aihot-src-')),
      sources: sourceRows.map(mapSourceRow),
    };
  } finally {
    db.close();
  }
}

function loadVisitedUrls(dbPath: string): Set<string> {
  const db = new Database(dbPath, { readonly: true });
  try {
    const rows = db.prepare('SELECT url FROM user_articles').all() as Array<{ url: string }>;
    return new Set(rows.map((row) => row.url));
  } finally {
    db.close();
  }
}

function mapContentRow(row: Record<string, unknown>): ContentItem {
  const meta = parseJson<Record<string, unknown>>(row.meta_json, {});
  return {
    id: String(row.id),
    title: String(row.title),
    content: String(row.content ?? ''),
    summary: typeof row.summary === 'string' ? row.summary : undefined,
    url: String(row.url),
    sourceId: String(row.source_id),
    sourceType: String(row.source_type) as SourceType,
    contentType: String(row.content_type) as ContentType,
    meta: {
      author: asString(meta.author),
      publishedAt: asString(meta.publishedAt),
      readingTimeMin: asNumber(meta.readingTimeMin),
      language: asString(meta.language),
      categories: Array.isArray(meta.categories) ? meta.categories.filter((item): item is string => typeof item === 'string') : undefined,
      coverImage: asString(meta.coverImage),
    },
    fetchedAt: String(row.fetched_at),
    simhash: asString(row.simhash),
    embedding: parseJson(row.embedding_json, undefined),
    entities: parseJson(row.entities_json, undefined),
    isRead: Number(row.is_read) === 1,
  };
}

function mapSourceRow(row: Record<string, unknown>): ContentSource {
  return {
    id: String(row.id),
    pluginName: String(row.plugin_name),
    displayName: String(row.display_name),
    sourceType: String(row.source_type) as SourceType,
    description: String(row.description ?? ''),
    feedUrl: asString(row.feed_url),
    refreshIntervalMs: Number(row.refresh_interval_ms),
    lastFetchedAt: asString(row.last_fetched_at),
    qualityScore: Number(row.quality_score),
    enabled: Number(row.enabled) === 1,
    userWeight: Number(row.user_weight),
  };
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || value.length === 0) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function buildSamplePool(contents: ContentItem[], poolSize: number): ContentItem[] {
  const byId = new Map<string, ContentItem>();
  const sorted = [...contents].sort((a, b) => getTimeMs(b) - getTimeMs(a));
  const buckets: Array<{ name: string; items: ContentItem[]; quota: number }> = [
    { name: 'engineering', items: sorted.filter((item) => includesAny(searchText(item), ['claude', 'mcp', 'agent', '智能体', '本地优先'])), quota: 42 },
    { name: 'research', items: sorted.filter((item) => includesAny(searchText(item), ['模型', '论文', '多模态', '研究', 'paper'])), quota: 42 },
    { name: 'excluded', items: sorted.filter((item) => includesAny(searchText(item), EXCLUDE_TERMS)), quota: 24 },
    { name: 'recent24', items: sorted.filter((item) => ageHours(item) <= 24), quota: 36 },
    { name: 'recent72', items: sorted.filter((item) => ageHours(item) <= 72), quota: 36 },
    { name: 'week', items: sorted.filter((item) => ageHours(item) > 72 && ageHours(item) <= 168), quota: 32 },
    { name: 'rss', items: sorted.filter((item) => item.sourceType === 'rss'), quota: 24 },
    { name: 'web', items: sorted.filter((item) => item.sourceType === 'web'), quota: 24 },
  ];

  for (const bucket of buckets) {
    for (const item of bucket.items.slice(0, bucket.quota)) {
      byId.set(item.id, item);
      if (byId.size >= poolSize) return [...byId.values()];
    }
  }
  for (const item of sorted) {
    byId.set(item.id, item);
    if (byId.size >= poolSize) break;
  }
  return [...byId.values()];
}

function group(
  label: string,
  prefs: Partial<AlgorithmPreferences>,
  view: FeedView,
  sourceProfile?: 'technical' | 'social',
  memoryProfile?: 'familiarEngineering',
): {
  label: string;
  prefs: Partial<AlgorithmPreferences>;
  view: FeedView;
  sourceProfile?: 'technical' | 'social';
  memoryProfile?: 'familiarEngineering';
} {
  return { label, prefs, view, sourceProfile, memoryProfile };
}

async function runComparison(
  num: number,
  title: string,
  why: string,
  groups: Array<{
    label: string;
    prefs: Partial<AlgorithmPreferences>;
    view: FeedView;
    sourceProfile?: 'technical' | 'social';
    memoryProfile?: 'familiarEngineering';
  }>,
  context: {
    runtime: RuntimeModules;
    baselineMemory: unknown;
    samplePool: ContentItem[];
    sources: ContentSource[];
    profile: PreferenceProfile;
    visitedUrls: Set<string>;
    topN: number;
  },
  requirements: { requireDifferent?: boolean; requiredRemovedTerms?: string[] } = {},
): Promise<ExperimentResult> {
  const results: ExperimentGroupResult[] = [];
  for (const item of groups) {
    const preferences = mergeAlgorithmPreferences({ ...DEFAULT_PREFS, ...item.prefs }, context.profile);
    const sources = applySourceProfile(context.sources, item.sourceProfile);
    results.push(await runGroup(item.label, preferences, item.view, sources, context, item.memoryProfile));
  }
  return finalizeExperiment(num, title, why, results, requirements);
}

async function runGroup(
  label: string,
  preferences: AlgorithmPreferences,
  view: FeedView,
  sourcePreferences: ContentSource[],
  context: {
    runtime: RuntimeModules;
    baselineMemory: unknown;
    samplePool: ContentItem[];
    visitedUrls: Set<string>;
    topN: number;
  },
  memoryProfile?: 'familiarEngineering',
): Promise<ExperimentGroupResult> {
  const memory = new context.runtime.MemoryManager({ enableLLM: false });
  memory.importAll(clone(context.baselineMemory));
  applyMemoryProfile(memory, memoryProfile);
  const pipeline = new context.runtime.PipelineEngine(memory, {
    recommendation: {
      maxPerRun: Math.max(context.topN * 4, 32),
      minScore: 0,
      defaultReasonStyle: 'personal',
      algorithm: preferences,
    },
  });
  const fetchedAt = new Date().toISOString();
  const result = await pipeline.run([{
    success: true,
    items: context.samplePool,
    meta: {
      sourceId: 'algorithm-experiment',
      fetchedAt,
      newCount: context.samplePool.length,
      dedupedCount: context.samplePool.length,
      hasMore: false,
    },
  }], {
    sourcePreferences,
    algorithmPreferences: preferences,
    fetchMeta: { experiment: label },
  });
  const contentById = new Map(result.items.map((item) => [item.id, item]));
  const ranked = filterAndSortRecommendationsForView({
    recommendations: result.recommendations,
    contents: contentById,
    view,
    preferences,
    visitedUrls: context.visitedUrls,
    entityAffinities: buildEntityAffinityMap(memory.semantic.export().entities as never),
  }) as Recommendation[];
  const items = ranked.slice(0, context.topN).map((rec, index) => toDisplayItem(rec, contentById.get(rec.contentId), index + 1, preferences));
  return {
    label,
    view,
    algorithmPreferences: preferences,
    stats: result.stats,
    items,
    metrics: summarizeItems(items, preferences),
  };
}

function mergeAlgorithmPreferences(preferences: AlgorithmPreferences, profile: PreferenceProfile): AlgorithmPreferences {
  if (preferences.mode === 'off') return { ...preferences, focusKeywords: [], excludeKeywords: [] };
  return {
    ...preferences,
    focusKeywords: unique([...profile.focusKeywords, ...preferences.focusKeywords]),
    excludeKeywords: unique([...profile.excludeKeywords, ...preferences.excludeKeywords]),
  };
}

function applySourceProfile(sources: ContentSource[], profile?: 'technical' | 'social'): ContentSource[] {
  if (!profile) return clone(sources);
  return sources.map((source) => {
    const name = source.displayName;
    const technical = /Claude|HuggingFace Daily Papers|Technical Blog|Simon Willison|Research|论文|Blog|GitHub Releases/i.test(name);
    const social = /^X[:：]/.test(name) || /IT之家|TechCrunch|Bloomberg/.test(name);
    if (profile === 'technical' && technical) {
      return { ...source, qualityScore: Math.min(1, source.qualityScore + 0.14), userWeight: 1.8 };
    }
    if (profile === 'technical' && social) {
      return { ...source, qualityScore: Math.max(0.35, source.qualityScore - 0.12), userWeight: 0.55 };
    }
    if (profile === 'social' && social) {
      return { ...source, qualityScore: Math.min(1, source.qualityScore + 0.12), userWeight: 1.75 };
    }
    if (profile === 'social' && technical) {
      return { ...source, qualityScore: Math.max(0.35, source.qualityScore - 0.12), userWeight: 0.55 };
    }
    return { ...source };
  });
}

function applyMemoryProfile(
  memory: InstanceType<RuntimeModules['MemoryManager']>,
  profile?: 'familiarEngineering',
): void {
  if (!profile) return;
  const familiar = ['Claude', 'MCP', 'Agent', 'Anthropic', 'OpenAI', 'DeepSeek', 'ChatGPT', 'Gemini', 'Meta'];
  const semantic = memory.semantic as unknown as {
    getEntityByName: (name: string) => { id: string; userAffinity: number } | undefined;
    updateAffinity: (id: string, delta: number) => void;
    addEntity?: (params: { name: string; type: EntityType; description?: string }) => { id: string; userAffinity: number };
  };

  for (const name of familiar) {
    const existing = semantic.getEntityByName(name) ?? semantic.addEntity?.({
      name,
      type: /Anthropic|OpenAI|DeepSeek|Meta/.test(name) ? 'org' : 'tech',
      description: `Algorithm experiment familiar entity: ${name}`,
    });
    if (existing) {
      semantic.updateAffinity(existing.id, 1 - existing.userAffinity);
    }
  }
}

async function runFeedbackExperiment(context: {
  runtime: RuntimeModules;
  baselineMemory: unknown;
  samplePool: ContentItem[];
  sources: ContentSource[];
  profile: PreferenceProfile;
  visitedUrls: Set<string>;
  topN: number;
}): Promise<ExperimentResult & { persistence?: unknown }> {
  const preferences = mergeAlgorithmPreferences({ ...DEFAULT_PREFS, mode: 'adjust' }, context.profile);
  const memory = new context.runtime.MemoryManager({ enableLLM: false });
  memory.importAll(clone(context.baselineMemory));
  const before = await runGroupWithMemory('反馈前', preferences, 'fit', context.sources, memory, context);
  const sourceMap = new Map(context.sources.map((source) => [source.id, { ...source }]));
  const changes: Array<Record<string, unknown>> = [];

  const positiveTargets = before.items
    .map((item) => context.samplePool.find((content) => content.id === item.contentId))
    .filter((item): item is ContentItem => Boolean(item))
    .filter((item) => includesAny(searchText(item), ['claude', 'mcp', 'agent', '智能体']))
    .slice(0, 2);
  for (const content of positiveTargets) {
    changes.push(...applyPositiveFeedback(memory, sourceMap, content));
  }

  const negativeTarget = context.samplePool.find((item) => includesAny(searchText(item), ['融资', '招聘']));
  if (negativeTarget) {
    changes.push(...applyNegativeSourceFeedback(memory, sourceMap, negativeTarget));
  }

  const afterSources = [...sourceMap.values()];
  const after = await runGroupWithMemory('反馈后（保存 Claude/MCP，少看融资/坏来源）', preferences, 'fit', afterSources, memory, context);
  const experiment = finalizeExperiment(8, '行为反馈前后：Memory Diff 改写下一轮推荐', '说明反馈不是简单收藏，而是写入记忆并改变后续排序。', [
    before,
    {
      ...after,
      metrics: {
        ...after.metrics,
        focusHits: {
          ...after.metrics.focusHits,
          memoryDiffChanges: changes.length,
        },
      },
    },
  ], {
    requireDifferent: true,
  });
  experiment.comparison.notes.unshift(`Memory Diff: ${changes.map((change) => `${change.scope}:${change.metric}:${change.target}`).join(' / ') || '未产生变化'}`);
  experiment.comparison.pass = experiment.comparison.pass && changes.length > 0;
  (experiment as ExperimentResult & { persistence?: unknown }).persistence = {
    semantic: memory.exportAll().semantic,
    sources: afterSources,
  };
  return experiment;
}

async function runGroupWithMemory(
  label: string,
  preferences: AlgorithmPreferences,
  view: FeedView,
  sourcePreferences: ContentSource[],
  memory: InstanceType<RuntimeModules['MemoryManager']>,
  context: {
    runtime: RuntimeModules;
    samplePool: ContentItem[];
    visitedUrls: Set<string>;
    topN: number;
  },
): Promise<ExperimentGroupResult> {
  const pipeline = new context.runtime.PipelineEngine(memory, {
    recommendation: {
      maxPerRun: Math.max(context.topN * 4, 32),
      minScore: 0,
      defaultReasonStyle: 'personal',
      algorithm: preferences,
    },
  });
  const result = await pipeline.run([{
    success: true,
    items: context.samplePool,
    meta: {
      sourceId: 'algorithm-experiment-feedback',
      fetchedAt: new Date().toISOString(),
      newCount: context.samplePool.length,
      dedupedCount: context.samplePool.length,
      hasMore: false,
    },
  }], {
    sourcePreferences,
    algorithmPreferences: preferences,
    fetchMeta: { experiment: label },
  });
  const contentById = new Map(result.items.map((item) => [item.id, item]));
  const ranked = filterAndSortRecommendationsForView({
    recommendations: result.recommendations,
    contents: contentById,
    view,
    preferences,
    visitedUrls: context.visitedUrls,
    entityAffinities: buildEntityAffinityMap(memory.semantic.export().entities as never),
  }) as Recommendation[];
  const items = ranked.slice(0, context.topN).map((rec, index) => toDisplayItem(rec, contentById.get(rec.contentId), index + 1, preferences));
  return {
    label,
    view,
    algorithmPreferences: preferences,
    stats: result.stats,
    items,
    metrics: summarizeItems(items, preferences),
  };
}

function applyPositiveFeedback(
  memory: InstanceType<RuntimeModules['MemoryManager']>,
  sourceMap: Map<string, ContentSource>,
  content: ContentItem,
): Array<Record<string, unknown>> {
  memory.recordAction({
    content,
    action: 'save',
    triggerSource: 'recommendation',
    sourceTrace: {},
    engagement: { readDurationSec: 120, scrollDepth: 0.9 },
  });
  return adjustSource(sourceMap, content.sourceId, 0.03, 0.05, 'positive_feedback', content.title);
}

function applyNegativeSourceFeedback(
  memory: InstanceType<RuntimeModules['MemoryManager']>,
  sourceMap: Map<string, ContentSource>,
  content: ContentItem,
): Array<Record<string, unknown>> {
  memory.recordAction({
    content,
    action: 'dismiss',
    triggerSource: 'recommendation',
    sourceTrace: {},
  });
  return adjustSource(sourceMap, content.sourceId, -0.12, -0.2, 'negative_feedback', content.title);
}

function adjustSource(
  sourceMap: Map<string, ContentSource>,
  sourceId: string,
  qualityDelta: number,
  weightDelta: number,
  kind: string,
  title: string,
): Array<Record<string, unknown>> {
  const source = sourceMap.get(sourceId);
  if (!source) return [];
  const beforeQuality = source.qualityScore;
  const beforeWeight = source.userWeight;
  source.qualityScore = clamp01(source.qualityScore + qualityDelta);
  source.userWeight = Math.max(0.1, Math.min(2, source.userWeight + weightDelta));
  return [
    { kind, scope: 'source', metric: 'quality_score', target: source.displayName, before: round(beforeQuality), after: round(source.qualityScore), title },
    { kind, scope: 'source', metric: 'user_weight', target: source.displayName, before: round(beforeWeight), after: round(source.userWeight), title },
  ];
}

function finalizeExperiment(
  num: number,
  title: string,
  why: string,
  groups: ExperimentGroupResult[],
  requirements: { requireDifferent?: boolean; requiredRemovedTerms?: string[] } = {},
): ExperimentResult {
  const overlapAtTop: Record<string, number> = {};
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      overlapAtTop[`${groups[i].label} vs ${groups[j].label}`] = overlap(groups[i].items, groups[j].items);
    }
  }
  const notes: string[] = [];
  let pass = true;
  if (requirements.requireDifferent) {
    const first = groups[0]?.items.map((item) => item.contentId).join('|') ?? '';
    const last = groups[groups.length - 1]?.items.map((item) => item.contentId).join('|') ?? '';
    if (first === last) {
      pass = false;
      notes.push('首尾组 Top 排序仍完全相同，需要扩大样本或强化该组参数。');
    } else {
      notes.push('首尾组 Top 排序已产生差异。');
    }
  }
  if (requirements.requiredRemovedTerms && groups.length >= 2) {
    const beforeHits = groups[0].items.filter((item) => includesAny(`${item.title}\n${item.sourceName}`, requirements.requiredRemovedTerms ?? [])).length;
    const afterHits = groups[1].items.filter((item) => includesAny(`${item.title}\n${item.sourceName}`, requirements.requiredRemovedTerms ?? [])).length;
    if (beforeHits <= afterHits) {
      pass = false;
      notes.push(`排除词命中未下降：${beforeHits} -> ${afterHits}`);
    } else {
      notes.push(`排除词命中下降：${beforeHits} -> ${afterHits}`);
    }
  }
  return {
    num,
    title,
    why,
    groups,
    comparison: {
      overlapAtTop,
      notes,
      pass,
    },
  };
}

function toDisplayItem(
  rec: Recommendation,
  content: ContentItem | undefined,
  rank: number,
  preferences: AlgorithmPreferences,
): DisplayItem {
  const matchedFocus = preferences.focusKeywords.filter((keyword) => content ? searchText(content).includes(keyword.toLowerCase()) : false);
  const matchedExclude = preferences.excludeKeywords.filter((keyword) => content ? searchText(content).includes(keyword.toLowerCase()) : false);
  return {
    rank,
    id: rec.id,
    contentId: rec.contentId,
    title: content?.title ?? rec.contentId,
    score: rec.score,
    sourceId: content?.sourceId ?? '',
    sourceName: content?.meta.author ?? content?.sourceId ?? '',
    sourceType: content?.sourceType ?? 'api',
    publishedAt: content?.meta.publishedAt ?? content?.fetchedAt,
    ageHours: content ? ageHours(content) : undefined,
    categories: content?.meta.categories ?? [],
    entities: (content?.entities ?? []).map((entity) => entity.name),
    matchedFocus,
    matchedExclude,
    reason: rec.personalReason || rec.expertReason,
  };
}

function summarizeItems(items: DisplayItem[], preferences: AlgorithmPreferences): ExperimentGroupResult['metrics'] {
  return {
    sourceMix: countBy(items, (item) => item.sourceName || item.sourceId || 'unknown'),
    sourceTypeMix: countBy(items, (item) => item.sourceType),
    ageBuckets: countBy(items, (item) => ageBucket(item.ageHours)),
    focusHits: Object.fromEntries(preferences.focusKeywords.map((keyword) => [
      keyword,
      items.filter((item) => item.matchedFocus.includes(keyword)).length,
    ])),
    excludeHits: Object.fromEntries(preferences.excludeKeywords.map((keyword) => [
      keyword,
      items.filter((item) => item.matchedExclude.includes(keyword)).length,
    ])),
  };
}

function countBy<T>(items: T[], keyFn: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const key = keyFn(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function buildSummary(
  experiments: ExperimentResult[],
  samplePool: ContentItem[],
  allContents: ContentItem[],
  sources: ContentSource[],
  profile: PreferenceProfile,
  backupDir: string,
  writeDb: boolean,
): Record<string, unknown> & { demo8Persistence?: unknown; screenshots?: string[] } {
  const demo8 = experiments.find((experiment) => experiment.num === 8) as (ExperimentResult & { persistence?: unknown }) | undefined;
  return {
    generatedAt: new Date().toISOString(),
    backupDir,
    writeDb,
    samplePool: {
      size: samplePool.length,
      totalContentRows: allContents.length,
      keywordCoverage: {
        Claude: countPoolHits(samplePool, ['claude']),
        MCP: countPoolHits(samplePool, ['mcp']),
        Agent: countPoolHits(samplePool, ['agent', '智能体']),
        model: countPoolHits(samplePool, ['模型']),
        paper: countPoolHits(samplePool, ['论文']),
        multimodal: countPoolHits(samplePool, ['多模态']),
        funding: countPoolHits(samplePool, ['融资']),
        hiring: countPoolHits(samplePool, ['招聘']),
      },
      ageBuckets: countBy(samplePool, (item) => ageBucket(ageHours(item))),
      sourceTypes: countBy(samplePool, (item) => item.sourceType),
    },
    profile,
    sourceCount: sources.length,
    experiments,
    acceptance: experiments.map((experiment) => ({
      demo: experiment.num,
      title: experiment.title,
      pass: experiment.comparison.pass,
      notes: experiment.comparison.notes,
    })),
    demo8Persistence: demo8?.persistence,
  };
}

async function persistExperimentResults(
  runtime: RuntimeModules,
  dbPath: string,
  experiments: ExperimentResult[],
  demo8Persistence: unknown,
): Promise<void> {
  const storage = new runtime.SqliteStorage(dbPath);
  await storage.init();
  try {
    await storage.setConfig('algorithm.experiments.lastRun', new Date().toISOString());
    for (const experiment of experiments) {
      for (const group of experiment.groups) {
        await storage.setConfig(`algorithm.experiments.demo${experiment.num}.${slug(group.label)}`, JSON.stringify({
          label: group.label,
          preferences: group.algorithmPreferences,
          topContentIds: group.items.map((item) => item.contentId),
        }));
        for (const item of group.items) {
          await storage.saveRecommendation({
            id: `exp-d${experiment.num}-${slug(group.label)}-${item.rank}-${item.id}`,
            contentId: item.contentId,
            score: item.score,
            personalReason: `实验 ${experiment.num} / ${group.label}: ${item.reason || '真实 Pipeline 重算推荐'}`,
            expertReason: experiment.why,
            activeStyle: 'personal',
            evidence: {
              episodicEntryIds: [],
              semanticEntityIds: [],
              generativeInsightIds: [],
            },
            recommendedAt: new Date().toISOString(),
            hasFeedback: false,
          });
        }
        await storage.savePipelineStats(group.stats);
      }
    }
    const persistence = demo8Persistence as { semantic?: { entities?: unknown[]; relations?: unknown[]; topics?: unknown[] }; sources?: ContentSource[] } | undefined;
    for (const source of persistence?.sources ?? []) {
      await storage.updateContentSource(source.id, source);
    }
    for (const entity of persistence?.semantic?.entities ?? []) await storage.saveEntity(entity);
    for (const relation of persistence?.semantic?.relations ?? []) await storage.saveRelation(relation);
    for (const topic of persistence?.semantic?.topics ?? []) await storage.saveTopic(topic);
  } finally {
    storage.close();
  }
}

function renderReport(summary: Record<string, unknown> & { experiments?: ExperimentResult[] }): string {
  const experiments = summary.experiments as ExperimentResult[];
  const samplePool = summary.samplePool as Record<string, unknown>;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OpenClaude 推荐算法对比实验</title>
<style>
  :root { color-scheme: light; --ink:#17202a; --muted:#667085; --line:#d8dee6; --bg:#f7f9fb; --panel:#ffffff; --cyan:#06758f; --purple:#6d45b8; --green:#28755a; --red:#af3d3d; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,"Microsoft YaHei",sans-serif; }
  main { max-width:1480px; margin:0 auto; padding:32px; }
  h1 { margin:0 0 8px; font-size:28px; letter-spacing:0; }
  h2 { margin:0; font-size:20px; }
  h3 { margin:0 0 8px; font-size:15px; }
  .lead { color:var(--muted); line-height:1.6; margin:0 0 22px; }
  .summary { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-bottom:22px; }
  .metric { background:var(--panel); border:1px solid var(--line); border-radius:8px; padding:14px; }
  .metric b { display:block; font-size:22px; margin-bottom:4px; }
  .demo { background:var(--panel); border:1px solid var(--line); border-radius:8px; margin:0 0 18px; overflow:hidden; }
  .demo-head { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; padding:16px 18px; border-bottom:1px solid var(--line); background:#fbfcfe; }
  .badge { display:inline-flex; align-items:center; border-radius:4px; padding:3px 8px; color:#fff; background:var(--cyan); font-size:12px; margin-right:8px; }
  .pass { color:var(--green); font-weight:700; }
  .fail { color:var(--red); font-weight:700; }
  .cols { display:grid; gap:1px; background:var(--line); }
  .col { background:var(--panel); padding:14px; min-width:0; }
  .col-title { display:flex; justify-content:space-between; gap:10px; border-bottom:1px solid #edf0f4; padding-bottom:10px; margin-bottom:10px; }
  .label { font-weight:700; color:var(--purple); }
  .prefs { color:var(--muted); font-size:12px; line-height:1.5; }
  .item { display:grid; grid-template-columns:36px minmax(0,1fr) 70px; gap:10px; padding:9px 0; border-bottom:1px solid #edf0f4; }
  .item:last-child { border-bottom:0; }
  .rank { color:var(--cyan); font-weight:800; font-size:13px; }
  .title { font-size:13px; font-weight:650; line-height:1.35; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .meta { color:var(--muted); font-size:11px; line-height:1.45; margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .score { text-align:right; font-variant-numeric:tabular-nums; font-size:12px; color:#344054; }
  .notes { padding:10px 18px 14px; color:var(--muted); font-size:12px; line-height:1.55; }
  code { background:#eef2f6; border-radius:4px; padding:1px 5px; }
</style>
</head>
<body>
<main>
  <h1>OpenClaude 推荐算法对比实验</h1>
  <p class="lead">同一批真实 AIHOT 内容，逐组重跑 Pipeline + Memory 推荐链路。生成时间：${escapeHtml(String(summary.generatedAt))}</p>
  <section class="summary">
    <div class="metric"><b>${escapeHtml(String((samplePool as { size?: number }).size ?? '-'))}</b><span>固定真实内容池</span></div>
    <div class="metric"><b>${escapeHtml(String((samplePool as { totalContentRows?: number }).totalContentRows ?? '-'))}</b><span>当前库 AIHOT 内容</span></div>
    <div class="metric"><b>${experiments.filter((item) => item.comparison.pass).length}/${experiments.length}</b><span>验收通过</span></div>
    <div class="metric"><b>${escapeHtml(String(summary.writeDb))}</b><span>写入当前 DB</span></div>
  </section>
  ${experiments.map(renderExperiment).join('\n')}
</main>
</body>
</html>`;
}

function renderExperiment(experiment: ExperimentResult): string {
  return `<section class="demo" data-demo="demo-${experiment.num}">
    <div class="demo-head">
      <div>
        <h2><span class="badge">Demo ${experiment.num}</span>${escapeHtml(experiment.title)}</h2>
        <div class="lead">${escapeHtml(experiment.why)}</div>
      </div>
      <div class="${experiment.comparison.pass ? 'pass' : 'fail'}">${experiment.comparison.pass ? 'PASS' : 'CHECK'}</div>
    </div>
    <div class="cols" style="grid-template-columns: repeat(${experiment.groups.length}, minmax(0, 1fr));">
      ${experiment.groups.map(renderGroup).join('\n')}
    </div>
    <div class="notes">
      ${experiment.comparison.notes.map((note) => `<div>${escapeHtml(note)}</div>`).join('')}
      ${Object.entries(experiment.comparison.overlapAtTop).map(([pair, value]) => `<div><code>${escapeHtml(pair)}</code> overlap@top = ${Math.round(value * 100)}%</div>`).join('')}
    </div>
  </section>`;
}

function renderGroup(group: ExperimentGroupResult): string {
  const prefs = group.algorithmPreferences;
  return `<div class="col">
    <div class="col-title">
      <div>
        <div class="label">${escapeHtml(group.label)}</div>
        <div class="prefs">mode=${prefs.mode} · view=${group.view} · window=${prefs.freshnessWindowHours}h · explore=${Math.round(prefs.explorationRatio * 100)}%</div>
      </div>
    </div>
    ${group.items.map(renderItem).join('\n')}
  </div>`;
}

function renderItem(item: DisplayItem): string {
  const age = item.ageHours === undefined ? '-' : `${Math.round(item.ageHours)}h`;
  return `<div class="item">
    <div class="rank">#${item.rank}</div>
    <div>
      <div class="title">${escapeHtml(item.title)}</div>
      <div class="meta">${escapeHtml(item.sourceName)} · ${escapeHtml(item.sourceType)} · ${age} · ${escapeHtml(item.entities.slice(0, 4).join(', ') || '-')}</div>
    </div>
    <div class="score">${Math.round(item.score * 100)}%</div>
  </div>`;
}

function captureScreenshots(reportPath: string, demoNumbers: number[]): string[] {
  const py = `
from pathlib import Path
from playwright.sync_api import sync_playwright
report = Path(r'''${reportPath}''')
out_dir = report.parent
shots = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1480, "height": 1100}, device_scale_factor=2)
    page.goto(report.as_uri(), wait_until="networkidle")
    for num in ${JSON.stringify(demoNumbers)}:
        locator = page.locator(f'[data-demo="demo-{num}"]')
        if locator.count():
            path = out_dir / f"demo-{num}.png"
            locator.screenshot(path=str(path))
            shots.append(str(path))
    browser.close()
print("\\n".join(shots))
`;
  const result = spawnSync('python', ['-c', py], { encoding: 'utf8' });
  if (result.status !== 0) {
    console.warn(`Screenshot capture skipped: ${result.stderr || result.stdout}`);
    return [];
  }
  return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function loadPreferenceProfile(path: string): PreferenceProfile {
  if (!existsSync(path)) {
    return { exists: false, focusKeywords: [], excludeKeywords: [], recommendationNotes: [] };
  }
  const raw = readFileSync(path, 'utf8');
  const focusKeywords: string[] = [];
  const excludeKeywords: string[] = [];
  const recommendationNotes: string[] = [];
  let section: 'focus' | 'exclude' | 'rules' | undefined;
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,6}\s*(?:我关注|Focus(?: Keywords)?)\s*[:：]?\s*$/i.test(line)) {
      section = 'focus';
      continue;
    }
    if (/^#{1,6}\s*(?:我不想看|Exclude(?: Keywords)?)\s*[:：]?\s*$/i.test(line)) {
      section = 'exclude';
      continue;
    }
    if (/^#{1,6}\s*(?:推荐规则|Recommendation Rules|Rules)\s*[:：]?\s*$/i.test(line)) {
      section = 'rules';
      continue;
    }
    if (/^#{1,6}\s+/.test(line)) {
      section = undefined;
      continue;
    }
    const item = /^[-*]\s+(.+)$/.exec(line)?.[1]?.trim();
    if (!item || !section) continue;
    if (section === 'focus') focusKeywords.push(...splitPreferenceKeywords(item));
    if (section === 'exclude') excludeKeywords.push(...splitPreferenceKeywords(item));
    if (section === 'rules') recommendationNotes.push(item);
  }
  return {
    exists: true,
    focusKeywords: unique(focusKeywords),
    excludeKeywords: unique(excludeKeywords),
    recommendationNotes: unique(recommendationNotes),
  };
}

function splitPreferenceKeywords(value: string): string[] {
  return value.split(/[，,、/]/).map((item) => item.trim()).filter(Boolean);
}

function searchText(content: ContentItem): string {
  return [
    content.title,
    content.summary,
    content.content,
    content.sourceId,
    content.sourceType,
    content.meta.author,
    ...(content.meta.categories ?? []),
    ...(content.entities ?? []).map((entity) => entity.name),
  ].filter((part): part is string => typeof part === 'string' && part.length > 0).join('\n').toLowerCase();
}

function includesAny(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((keyword) => lower.includes(keyword.toLowerCase()));
}

function ageHours(content: ContentItem): number {
  const then = Date.parse(content.meta.publishedAt ?? content.fetchedAt);
  if (!Number.isFinite(then)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (Date.now() - then) / 3_600_000);
}

function getTimeMs(content: ContentItem): number {
  const value = Date.parse(content.meta.publishedAt ?? content.fetchedAt);
  return Number.isFinite(value) ? value : 0;
}

function ageBucket(hours: number | undefined): string {
  if (hours === undefined || !Number.isFinite(hours)) return 'missing';
  if (hours <= 24) return '<=24h';
  if (hours <= 72) return '24-72h';
  if (hours <= 168) return '72h-7d';
  return '>7d';
}

function overlap(left: DisplayItem[], right: DisplayItem[]): number {
  const rightIds = new Set(right.map((item) => item.contentId));
  if (left.length === 0) return 0;
  return left.filter((item) => rightIds.has(item.contentId)).length / left.length;
}

function countPoolHits(pool: ContentItem[], keywords: string[]): number {
  return pool.filter((item) => includesAny(searchText(item), keywords)).length;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function unique(items: string[]): string[] {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'group';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
