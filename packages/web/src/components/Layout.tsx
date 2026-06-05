import { BrainCircuit, ChevronDown, ChevronUp, Code2, Gauge, Languages, Moon, Newspaper, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import type { MemoryDiff, MemoryDiffChange } from '@openclaude/shared';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';
import ThemePicker from './ThemePicker';
import {
  ACCENT_THEME_STORAGE_KEY,
  DEFAULT_ACCENT_THEME,
  isAccentTheme,
  type AccentTheme,
} from '../themes';

export interface FeedbackToast {
  message: string;
  type: 'success' | 'error' | 'info';
  memoryDiff?: MemoryDiff;
  durationMs?: number;
}

type Page = 'feed' | 'memory' | 'control';

interface LayoutProps {
  currentPage: Page;
  onPageChange: (page: Page) => void;
  feedback: FeedbackToast | null;
  developerMode: boolean;
  onDeveloperModeChange: (enabled: boolean) => void;
  commandBar?: ReactNode;
  children: ReactNode;
}

const tabs: Array<{ id: Page; labelKey: MessageKey; icon: JSX.Element }> = [
  { id: 'feed', labelKey: 'nav.feed', icon: <Newspaper className="h-4 w-4" /> },
  { id: 'memory', labelKey: 'nav.memory', icon: <BrainCircuit className="h-4 w-4" /> },
  { id: 'control', labelKey: 'nav.control', icon: <Gauge className="h-4 w-4" /> },
];

type Theme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'openclaude.theme';

export default function Layout({
  currentPage,
  onPageChange,
  feedback,
  developerMode,
  onDeveloperModeChange,
  commandBar,
  children,
}: LayoutProps): JSX.Element {
  const { locale, setLocale, t } = useI18n();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(readInitialAccentTheme);
  const [showDiff, setShowDiff] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      theme === 'dark' ? '#070c14' : '#f7efe2',
    );
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', accentTheme);
    window.localStorage.setItem(ACCENT_THEME_STORAGE_KEY, accentTheme);
  }, [accentTheme]);

  useEffect(() => {
    setShowDiff(false);
  }, [feedback?.message, feedback?.memoryDiff?.kind]);

  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="min-h-screen bg-[var(--oc-bg)] text-[var(--oc-text)]">
      <nav className="sticky top-0 z-50 border-b border-[var(--oc-border)] bg-[var(--oc-bg)]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="openclaude-logo-frame flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--oc-logo-ring)] bg-[var(--oc-logo-bg)] p-0.5">
              <img
                src="/openclaude-logo.png"
                alt=""
                aria-hidden="true"
                className="h-full w-full rounded-md object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold tracking-wide text-[var(--oc-text)]">{t('app.name')}</div>
              <div className="hidden text-[11px] uppercase tracking-[0.18em] text-[var(--oc-muted-strong)] sm:block">{t('app.subtitle')}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex gap-1 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] p-1">
              {tabs.filter((tab) => developerMode || tab.id !== 'control').map((tab) => {
                const label = t(tab.labelKey);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={(): void => onPageChange(tab.id)}
                    aria-label={label}
                    title={label}
                    className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${
                      currentPage === tab.id
                        ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                        : 'text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
                    }`}
                  >
                    {tab.icon}
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={(): void => onDeveloperModeChange(!developerMode)}
              aria-label={t('developer.toggle')}
              title={developerMode ? t('developer.on') : t('developer.off')}
              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition ${
                developerMode
                  ? 'border-[var(--oc-accent)] bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                  : 'border-[var(--oc-border)] bg-[var(--oc-surface-muted)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
              }`}
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden lg:inline">{t('developer.label')}</span>
            </button>

            <button
              type="button"
              onClick={(): void => setTheme(nextTheme)}
              aria-label={nextTheme === 'light' ? '切换到日间模式' : '切换到夜间模式'}
              title={nextTheme === 'light' ? '切换到日间模式' : '切换到夜间模式'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>

            <ThemePicker value={accentTheme} onChange={setAccentTheme} />

            <div className="flex items-center gap-1 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] p-1">
              <Languages className="ml-2 hidden h-4 w-4 text-[var(--oc-muted)] sm:block" aria-hidden="true" />
              {(['zh', 'en'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={(): void => setLocale(item)}
                  aria-label={t('language.toggle')}
                  title={item === 'zh' ? t('language.zh') : t('language.en')}
                  className={`rounded-md px-2 py-2 text-xs font-semibold transition sm:px-3 ${
                    locale === item
                      ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                      : 'text-[var(--oc-muted)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
                  }`}
                >
                  {item === 'zh' ? '中' : 'EN'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </nav>

      {commandBar && (
        <div className="sticky top-16 z-40 border-b border-[var(--oc-border)] bg-[var(--oc-bg)] backdrop-blur">
          <div className="mx-auto w-full max-w-7xl px-4 py-3 sm:px-6">
            {commandBar}
          </div>
        </div>
      )}

      <main className="relative mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        <div key={currentPage} className="animate-fade-in">
          {children}
        </div>
      </main>

      {feedback && (
        <div className={`fixed bottom-6 left-1/2 z-50 w-full max-w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border px-4 py-3 text-sm font-medium shadow-2xl shadow-black/25 animate-fade-in ${
          feedback.type === 'success'
            ? 'border-green-500/40 bg-green-50/95 text-green-800 dark:bg-green-950/95 dark:text-green-100'
            : feedback.type === 'error'
              ? 'border-red-500/40 bg-red-50/95 text-red-800 dark:bg-red-950/95 dark:text-red-100'
              : 'border-cyan-500/40 bg-cyan-50/95 text-cyan-800 dark:bg-cyan-950/95 dark:text-cyan-100'
        }`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div>{feedback.message}</div>
              {developerMode && feedback.memoryDiff?.changes?.length ? (
                <button
                  type="button"
                  onClick={(): void => setShowDiff((prev) => !prev)}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-current/80 transition hover:text-current"
                >
                  {showDiff ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  <span>{showDiff ? t('toast.hideChanges') : t('toast.viewChanges')}</span>
                </button>
              ) : null}
              {developerMode && showDiff && feedback.memoryDiff?.changes?.length ? (
                <div className="mt-3 rounded-md border border-black/10 bg-white/55 p-3 text-xs text-slate-800 dark:border-white/10 dark:bg-slate-950/50 dark:text-slate-100">
                  <div className="space-y-2">
                    {(feedback.memoryDiff?.changes ?? []).map((change, index) => (
                      <div key={`${change.scope}-${change.metric}-${change.target}-${index}`} className="font-mono leading-5">
                        {formatMemoryDiffChange(change, locale)}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function readInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
}

function readInitialAccentTheme(): AccentTheme {
  if (typeof window === 'undefined') return DEFAULT_ACCENT_THEME;
  const stored = window.localStorage.getItem(ACCENT_THEME_STORAGE_KEY);
  return isAccentTheme(stored) ? stored : DEFAULT_ACCENT_THEME;
}

function formatMemoryDiffChange(change: MemoryDiffChange, locale: 'zh' | 'en'): string {
  const target = change.target;
  if (change.metric === 'saved') {
    return locale === 'zh'
      ? `${target}: 收藏 ${formatValue(change.before)} -> ${formatValue(change.after)}`
      : `${target}: saved ${formatValue(change.before)} -> ${formatValue(change.after)}`;
  }
  if (change.metric === 'saved_category') {
    return locale === 'zh'
      ? `${target}: 文件夹 ${formatValue(change.before)} -> ${formatValue(change.after)}`
      : `${target}: folder ${formatValue(change.before)} -> ${formatValue(change.after)}`;
  }
  if (change.metric === 'user_affinity') {
    return locale === 'zh'
      ? `entity affinity: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`
      : `entity affinity: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`;
  }
  if (change.metric === 'user_interest') {
    return locale === 'zh'
      ? `topic interest: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`
      : `topic interest: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`;
  }
  if (change.metric === 'quality_score') {
    return locale === 'zh'
      ? `source quality: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`
      : `source quality: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`;
  }
  return locale === 'zh'
    ? `source weight: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`
    : `source weight: ${target} ${formatDelta(change.delta)} (${formatValue(change.before)} -> ${formatValue(change.after)})`;
}

function formatDelta(delta: number | undefined): string {
  if (delta === undefined) return '';
  return delta > 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2);
}

function formatValue(value: string | number | boolean | undefined): string {
  if (value === undefined) return '-';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return value.toFixed(2);
  return value;
}
