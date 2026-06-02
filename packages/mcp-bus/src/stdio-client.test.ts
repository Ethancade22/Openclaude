import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { StdioMCPClient } from './stdio-client.js';

let tempDir: string | undefined;
let activeClient: StdioMCPClient | undefined;

afterEach(async () => {
  await activeClient?.stop();
  activeClient = undefined;
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe('StdioMCPClient', () => {
  it('connects to a stdio MCP server and calls tools', async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'openclaude-mcp-'));
    const serverPath = join(tempDir, 'fixture-server.mjs');
    writeFileSync(serverPath, fixtureServerSource(), 'utf8');

    activeClient = new StdioMCPClient({
      name: 'fixture',
      command: process.execPath,
      args: [serverPath],
      enabled: true,
    });

    await activeClient.start();

    expect(activeClient.status).toBe('running');
    expect(activeClient.manifest.displayName).toBe('fixture-plugin');
    expect(activeClient.listTools().map((tool) => tool.name)).toEqual(['health_check', 'echo']);

    const health = await activeClient.healthCheck();
    expect(health.healthy).toBe(true);

    const echo = await activeClient.callTool('echo', { message: 'hello' });
    expect(echo.success).toBe(true);
    expect(echo.data).toMatchObject({ message: 'hello' });
  });
});

function fixtureServerSource(): string {
  return `
let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let index = buffer.indexOf('\\n');
  while (index >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line) handle(JSON.parse(line));
    index = buffer.indexOf('\\n');
  }
});

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\\n');
}

function handle(message) {
  if (message.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        protocolVersion: '2025-11-25',
        capabilities: { tools: {} },
        serverInfo: { name: 'fixture-plugin', version: '1.0.0' }
      }
    });
    return;
  }
  if (message.method === 'tools/list') {
    send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        tools: [
          { name: 'health_check', description: 'health', inputSchema: { type: 'object', properties: {} } },
          {
            name: 'echo',
            description: 'echo',
            inputSchema: {
              type: 'object',
              properties: { message: { type: 'string', description: 'Message to echo' } },
              required: ['message']
            }
          }
        ]
      }
    });
    return;
  }
  if (message.method === 'tools/call') {
    const payload = message.params.name === 'health_check'
      ? { healthy: true }
      : { message: message.params.arguments.message };
    send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        structuredContent: payload
      }
    });
  }
}
`;
}
