/**
 * Page: Control — 控制面板
 *
 * 权重管理 + 管道可视化 + 记忆管理
 */

import React from 'react';
import { Box, Text } from 'ink';
import type { PipelineStats, ContentSource, Recommendation, ContentItem } from '@openclaude/shared';

interface ControlPageProps {
  pipelineStats: PipelineStats | null;
  sources: ContentSource[];
  memoryStats: {
    episodicCount: number;
    entityCount: number;
    relationCount: number;
    insightCount: number;
  };
  recommendations?: Recommendation[];
  contents?: Map<string, ContentItem>;
  onAction: (action: string) => void;
}

export function ControlPage({ pipelineStats, sources, memoryStats, recommendations, contents, onAction: _onAction }: ControlPageProps): React.ReactElement {
  return (
    <Box flexDirection="column" padding={1}>
      <Text color="green" bold>Control — 控制面板</Text>
      <Text dimColor>p: 运行 Pipeline | w: 预填偏好 | c: 清除记忆 | q: 返回</Text>

      {/* 管道可视化 */}
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="yellow">Pipeline 可视化</Text>
        {pipelineStats ? (
          <PipelineVisualization stats={pipelineStats} />
        ) : (
          <Text dimColor>暂无运行记录。按 p 开始。</Text>
        )}
      </Box>

      {/* 推荐证据链 */}
      {recommendations && recommendations.length > 0 && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold color="yellow">推荐透明度（前 3 条）</Text>
          {recommendations.slice(0, 3).map((rec, idx) => {
            const content = contents?.get(rec.contentId);
            return (
              <EvidenceCard key={rec.id} recommendation={rec} content={content} index={idx} />
            );
          })}
        </Box>
      )}

      {/* 内容源 */}
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="yellow">内容源 ({sources.length})</Text>
        {sources.length === 0 ? (
          <Text dimColor>暂无内容源，运行 Pipeline 后显示</Text>
        ) : (
          sources.map((source) => (
            <SourceRow key={source.id} source={source} />
          ))
        )}
      </Box>

      {/* 记忆统计 */}
      <Box flexDirection="column" marginTop={1}>
        <Text bold color="yellow">记忆统计</Text>
        <Box flexDirection="row">
          <Text>情节记忆: {memoryStats.episodicCount} 条 </Text>
          <Text>实体: {memoryStats.entityCount} </Text>
          <Text>关系: {memoryStats.relationCount} </Text>
          <Text>洞察: {memoryStats.insightCount}</Text>
        </Box>
      </Box>
    </Box>
  );
}

function EvidenceCard({ recommendation, content, index }: {
  recommendation: Recommendation;
  content?: ContentItem;
  index: number;
}): React.ReactElement {
  const score = (recommendation.score * 100).toFixed(0);

  return (
    <Box flexDirection="column" borderStyle="single" borderColor="gray" paddingX={1} marginY={0}>
      <Text bold>{index + 1}. {content?.title ?? recommendation.contentId} <Text color="cyan">{score}%</Text></Text>
      <Box flexDirection="row">
        <Text dimColor>个人: </Text>
        <Text>{recommendation.personalReason}</Text>
      </Box>
      <Box flexDirection="row">
        <Text dimColor>专家: </Text>
        <Text>{recommendation.expertReason}</Text>
      </Box>
      {recommendation.evidence.semanticEntityIds.length > 0 && (
        <Text dimColor>实体: {recommendation.evidence.semanticEntityIds.length} 个 | 情节: {recommendation.evidence.episodicEntryIds.length} 条</Text>
      )}
    </Box>
  );
}

function PipelineVisualization({ stats }: { stats: PipelineStats }): React.ReactElement {
  const stages = stats.stages;
  if (stages.length === 0) {
    return <Text dimColor>无阶段数据</Text>;
  }

  const totalMs = stages.reduce((sum, s) => sum + s.durationMs, 0);

  return (
    <Box flexDirection="column">
      <Text dimColor>
        Run: {stats.runId.slice(0, 8)} | {stats.totalInput} → {stats.totalOutput} 推荐
        {!stats.isRunning && stats.completedAt ? ` | ${totalMs}ms` : ' | Running...'}
      </Text>
      <Box flexDirection="row" flexWrap="wrap">
        {stages.map((stage, idx) => (
          <StageBox key={stage.stage} stage={stage} isLast={idx === stages.length - 1} />
        ))}
      </Box>
    </Box>
  );
}

function StageBox({ stage, isLast }: { stage: import('@openclaude/shared').StageResult; isLast: boolean }): React.ReactElement {
  const arrow = isLast ? '' : ' → ';
  const deduped = stage.skippedCount > 0 ? ` (-${stage.skippedCount})` : '';
  const errored = stage.errorCount > 0 ? ` ⚠${stage.errorCount}` : '';
  const timing = stage.durationMs > 0 ? ` ${stage.durationMs}ms` : '';

  return (
    <Box>
      <Text color="cyan">{stage.stage.replace(/_/g, ' ')}</Text>
      <Text>: {stage.outputCount}{deduped}{errored}</Text>
      <Text dimColor>{timing}{arrow}</Text>
    </Box>
  );
}

function SourceRow({ source }: { source: ContentSource }): React.ReactElement {
  const statusIcon = source.enabled ? '●' : '○';
  const color = source.enabled ? 'green' : 'gray';
  const lastFetched = source.lastFetchedAt
    ? new Date(source.lastFetchedAt).toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : 'never';

  return (
    <Box>
      <Text color={color}>{statusIcon} </Text>
      <Text>{source.displayName.padEnd(20)}</Text>
      <Text dimColor>质量: {(source.qualityScore * 100).toFixed(0)}% | 上次: {lastFetched}</Text>
    </Box>
  );
}
