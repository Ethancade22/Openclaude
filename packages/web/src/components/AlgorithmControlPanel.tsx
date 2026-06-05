import { Compass, ListFilter, PauseCircle, Save, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AlgorithmMode, AlgorithmPreferences } from '@openclaude/shared';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface AlgorithmControlPanelProps {
  preferences: AlgorithmPreferences;
  loading: boolean;
  onUpdate: (preferences: AlgorithmPreferences) => void;
}

const modeOptions: Array<{
  mode: AlgorithmMode;
  labelKey: MessageKey;
  icon: typeof SlidersHorizontal;
}> = [
  { mode: 'adjust', labelKey: 'algorithm.mode.adjust', icon: SlidersHorizontal },
  { mode: 'define', labelKey: 'algorithm.mode.define', icon: ListFilter },
  { mode: 'off', labelKey: 'algorithm.mode.off', icon: PauseCircle },
];

export default function AlgorithmControlPanel({
  preferences,
  loading,
  onUpdate,
}: AlgorithmControlPanelProps): JSX.Element {
  const { t } = useI18n();
  const [mode, setMode] = useState<AlgorithmMode>(preferences.mode);
  const [focusKeywords, setFocusKeywords] = useState(preferences.focusKeywords.join('\n'));
  const [excludeKeywords, setExcludeKeywords] = useState(preferences.excludeKeywords.join('\n'));
  const [freshnessWindowHours, setFreshnessWindowHours] = useState(String(preferences.freshnessWindowHours));
  const [staleScoreThreshold, setStaleScoreThreshold] = useState(String(preferences.staleScoreThreshold));
  const [maxStalePerRun, setMaxStalePerRun] = useState(String(preferences.maxStalePerRun));
  const [explorationRatio, setExplorationRatio] = useState(String(preferences.explorationRatio));

  useEffect(() => {
    setMode(preferences.mode);
    setFocusKeywords(preferences.focusKeywords.join('\n'));
    setExcludeKeywords(preferences.excludeKeywords.join('\n'));
    setFreshnessWindowHours(String(preferences.freshnessWindowHours));
    setStaleScoreThreshold(String(preferences.staleScoreThreshold));
    setMaxStalePerRun(String(preferences.maxStalePerRun));
    setExplorationRatio(String(preferences.explorationRatio));
  }, [preferences]);

  const draft = useMemo<AlgorithmPreferences>(() => ({
    mode,
    freshnessWindowHours: numericDraft(freshnessWindowHours, preferences.freshnessWindowHours),
    staleScoreThreshold: numericDraft(staleScoreThreshold, preferences.staleScoreThreshold),
    maxStalePerRun: numericDraft(maxStalePerRun, preferences.maxStalePerRun),
    focusKeywords: splitKeywords(focusKeywords),
    excludeKeywords: splitKeywords(excludeKeywords),
    explorationRatio: numericDraft(explorationRatio, preferences.explorationRatio),
  }), [
    excludeKeywords,
    explorationRatio,
    focusKeywords,
    freshnessWindowHours,
    maxStalePerRun,
    mode,
    preferences.explorationRatio,
    preferences.freshnessWindowHours,
    preferences.maxStalePerRun,
    preferences.staleScoreThreshold,
    staleScoreThreshold,
  ]);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(preferences);

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">{t('algorithm.title')}</h2>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-400">
            <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-cyan-100">
              {t('algorithm.windowValue', { hours: draft.freshnessWindowHours })}
            </span>
            <span className="rounded-md border border-gray-700 bg-gray-950 px-2 py-1">
              {t('algorithm.stalePolicy', { score: draft.staleScoreThreshold, count: draft.maxStalePerRun })}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={(): void => onUpdate(draft)}
          disabled={loading || !hasChanges}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {t('algorithm.save')}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-gray-800 bg-gray-950 p-1">
        {modeOptions.map((option) => {
          const Icon = option.icon;
          const active = mode === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              onClick={(): void => setMode(option.mode)}
              className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-cyan-500/20 text-cyan-100 shadow shadow-cyan-950/40'
                  : 'text-gray-400 hover:bg-gray-900 hover:text-gray-100'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{t(option.labelKey)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <label className="grid gap-1.5 text-xs text-gray-400">
          {t('algorithm.freshness')}
          <input
            type="number"
            min={1}
            max={168}
            value={freshnessWindowHours}
            onChange={(event): void => setFreshnessWindowHours(event.target.value)}
            className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500"
          />
        </label>
        <label className="grid gap-1.5 text-xs text-gray-400">
          {t('algorithm.staleScore')}
          <input
            type="number"
            min={0}
            max={1}
            step={0.01}
            value={staleScoreThreshold}
            onChange={(event): void => setStaleScoreThreshold(event.target.value)}
            disabled={mode === 'off'}
            className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500 disabled:opacity-50"
          />
        </label>
        <label className="grid gap-1.5 text-xs text-gray-400">
          {t('algorithm.maxStale')}
          <input
            type="number"
            min={0}
            max={20}
            value={maxStalePerRun}
            onChange={(event): void => setMaxStalePerRun(event.target.value)}
            disabled={mode === 'off'}
            className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500 disabled:opacity-50"
          />
        </label>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-lg border border-gray-800 bg-gray-950 p-3">
        <Compass className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
        <label className="flex flex-1 flex-col gap-1.5 text-xs text-gray-400">
          <div className="flex items-center justify-between">
            <span>{t('algorithm.exploration')}</span>
            <span className="text-cyan-100">{Math.round(draft.explorationRatio * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={draft.explorationRatio}
            onChange={(event): void => setExplorationRatio(event.target.value)}
            disabled={mode === 'off'}
            className="w-full accent-cyan-400 disabled:opacity-50"
          />
        </label>
      </div>

      {mode === 'define' && (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('algorithm.focusKeywords')}
            <textarea
              value={focusKeywords}
              onChange={(event): void => setFocusKeywords(event.target.value)}
              rows={4}
              className="resize-none rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none placeholder:text-gray-600 focus:border-cyan-500"
              placeholder={t('algorithm.focusPlaceholder')}
            />
          </label>
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('algorithm.excludeKeywords')}
            <textarea
              value={excludeKeywords}
              onChange={(event): void => setExcludeKeywords(event.target.value)}
              rows={4}
              className="resize-none rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none placeholder:text-gray-600 focus:border-cyan-500"
              placeholder={t('algorithm.excludePlaceholder')}
            />
          </label>
        </div>
      )}
    </section>
  );
}

function numericDraft(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function splitKeywords(value: string): string[] {
  return [...new Set(value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean))];
}
