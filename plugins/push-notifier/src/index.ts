import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { Recommendation } from '@openclaude/shared';

export interface NotificationRecord {
  id: string;
  contentId?: string;
  score?: number;
  title: string;
  message: string;
  createdAt: string;
}

export interface NotifyResult extends Record<string, unknown> {
  success: boolean;
  count: number;
  outputPath: string;
}

export interface HealthResult extends Record<string, unknown> {
  healthy: boolean;
}

const notificationInput = z.object({
  recommendations: z.array(z.record(z.string(), z.unknown())),
  outputPath: z.string().default('data/notifications.json'),
});

export async function notify(
  recommendations: Array<Partial<Recommendation> & { title?: string; message?: string }>,
  outputPath = 'data/notifications.json',
): Promise<NotifyResult> {
  const absolutePath = resolve(outputPath);
  const existing = await readNotifications(absolutePath);
  const createdAt = new Date().toISOString();
  const records: NotificationRecord[] = recommendations.map((recommendation, index) => ({
    id: recommendation.id ?? `notification-${createdAt}-${index}`,
    contentId: recommendation.contentId,
    score: recommendation.score,
    title: recommendation.title ?? `Recommendation ${index + 1}`,
    message: recommendation.message ?? recommendation.personalReason ?? recommendation.expertReason ?? 'New recommendation',
    createdAt,
  }));

  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, JSON.stringify([...existing, ...records], null, 2), 'utf8');

  for (const record of records) {
    console.error(`[OpenClaude] ${record.title}: ${record.message}`);
  }

  return {
    success: true,
    count: records.length,
    outputPath: absolutePath,
  };
}

export function healthCheck(): HealthResult {
  return { healthy: true };
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'push-notifier',
    version: '0.1.0',
  });

  server.registerTool(
    'notify',
    {
      description: 'Write recommendation notifications to stderr and a JSON file.',
      inputSchema: notificationInput.shape,
    },
    async (args) => {
      const parsed = notificationInput.parse(args);
      const result = await notify(parsed.recommendations, parsed.outputPath);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
        structuredContent: result,
      };
    },
  );

  server.registerTool(
    'health_check',
    {
      description: 'Check push notifier health.',
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(healthCheck()) }],
      structuredContent: healthCheck(),
    }),
  );

  return server;
}

export async function main(): Promise<void> {
  const server = createServer();
  await server.connect(new StdioServerTransport());
}

async function readNotifications(path: string): Promise<NotificationRecord[]> {
  try {
    const content = await readFile(path, 'utf8');
    const parsed = JSON.parse(content) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isNotificationRecord) : [];
  } catch {
    return [];
  }
}

function isNotificationRecord(value: unknown): value is NotificationRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string'
    && typeof record.title === 'string'
    && typeof record.message === 'string'
    && typeof record.createdAt === 'string';
}

const entrypoint = process.argv[1] ? resolve(process.argv[1]) : '';
if (entrypoint === fileURLToPath(import.meta.url)) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(message);
    process.exitCode = 1;
  });
}
