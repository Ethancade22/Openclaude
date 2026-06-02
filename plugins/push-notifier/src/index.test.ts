import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { healthCheck, notify } from './index.js';

describe('push-notifier', () => {
  it('writes notifications to a JSON file', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'openclaude-notify-'));
    const outputPath = join(tempDir, 'notifications.json');
    try {
      const result = await notify([
        {
          id: 'rec-1',
          contentId: 'content-1',
          score: 0.8,
          personalReason: 'Matches your SQLite interest.',
        },
      ], outputPath);

      expect(result.success).toBe(true);
      expect(result.count).toBe(1);

      const saved = JSON.parse(readFileSync(outputPath, 'utf8')) as Array<{ id: string; message: string }>;
      expect(saved).toMatchObject([
        { id: 'rec-1', message: 'Matches your SQLite interest.' },
      ]);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('returns healthy status', () => {
    expect(healthCheck()).toEqual({ healthy: true });
  });
});
