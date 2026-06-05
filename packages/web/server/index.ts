/**
 * OpenClaude Web API Server
 *
 * Hono-based HTTP server that wraps MemoryManager, PipelineEngine, and SqliteStorage
 * to provide a REST API for the web frontend.
 */

import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { cors } from 'hono/cors';
import { loadConfig } from '@openclaude/core';
import { SqliteStorage } from '@openclaude/storage';
import { MemoryManager } from '@openclaude/memory';
import { MCPBus } from '@openclaude/mcp-bus';
import { PipelineEngine } from '@openclaude/pipeline';
import type { ContentSource } from '@openclaude/shared';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import pipelineRoutes from './routes/pipeline.js';
import { startScheduledAIHOTSync } from './scheduler.js';
import recommendationRoutes from './routes/recommendations.js';
import actionRoutes from './routes/actions.js';
import memoryRoutes from './routes/memory.js';
import sourceRoutes from './routes/sources.js';
import pluginRoutes from './routes/plugins.js';
import algorithmRoutes from './routes/algorithm.js';
import preferenceRoutes from './routes/preferences.js';
import browserEventRoutes from './routes/browser-events.js';
import userMemoryRoutes from './routes/user-memory.js';
import aihotDailyRoutes from './routes/aihot-daily.js';

const app = new Hono();

// CORS for dev frontend
app.use('/api/*', cors());

// --- Initialize core services ---
const config = loadConfig();
const projectRoot = resolveProjectRoot();

mkdirSync(dirname(config.storage.path), { recursive: true });

const storage = new SqliteStorage(config.storage.path);
await storage.init();
await ensureConfiguredSources(storage, config.pipeline.schedule.intervalMs);

const memory = new MemoryManager({
  enableLLM: config.memory.generative.enableLLM,
  llmEndpoint: config.memory.generative.llmEndpoint,
  llmModel: config.memory.generative.llmModel,
  llmApiKeyEnvVar: config.memory.generative.llmApiKeyEnv,
  maxInsights: config.memory.generative.maxInsights,
}, storage);
await memory.loadFromStorage();

const pipeline = new PipelineEngine(memory, config.pipeline);
const mcpBus = new MCPBus();
mcpBus.registerPlugins(config.plugins);

// Shared state passed to all route modules
const state = {
  memory,
  pipeline,
  mcpBus,
  storage,
  config,
  /** Latest recommendations from the most recent pipeline run */
  latestRecommendations: [] as import('@openclaude/shared').Recommendation[],
  /** Latest items from the most recent pipeline run */
  latestItems: [] as import('@openclaude/shared').ContentItem[],
  preferenceRootDir: projectRoot,
};

// --- Register API routes ---
app.route('/api/pipeline', pipelineRoutes(state));
app.route('/api/recommendations', recommendationRoutes(state));
app.route('/api/actions', actionRoutes(state));
app.route('/api/memory', memoryRoutes(state));
app.route('/api/sources', sourceRoutes(state));
app.route('/api/plugins', pluginRoutes(state));
app.route('/api/algorithm', algorithmRoutes(state));
app.route('/api/preferences', preferenceRoutes({ rootDir: projectRoot }));
app.route('/api/browser-events', browserEventRoutes({ storage: state.storage, memory: state.memory }));
app.route('/api/user-memory', userMemoryRoutes(state));
app.route('/api/aihot', aihotDailyRoutes());

const aihotConfig = config.sources.aihot ?? {
  enabled: true,
  mode: 'selected' as const,
  take: 50,
};
startScheduledAIHOTSync(state, {
  enabled: aihotConfig.enabled,
  intervalMs: config.pipeline.schedule.intervalMs,
  mode: aihotConfig.mode,
  take: aihotConfig.take,
});

app.get('/api/runtime/status', async (c) => {
  const llm = config.memory.generative;
  const [contentCount, episodicCount, semanticEntityCount, topicCount, recommendations, browserEvents, userArticles, llmUsage] = await Promise.all([
    storage.getContentCount(),
    storage.getEpisodicCount(),
    storage.getEntityCount(),
    storage.listTopics().then((topics) => topics.length),
    storage.getRecommendations(1000),
    storage.listBrowserEvents(1000),
    storage.listUserArticles({ limit: 1000 }),
    storage.listLLMUsage(1000),
  ]);

  return c.json({
    llm: {
      enabled: llm.enableLLM,
      provider: detectLLMProvider(llm.llmEndpoint),
      endpoint: llm.llmEndpoint,
      model: llm.llmModel,
      apiKeyEnv: llm.llmApiKeyEnv,
      configured: Boolean(process.env[llm.llmApiKeyEnv]),
    },
    storage: {
      path: config.storage.path,
      exists: existsSync(config.storage.path),
      counts: {
        content: contentCount,
        episodic: episodicCount,
        semanticEntities: semanticEntityCount,
        topics: topicCount,
        recommendations: recommendations.length,
        browserEvents: browserEvents.length,
        userArticles: userArticles.length,
        llmUsage: llmUsage.length,
      },
    },
  });
});

// --- Serve static frontend in production ---
app.use('/*', serveStatic({ root: './dist/client' }));

// SPA fallback: serve index.html for any non-API, non-static route
app.get('*', serveStatic({ root: './dist/client', path: 'index.html' }));

// --- Start server ---
const port = Number(process.env.PORT ?? 3000);

serve({
  fetch: app.fetch,
  port,
});

console.log(`OpenClaude Web API running on http://localhost:${port}`);

function detectLLMProvider(endpoint: string): string {
  if (endpoint.includes('deepseek.com')) return 'DeepSeek';
  if (endpoint.includes('bigmodel.cn')) return 'Zhipu GLM';
  return 'OpenAI-compatible';
}

function resolveProjectRoot(): string {
  const candidates = [
    process.cwd(),
    resolve(process.cwd(), '..', '..'),
  ];

  return candidates.find((candidate) => existsSync(resolve(candidate, 'OPENCLAUDE.md')))
    ?? resolve(process.cwd(), '..', '..');
}

async function ensureConfiguredSources(storage: SqliteStorage, aihotRefreshIntervalMs: number): Promise<void> {
  const defaults: ContentSource[] = [
    {
      id: 'aihot',
      pluginName: 'aihot-api',
      displayName: 'AIHOT Public Feed',
      sourceType: 'api',
      description: 'Public AI news feed used by the OpenClaude Reader demo.',
      feedUrl: 'https://aihot.virxact.com/api/public/items',
      refreshIntervalMs: aihotRefreshIntervalMs,
      qualityScore: 0.82,
      enabled: true,
      userWeight: 1,
    },
    {
      id: 'mock',
      pluginName: 'mock-source',
      displayName: 'Demo Mock Source',
      sourceType: 'api',
      description: 'Local sample articles for offline demos and tests.',
      refreshIntervalMs: 0,
      qualityScore: 0.75,
      enabled: true,
      userWeight: 1,
    },
  ];

  for (const source of defaults) {
    if (!await storage.getContentSource(source.id)) {
      await storage.saveContentSource(source);
    }
  }
}
