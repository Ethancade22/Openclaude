import { Hono } from 'hono';
import {
  DEFAULT_ALGORITHM_PREFERENCES,
  type AlgorithmMode,
  type AlgorithmPreferences,
  type MemoryDiff,
  type MemoryDiffChange,
} from '@openclaude/shared';
import type { MemoryManager } from '@openclaude/memory';
import type { IStorage } from '@openclaude/storage';

export const ALGORITHM_PREFERENCES_CONFIG_KEY = 'algorithm.preferences';

/** 关键词声明带来的亲和度增量 — 比 save (+0.15) 弱，因为是声明而非行为 */
const KEYWORD_DECLARE_AFFINITY_BOOST = 0.08;

interface AlgorithmState {
  storage: Pick<IStorage, 'getConfig' | 'setConfig' | 'saveEpisodicEntry'>;
  memory: MemoryManager;
}

export default function algorithmRoutes(state: AlgorithmState): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    return c.json(await loadAlgorithmPreferences(state.storage));
  });

  router.put('/', async (c) => {
    try {
      const body = await c.req.json().catch(() => ({}));
      const oldPreferences = await loadAlgorithmPreferences(state.storage);
      const preferences = normalizeAlgorithmPreferences(body);

      // 检测 focusKeywords 变更并写入记忆系统
      const memoryDiff = await recordKeywordChange(state, oldPreferences, preferences);

      await state.storage.setConfig(ALGORITHM_PREFERENCES_CONFIG_KEY, JSON.stringify(preferences));

      if (memoryDiff && memoryDiff.changes.length > 0) {
        return c.json({ ...preferences, memoryDiff });
      }
      return c.json(preferences);
    } catch (error) {
      if (error instanceof AlgorithmPreferenceValidationError) {
        return c.json({ error: 'Invalid algorithm preferences', issues: error.issues }, 400);
      }
      const message = error instanceof Error ? error.message : 'Failed to update algorithm preferences';
      return c.json({ error: message }, 500);
    }
  });

  return router;
}

/**
 * 检测 focusKeywords 变更，写入情节记忆 + 更新实体亲和度。
 * 返回 MemoryDiff 供前端展示（或 undefined 如果无变化）。
 */
async function recordKeywordChange(
  state: AlgorithmState,
  oldPrefs: AlgorithmPreferences,
  newPrefs: AlgorithmPreferences,
): Promise<MemoryDiff | undefined> {
  const oldKeywords = new Set(oldPrefs.focusKeywords.map((k) => k.toLowerCase()));
  const newKeywords = new Set(newPrefs.focusKeywords.map((k) => k.toLowerCase()));

  const added = [...newKeywords].filter((k) => !oldKeywords.has(k));
  const removed = [...oldKeywords].filter((k) => !newKeywords.has(k));

  if (added.length === 0 && removed.length === 0) return undefined;

  // 1. 写入情节记忆：合成 contentId，记录关键词变更
  const parts: string[] = [];
  if (added.length > 0) parts.push(`+[${added.join(', ')}]`);
  if (removed.length > 0) parts.push(`-[${removed.join(', ')}]`);

  const entry = state.memory.episodic.write({
    contentId: '__preference_change__',
    action: 'annotate',
    context: { timeOfDay: deriveTimeOfDay(), dayType: deriveDayType(), timestamp: new Date().toISOString() },
    annotation: `focus_keywords_changed: ${parts.join(' ')}`,
    triggerSource: 'manual',
    sourceTrace: {},
  });
  await state.storage.saveEpisodicEntry(entry).catch(() => {});

  // 2. 新增关键词 → 匹配实体并提升亲和度
  const changes: MemoryDiffChange[] = [];

  for (const keyword of added) {
    const entity = state.memory.semantic.getEntityByName(keyword);
    if (!entity) continue;

    const before = entity.userAffinity;
    state.memory.semantic.updateAffinity(entity.id, KEYWORD_DECLARE_AFFINITY_BOOST);
    const updated = state.memory.semantic.getEntity(entity.id);
    if (!updated) continue;

    changes.push({
      scope: 'entity',
      metric: 'user_affinity',
      target: updated.name,
      before: roundMetric(before),
      after: roundMetric(updated.userAffinity),
      delta: roundMetric(updated.userAffinity - before),
    });
  }

  // 3. 触发主题发现 + 洞察生成（异步，不阻塞响应）
  state.memory.autoDiscoverTopics();
  state.memory.generateBatchInsightsAsync().catch(() => {});
  await state.memory.persistSemanticState().catch(() => {});

  return {
    kind: 'preference_change',
    changes,
  };
}

function deriveTimeOfDay(): import('@openclaude/shared').TimeOfDay {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 9) return 'morning';
  if (hour >= 9 && hour < 12) return 'forenoon';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 21) return 'evening';
  return 'night';
}

function deriveDayType(): import('@openclaude/shared').DayType {
  const dow = new Date().getDay();
  return dow === 0 || dow === 6 ? 'weekend' : 'weekday';
}

function roundMetric(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function loadAlgorithmPreferences(
  storage: Pick<IStorage, 'getConfig'>,
): Promise<AlgorithmPreferences> {
  const raw = await storage.getConfig(ALGORITHM_PREFERENCES_CONFIG_KEY);
  if (!raw) return cloneAlgorithmPreferences(DEFAULT_ALGORITHM_PREFERENCES);

  try {
    return normalizeAlgorithmPreferences(JSON.parse(raw));
  } catch {
    return cloneAlgorithmPreferences(DEFAULT_ALGORITHM_PREFERENCES);
  }
}

export function normalizeAlgorithmPreferences(input: unknown): AlgorithmPreferences {
  const record = isRecord(input) ? input : {};
  const issues: string[] = [];
  const mode = parseMode(record.mode, issues);
  const focusKeywords = parseKeywords(record.focusKeywords, 'focusKeywords', issues);
  const excludeKeywords = parseKeywords(record.excludeKeywords, 'excludeKeywords', issues);
  const freshnessWindowHours = parseNumber(
    record.freshnessWindowHours,
    'freshnessWindowHours',
    DEFAULT_ALGORITHM_PREFERENCES.freshnessWindowHours,
    1,
    168,
    issues,
  );
  const staleScoreThreshold = parseNumber(
    record.staleScoreThreshold,
    'staleScoreThreshold',
    DEFAULT_ALGORITHM_PREFERENCES.staleScoreThreshold,
    0,
    1,
    issues,
  );
  const maxStalePerRun = Math.floor(parseNumber(
    record.maxStalePerRun,
    'maxStalePerRun',
    DEFAULT_ALGORITHM_PREFERENCES.maxStalePerRun,
    0,
    20,
    issues,
  ));
  const explorationRatio = parseNumber(
    record.explorationRatio,
    'explorationRatio',
    DEFAULT_ALGORITHM_PREFERENCES.explorationRatio,
    0,
    1,
    issues,
  );

  if (issues.length > 0) {
    throw new AlgorithmPreferenceValidationError(issues);
  }

  return {
    mode,
    freshnessWindowHours,
    staleScoreThreshold,
    maxStalePerRun,
    focusKeywords,
    excludeKeywords,
    explorationRatio,
  };
}

class AlgorithmPreferenceValidationError extends Error {
  constructor(readonly issues: string[]) {
    super('Invalid algorithm preferences');
  }
}

function cloneAlgorithmPreferences(preferences: AlgorithmPreferences): AlgorithmPreferences {
  return {
    ...preferences,
    focusKeywords: [...preferences.focusKeywords],
    excludeKeywords: [...preferences.excludeKeywords],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseMode(value: unknown, issues: string[]): AlgorithmMode {
  if (value === undefined) return DEFAULT_ALGORITHM_PREFERENCES.mode;
  if (value === 'adjust' || value === 'define' || value === 'off') return value;
  issues.push('mode must be adjust, define, or off');
  return DEFAULT_ALGORITHM_PREFERENCES.mode;
}

function parseNumber(
  value: unknown,
  field: string,
  fallback: number,
  min: number,
  max: number,
  issues: string[],
): number {
  if (value === undefined) return fallback;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < min || numeric > max) {
    issues.push(`${field} must be between ${min} and ${max}`);
    return fallback;
  }
  return numeric;
}

function parseKeywords(value: unknown, field: string, issues: string[]): string[] {
  if (value === undefined) {
    return field === 'focusKeywords'
      ? [...DEFAULT_ALGORITHM_PREFERENCES.focusKeywords]
      : [...DEFAULT_ALGORITHM_PREFERENCES.excludeKeywords];
  }

  const rawItems = typeof value === 'string'
    ? value.split(/[,\n]/)
    : Array.isArray(value) ? value : undefined;

  if (!rawItems || rawItems.some((item) => typeof item !== 'string')) {
    issues.push(`${field} must be a string or string array`);
    return [];
  }

  const keywords = [...new Set(rawItems
    .map((item) => item.trim())
    .filter(Boolean))];

  if (keywords.length > 50) {
    issues.push(`${field} cannot contain more than 50 keywords`);
  }
  if (keywords.some((item) => item.length > 64)) {
    issues.push(`${field} keywords cannot exceed 64 characters`);
  }

  return keywords;
}
