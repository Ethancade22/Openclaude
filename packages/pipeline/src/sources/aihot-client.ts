/**
 * AIHOT API Client — aihot.virxact.com 公开 REST API 封装
 *
 * API 特点：匿名、免费、无需 token
 * 限流：600 req/min/IP
 * UA 要求：/api/public/* 必须带浏览器 User-Agent（否则 403）
 */

import type { SourceType } from '@openclaude/shared';
import { createHash } from 'node:crypto';

/** AIHOT API 返回的单条内容 */
export interface AIHOTItem {
  /** cuid 字符串 */
  id: string;
  /** 中文标题 */
  title: string;
  /** 英文标题（可空） */
  title_en: string | null;
  /** 原文链接 */
  url: string;
  /** 来源名称 */
  source: string;
  /** 发布时间 ISO 8601 UTC */
  publishedAt: string | null;
  /** 中文摘要（LLM 生成） */
  summary: string | null;
  /** 分类 */
  category: AIHOTCategory | null;
}

/** AIHOT 内容分类 */
export type AIHOTCategory = 'ai-models' | 'ai-products' | 'industry' | 'paper' | 'tip';

/** /api/public/items 响应 */
export interface AIHOTItemsResponse {
  count: number;
  hasNext: boolean;
  nextCursor: string | null;
  items: AIHOTItem[];
}

export interface AIHOTItemsPageParams {
  mode?: 'selected' | 'all';
  category?: AIHOTCategory;
  since?: string;
  take?: number;
  q?: string;
  cursor?: string;
}

export interface AIHOTPaginatedItemsParams extends Omit<AIHOTItemsPageParams, 'cursor' | 'take'> {
  /** Items requested per AIHOT page. */
  pageSize?: number;
  /** Optional hard stop for demo/debug runs. Undefined means fetch until hasNext=false. */
  maxPages?: number;
}

export interface AIHOTPaginatedItemsResponse extends AIHOTItemsResponse {
  pagesFetched: number;
  truncated: boolean;
}

export interface AIHOTChannel {
  id: string;
  sourceName: string;
  displayName: string;
  sourceType: SourceType;
  itemCount: number;
  latestPublishedAt?: string;
}

/** /api/public/daily 日报中的条目 */
export interface AIHOTDailyItem {
  title: string;
  summary: string;
  sourceUrl: string;
  sourceName: string;
}

/** 日报版块 */
export interface AIHOTDailySection {
  label: string;
  items: AIHOTDailyItem[];
}

/** 快讯条目 */
export interface AIHOTFlash {
  title: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
}

/** /api/public/daily 响应 */
export interface AIHOTDailyResponse {
  date: string;
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  lead: { title: string; leadParagraph: string } | null;
  sections: AIHOTDailySection[];
  flashes: AIHOTFlash[];
}

/** /api/public/dailies 归档条目 */
export interface AIHOTDailyArchiveItem {
  date: string;
  generatedAt: string;
  leadTitle: string;
}

/** /api/public/dailies 响应 */
export interface AIHOTDailiesResponse {
  count: number;
  items: AIHOTDailyArchiveItem[];
}

/** AIHOT Client 配置 */
export interface AIHOTClientConfig {
  /** API base URL */
  baseUrl: string;
  /** 浏览器 User-Agent（必须，否则 403） */
  userAgent: string;
  /** 请求超时 ms */
  timeout: number;
}

const DEFAULT_CONFIG: AIHOTClientConfig = {
  baseUrl: 'https://aihot.virxact.com',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  timeout: 30000,
};

export class AIHOTClient {
  private config: AIHOTClientConfig;

  constructor(config?: Partial<AIHOTClientConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /** 拉精选条目（主菜单） */
  async fetchSelected(params?: {
    since?: string;
    category?: AIHOTCategory;
    take?: number;
  }): Promise<AIHOTItemsResponse> {
    return this.fetchItemsPage({ ...params, mode: 'selected' });
  }

  /** 拉全部条目 */
  async fetchAll(params?: {
    since?: string;
    category?: AIHOTCategory;
    take?: number;
  }): Promise<AIHOTItemsResponse> {
    return this.fetchItemsPage({ ...params, mode: 'all' });
  }

  /** 关键词搜索 */
  async search(
    query: string,
    params?: {
      category?: AIHOTCategory;
      mode?: 'selected' | 'all';
      since?: string;
      take?: number;
    },
  ): Promise<AIHOTItemsResponse> {
    return this.fetchItemsPage({ ...params, q: query });
  }

  /** 拉取单页 items，暴露 cursor 以支持全量同步。 */
  async fetchItemsPage(params: AIHOTItemsPageParams = {}): Promise<AIHOTItemsResponse> {
    const query: Record<string, string> = {};
    if (params.mode) query.mode = params.mode;
    if (params.category) query.category = params.category;
    if (params.since) query.since = params.since;
    if (params.take !== undefined) query.take = String(params.take);
    if (params.q) query.q = params.q;
    if (params.cursor) query.cursor = params.cursor;

    return this.request<AIHOTItemsResponse>('/api/public/items', query);
  }

  /** 按公开 API 的 nextCursor 拉取多页，用于 AIHOT 全量同步。 */
  async fetchItemsPaginated(params: AIHOTPaginatedItemsParams = {}): Promise<AIHOTPaginatedItemsResponse> {
    const pageSize = params.pageSize ?? 100;
    const maxPages = params.maxPages;
    const items: AIHOTItem[] = [];
    let cursor: string | undefined;
    let pagesFetched = 0;
    let hasNext = false;
    let nextCursor: string | null = null;

    while (maxPages === undefined || pagesFetched < maxPages) {
      try {
        const page = await this.fetchItemsPage({
          mode: params.mode,
          category: params.category,
          since: params.since,
          q: params.q,
          take: pageSize,
          cursor,
        });

        items.push(...page.items);
        pagesFetched += 1;
        hasNext = page.hasNext;
        nextCursor = page.nextCursor;

        if (!page.hasNext || !page.nextCursor) break;
        cursor = page.nextCursor;

        // Delay between pages to avoid rate limiting (600 req/min)
        if (pagesFetched % 5 === 0) {
          await new Promise((r) => setTimeout(r, 1000));
        }
      } catch (err) {
        console.error(`[AIHOT] Page fetch failed at page ${pagesFetched + 1}:`, err instanceof Error ? err.message : err);
        if (items.length > 0) break; // Return what we have so far
        throw err; // No items yet, propagate the error
      }
    }

    const truncated = Boolean(hasNext && nextCursor && (maxPages === undefined || pagesFetched >= maxPages));
    return {
      count: items.length,
      hasNext: truncated,
      nextCursor: truncated ? nextCursor : null,
      items,
      pagesFetched,
      truncated,
    };
  }

  /** 拉最新日报 */
  async fetchDaily(): Promise<AIHOTDailyResponse> {
    return this.request<AIHOTDailyResponse>('/api/public/daily');
  }

  /** 拉指定日期日报 */
  async fetchDailyByDate(date: string): Promise<AIHOTDailyResponse> {
    return this.request<AIHOTDailyResponse>(`/api/public/daily/${date}`);
  }

  /** 拉日报归档 */
  async fetchDailies(take?: number): Promise<AIHOTDailiesResponse> {
    const params: Record<string, string> = {};
    if (take !== undefined) params.take = String(take);
    return this.request<AIHOTDailiesResponse>('/api/public/dailies', params);
  }

  private async request<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(path, this.config.baseUrl);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(url.toString(), {
        headers: {
          'User-Agent': this.config.userAgent,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`AIHOT API ${response.status}: ${response.statusText}`);
      }

      return (await response.json()) as T;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export function getAIHOTSourceId(sourceName: string): string {
  const normalized = normalizeAIHOTSourceName(sourceName);
  if (!normalized) return 'aihot-src-unknown';
  const digest = createHash('sha1').update(normalized).digest('hex').slice(0, 12);
  return `aihot-src-${digest}`;
}

export function normalizeAIHOTSourceName(sourceName: string): string {
  return sourceName.trim().replace(/\s+/g, ' ');
}

export function inferAIHOTSourceType(sourceName: string): SourceType {
  if (/RSS/i.test(sourceName)) return 'rss';
  if (/^X[:：]/.test(sourceName)) return 'web';
  if (/网页|官网|Blog|GitHub|Hacker News|Podcast|YouTube|视频/i.test(sourceName)) return 'web';
  return 'api';
}

export function discoverChannelsFromItems(items: AIHOTItem[]): AIHOTChannel[] {
  const channels = new Map<string, AIHOTChannel>();

  for (const item of items) {
    const sourceName = normalizeAIHOTSourceName(item.source);
    const id = getAIHOTSourceId(sourceName);
    const existing = channels.get(id);
    if (existing) {
      existing.itemCount += 1;
      if (isNewerDate(item.publishedAt, existing.latestPublishedAt)) {
        existing.latestPublishedAt = item.publishedAt ?? existing.latestPublishedAt;
      }
      continue;
    }

    channels.set(id, {
      id,
      sourceName,
      displayName: sourceName,
      sourceType: inferAIHOTSourceType(sourceName),
      itemCount: 1,
      latestPublishedAt: item.publishedAt ?? undefined,
    });
  }

  return [...channels.values()].sort((a, b) =>
    b.itemCount - a.itemCount || a.displayName.localeCompare(b.displayName),
  );
}

function isNewerDate(candidate: string | null, current?: string): boolean {
  if (!candidate) return false;
  if (!current) return true;
  return new Date(candidate).getTime() > new Date(current).getTime();
}
