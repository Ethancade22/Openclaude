import { CheckCircle2, PauseCircle, Play, RefreshCw, Server, XCircle } from 'lucide-react';
import type { PluginInfo } from '../api';
import { useI18n } from '../i18n-context';

interface PluginStatusCardProps {
  plugins: PluginInfo[];
  onAction: (name: string, action: 'start' | 'stop' | 'restart' | 'health') => void;
}

export default function PluginStatusCard({ plugins, onAction }: PluginStatusCardProps): JSX.Element {
  const { t } = useI18n();

  if (plugins.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-10 text-center text-sm text-gray-500">
        {t('plugin.empty')}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {plugins.map((plugin) => (
        <div key={plugin.name} className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <h3 className="truncate text-sm font-semibold text-white">{plugin.manifest?.displayName ?? plugin.name}</h3>
              </div>
              <p className="mt-1 truncate text-xs text-gray-500">{plugin.command} {(plugin.args ?? []).join(' ')}</p>
            </div>
            <StatusBadge status={plugin.status} healthy={plugin.health?.healthy} />
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
            <Metric label={t('plugin.calls')} value={plugin.stats?.totalCalls ?? 0} />
            <Metric label={t('plugin.ok')} value={plugin.stats?.successCalls ?? 0} />
            <Metric label={t('plugin.fail')} value={plugin.stats?.failedCalls ?? 0} />
            <Metric label={t('plugin.latency')} value={plugin.health ? `${plugin.health.latencyMs}ms` : '-'} />
          </div>

          {plugin.health?.error && (
            <div className="mt-3 rounded-md border border-red-900/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
              {plugin.health.error}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton icon={<Play className="h-3.5 w-3.5" />} label={t('plugin.start')} onClick={(): void => onAction(plugin.name, 'start')} />
            <ActionButton icon={<PauseCircle className="h-3.5 w-3.5" />} label={t('plugin.stop')} onClick={(): void => onAction(plugin.name, 'stop')} />
            <ActionButton icon={<RefreshCw className="h-3.5 w-3.5" />} label={t('plugin.restart')} onClick={(): void => onAction(plugin.name, 'restart')} />
            <ActionButton icon={<CheckCircle2 className="h-3.5 w-3.5" />} label={t('plugin.health')} onClick={(): void => onAction(plugin.name, 'health')} />
          </div>
        </div>
      ))}
    </div>
  );
}

function StatusBadge({ status, healthy }: { status: string; healthy?: boolean }): JSX.Element {
  const running = status === 'running';
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium ${
      running && healthy !== false
        ? 'border-green-500/30 bg-green-500/10 text-green-200'
        : status === 'error' || healthy === false
          ? 'border-red-500/30 bg-red-500/10 text-red-200'
          : 'border-gray-700 bg-gray-800 text-gray-400'
    }`}>
      {running && healthy !== false ? <CheckCircle2 className="h-3.5 w-3.5" /> : status === 'error' ? <XCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
      {status}
    </span>
  );
}

function Metric({ label, value }: { label: string; value: string | number }): JSX.Element {
  return (
    <div className="rounded-md border border-gray-800 bg-gray-950 px-2 py-2">
      <div className="text-[10px] uppercase text-gray-600">{label}</div>
      <div className="mt-1 font-semibold text-gray-200">{value}</div>
    </div>
  );
}

function ActionButton({ icon, label, onClick }: { icon: JSX.Element; label: string; onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-md border border-gray-700 bg-gray-900 px-2.5 py-1.5 text-xs font-medium text-gray-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
    >
      {icon}
      {label}
    </button>
  );
}
