import { BrainCircuit, Gauge, Languages, Newspaper } from 'lucide-react';
import type { ReactNode } from 'react';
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

export default function Layout({ currentPage, onPageChange, feedback, commandBar, children }: LayoutProps): JSX.Element {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="fixed inset-0 pointer-events-none bg-[linear-gradient(rgba(148,163,184,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.04)_1px,transparent_1px)] bg-[size:32px_32px]" />

      <nav className="sticky top-0 z-50 border-b border-gray-800 bg-gray-950/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-3 sm:px-6">
          <div className="min-w-0">
            <div className="truncate text-base font-semibold tracking-wide text-white">{t('app.name')}</div>
            <div className="hidden text-[11px] uppercase tracking-[0.2em] text-cyan-500/80 sm:block">{t('app.subtitle')}</div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex gap-1 rounded-lg border border-gray-800 bg-gray-900/70 p-1">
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
                        ? 'bg-cyan-500/15 text-cyan-100'
                        : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                    }`}
                  >
                    {tab.icon}
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-gray-800 bg-gray-900/70 p-1">
              <Languages className="ml-2 hidden h-4 w-4 text-gray-500 sm:block" aria-hidden="true" />
              {(['zh', 'en'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={(): void => setLocale(item)}
                  aria-label={t('language.toggle')}
                  title={item === 'zh' ? t('language.zh') : t('language.en')}
                  className={`rounded-md px-2 py-2 text-xs font-semibold transition sm:px-3 ${
                    locale === item
                      ? 'bg-cyan-500/15 text-cyan-100'
                      : 'text-gray-500 hover:bg-gray-800 hover:text-gray-200'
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
        <div className="sticky top-14 z-40 border-b border-gray-900 bg-gray-950/85 backdrop-blur">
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
        <div className={`fixed bottom-6 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border px-4 py-3 text-sm font-medium shadow-2xl shadow-black/40 animate-fade-in ${
          feedback.type === 'success'
            ? 'border-green-500/40 bg-green-950/95 text-green-100'
            : feedback.type === 'error'
              ? 'border-red-500/40 bg-red-950/95 text-red-100'
              : 'border-cyan-500/40 bg-cyan-950/95 text-cyan-100'
        }`}>
          {feedback.message}
        </div>
      )}
    </div>
  );
}
