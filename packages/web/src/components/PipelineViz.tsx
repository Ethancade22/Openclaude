import { ArrowRight, CheckCircle2, SkipForward, XCircle } from 'lucide-react';
import type { StageResult } from '@openclaude/shared';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface PipelineVizProps {
  stages: StageResult[];
}

const stageLabelKeys: Record<string, MessageKey> = {
  fetch: 'stage.fetch',
  clean: 'stage.clean',
  dedup_url: 'stage.dedup_url',
  dedup_simhash: 'stage.dedup_simhash',
  dedup_embedding: 'stage.dedup_embedding',
  summarize: 'stage.summarize',
  extract_entities: 'stage.extract_entities',
  match_memory: 'stage.match_memory',
  generate_recommendation: 'stage.generate_recommendation',
  push: 'stage.push',
};

export default function PipelineViz({ stages }: PipelineVizProps): JSX.Element {
  const { t } = useI18n();
  const totalDuration = stages.reduce((sum, stage) => sum + stage.durationMs, 0);

  if (stages.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-800 bg-gray-950 px-4 py-10 text-center text-sm text-gray-500">
        {t('pipeline.noData')}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
        {stages.map((stage, index) => (
          <div key={`${stage.stage}-${index}`} className="relative">
            <StageBox stage={stage} />
            {index < stages.length - 1 && (
              <div className="hidden xl:block absolute -right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-gray-800 bg-gray-950 p-1 text-gray-600">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-gray-800 pt-3 text-xs text-gray-500">
        <span>{t('pipeline.totalDuration')}</span>
        <span className="font-mono text-sm font-semibold text-cyan-300">{formatDuration(totalDuration)}</span>
      </div>
    </div>
  );
}

function StageBox({ stage }: { stage: StageResult }): JSX.Element {
  const { t } = useI18n();
  const status = getStatus(stage, t);
  const throughput = stage.inputCount === 0
    ? 100
    : Math.max(8, Math.min(100, (stage.outputCount / stage.inputCount) * 100));
  const reason = typeof stage.meta?.reason === 'string' ? stage.meta.reason : null;

  return (
    <div className={`h-full rounded-lg border bg-gray-900/70 p-3 shadow-lg shadow-black/10 transition hover:-translate-y-0.5 ${status.border}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="truncate text-xs font-semibold uppercase tracking-wide text-gray-400">
          {stageLabelKeys[stage.stage] ? t(stageLabelKeys[stage.stage]) : stage.stage}
        </div>
        <span className={`inline-flex items-center gap-1 text-xs font-medium ${status.text}`}>
          {status.icon}
          {status.label}
        </span>
      </div>
      <div className="mt-3 font-mono text-sm text-white">
        {stage.inputCount} -&gt; {stage.outputCount}
      </div>
      <div className="mt-1 text-xs text-gray-500">
        {formatDuration(stage.durationMs)}
        {reason && <span className="ml-2 text-amber-300/80">{reason}</span>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-800">
        <div className={`h-full rounded-full transition-all ${status.bar}`} style={{ width: `${throughput}%` }} />
      </div>
    </div>
  );
}

function getStatus(
  stage: StageResult,
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): { label: string; border: string; text: string; bar: string; icon: JSX.Element } {
  if (stage.errorCount > 0) {
    return {
      label: t('pipeline.status.error', { count: stage.errorCount }),
      border: 'border-red-500/50',
      text: 'text-red-300',
      bar: 'bg-red-400',
      icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" />,
    };
  }
  if (stage.skippedCount > 0 || stage.meta?.status === 'skipped') {
    return {
      label: stage.skippedCount > 0 ? t('pipeline.status.skipCount', { count: stage.skippedCount }) : t('pipeline.status.skipped'),
      border: 'border-amber-500/50',
      text: 'text-amber-300',
      bar: 'bg-amber-400',
      icon: <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />,
    };
  }
  return {
    label: t('pipeline.status.clear'),
    border: 'border-green-500/40',
    text: 'text-green-300',
    bar: 'bg-cyan-400',
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
  };
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}
