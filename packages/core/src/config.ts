/**
 * Config loader for config/default.yaml.
 *
 * The loader accepts snake_case YAML keys and exposes camelCase TypeScript
 * objects to the rest of the application.
 */

import { readFileSync, existsSync } from 'node:fs';
import { basename, dirname, isAbsolute, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { DEFAULT_ALGORITHM_PREFERENCES, type AlgorithmPreferences } from '@openclaude/shared';

export interface AppConfig {
  llm: LLMConfig;
  agent: AgentConfig;
  sources: Record<string, SourceConfig>;
  memory: MemoryConfig;
  pipeline: PipelineConfig;
  storage: StorageConfig;
  tui: TUIConfig;
  plugins: PluginConfig[];
}

export interface LLMConfig {
  endpoint: string;
  model: string;
  apiKeyEnv: string;
  maxTokens: number;
  temperature: number;
}

export interface AgentConfig {
  maxToolRounds: number;
  systemPromptTemplate: string;
}

export interface SourceConfig {
  enabled: boolean;
  baseUrl: string;
  mode: 'selected' | 'all';
  take: number;
  category?: string;
}

export interface MemoryConfig {
  generative: {
    enableLLM: boolean;
    llmEndpoint: string;
    llmModel: string;
    llmApiKeyEnv: string;
    maxInsights: number;
  };
}

export interface PipelineConfig {
  dedup: {
    urlExactMatch: boolean;
    simhashThreshold: number;
    embeddingThreshold: number;
  };
  summary: {
    maxLength: number;
    style: 'concise' | 'detailed';
  };
  recommendation: {
    maxPerRun: number;
    minScore: number;
    defaultReasonStyle: 'personal' | 'expert';
    algorithm: AlgorithmPreferences;
  };
  schedule: {
    intervalMs: number;
    dailyMaxPush: number;
  };
}

export interface StorageConfig {
  path: string;
}

export interface TUIConfig {
  theme: string;
  pageSize: number;
}

export interface PluginConfig {
  name: string;
  command: string;
  args: string[];
  enabled: boolean;
  config?: Record<string, unknown>;
}

const DEFAULT_LLM_ENDPOINT = 'https://open.bigmodel.cn/api/paas/v4';
const DEFAULT_LLM_MODEL = 'glm-5';
const DEFAULT_LLM_API_KEY_ENV = 'ZHIPUAI_API_KEY';

const DEFAULT_CONFIG: AppConfig = {
  llm: {
    endpoint: DEFAULT_LLM_ENDPOINT,
    model: DEFAULT_LLM_MODEL,
    apiKeyEnv: DEFAULT_LLM_API_KEY_ENV,
    maxTokens: 4096,
    temperature: 0.7,
  },
  agent: {
    maxToolRounds: 10,
    systemPromptTemplate: '你是 OpenClaude，一个个人内容聚合助手。你帮助用户发现、整理和理解内容。',
  },
  sources: {
    aihot: {
      enabled: true,
      baseUrl: 'https://aihot.virxact.com',
      mode: 'selected',
      take: 50,
    },
  },
  memory: {
    generative: {
      enableLLM: true,
      llmEndpoint: DEFAULT_LLM_ENDPOINT,
      llmModel: DEFAULT_LLM_MODEL,
      llmApiKeyEnv: DEFAULT_LLM_API_KEY_ENV,
      maxInsights: 20,
    },
  },
  pipeline: {
    dedup: { urlExactMatch: true, simhashThreshold: 0.9, embeddingThreshold: 0.85 },
    summary: { maxLength: 200, style: 'concise' },
    recommendation: {
      maxPerRun: 20,
      minScore: 0.3,
      defaultReasonStyle: 'personal',
      algorithm: DEFAULT_ALGORITHM_PREFERENCES,
    },
    schedule: { intervalMs: 43200000, dailyMaxPush: 50 },
  },
  storage: { path: './data/openclaude.db' },
  tui: { theme: 'dark', pageSize: 10 },
  plugins: [],
};

export function loadConfig(configPath?: string): AppConfig {
  const paths = configPath
    ? [configPath]
    : [
        resolve(process.cwd(), 'config', 'default.yaml'),
        resolve(process.cwd(), 'config', 'default.yml'),
        resolve(process.cwd(), '..', '..', 'config', 'default.yaml'),
        resolve(process.cwd(), '..', '..', 'config', 'default.yml'),
      ];

  for (const path of paths) {
    if (existsSync(path)) {
      try {
        const rawConfig = readFileSync(path, 'utf-8');
        const parsed = parseYaml(rawConfig);
        const config = deepMerge(DEFAULT_CONFIG, transformYamlKeys(parsed)) as AppConfig;
        return normalizeConfigPaths(config, path);
      } catch {
        // Fall back to built-in defaults when the YAML cannot be parsed.
      }
    }
  }

  return normalizeConfigPaths(DEFAULT_CONFIG);
}

export function resolveStoragePath(storagePath: string, configPath?: string): string {
  if (isAbsolute(storagePath)) return storagePath;
  if (configPath) {
    return resolve(resolveConfigRoot(configPath), storagePath);
  }
  return resolve(process.cwd(), storagePath);
}

function resolveConfigRoot(configPath: string): string {
  const configDir = dirname(resolve(configPath));
  return basename(configDir) === 'config' ? dirname(configDir) : configDir;
}

function normalizeConfigPaths(config: AppConfig, configPath?: string): AppConfig {
  return {
    ...config,
    storage: {
      ...config.storage,
      path: resolveStoragePath(config.storage.path, configPath),
    },
  };
}

function transformYamlKeys(obj: unknown): unknown {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(transformYamlKeys);

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const camelKey = key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
    result[camelKey] = transformYamlKeys(value);
  }
  return result;
}

function deepMerge(target: unknown, source: unknown): unknown {
  if (source === null || source === undefined) return target;
  if (target === null || target === undefined) return source;
  if (typeof source !== 'object' || typeof target !== 'object') return source;
  if (Array.isArray(source)) return source;

  const result = { ...(target as Record<string, unknown>) };
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      result[key] !== null &&
      typeof result[key] === 'object' &&
      !Array.isArray(result[key])
    ) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
}
