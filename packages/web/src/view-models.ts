import type { DismissReason, FeedbackRating, StageResult } from '@openclaude/shared';
import type { MemoryGraphEdge, MemoryGraphNode } from './api';
import { translate, type Locale } from './i18n';

export function feedbackLabel(rating: FeedbackRating, reason?: DismissReason, locale: Locale = 'en'): string {
  if (rating === 'positive') return translate(locale, 'feedback.valuable');
  if (rating === 'neutral') return translate(locale, 'feedback.neutral');
  switch (reason) {
    case 'already_know': return translate(locale, 'feedback.alreadyKnow');
    case 'not_interested': return translate(locale, 'feedback.notInterested');
    case 'bad_source': return translate(locale, 'feedback.badSource');
    case 'temp_skip': return translate(locale, 'feedback.tempSkip');
    default: return translate(locale, 'feedback.dismiss');
  }
}

export function pipelineStageView(stage: StageResult, locale: Locale = 'en'): {
  status: 'clear' | 'skipped' | 'error';
  label: string;
  throughput: number;
} {
  const status = stage.errorCount > 0
    ? 'error'
    : stage.skippedCount > 0 || stage.meta?.status === 'skipped'
      ? 'skipped'
      : 'clear';
  const throughput = stage.inputCount === 0
    ? 1
    : Math.max(0, Math.min(1, stage.outputCount / stage.inputCount));
  return {
    status,
    label: status === 'error'
      ? translate(locale, 'pipeline.status.error', { count: stage.errorCount })
      : status === 'skipped'
        ? translate(locale, 'pipeline.status.skipped')
        : translate(locale, 'pipeline.status.clear'),
    throughput,
  };
}

export function graphSummary(nodes: MemoryGraphNode[], edges: MemoryGraphEdge[]): {
  entityCount: number;
  topicCount: number;
  sourceCount: number;
  edgeCount: number;
} {
  return {
    entityCount: nodes.filter((node) => node.kind === 'entity').length,
    topicCount: nodes.filter((node) => node.kind === 'topic').length,
    sourceCount: nodes.filter((node) => node.kind === 'source').length,
    edgeCount: edges.length,
  };
}
