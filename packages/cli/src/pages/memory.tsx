/**
 * Page: Memory — 记忆面板
 *
 * 展示用户兴趣图谱、行为时间线、主题演化
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { TopicCluster, SemanticEntity, EpisodicEntry } from '@openclaude/shared';

interface MemoryPageProps {
  topics: TopicCluster[];
  topEntities: SemanticEntity[];
  recentActions: EpisodicEntry[];
}

export function MemoryPage({ topics, topEntities, recentActions }: MemoryPageProps): React.ReactElement {
  return (
    <Box flexDirection="column" padding={1}>
      <Text color="magenta" bold>Memory — 记忆面板</Text>
      <Text dimColor>你的兴趣画像和行为历史</Text>

      {/* 主题概览 */}
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="yellow">兴趣主题 ({topics.length})</Text>
        {topics.length === 0 ? (
          <Text dimColor>暂无主题数据</Text>
        ) : (
          topics.slice(0, 8).map((topic) => (
            <TopicBar key={topic.id} topic={topic} />
          ))
        )}
      </Box>

      {/* 高关注实体 */}
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="yellow">高关注实体</Text>
        {topEntities.length === 0 ? (
          <Text dimColor>暂无实体数据</Text>
        ) : (
          <Box flexDirection="row" flexWrap="wrap">
            {topEntities.slice(0, 10).map((entity) => (
              <EntityTag key={entity.id} entity={entity} />
            ))}
          </Box>
        )}
      </Box>

      {/* 最近行为 */}
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="yellow">最近行为 ({recentActions.length})</Text>
        {recentActions.slice(0, 5).map((entry, idx) => (
          <ActionEntry key={entry.id} entry={entry} index={idx} />
        ))}
      </Box>
    </Box>
  );
}

function TopicBar({ topic }: { topic: TopicCluster }): React.ReactElement {
  const barWidth = Math.round(topic.userInterest * 20);
  const bar = '█'.repeat(barWidth) + '░'.repeat(20 - barWidth);

  const trendIcon =
    topic.trend === 'rising' ? '↑' :
    topic.trend === 'declining' ? '↓' :
    topic.trend === 'new' ? '★' : '→';

  const color =
    topic.trend === 'rising' ? 'green' :
    topic.trend === 'declining' ? 'red' :
    topic.trend === 'new' ? 'yellow' : 'white';

  return (
    <Box>
      <Text color={color}>{trendIcon} </Text>
      <Text>{topic.name.padEnd(15)}</Text>
      <Text color="cyan">{bar}</Text>
      <Text dimColor> {(topic.userInterest * 100).toFixed(0)}%</Text>
    </Box>
  );
}

function EntityTag({ entity }: { entity: SemanticEntity }): React.ReactElement {
  const color = entity.userAffinity > 0.7 ? 'green' : entity.userAffinity > 0.4 ? 'yellow' : 'gray';
  return (
    <Box marginRight={1}>
      <Text color={color}>[{entity.name}]</Text>
    </Box>
  );
}

function ActionEntry({ entry, index }: { entry: EpisodicEntry; index: number }): React.ReactElement {
  const actionIcon =
    entry.action === 'read' ? '📖' :
    entry.action === 'save' ? '⭐' :
    entry.action === 'dismiss' ? '✕' :
    entry.action === 'share' ? '↗' : '•';

  const timeStr = new Date(entry.context.timestamp).toLocaleString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <Box>
      <Text dimColor>{index + 1}. </Text>
      <Text>{actionIcon} </Text>
      <Text>{entry.action.padEnd(8)}</Text>
      <Text dimColor>{entry.context.timeOfDay} {timeStr}</Text>
    </Box>
  );
}
