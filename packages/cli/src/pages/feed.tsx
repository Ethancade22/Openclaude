/**
 * Page: Today Feed — 每日推荐
 *
 * 核心交互：浏览推荐 → 理解原因 → 即时反馈
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { Recommendation, ContentItem } from '@openclaude/shared';

interface FeedPageProps {
  recommendations: Recommendation[];
  contents: Map<string, ContentItem>;
  onAction: (recommendationId: string, action: string) => void;
  selectedIndex: number;
}

export function FeedPage({ recommendations, contents, selectedIndex, onAction }: FeedPageProps): React.ReactElement {
  if (recommendations.length === 0) {
    return (
      <Box flexDirection="column" padding={1}>
        <Text color="cyan" bold>Today Feed</Text>
        <Text dimColor>暂无推荐内容。切换到 Control 页按 p 从 AIHOT 拉取数据。</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" padding={1}>
      <Text color="cyan" bold>Today Feed ({recommendations.length} 篇推荐)</Text>
      <Text dimColor>↑↓ 浏览 | s:收藏 | d:忽略 | r:切换理由 | q:返回</Text>
      <Box marginTop={1} flexDirection="column">
        {recommendations.slice(0, 10).map((rec, idx) => {
          const content = contents.get(rec.contentId);
          const isSelected = idx === selectedIndex;
          return (
            <ContentCard
              key={rec.id}
              recommendation={rec}
              content={content}
              selected={isSelected}
              index={idx}
              onAction={onAction}
            />
          );
        })}
      </Box>
    </Box>
  );
}

function ContentCard({ recommendation, content, selected, index, onAction: _onAction }: {
  recommendation: Recommendation;
  content?: ContentItem;
  selected: boolean;
  index: number;
  onAction: (id: string, action: string) => void;
}): React.ReactElement {
  const reason = recommendation.activeStyle === 'personal'
    ? recommendation.personalReason
    : recommendation.expertReason;

  return (
    <Box
      flexDirection="column"
      borderStyle={selected ? 'bold' : 'single'}
      borderColor={selected ? 'cyan' : 'gray'}
      paddingX={1}
      marginY={0}
    >
      <Box>
        <Text color={selected ? 'cyan' : 'white'} bold>
          {index + 1}. {content?.title ?? recommendation.contentId}
        </Text>
        {content?.meta.author && (
          <Text dimColor> — {content.meta.author}</Text>
        )}
      </Box>
      <Box>
        <Text dimColor>
          {recommendation.activeStyle === 'personal' ? '👤' : '📰'}{' '}
          {reason}
        </Text>
      </Box>
      {selected && content?.summary && (
        <Box marginTop={0}>
          <Text wrap="wrap" dimColor>{content.summary.slice(0, 200)}</Text>
        </Box>
      )}
      {selected && (
        <Box marginTop={0}>
          <Text dimColor>匹配度: {(recommendation.score * 100).toFixed(0)}%</Text>
        </Box>
      )}
    </Box>
  );
}
