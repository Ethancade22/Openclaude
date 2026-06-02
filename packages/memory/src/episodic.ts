/**
 * Episodic Memory — 情节记忆 (Layer 1)
 */

import type {
  EpisodicEntry,
  UserAction,
  ActionContext,
  TimeOfDay,
  DayType,
  MemoryQuery,
  MemoryWriteResult,
} from '@openclaude/shared';
import { randomUUID } from 'node:crypto';

export class EpisodicMemory {
  private entries: Map<string, EpisodicEntry> = new Map();
  private byContent: Map<string, string[]> = new Map();

  write(params: {
    contentId: string;
    action: UserAction;
    context: ActionContext;
    readDurationSec?: number;
    readProgress?: number;
    annotation?: string;
    triggerSource?: EpisodicEntry['triggerSource'];
    sourceTrace?: EpisodicEntry['sourceTrace'];
  }): EpisodicEntry {
    const entry: EpisodicEntry = {
      id: randomUUID(),
      contentId: params.contentId,
      action: params.action,
      context: params.context,
      readDurationSec: params.readDurationSec,
      readProgress: params.readProgress,
      annotation: params.annotation,
      triggerSource: params.triggerSource ?? 'manual',
      sourceTrace: params.sourceTrace ?? {},
    };
    this.entries.set(entry.id, entry);
    const ids = this.byContent.get(params.contentId) ?? [];
    ids.push(entry.id);
    this.byContent.set(params.contentId, ids);
    return entry;
  }

  getById(id: string): EpisodicEntry | undefined {
    return this.entries.get(id);
  }

  getByContentId(contentId: string): EpisodicEntry[] {
    const ids = this.byContent.get(contentId) ?? [];
    return ids.map((id) => this.entries.get(id)).filter((e): e is EpisodicEntry => e !== undefined);
  }

  query(filter: MemoryQuery): EpisodicEntry[] {
    let results = [...this.entries.values()];

    if (filter.timeRange) {
      const from = new Date(filter.timeRange.from).getTime();
      const to = new Date(filter.timeRange.to).getTime();
      results = results.filter((e) => {
        const ts = new Date(e.context.timestamp).getTime();
        return ts >= from && ts <= to;
      });
    }

    if (filter.actions && filter.actions.length > 0) {
      const set = new Set(filter.actions);
      results = results.filter((e) => set.has(e.action));
    }

    if (filter.timeOfDay && filter.timeOfDay.length > 0) {
      const set = new Set(filter.timeOfDay);
      results = results.filter((e) => set.has(e.context.timeOfDay));
    }

    if (filter.limit) {
      results = results.slice(0, filter.limit);
    }

    return results;
  }

  getRecentStats(hours: number = 24): {
    totalActions: number;
    readCount: number;
    saveCount: number;
    dismissCount: number;
    avgReadDurationSec: number;
    topTimeOfDay: TimeOfDay | null;
    topDayType: DayType | null;
  } {
    const since = new Date(Date.now() - hours * 3600_000).toISOString();
    const recent = this.query({ timeRange: { from: since, to: new Date().toISOString() } });

    const readEntries = recent.filter((e) => e.action === 'read');
    const saveEntries = recent.filter((e) => e.action === 'save');
    const dismissEntries = recent.filter((e) => e.action === 'dismiss');

    const todCounts = new Map<TimeOfDay, number>();
    const dayTypeCounts = new Map<DayType, number>();
    for (const e of recent) {
      todCounts.set(e.context.timeOfDay, (todCounts.get(e.context.timeOfDay) ?? 0) + 1);
      dayTypeCounts.set(e.context.dayType, (dayTypeCounts.get(e.context.dayType) ?? 0) + 1);
    }

    const topTimeOfDay = [...todCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const topDayType = [...dayTypeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    const totalReadDuration = readEntries.reduce((sum, e) => sum + (e.readDurationSec ?? 0), 0);
    const avgReadDurationSec = readEntries.length > 0 ? totalReadDuration / readEntries.length : 0;

    return {
      totalActions: recent.length,
      readCount: readEntries.length,
      saveCount: saveEntries.length,
      dismissCount: dismissEntries.length,
      avgReadDurationSec,
      topTimeOfDay,
      topDayType,
    };
  }

  getContentAffinity(contentId: string): number {
    const entries = this.getByContentId(contentId);
    if (entries.length === 0) return 0.5;

    let score = 0;
    for (const e of entries) {
      switch (e.action) {
        case 'save': case 'share': score += 1.0; break;
        case 'read': score += (e.readProgress ?? 0.5) > 0.5 ? 0.8 : 0.3; break;
        case 'annotate': score += 0.7; break;
        case 'view': case 'click': score += 0.1; break;
        case 'dismiss': case 'skip': score -= 0.5; break;
      }
    }
    return Math.max(0, Math.min(1, 0.5 + score / (entries.length * 2)));
  }

  export(): EpisodicEntry[] {
    return [...this.entries.values()];
  }

  import(entries: EpisodicEntry[]): MemoryWriteResult {
    for (const entry of entries) {
      this.entries.set(entry.id, entry);
      const ids = this.byContent.get(entry.contentId) ?? [];
      ids.push(entry.id);
      this.byContent.set(entry.contentId, ids);
    }
    return { count: entries.length, sideEffects: ['indexes_rebuilt'] };
  }

  clear(): void {
    this.entries.clear();
    this.byContent.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}

export function deriveContext(date?: Date): ActionContext {
  const d = date ?? new Date();
  const hour = d.getHours();
  const dow = d.getDay();

  let timeOfDay: TimeOfDay;
  if (hour >= 6 && hour < 9) timeOfDay = 'morning';
  else if (hour >= 9 && hour < 12) timeOfDay = 'forenoon';
  else if (hour >= 12 && hour < 18) timeOfDay = 'afternoon';
  else if (hour >= 18 && hour < 21) timeOfDay = 'evening';
  else timeOfDay = 'night';

  const dayType: DayType = dow === 0 || dow === 6 ? 'weekend' : 'weekday';

  return { timeOfDay, dayType, timestamp: d.toISOString() };
}
