import type { AlgorithmMode, CommandExecutionResult } from '@openclaude/shared';
import type { PipelineRunOptions } from './api';

export type ParsedSlashCommand =
  | { kind: 'help' }
  | { kind: 'prefs' }
  | { kind: 'algorithm'; mode: AlgorithmMode; focusKeywords?: string[]; excludeKeywords?: string[] }
  | { kind: 'run'; options: PipelineRunOptions }
  | { kind: 'plan'; options: PipelineRunOptions }
  | { kind: 'invalid'; result: CommandExecutionResult };

export const SLASH_COMMAND_HELP = [
  '/help - 显示命令说明',
  '/adjust - 切到调整算法',
  '/define Claude MCP Agent - 切到定义算法并设置关注关键词',
  '/exclude 融资 招聘 - 设置排除关键词',
  '/off - 切到禁用算法',
  '/run selected - 运行 AIHOT 精选',
  '/run mock - 运行 mock pipeline',
  '/plan selected - 生成推荐前计划',
  '/prefs - 显示 OPENCLAUDE.md 解析结果',
];

export function parseSlashCommand(input: string): ParsedSlashCommand {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) {
    return invalid('命令必须以 / 开头。');
  }

  const tokens = trimmed.split(/\s+/);
  const command = tokens[0].toLowerCase();
  const args = tokens.slice(1);

  if (command === '/help') return { kind: 'help' };
  if (command === '/prefs') return { kind: 'prefs' };
  if (command === '/adjust') return { kind: 'algorithm', mode: 'adjust' };
  if (command === '/off') return { kind: 'algorithm', mode: 'off' };

  if (command === '/define') {
    return {
      kind: 'algorithm',
      mode: 'define',
      focusKeywords: parseKeywords(args),
    };
  }

  if (command === '/exclude') {
    return {
      kind: 'algorithm',
      mode: 'define',
      excludeKeywords: parseKeywords(args),
    };
  }

  if (command === '/run') {
    const options = parseRunOptions(args);
    return options ? { kind: 'run', options } : invalid('支持的运行目标：selected、all、mock。');
  }

  if (command === '/plan') {
    const options = parseRunOptions(args);
    return options ? { kind: 'plan', options } : invalid('支持的计划目标：selected、all、mock。');
  }

  return invalid(`未知命令：${tokens[0]}`);
}

function parseRunOptions(args: string[]): PipelineRunOptions | undefined {
  const target = (args[0] ?? 'selected').toLowerCase();
  if (target === 'selected') return { source: 'aihot', mode: 'selected', take: 50 };
  if (target === 'all') return { source: 'aihot', mode: 'all', fullSync: true, pageSize: 50, syncChannels: true };
  if (target === 'mock') return { source: 'mock', mode: 'selected' };
  return undefined;
}

function parseKeywords(args: string[]): string[] {
  return [...new Set(args
    .join(' ')
    .split(/[\s,，、/]+/)
    .map((item) => item.trim())
    .filter(Boolean))];
}

function invalid(message: string): ParsedSlashCommand {
  return {
    kind: 'invalid',
    result: {
      status: 'error',
      message,
      details: ['输入 /help 查看可用命令。'],
    },
  };
}
