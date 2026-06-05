import { Calendar, Database, Play, RefreshCcw, Search } from 'lucide-react';
import { useState } from 'react';
import type { PipelineRunOptions } from '../api';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface RunOptionsPanelProps {
  loading: boolean;
  onRun: (options: PipelineRunOptions) => void;
  onRunMock: () => void;
  onBackfill: () => void;
}

const categories: Array<{ value: PipelineRunOptions['category'] | ''; labelKey: MessageKey }> = [
  { value: '', labelKey: 'run.category.all' },
  { value: 'ai-models', labelKey: 'run.category.models' },
  { value: 'ai-products', labelKey: 'run.category.products' },
  { value: 'industry', labelKey: 'run.category.industry' },
  { value: 'paper', labelKey: 'run.category.papers' },
  { value: 'tip', labelKey: 'run.category.tips' },
];

export default function RunOptionsPanel({ loading, onRun, onRunMock, onBackfill }: RunOptionsPanelProps): JSX.Element {
  const [mode, setMode] = useState<PipelineRunOptions['mode']>('selected');
  const [category, setCategory] = useState<PipelineRunOptions['category'] | ''>('');
  const [query, setQuery] = useState('');
  const [take, setTake] = useState(50);
  const [maxPages, setMaxPages] = useState('');
  const [date, setDate] = useState('');
  const { t } = useI18n();

  function submit(): void {
    onRun({
      source: 'aihot',
      mode,
      category: category || undefined,
      query: query.trim() || undefined,
      take,
      date: date || undefined,
    });
  }

  function submitFullSync(): void {
    onRun({
      source: 'aihot',
      mode: 'all',
      category: category || undefined,
      query: query.trim() || undefined,
      fullSync: true,
      pageSize: take,
      maxPages: maxPages.trim() ? Number(maxPages) : undefined,
      syncChannels: true,
    });
  }

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
      <div className="grid gap-4 xl:grid-cols-[1fr_auto] xl:items-end">
        <div className="grid gap-4 md:grid-cols-5">
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('run.mode')}
            <select
              value={mode}
              onChange={(event): void => setMode(event.target.value as PipelineRunOptions['mode'])}
              className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500"
            >
              <option value="selected">{t('run.mode.selected')}</option>
              <option value="all">{t('run.mode.all')}</option>
              <option value="search">{t('run.mode.search')}</option>
              <option value="daily">{t('run.mode.daily')}</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('run.category')}
            <select
              value={category}
              onChange={(event): void => setCategory(event.target.value as PipelineRunOptions['category'] | '')}
              className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500"
            >
              {categories.map((item) => (
                <option key={item.value || 'all'} value={item.value}>{t(item.labelKey)}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('run.take')}
            <input
              type="number"
              min={1}
              max={100}
              value={take}
              onChange={(event): void => setTake(Number(event.target.value))}
              className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-cyan-500"
            />
          </label>
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('run.dailyDate')}
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-600" aria-hidden="true" />
              <input
                type="date"
                value={date}
                onChange={(event): void => setDate(event.target.value)}
                className="w-full rounded-md border border-gray-700 bg-gray-950 py-2 pl-9 pr-3 text-sm text-gray-100 outline-none focus:border-cyan-500"
              />
            </div>
          </label>
          <label className="grid gap-1.5 text-xs text-gray-400">
            {t('run.maxPages')}
            <input
              type="number"
              min={1}
              max={100}
              value={maxPages}
              onChange={(event): void => setMaxPages(event.target.value)}
              placeholder={t('run.maxPagesPlaceholder')}
              className="rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none placeholder:text-gray-600 focus:border-cyan-500"
            />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto_auto] xl:min-w-[860px]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-600" aria-hidden="true" />
            <input
              value={query}
              onChange={(event): void => {
                setQuery(event.target.value);
                if (event.target.value.trim()) setMode('search');
              }}
              placeholder={t('run.searchPlaceholder')}
              className="w-full rounded-md border border-gray-700 bg-gray-950 py-2 pl-9 pr-3 text-sm text-gray-100 outline-none placeholder:text-gray-600 focus:border-cyan-500"
            />
          </label>
          <button
            type="button"
            onClick={submit}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {t('run.aihot')}
          </button>
          <button
            type="button"
            onClick={submitFullSync}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/25 px-4 py-2 text-sm font-semibold text-emerald-50 transition hover:bg-emerald-500/35 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCcw className="h-4 w-4" aria-hidden="true" />
            {t('run.fullSync')}
          </button>
          <button
            type="button"
            onClick={onRunMock}
            disabled={loading}
            className="rounded-md border border-gray-700 bg-gray-950 px-4 py-2 text-sm font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t('run.mock')}
          </button>
          <button
            type="button"
            onClick={onBackfill}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            {t('run.backfill')}
          </button>
        </div>
      </div>
    </section>
  );
}
