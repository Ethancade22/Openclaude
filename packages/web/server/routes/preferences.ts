import { Hono } from 'hono';
import type { UserPreferenceProfile } from '@openclaude/shared';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const OPENCLAUDE_PREFERENCES_FILE = 'OPENCLAUDE.md';

export default function preferenceRoutes(options: { rootDir?: string } = {}): Hono {
  const router = new Hono();
  const rootDir = options.rootDir ?? process.cwd();

  router.get('/profile', async (c) => {
    return c.json(await loadUserPreferenceProfile(rootDir));
  });

  router.post('/reload', async (c) => {
    return c.json(await loadUserPreferenceProfile(rootDir));
  });

  return router;
}

export async function loadUserPreferenceProfile(rootDir = process.cwd()): Promise<UserPreferenceProfile> {
  const path = resolve(rootDir, OPENCLAUDE_PREFERENCES_FILE);
  const loadedAt = new Date().toISOString();

  try {
    const rawMarkdown = await readFile(path, 'utf8');
    const sections = parsePreferenceSections(rawMarkdown);
    return {
      exists: true,
      path,
      focusKeywords: sections.focusKeywords,
      excludeKeywords: sections.excludeKeywords,
      recommendationNotes: sections.recommendationNotes,
      rawMarkdown,
      loadedAt,
    };
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code !== 'ENOENT') throw error;
    return {
      exists: false,
      path,
      focusKeywords: [],
      excludeKeywords: [],
      recommendationNotes: [],
      rawMarkdown: '',
      loadedAt,
    };
  }
}

function parsePreferenceSections(markdown: string): {
  focusKeywords: string[];
  excludeKeywords: string[];
  recommendationNotes: string[];
} {
  const focusKeywords: string[] = [];
  const excludeKeywords: string[] = [];
  const recommendationNotes: string[] = [];
  let section: 'focus' | 'exclude' | 'rules' | undefined;

  for (const rawLine of markdown.split(/\r?\n/)) {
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

    const item = parseListItem(line);
    if (!item || !section) continue;
    if (section === 'focus') focusKeywords.push(...splitPreferenceKeywords(item));
    if (section === 'exclude') excludeKeywords.push(...splitPreferenceKeywords(item));
    if (section === 'rules') recommendationNotes.push(item);
  }

  return {
    focusKeywords: unique(focusKeywords),
    excludeKeywords: unique(excludeKeywords),
    recommendationNotes: unique(recommendationNotes),
  };
}

function parseListItem(line: string): string | undefined {
  const match = /^[-*]\s+(.+)$/.exec(line);
  return match?.[1]?.trim();
}

function splitPreferenceKeywords(value: string): string[] {
  return value
    .split(/[，,、/]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function unique(items: string[]): string[] {
  return [...new Set(items)];
}
