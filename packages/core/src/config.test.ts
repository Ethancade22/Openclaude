import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { loadConfig, resolveStoragePath } from './config.js';

describe('loadConfig', () => {
  it('resolves relative storage paths from the project root that owns the config file', () => {
    const root = mkdtempSync(join(tmpdir(), 'openclaude-config-'));
    try {
      const configDir = join(root, 'config');
      mkdirSync(configDir);
      const configPath = join(configDir, 'default.yaml');
      writeFileSync(configPath, 'storage:\n  path: "./data/custom.db"\n', 'utf8');

      const config = loadConfig(configPath);

      expect(config.storage.path).toBe(resolve(root, './data/custom.db'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('resolves relative storage paths from a root-level config file directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'openclaude-root-config-'));
    try {
      const configPath = join(root, 'openclaude.yaml');
      writeFileSync(configPath, 'storage:\n  path: "./data/root.db"\n', 'utf8');

      const config = loadConfig(configPath);

      expect(config.storage.path).toBe(resolve(root, './data/root.db'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('keeps absolute storage paths unchanged', () => {
    const absolutePath = resolve(tmpdir(), 'openclaude.db');

    expect(resolveStoragePath(absolutePath, resolve(tmpdir(), 'config/default.yaml'))).toBe(absolutePath);
  });
});
