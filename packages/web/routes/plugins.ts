import { Hono } from 'hono';
import type { AppConfig } from '@openclaude/core';
import type { MCPBus } from '@openclaude/mcp-bus';
import type { IStorage } from '@openclaude/storage';

interface PluginState {
  mcpBus: MCPBus;
  config: AppConfig;
  storage: IStorage;
}

export default function pluginRoutes(state: PluginState): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    const health = await state.mcpBus.healthCheckAll();
    const running = new Set(state.mcpBus.listClients().map((client) => client.manifest.name));
    const plugins = state.config.plugins.map((plugin) => {
      const client = state.mcpBus.getClient(plugin.name);
      const status = client?.status ?? (plugin.enabled ? 'stopped' : 'disabled');
      const healthResult = health.get(plugin.name);
      return {
        name: plugin.name,
        command: plugin.command,
        args: plugin.args,
        enabled: plugin.enabled,
        status,
        manifest: client?.manifest,
        stats: client?.stats,
        health: healthResult ?? null,
        pending: plugin.enabled && !running.has(plugin.name),
      };
    });
    return c.json({ plugins });
  });

  router.post('/:name/start', async (c) => {
    const { name } = c.req.param();
    try {
      const client = await state.mcpBus.startPlugin(name);
      const source = client.asContentSource?.();
      if (source) {
        await state.storage.saveContentSource(source);
      }
      return c.json({
        name,
        status: client.status,
        manifest: client.manifest,
        stats: client.stats,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Plugin start failed';
      return c.json({ error: message }, 500);
    }
  });

  router.post('/:name/stop', async (c) => {
    const { name } = c.req.param();
    await state.mcpBus.stopPlugin(name);
    return c.json({ name, status: 'stopped' });
  });

  router.post('/:name/restart', async (c) => {
    const { name } = c.req.param();
    await state.mcpBus.stopPlugin(name);
    try {
      const client = await state.mcpBus.startPlugin(name);
      return c.json({ name, status: client.status, manifest: client.manifest, stats: client.stats });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Plugin restart failed';
      return c.json({ error: message }, 500);
    }
  });

  router.post('/:name/health', async (c) => {
    const { name } = c.req.param();
    const client = state.mcpBus.getClient(name);
    if (!client) {
      return c.json({ healthy: false, latencyMs: 0, error: 'Plugin is not running' });
    }
    return c.json(await client.healthCheck());
  });

  return router;
}
