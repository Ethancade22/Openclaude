import { describe, expect, it } from 'vitest';
import { parseSlashCommand } from './command-parser';

describe('slash command parser', () => {
  it('parses define commands with focus keywords', () => {
    expect(parseSlashCommand('/define Claude MCP Agent')).toEqual({
      kind: 'algorithm',
      mode: 'define',
      focusKeywords: ['Claude', 'MCP', 'Agent'],
    });
  });

  it('parses exclude and off commands', () => {
    expect(parseSlashCommand('/exclude 融资 招聘')).toEqual({
      kind: 'algorithm',
      mode: 'define',
      excludeKeywords: ['融资', '招聘'],
    });
    expect(parseSlashCommand('/off')).toEqual({ kind: 'algorithm', mode: 'off' });
  });

  it('parses plan and run targets', () => {
    expect(parseSlashCommand('/plan selected')).toEqual({
      kind: 'plan',
      options: { source: 'aihot', mode: 'selected', take: 50 },
    });
    expect(parseSlashCommand('/run mock')).toEqual({
      kind: 'run',
      options: { source: 'mock', mode: 'selected' },
    });
  });

  it('returns an invalid result for unknown commands', () => {
    const parsed = parseSlashCommand('/unknown');
    expect(parsed.kind).toBe('invalid');
    if (parsed.kind === 'invalid') {
      expect(parsed.result.status).toBe('error');
    }
  });
});
