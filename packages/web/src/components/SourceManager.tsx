import { Radio, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ContentSource } from '@openclaude/shared';
import { useI18n } from '../i18n-context';

interface SourceManagerProps {
  sources: ContentSource[];
  onUpdate: (id: string, updates: Partial<ContentSource>) => void;
  showTuning?: boolean;
}

export default function SourceManager({ sources, onUpdate, showTuning = true }: SourceManagerProps): JSX.Element {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [type, setType] = useState<ContentSource['sourceType'] | 'all'>('all');

  const sourceTypes = useMemo(
    () => [...new Set(sources.map((source) => source.sourceType))].sort(),
    [sources],
  );

  const filteredSources = useMemo(() => {
    const lowerQuery = query.trim().toLowerCase();
    return sources.filter((source) => {
      const matchesQuery = !lowerQuery ||
        source.displayName.toLowerCase().includes(lowerQuery) ||
        source.description.toLowerCase().includes(lowerQuery) ||
        source.id.toLowerCase().includes(lowerQuery) ||
        source.pluginName.toLowerCase().includes(lowerQuery);
      const matchesStatus = status === 'all' ||
        (status === 'enabled' ? source.enabled : !source.enabled);
      const matchesType = type === 'all' || source.sourceType === type;
      return matchesQuery && matchesStatus && matchesType;
    });
  }, [query, sources, status, type]);

  if (sources.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-10 text-center text-sm text-gray-500">
        {t('source.empty')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto_auto]">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-600" aria-hidden="true" />
          <input
            value={query}
            onChange={(event): void => setQuery(event.target.value)}
            placeholder={t('source.searchPlaceholder')}
            className="w-full rounded-md border border-gray-700 bg-gray-950 py-2 pl-9 pr-3 text-sm text-gray-100 outline-none placeholder:text-gray-600 focus:border-cyan-500"
          />
        </label>
        <select
          value={status}
          onChange={(event): void => setStatus(event.target.value as typeof status)}
          className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500"
        >
          <option value="all">{t('source.statusAll')}</option>
          <option value="enabled">{t('source.enabled')}</option>
          <option value="disabled">{t('source.disabled')}</option>
        </select>
        <select
          value={type}
          onChange={(event): void => setType(event.target.value as ContentSource['sourceType'] | 'all')}
          className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500"
        >
          <option value="all">{t('source.typeAll')}</option>
          {sourceTypes.map((sourceType) => (
            <option key={sourceType} value={sourceType}>{sourceType}</option>
          ))}
        </select>
        <div className="rounded-md border border-gray-800 bg-gray-950 px-3 py-2 text-sm text-gray-400">
          {t('source.visibleCount', { visible: filteredSources.length, total: sources.length })}
        </div>
      </div>

      {filteredSources.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-8 text-center text-sm text-gray-500">
          {t('source.noMatches')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {filteredSources.map((source) => (
        <div key={source.id} className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Radio className={`h-4 w-4 ${source.enabled ? 'text-green-400' : 'text-gray-600'}`} aria-hidden="true" />
                <h3 className="truncate text-sm font-semibold text-white">{source.displayName}</h3>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-gray-500">{source.description}</p>
            </div>
            <button
              type="button"
              onClick={(): void => onUpdate(source.id, { enabled: !source.enabled })}
              className={`rounded-md border px-2 py-1 text-xs font-medium transition ${
                source.enabled
                  ? 'border-green-500/30 bg-green-500/10 text-green-200'
                  : 'border-gray-700 bg-gray-800 text-gray-400'
              }`}
            >
              {source.enabled ? t('source.enabled') : t('source.disabled')}
            </button>
          </div>

          {showTuning && (
            <div className="mt-4 grid gap-3 text-xs text-gray-400">
              <label className="grid gap-1">
                <span className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('source.userWeight')}
                  </span>
                  <span>{source.userWeight.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min="0.1"
                  max="2"
                  step="0.05"
                  value={source.userWeight}
                  onChange={(event): void => onUpdate(source.id, { userWeight: Number(event.target.value) })}
                  className="accent-cyan-400"
                />
              </label>
              <label className="grid gap-1">
                <span className="flex items-center justify-between">
                  <span>{t('source.qualityScore')}</span>
                  <span>{Math.round(source.qualityScore * 100)}%</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={source.qualityScore}
                  onChange={(event): void => onUpdate(source.id, { qualityScore: Number(event.target.value) })}
                  className="accent-amber-400"
                />
              </label>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-gray-500">
            <span className="rounded bg-gray-950 px-2 py-1">{source.sourceType}</span>
            <span className="rounded bg-gray-950 px-2 py-1">{source.pluginName}</span>
            {source.lastFetchedAt && (
              <span className="rounded bg-gray-950 px-2 py-1">
                {t('source.last', { time: new Date(source.lastFetchedAt).toLocaleString() })}
              </span>
            )}
          </div>
        </div>
          ))}
        </div>
      )}
    </div>
  );
}
