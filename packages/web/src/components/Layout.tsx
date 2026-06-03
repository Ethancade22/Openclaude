import { BrainCircuit, Gauge, Languages, Moon, Newspaper, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface FeedbackToast {
  message: string;
  type: 'success' | 'error' | 'info';
}

type Page = 'feed' | 'memory' | 'control';

interface LayoutProps {
  currentPage: Page;
  onPageChange: (page: Page) => void;
  feedback: FeedbackToast | null;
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

export default function Layout({ currentPage, onPageChange, feedback, commandBar, children }: LayoutProps): JSX.Element {
  const { locale, setLocale, t } = useI18n();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      theme === 'dark' ? '#020617' : '#f3f7fb',
    );
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="min-h-screen bg-[var(--oc-bg)] text-[var(--oc-text)]">
      <div className="pointer-events-none fixed inset-0 oc-grid" />

      <nav className="sticky top-0 z-50 border-b border-[var(--oc-border)] bg-[var(--oc-bg)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-3 sm:px-6">
          <div className="min-w-0">
            <div className="truncate text-base font-semibold tracking-wide text-[var(--oc-text)]">{t('app.name')}</div>
            <div className="hidden text-[11px] uppercase tracking-[0.2em] text-cyan-600/80 dark:text-cyan-500/80 sm:block">{t('app.subtitle')}</div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex gap-1 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] p-1">
              {tabs.map((tab) => {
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
                        ? 'bg-[var(--oc-accent-soft)] text-cyan-700 dark:text-cyan-100'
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
              onClick={(): void => setTheme(nextTheme)}
              aria-label={nextTheme === 'light' ? '切换到日间模式' : '切换到夜间模式'}
              title={nextTheme === 'light' ? '切换到日间模式' : '切换到夜间模式'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>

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
                      ? 'bg-[var(--oc-accent-soft)] text-cyan-700 dark:text-cyan-100'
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
        <div className="sticky top-14 z-40 border-b border-[var(--oc-border)] bg-[var(--oc-bg)] backdrop-blur">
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
        <div className={`fixed bottom-6 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border px-4 py-3 text-sm font-medium shadow-2xl shadow-black/25 animate-fade-in ${
          feedback.type === 'success'
            ? 'border-green-500/40 bg-green-50/95 text-green-800 dark:bg-green-950/95 dark:text-green-100'
            : feedback.type === 'error'
              ? 'border-red-500/40 bg-red-50/95 text-red-800 dark:bg-red-950/95 dark:text-red-100'
              : 'border-cyan-500/40 bg-cyan-50/95 text-cyan-800 dark:bg-cyan-950/95 dark:text-cyan-100'
        }`}>
          {feedback.message}
        </div>
      )}
    </div>
  );
}

function readInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
}
