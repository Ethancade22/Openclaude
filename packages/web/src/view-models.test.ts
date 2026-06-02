import { describe, expect, it } from 'vitest';
import { feedbackLabel, graphSummary, pipelineStageView } from './view-models';

describe('web view models', () => {
  it('maps feedback states to compact labels', () => {
    expect(feedbackLabel('positive')).toBe('Valuable');
    expect(feedbackLabel('neutral')).toBe('Neutral');
    expect(feedbackLabel('negative', 'bad_source')).toBe('Poor source');
    expect(feedbackLabel('negative', 'bad_source', 'zh')).toBe('来源较差');
  });

  it('classifies pipeline stage state and throughput', () => {
    expect(pipelineStageView({
      stage: 'dedup_embedding',
      inputCount: 10,
      outputCount: 10,
      skippedCount: 0,
      errorCount: 0,
      durationMs: 1,
      meta: { status: 'skipped' },
    })).toMatchObject({ status: 'skipped', throughput: 1 });

    expect(pipelineStageView({
      stage: 'clean',
      inputCount: 10,
      outputCount: 7,
      skippedCount: 0,
      errorCount: 0,
      durationMs: 1,
    })).toMatchObject({ status: 'clear', throughput: 0.7 });

    expect(pipelineStageView({
      stage: 'clean',
      inputCount: 1,
      outputCount: 1,
      skippedCount: 0,
      errorCount: 0,
      durationMs: 1,
    }, 'zh')).toMatchObject({ status: 'clear', label: '正常' });
  });

  it('summarizes memory graph nodes by kind', () => {
    expect(graphSummary(
      [
        { id: 'e1', label: 'Rust', kind: 'entity', weight: 0.8 },
        { id: 't1', label: 'tech_cluster', kind: 'topic', weight: 0.7 },
        { id: 's1', label: 'AIHOT', kind: 'source', weight: 1 },
      ],
      [{ from: 't1', to: 'e1', kind: 'contains', weight: 0.7 }],
    )).toEqual({ entityCount: 1, topicCount: 1, sourceCount: 1, edgeCount: 1 });
  });
});
