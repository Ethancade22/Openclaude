/**
 * Browser extension events.
 *
 * These events intentionally carry reading metadata only. The extension must not
 * send article body text, DOM snapshots, or browsing history dumps.
 */

export type BrowserReadingEventType = 'enter' | 'heartbeat' | 'leave';

export interface BrowserReadingEvent {
  id?: string;
  visitId: string;
  eventType: BrowserReadingEventType;
  url: string;
  title?: string;
  domain: string;
  enteredAt: string;
  leftAt?: string;
  activeTimeMs: number;
  visibleTimeMs: number;
  maxScrollDepth: number;
  source: 'browser_extension';
  createdAt?: string;
}

export interface BrowserEventBatch {
  client: {
    extensionVersion: string;
    browser: 'chrome_mv3';
  };
  events: BrowserReadingEvent[];
}
