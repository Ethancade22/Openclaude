import { Hono } from 'hono';
import {
  DEFAULT_ALGORITHM_PREFERENCES,
  type AlgorithmMode,
  type AlgorithmPreferences,
} from '@openclaude/shared';
import type { IStorage } from '@openclaude/storage';

export const ALGORITHM_PREFERENCES_CONFIG_KEY = 'algorithm.preferences';

interface AlgorithmState {
  storage: Pick<IStorage, 'getConfig' | 'setConfig'>;
}

export default function algorithmRoutes(state: AlgorithmState): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    return c.json(await loadAlgorithmPreferences(state.storage));
  });

  router.put('/', async (c) => {
    try {
      const body = await c.req.json().catch(() => ({}));
      const preferences = normalizeAlgorithmPreferences(body);
      await state.storage.setConfig(ALGORITHM_PREFERENCES_CONFIG_KEY, JSON.stringify(preferences));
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
