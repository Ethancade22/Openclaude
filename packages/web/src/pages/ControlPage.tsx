import { AlertTriangle, ClipboardList, Database, Play, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { AlgorithmPreferences, ContentItem, ContentSource, PipelineRunPlan, PipelineStats, Recommendation } from '@openclaude/shared';
import type { MemoryStatsResponse, PipelineRunOptions, PluginInfo, RuntimeStatus } from '../api';
import AlgorithmControlPanel from '../components/AlgorithmControlPanel';
import CommandBar from '../components/CommandBar';
import PipelineViz from '../components/PipelineViz';
import PluginStatusCard from '../components/PluginStatusCard';
import ResolvedEvidencePanel from '../components/ResolvedEvidencePanel';
import RunOptionsPanel from '../components/RunOptionsPanel';
import SourceManager from '../components/SourceManager';
import StatCard from '../components/StatCard';
import { useI18n } from '../i18n-context';

interface ControlPageProps {
  pipelineStats: PipelineStats | null;
  sources: ContentSource[];
  plugins: PluginInfo[];
  runtimeStatus: RuntimeStatus | null;
  algorithmPreferences: AlgorithmPreferences;
  pipelinePlan: PipelineRunPlan | null;
  memoryStats: MemoryStatsResponse | null;
  recommendations: Recommendation[];
  contents: Map<string, ContentItem>;
  onRunPipeline: (options: PipelineRunOptions) => void;
  onRunMock: () => void;
  onRunBackfill: () => void;
  onCreatePlan: (options: PipelineRunOptions) => void;
  onRunPlan: () => void;
  onClearMemory: () => void;
  onSeedDemo: () => void;
  onSourceUpdate: (id: string, updates: Partial<ContentSource>) => void;
  onAlgorithmPreferencesUpdate: (preferences: AlgorithmPreferences) => void;
  onPluginAction: (name: string, action: 'start' | 'stop' | 'restart' | 'health') => void;
  loading: boolean;
}

export default function ControlPage({
  pipelineStats,
  sources,
  plugins,
  runtimeStatus,
  algorithmPreferences,
  pipelinePlan,
  memoryStats,
  recommendations,
  contents,
  onRunPipeline,
  onRunMock,
  onRunBackfill,
  onCreatePlan,
  onRunPlan,
  onClearMemory,
  onSeedDemo,
  onSourceUpdate,
  onAlgorithmPreferencesUpdate,
  onPluginAction,
  loading,
}: ControlPageProps): JSX.Element {
  const [confirmClear, setConfirmClear] = useState(false);
  const { t } = useI18n();
  const llmValue = runtimeStatus
    ? runtimeStatus.llm.enabled
      ? runtimeStatus.llm.configured ? t('control.llmConfigured') : t('control.llmFallback')
      : t('control.llmDisabled')
    : '-';

  return (
    <div className="space-y-4 animate-fade-in">
      <CommandBar
        title={t('control.title')}
        subtitle={t('control.subtitle')}
        running={loading}
        primaryLabel={t('control.runSelected')}
        secondaryLabel={t('control.seedMemory')}
        onPrimary={(): void => onRunPipeline({ source: 'aihot', mode: 'selected', take: 50 })}
        onSecondary={onSeedDemo}
        metrics={[
          { label: t('metric.input'), value: pipelineStats?.totalInput ?? 0 },
          { label: t('metric.output'), value: pipelineStats?.totalOutput ?? 0 },
          { label: t('metric.sources'), value: sources.length },
          { label: t('metric.plugins'), value: plugins.length },
        ]}
      />

      <RunOptionsPanel loading={loading} onRun={onRunPipeline} onRunMock={onRunMock} onBackfill={onRunBackfill} />

      <AlgorithmControlPanel
        preferences={algorithmPreferences}
        loading={loading}
        onUpdate={onAlgorithmPreferencesUpdate}
      />

      <section className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">{t('plan.title')}</h2>
            </div>
            <p className="mt-1 text-sm text-gray-400">
              {pipelinePlan ? pipelinePlan.summary : t('plan.empty')}
            </p>
            {pipelinePlan && (
              <p className="mt-1 text-xs text-gray-500">
                {t('plan.createdAt', { time: new Date(pipelinePlan.createdAt).toLocaleString() })}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={(): void => onCreatePlan({ source: 'aihot', mode: 'selected', take: 50 })}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              {t('plan.generateSelected')}
            </button>
            {pipelinePlan && (
              <button
                type="button"
                onClick={onRunPlan}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                {t('plan.run')}
              </button>
            )}
          </div>
        </div>

        {pipelinePlan && (
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <PlanList title={t('plan.filters')} items={pipelinePlan.filters} />
            <PlanList title={t('plan.steps')} items={pipelinePlan.steps} />
            <PlanList title={t('plan.risks')} items={pipelinePlan.risks} />
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard label={t('metric.content')} value={pipelineStats?.totalInput ?? 0} color="cyan" />
        <StatCard label={t('metric.recommended')} value={pipelineStats?.totalOutput ?? 0} color="green" />
        <StatCard label={t('metric.episodic')} value={memoryStats?.episodicCount ?? 0} color="blue" />
        <StatCard label={t('metric.entities')} value={memoryStats?.semanticEntityCount ?? 0} color="purple" />
        <StatCard label={t('metric.topics')} value={memoryStats?.topicCount ?? 0} color="amber" />
        <StatCard
          label={runtimeStatus ? `${runtimeStatus.llm.provider} ${runtimeStatus.llm.model}` : t('metric.llm')}
          value={llmValue}
          color={runtimeStatus?.llm.configured ? 'green' : 'amber'}
        />
      </section>

      {runtimeStatus?.storage && (
        <section className="rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--oc-text)]">本地记忆库</h2>
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  runtimeStatus.storage.exists
                    ? 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-200'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200'
                }`}>
                  {runtimeStatus.storage.exists ? '已连接' : '未创建'}
                </span>
              </div>
              <p className="mt-2 break-all rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-3 py-2 font-mono text-xs text-[var(--oc-text-soft)]">
                {runtimeStatus.storage.path}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:min-w-[520px]">
              <StorageCount label={t('metric.content')} value={runtimeStatus.storage.counts.content} />
              <StorageCount label={t('metric.recommended')} value={runtimeStatus.storage.counts.recommendations} />
              <StorageCount label={t('metric.episodic')} value={runtimeStatus.storage.counts.episodic} />
              <StorageCount label={t('metric.entities')} value={runtimeStatus.storage.counts.semanticEntities} />
              <StorageCount label={t('metric.topics')} value={runtimeStatus.storage.counts.topics} />
              <StorageCount label={t('metric.browserEvents')} value={runtimeStatus.storage.counts.browserEvents} />
              <StorageCount label={t('metric.userArticles')} value={runtimeStatus.storage.counts.userArticles} />
              <StorageCount label={t('metric.llmUsage')} value={runtimeStatus.storage.counts.llmUsage} />
            </div>
          </div>
        </section>
      )}

      <section className="rounded-lg border border-gray-800 bg-gray-900/70 p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">{t('control.pipelineStages')}</h2>
            <p className="text-xs text-gray-500">
              {pipelineStats?.runId ? t('control.runId', { id: pipelineStats.runId }) : t('control.noRun')}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {pipelineStats?.isRunning ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5" />
                {t('control.running')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-green-500/30 bg-green-500/10 px-2 py-1 text-green-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t('control.ready')}
              </span>
            )}
          </div>
        </div>
        <PipelineViz stages={pipelineStats?.stages ?? []} />
      </section>

      {recommendations.length > 0 && (
        <section className="rounded-lg border border-gray-800 bg-gray-900/70 p-4">
          <h2 className="text-base font-semibold text-white">{t('control.evidencePreview')}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
            {recommendations.slice(0, 3).map((recommendation) => (
              <div key={recommendation.id} className="rounded-lg border border-gray-800 bg-gray-950/70 p-3">
                <div className="mb-2 truncate text-sm font-medium text-white">
                  {contents.get(recommendation.contentId)?.title ?? recommendation.contentId}
                </div>
                <ResolvedEvidencePanel recommendation={recommendation} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-lg border border-gray-800 bg-gray-900/70 p-4">
        <h2 className="mb-3 text-base font-semibold text-white">{t('control.contentSources')}</h2>
        <SourceManager
          sources={sources}
          onUpdate={onSourceUpdate}
          showTuning={algorithmPreferences.mode === 'adjust'}
        />
      </section>

      <section className="rounded-lg border border-gray-800 bg-gray-900/70 p-4">
        <h2 className="mb-3 text-base font-semibold text-white">{t('control.mcpPlugins')}</h2>
        <PluginStatusCard plugins={plugins} onAction={onPluginAction} />
      </section>

      <section className="rounded-lg border border-red-900/30 bg-red-950/10 p-4">
        {!confirmClear ? (
          <button
            type="button"
            onClick={(): void => setConfirmClear(true)}
            className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-200 transition hover:bg-red-500/20"
          >
            {t('control.clearMemory')}
          </button>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <span className="text-sm text-red-200">{t('control.clearWarning')}</span>
            <button
              type="button"
              onClick={(): void => {
                setConfirmClear(false);
                onClearMemory();
              }}
              className="rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-red-500"
            >
              {t('control.confirm')}
            </button>
            <button
              type="button"
              onClick={(): void => setConfirmClear(false)}
              className="rounded-md border border-gray-700 px-3 py-2 text-sm font-medium text-gray-300 transition hover:bg-gray-800"
            >
              {t('control.cancel')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function StorageCount({ label, value }: { label: string; value: number }): JSX.Element {
  return (
    <div className="rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-3 py-2">
      <div className="text-[11px] uppercase text-[var(--oc-muted)]">{label}</div>
      <div className="text-sm font-semibold tabular-nums text-[var(--oc-text)]">{value}</div>
    </div>
  );
}

function PlanList({ title, items }: { title: string; items: string[] }): JSX.Element {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase text-gray-500">{title}</h3>
      <ul className="mt-2 space-y-2 text-sm text-gray-300">
        {items.map((item) => (
          <li key={item} className="rounded-md border border-gray-800 bg-gray-950/70 px-3 py-2">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
