/**
 * 端到端集成测试 — 验证完整流程
 *
 * Pipeline + Memory + Agent Core 联调
 */

import { describe, it, expect } from 'vitest';
import { MemoryManager } from '@openclaude/memory';
import { PipelineEngine } from '@openclaude/pipeline';
import { ToolRouter, SessionManager } from '@openclaude/core';
import type { ContentItem, FetchResult, AgentTool, ToolResult } from '@openclaude/shared';

function createTestContent(overrides: Partial<ContentItem> = {}): ContentItem {
  const now = new Date().toISOString();
  return {
    id: `test-${Math.random().toString(36).slice(2, 8)}`,
    title: 'Test Article',
    content: 'This is test content about Rust programming language and its ownership system.',
    url: `https://example.com/test-${Date.now()}`,
    sourceId: 'test-rss',
    sourceType: 'rss',
    contentType: 'article',
    meta: { author: 'Test Author', publishedAt: now },
    fetchedAt: now,
    isRead: false,
    entities: [
      { name: 'Rust', type: 'tech', confidence: 0.95 },
      { name: 'ownership', type: 'concept', confidence: 0.8 },
    ],
    ...overrides,
  };
}

describe('End-to-End Integration', () => {
  it('should run full pipeline: fetch → dedup → ingest → recommend', async () => {
    // 1. Setup
    const memory = new MemoryManager();
    const pipeline = new PipelineEngine(memory);

    // 2. Create test content
    const contents = [
      createTestContent({ title: 'Rust 2026 Update', entities: [
        { name: 'Rust', type: 'tech', confidence: 0.95 },
        { name: 'Ownership', type: 'concept', confidence: 0.8 },
      ]}),
      createTestContent({ title: 'Agent Framework Patterns', entities: [
        { name: 'Agent', type: 'concept', confidence: 0.9 },
        { name: 'ReAct', type: 'concept', confidence: 0.85 },
      ]}),
      createTestContent({ title: 'SQLite Vector Search', entities: [
        { name: 'SQLite', type: 'tech', confidence: 0.95 },
        { name: 'Vector Search', type: 'concept', confidence: 0.85 },
      ]}),
    ];

    const fetchResults: FetchResult[] = [{
      success: true,
      items: contents,
      meta: {
        sourceId: 'test-rss',
        fetchedAt: new Date().toISOString(),
        newCount: 3,
        dedupedCount: 3,
        hasMore: false,
      },
    }];

    // 3. Run pipeline
    const { recommendations, stats } = await pipeline.run(fetchResults);

    // 4. Verify pipeline stats
    expect(stats.totalInput).toBe(3);
    expect(stats.stages.length).toBeGreaterThan(0);
    expect(stats.completedAt).toBeDefined();

    // 5. Verify memory was populated
    const entityStats = memory.semantic.stats;
    expect(entityStats.entityCount).toBeGreaterThan(0);

    // 6. Verify recommendations (may be 0 or more depending on scoring)
    expect(Array.isArray(recommendations)).toBe(true);
    for (const rec of recommendations) {
      expect(rec.score).toBeGreaterThanOrEqual(0);
      expect(rec.score).toBeLessThanOrEqual(1);
      expect(rec.personalReason).toBeTruthy();
      expect(rec.expertReason).toBeTruthy();
    }
  });

  it('should record user actions and update affinity', () => {
    const memory = new MemoryManager();

    const content = createTestContent();

    // Record read action
    const result = memory.recordAction({
      content,
      action: 'read',
      readDurationSec: 120,
      readProgress: 0.9,
    });

    expect(result.count).toBe(1);
    expect(result.sideEffects.length).toBeGreaterThan(0);

    // Verify episodic memory was populated
    const entries = memory.episodic.getByContentId(content.id);
    expect(entries.length).toBe(1);
    expect(entries[0].action).toBe('read');
    expect(entries[0].readDurationSec).toBe(120);

    // Record save action
    memory.recordAction({ content, action: 'save' });

    // Verify affinity was updated
    const entity = memory.semantic.getEntityByName('Rust');
    if (entity) {
      expect(entity.userAffinity).toBeGreaterThan(0.5);
    }
  });

  it('should handle URL deduplication', async () => {
    const memory = new MemoryManager();
    const pipeline = new PipelineEngine(memory);

    const content1 = createTestContent({ url: 'https://example.com/article-1' });
    const content2 = createTestContent({ url: 'https://example.com/article-1' }); // duplicate

    const { stats } = await pipeline.run([{
      success: true,
      items: [content1, content2],
      meta: {
        sourceId: 'test',
        fetchedAt: new Date().toISOString(),
        newCount: 2,
        dedupedCount: 1,
        hasMore: false,
      },
    }]);

    // URL dedup stage should have skipped one
    const dedupStage = stats.stages.find((s) => s.stage === 'dedup_url');
    expect(dedupStage).toBeDefined();
    expect(dedupStage!.skippedCount).toBe(1);
  });

  it('should support Agent Core tool registration and execution', async () => {
    const router = new ToolRouter();

    const testTool: AgentTool = {
      name: 'memory_query',
      description: 'Query user memory',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
        },
      },
      execute: async (args): Promise<ToolResult> => ({
        success: true,
        data: { results: [] },
        displayText: `Query: ${args.query}`,
      }),
    };

    router.register(testTool);

    expect(router.size).toBe(1);

    const result = await router.execute('memory_query', { query: 'Rust' });
    expect(result.success).toBe(true);
    expect(result.displayText).toContain('Rust');
  });

  it('should create and manage sessions', () => {
    const sessionManager = new SessionManager();

    const session = sessionManager.create({ type: 'chat' });
    expect(session.id).toBeTruthy();
    expect(session.status).toBe('idle');
    expect(session.messages.length).toBe(0);

    // Append message
    sessionManager.appendMessage(session.id, {
      role: 'user',
      content: 'Hello',
      timestamp: new Date().toISOString(),
    });

    const msgs = sessionManager.getMessages(session.id);
    expect(msgs.length).toBe(1);
    expect(msgs[0].content).toBe('Hello');

    // Destroy
    sessionManager.destroy(session.id);
    expect(sessionManager.get(session.id)).toBeUndefined();
  });

  it('should generate batch insights from topics', () => {
    const memory = new MemoryManager();

    // Setup: add some entities and topics
    memory.semantic.addEntity({ name: 'Rust', type: 'tech', contentId: 'c1' });
    memory.semantic.addEntity({ name: 'Tokio', type: 'tech', contentId: 'c2' });

    const rustEntity = memory.semantic.getEntityByName('Rust')!;
    const tokioEntity = memory.semantic.getEntityByName('Tokio')!;

    memory.semantic.upsertTopic({
      name: 'Rust Ecosystem',
      keywords: ['rust', 'async', 'tokio'],
      entityIds: [rustEntity.id, tokioEntity.id],
    });

    // Mark as rising
    const topic = memory.semantic.listTopics()[0];
    memory.semantic.updateTopicInterest(topic.id, 0.8, 'rising');

    // Generate insights
    const insights = memory.generateBatchInsights();
    expect(insights.length).toBeGreaterThan(0);
    expect(insights[0].type).toBe('theme_synthesis');
  });
});
