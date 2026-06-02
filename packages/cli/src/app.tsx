/**
 * @openclaude/cli — Ink TUI 入口
 *
 * 三页路由：Today Feed / Memory / Control
 * 键盘导航：Tab 切页，↑↓ 选择，字母键操作
 */

import React, { useState } from 'react';
import { render, Box, Text, useInput, useApp } from 'ink';
import { MemoryManager } from '@openclaude/memory';
import { PipelineEngine } from '@openclaude/pipeline';
import { SqliteStorage } from '@openclaude/storage';
import { loadConfig } from '@openclaude/core';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Recommendation, ContentItem, PipelineStats, ReasonStyle } from '@openclaude/shared';
import { FeedPage } from './pages/feed.js';
import { MemoryPage } from './pages/memory.js';
import { ControlPage } from './pages/control.js';

type Page = 'feed' | 'memory' | 'control';

interface AppState {
  currentPage: Page;
  memory: MemoryManager;
  pipeline: PipelineEngine;
  recommendations: Recommendation[];
  contents: Map<string, ContentItem>;
  pipelineStats: PipelineStats | null;
  selectedFeedIndex: number;
  sources: import('@openclaude/shared').ContentSource[];
  feedback: string;
}

function App({ initialState }: { initialState: AppState }): React.ReactElement {
  const { exit } = useApp();
  const [state, setState] = useState(initialState);

  // 获取记忆面板数据
  const memoryData = {
    topics: state.memory.semantic.listTopics(),
    topEntities: [...state.memory.semantic.stats.entityCount > 0
      ? getTopEntities(state.memory, 10)
      : []],
    recentActions: state.memory.episodic.query({
      timeRange: {
        from: new Date(Date.now() - 7 * 86400_000).toISOString(),
        to: new Date().toISOString(),
      },
      limit: 20,
    }),
  };

  const memoryStats = {
    episodicCount: state.memory.episodic.size,
    entityCount: state.memory.semantic.stats.entityCount,
    relationCount: state.memory.semantic.stats.relationCount,
    insightCount: state.memory.generative.size,
  };

  useInput((input, key) => {
    if (input === 'q') {
      if (state.currentPage !== 'feed') {
        setState((s) => ({ ...s, currentPage: 'feed' }));
      } else {
        exit();
      }
      return;
    }

    // Tab / 数字键切换页面
    if (key.tab || input === '1') {
      setState((s) => ({ ...s, currentPage: 'feed' }));
    } else if (input === '2') {
      setState((s) => ({ ...s, currentPage: 'memory' }));
    } else if (input === '3') {
      setState((s) => ({ ...s, currentPage: 'control' }));
    }

    // Feed 页面操作
    if (state.currentPage === 'feed') {
      if (key.upArrow) {
        setState((s) => ({
          ...s,
          selectedFeedIndex: Math.max(0, s.selectedFeedIndex - 1),
        }));
      } else if (key.downArrow) {
        setState((s) => ({
          ...s,
          selectedFeedIndex: Math.min(s.recommendations.length - 1, s.selectedFeedIndex + 1),
        }));
      } else if (input === 's') {
        const rec = state.recommendations[state.selectedFeedIndex];
        if (rec) {
          const content = state.contents.get(rec.contentId);
          if (content) {
            state.memory.recordAction({ content, action: 'save' });
          }
          setState((s) => ({ ...s, feedback: 'Saved \u2713' }));
        }
      } else if (input === 'd') {
        const rec = state.recommendations[state.selectedFeedIndex];
        if (rec) {
          const content = state.contents.get(rec.contentId);
          if (content) {
            state.memory.recordAction({ content, action: 'dismiss' });
          }
          const updated = state.recommendations.filter((_, i) => i !== state.selectedFeedIndex);
          setState((s) => ({
            ...s,
            recommendations: updated,
            feedback: 'Dismissed',
            selectedFeedIndex: Math.min(s.selectedFeedIndex, updated.length - 1),
          }));
        }
      } else if (input === 'r') {
        const rec = state.recommendations[state.selectedFeedIndex];
        if (rec) {
          const newStyle: ReasonStyle = rec.activeStyle === 'personal' ? 'expert' : 'personal';
          const updated = state.recommendations.map((r, i) =>
            i === state.selectedFeedIndex ? { ...r, activeStyle: newStyle } : r,
          );
          setState((s) => ({ ...s, recommendations: updated }));
        }
      }
    }

    // Control 页面操作
    if (state.currentPage === 'control') {
      if (input === 'p') {
        // 触发 pipeline (异步)
        handleRunPipeline(state, setState);
      } else if (input === 'c') {
        state.memory.episodic.import([]);
        state.memory.semantic.import({ entities: [], relations: [], topics: [] });
        state.memory.generative.import([]);
        setState((s) => ({
          ...s,
          recommendations: [],
          contents: new Map(),
        }));
      } else if (input === 'w') {
        // 预填演示偏好数据
        state.memory.seedDemoPreferences();
        setState((s) => ({ ...s, feedback: 'Demo preferences seeded - press p to see effect' }));
      }
    }
  });

  // Feed 操作回调
  const handleFeedAction = (recommendationId: string, action: string): void => {
    const idx = state.recommendations.findIndex((r) => r.id === recommendationId);
    if (idx === -1) return;
    const rec = state.recommendations[idx];
    const content = state.contents.get(rec.contentId);

    if (action === 'save' && content) {
      state.memory.recordAction({ content, action: 'save' });
      setState((s) => ({ ...s, feedback: 'Saved \u2713' }));
    } else if (action === 'dismiss') {
      if (content) {
        state.memory.recordAction({ content, action: 'dismiss' });
      }
      const updated = state.recommendations.filter((_, i) => i !== idx);
      setState((s) => ({
        ...s,
        recommendations: updated,
        feedback: 'Dismissed',
        selectedFeedIndex: Math.min(s.selectedFeedIndex, updated.length - 1),
      }));
    } else if (action === 'toggleStyle') {
      const newStyle: ReasonStyle = rec.activeStyle === 'personal' ? 'expert' : 'personal';
      const updated = state.recommendations.map((r, i) =>
        i === idx ? { ...r, activeStyle: newStyle } : r,
      );
      setState((s) => ({ ...s, recommendations: updated }));
    }
  };

  const pageNames: Record<Page, string> = {
    feed: 'Today Feed',
    memory: 'Memory',
    control: 'Control',
  };

  return (
    <Box flexDirection="column" height="100%">
      {/* Tab Bar */}
      <Box borderStyle="single" borderColor="gray" paddingX={1}>
        <Text bold>OpenClaude</Text>
        <Text> | </Text>
        {(['feed', 'memory', 'control'] as Page[]).map((page) => (
          <Box key={page} marginRight={2}>
            <Text
              color={state.currentPage === page ? 'cyan' : 'gray'}
              bold={state.currentPage === page}
              underline={state.currentPage === page}
            >
              {page === 'feed' ? '1' : page === 'memory' ? '2' : '3'}. {pageNames[page]}
            </Text>
          </Box>
        ))}
      </Box>

      {/* Page Content */}
      <Box flexGrow={1}>
        {state.currentPage === 'feed' && (
          <FeedPage
            recommendations={state.recommendations}
            contents={state.contents}
            selectedIndex={state.selectedFeedIndex}
            onAction={handleFeedAction}
          />
        )}
        {state.currentPage === 'memory' && (
          <MemoryPage {...memoryData} />
        )}
        {state.currentPage === 'control' && (
          <ControlPage
            pipelineStats={state.pipelineStats}
            sources={state.sources}
            memoryStats={memoryStats}
            recommendations={state.recommendations}
            contents={state.contents}
            onAction={() => {}}
          />
        )}
      </Box>

      {/* Feedback Bar */}
      {state.feedback && (
        <Box borderStyle="single" borderColor="green" paddingX={1}>
          <Text color="green">{state.feedback}</Text>
        </Box>
      )}
    </Box>
  );
}

function getTopEntities(memory: MemoryManager, limit: number): import('@openclaude/shared').SemanticEntity[] {
  // 返回关注度最高的实体
  const all: import('@openclaude/shared').SemanticEntity[] = [];
  const types: import('@openclaude/shared').EntityType[] = ['person', 'org', 'tech', 'event', 'concept', 'location'];
  for (const type of types) {
    all.push(...memory.semantic.getEntitiesByType(type));
  }
  return all.sort((a, b) => b.userAffinity - a.userAffinity).slice(0, limit);
}

async function handleRunPipeline(
  state: AppState,
  setState: React.Dispatch<React.SetStateAction<AppState>>,
): Promise<void> {
  try {
    // 优先使用 AIHOT 真实数据
    const { recommendations, stats, items } = await state.pipeline.runFromAIHOT({
      mode: 'selected',
      take: 50,
    });

    const contentsMap = new Map(items.map((c) => [c.id, c]));

    // 持久化内容和推荐到存储（异步，fire-and-forget）
    state.memory.persistContent(items).catch(() => {});
    state.memory.persistRecommendations(recommendations).catch(() => {});

    setState((s) => ({
      ...s,
      recommendations,
      contents: contentsMap,
      pipelineStats: stats,
      sources: [{
        id: 'aihot',
        pluginName: 'aihot',
        displayName: 'AIHOT',
        sourceType: 'api',
        description: 'AI 资讯聚合 — aihot.virxact.com',
        refreshIntervalMs: 300000,
        lastFetchedAt: new Date().toISOString(),
        qualityScore: 0.9,
        enabled: true,
        userWeight: 1.0,
      }],
    }));
  } catch {
    // AIHOT API 不可达时降级到 mock 数据
    const mockContents = createMockContents();
    const fetchResults: import('@openclaude/shared').FetchResult[] = [
      {
        success: true,
        items: mockContents,
        meta: {
          sourceId: 'demo-rss',
          fetchedAt: new Date().toISOString(),
          newCount: mockContents.length,
          dedupedCount: mockContents.length,
          hasMore: false,
        },
      },
    ];

    const { recommendations, stats } = await state.pipeline.run(fetchResults);
    const contentsMap = new Map(mockContents.map((c) => [c.id, c]));

    for (const content of mockContents.slice(0, 2)) {
      state.memory.recordAction({
        content,
        action: 'read',
        readDurationSec: 60,
        readProgress: 0.8,
      });
    }

    setState((s) => ({
      ...s,
      recommendations,
      contents: contentsMap,
      pipelineStats: stats,
    }));
  }
}

function createMockContents(): ContentItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-1',
      title: 'Rust 2026: 所有权系统的未来演进',
      content: 'Rust 语言在 2026 年迎来了所有权系统的重要更新，新增了借用的细粒度控制...',
      url: 'https://example.com/rust-2026',
      sourceId: 'demo-rss',
      sourceType: 'rss',
      contentType: 'article',
      meta: { author: '张三', publishedAt: now, readingTimeMin: 8, language: 'zh' },
      fetchedAt: now,
      isRead: false,
      entities: [
        { name: 'Rust', type: 'tech', confidence: 0.95 },
        { name: '所有权系统', type: 'concept', confidence: 0.8 },
      ],
    },
    {
      id: 'demo-2',
      title: 'Agent 框架设计模式深度对比',
      content: '本文对比了 ReAct、Reflexion、Plan-and-Execute 三种 Agent 框架设计模式...',
      url: 'https://example.com/agent-patterns',
      sourceId: 'demo-rss',
      sourceType: 'rss',
      contentType: 'article',
      meta: { author: '李四', publishedAt: now, readingTimeMin: 12, language: 'zh' },
      fetchedAt: now,
      isRead: false,
      entities: [
        { name: 'Agent', type: 'concept', confidence: 0.9 },
        { name: 'ReAct', type: 'concept', confidence: 0.85 },
      ],
    },
    {
      id: 'demo-3',
      title: 'SQLite 向量搜索扩展 sqlite-vss 实战',
      content: 'sqlite-vss 让 SQLite 具备了向量搜索能力，无需额外数据库服务...',
      url: 'https://example.com/sqlite-vss',
      sourceId: 'demo-rss',
      sourceType: 'rss',
      contentType: 'article',
      meta: { author: '王五', publishedAt: now, readingTimeMin: 6, language: 'zh' },
      fetchedAt: now,
      isRead: false,
      entities: [
        { name: 'SQLite', type: 'tech', confidence: 0.95 },
        { name: '向量搜索', type: 'concept', confidence: 0.85 },
      ],
    },
    {
      id: 'demo-4',
      title: 'MCP 协议：AI 工具互操作的新标准',
      content: 'Model Context Protocol (MCP) 正在成为 AI 工具互操作的标准协议...',
      url: 'https://example.com/mcp-protocol',
      sourceId: 'demo-rss',
      sourceType: 'rss',
      contentType: 'article',
      meta: { author: '赵六', publishedAt: now, readingTimeMin: 10, language: 'zh' },
      fetchedAt: now,
      isRead: false,
      entities: [
        { name: 'MCP', type: 'tech', confidence: 0.95 },
        { name: 'AI 工具', type: 'concept', confidence: 0.8 },
      ],
    },
    {
      id: 'demo-5',
      title: 'DeepSeek V4 技术报告解读',
      content: 'DeepSeek V4 在推理能力和效率上取得了显著提升，本文详细解读其技术架构...',
      url: 'https://example.com/deepseek-v4',
      sourceId: 'demo-rss',
      sourceType: 'rss',
      contentType: 'article',
      meta: { author: '孙七', publishedAt: now, readingTimeMin: 15, language: 'zh' },
      fetchedAt: now,
      isRead: false,
      entities: [
        { name: 'DeepSeek', type: 'org', confidence: 0.95 },
        { name: '大语言模型', type: 'concept', confidence: 0.9 },
      ],
    },
  ];
}

/** 主入口 */
export async function main(): Promise<void> {
  const config = loadConfig();
  mkdirSync(dirname(config.storage.path), { recursive: true });

  const storage = new SqliteStorage(config.storage.path);
  const memory = new MemoryManager(undefined, storage);
  await memory.loadFromStorage();

  const pipeline = new PipelineEngine(memory);

  const initialState: AppState = {
    currentPage: 'feed',
    memory,
    pipeline,
    recommendations: [],
    contents: new Map(),
    pipelineStats: null,
    selectedFeedIndex: 0,
    sources: [],
    feedback: '',
  };

  render(<App initialState={initialState} />);
}

// 直接运行时启动
main().catch(console.error);
