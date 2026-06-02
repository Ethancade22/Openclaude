import { Activity, Database, Play, RefreshCw } from 'lucide-react';

interface CommandBarProps {
  title: string;
  subtitle?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  running?: boolean;
  metrics?: Array<{ label: string; value: string | number }>;
  onPrimary?: () => void;
  onSecondary?: () => void;
}

export default function CommandBar({
  title,
  subtitle,
  primaryLabel,
  secondaryLabel,
  running,
  metrics = [],
  onPrimary,
  onSecondary,
}: CommandBarProps): JSX.Element {
  return (
    <header className="rounded-lg border border-gray-800 bg-gray-900/90 p-4 shadow-xl shadow-black/10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h1 className="truncate text-xl font-semibold text-white">{title}</h1>
          </div>
          {subtitle && <p className="mt-1 text-sm text-gray-400">{subtitle}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          {metrics.map((metric) => (
            <div key={metric.label} className="rounded-md border border-gray-800 bg-gray-950 px-3 py-2">
              <div className="text-[11px] uppercase text-gray-500">{metric.label}</div>
              <div className="text-sm font-semibold text-gray-100">{metric.value}</div>
            </div>
          ))}
          {onSecondary && secondaryLabel && (
            <button
              type="button"
              onClick={onSecondary}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-sm font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-800"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              {secondaryLabel}
            </button>
          )}
          {onPrimary && primaryLabel && (
            <button
              type="button"
              onClick={onPrimary}
              disabled={running}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {running ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
              {primaryLabel}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
