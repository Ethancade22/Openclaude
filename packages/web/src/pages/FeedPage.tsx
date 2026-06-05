import { ChevronLeft, ChevronRight, Compass, Loader2, Newspaper, Plus, RefreshCw, Settings, Target } from 'lucide-react';
import type { AlgorithmPreferences, ContentItem, DismissReason, FeedbackRating, Recommendation, UserFeedView } from '@openclaude/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActionContentDraft,
  ActionTarget,
  AIHOTDailyResponse,
  AIHOTDailySection,
} from '../api';
import { getAIHOTDaily } from '../api';
import FeedbackBar from '../components/FeedbackBar';
import FeedCard from '../components/FeedCard';
import SaveFolderDialog from '../components/SaveFolderDialog';
import Skeleton from '../components/Skeleton';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

const FEED_BATCH_SIZE = 10;

interface FeedPageProps {
  recommendations: Recommendation[];
  contents: Map<string, ContentItem>;
  loading: boolean;
  feedView: UserFeedView;
  onFeedViewChange: (view: UserFeedView) => void;
  onFeedback: (
    target: ActionTarget,
    rating: FeedbackRating,
    dismissReason?: DismissReason,
  ) => Promise<boolean>;
  onSave: (target: ActionTarget, folder: string) => Promise<boolean>;
  onOpen: (target: ActionTarget) => Promise<void>;
  onToggleStyle: (id: string) => void;
  onLoadMoreView: (view: UserFeedView) => Promise<void>;
  algorithmPreferences: AlgorithmPreferences;
  developerMode: boolean;
  savedFolders?: string[];
  savedUrls?: string[];
  onNavigateToControl?: () => void;
}

export default function FeedPage({
  recommendations,
  contents,
  loading,
  feedView,
  onFeedViewChange,
  onFeedback,
  onSave,
  onOpen,
  onToggleStyle,
  onLoadMoreView,
  algorithmPreferences,
  developerMode,
  savedFolders = [],
  savedUrls = [],
  onNavigateToControl,
}: FeedPageProps): JSX.Element {
  const { locale, t } = useI18n();
  const [batchIndex, setBatchIndex] = useState(0);

  const langFilteredRecommendations = recommendations.filter((rec) => {
    const content = contents.get(rec.contentId);
    if (!content?.meta?.language) return true;
    return content.meta.language === locale;
  });
  const recommendationKey = langFilteredRecommendations.map((rec) => rec.id).join('|');
  const isBatchView = !developerMode && (feedView === 'fit' || feedView === 'explore');
  const batchCount = Math.max(1, Math.ceil(langFilteredRecommendations.length / FEED_BATCH_SIZE));
  const visibleRecommendations = isBatchView
    ? getRecommendationBatch(langFilteredRecommendations, batchIndex, FEED_BATCH_SIZE)
    : langFilteredRecommendations;

  useEffect(() => {
    setBatchIndex(0);
  }, [feedView, recommendationKey]);

  if (feedView === 'briefing') {
    return (
      <div className="animate-fade-in">
        <div className="sticky top-14 z-30 -mx-4 space-y-4 bg-[var(--oc-bg)] px-4 pb-3 pt-1">
          {developerMode && (
            <FeedHeader
              recommendations={langFilteredRecommendations.length}
              responded={langFilteredRecommendations.filter((rec) => rec.hasFeedback).length}
              hydrated={contents.size}
              algorithmPreferences={algorithmPreferences}
              onNavigateToControl={onNavigateToControl}
            />
          )}
          <UserFeedTabs activeView={feedView} loading={loading} onChange={onFeedViewChange} />
        </div>
        <div className="mt-4">
          <DailyBriefing
            savedFolders={savedFolders}
            savedUrls={savedUrls}
            onFeedback={onFeedback}
            onSave={onSave}
            onOpen={onOpen}
          />
        </div>
      </div>
    );
  }

  if (loading && langFilteredRecommendations.length === 0) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="sticky top-14 z-30 -mx-4 space-y-4 bg-[var(--oc-bg)] px-4 pb-3 pt-1">
          {developerMode && (
            <FeedHeader
              recommendations={0}
              responded={0}
              hydrated={contents.size}
              algorithmPreferences={algorithmPreferences}
              onNavigateToControl={onNavigateToControl}
            />
          )}
          <UserFeedTabs activeView={feedView} loading={loading} onChange={onFeedViewChange} />
        </div>
        <Skeleton rows={3} />
      </div>
    );
  }

  if (langFilteredRecommendations.length === 0) {
    return (
      <div className="animate-fade-in">
        <div className="sticky top-14 z-30 -mx-4 space-y-4 bg-[var(--oc-bg)] px-4 pb-3 pt-1">
          {developerMode && (
            <FeedHeader
              recommendations={0}
              responded={0}
              hydrated={contents.size}
              algorithmPreferences={algorithmPreferences}
              onNavigateToControl={onNavigateToControl}
            />
          )}
          <UserFeedTabs activeView={feedView} loading={loading} onChange={onFeedViewChange} />
        </div>
        <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-4 py-20 text-center">
          <Newspaper className="h-12 w-12 text-[var(--oc-muted)]" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-[var(--oc-text)]">{t('feed.empty.title')}</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-[var(--oc-muted-strong)]">
            {t('feed.empty.body')}
          </p>
        </div>
      </div>
    );
  }

  const responded = langFilteredRecommendations.filter((rec) => rec.hasFeedback).length;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="sticky top-14 z-30 -mx-4 space-y-4 bg-[var(--oc-bg)] px-4 pb-3 pt-1">
        {developerMode && (
          <FeedHeader
            recommendations={langFilteredRecommendations.length}
            responded={responded}
            hydrated={contents.size}
            algorithmPreferences={algorithmPreferences}
            onNavigateToControl={onNavigateToControl}
          />
        )}
        <UserFeedTabs activeView={feedView} loading={loading} onChange={onFeedViewChange} />
      </div>

      {isBatchView && (
        <UserFeedActionBar
          feedView={feedView}
          loading={loading}
          batchIndex={batchIndex}
          batchCount={batchCount}
          canShuffle={langFilteredRecommendations.length > FEED_BATCH_SIZE}
          onShuffle={(): void => setBatchIndex((prev) => (prev + 1) % batchCount)}
          onLoadMore={(): Promise<void> => onLoadMoreView(feedView)}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        {visibleRecommendations.map((rec) => {
          const content = contents.get(rec.contentId);
          const isSaved = content ? savedUrls.includes(content.url) : false;
          return (
            <FeedCard
              key={rec.id}
              recommendation={rec}
              content={content}
              onFeedback={(recommendationId, contentId, rating, dismissReason): Promise<boolean> => onFeedback({ recommendationId, contentId }, rating, dismissReason)}
              onSave={(recommendationId, contentId, folder): Promise<boolean> => onSave({ recommendationId, contentId }, folder)}
              onOpen={(recommendationId, contentId): Promise<void> => onOpen({ recommendationId, contentId })}
              onToggleStyle={(): void => onToggleStyle(rec.id)}
              developerMode={developerMode}
              savedFolders={savedFolders}
              saved={isSaved}
            />
          );
        })}
      </div>
    </div>
  );
}

function FeedHeader({
  recommendations,
  responded,
  hydrated,
  algorithmPreferences,
  onNavigateToControl,
}: {
  recommendations: number;
  responded: number;
  hydrated: number;
  algorithmPreferences: AlgorithmPreferences;
  onNavigateToControl?: () => void;
}): JSX.Element {
  const { locale, t } = useI18n();
  return (
    <header className="rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <p className="min-w-0 text-sm text-[var(--oc-muted-strong)]">{t('feed.subtitle.ready')}</p>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            {[
              { label: t('metric.recs'), value: recommendations },
              { label: t('metric.responded'), value: responded },
              { label: t('metric.hydrated'), value: hydrated },
              { label: t('metric.algorithm'), value: algorithmModeLabel(algorithmPreferences.mode, locale) },
              { label: t('metric.window'), value: t('algorithm.windowValue', { hours: algorithmPreferences.freshnessWindowHours }) },
            ].map((metric) => (
              <div key={metric.label} className="rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-3 py-2">
                <div className="text-[11px] uppercase text-[var(--oc-muted)]">{metric.label}</div>
                <div className="text-sm font-semibold text-[var(--oc-text)]">{metric.value}</div>
              </div>
            ))}
          </div>
          {onNavigateToControl && (
            <button
              type="button"
              onClick={onNavigateToControl}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-3 py-2 text-sm font-medium text-[var(--oc-text-soft)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              {locale === 'zh' ? '调参面板' : 'Tuning'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

function DailyBriefing({
  savedFolders,
  savedUrls,
  onFeedback,
  onSave,
  onOpen,
}: {
  savedFolders: string[];
  savedUrls: string[];
  onFeedback: FeedPageProps['onFeedback'];
  onSave: FeedPageProps['onSave'];
  onOpen: FeedPageProps['onOpen'];
}): JSX.Element {
  const { t } = useI18n();
  const today = getTodayDateString();
  const [daily, setDaily] = useState<AIHOTDailyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [activeSection, setActiveSection] = useState<string>('');

  const loadDaily = useCallback(async (date?: string) => {
    setLoading(true);
    try {
      const data = await getAIHOTDaily(date || undefined);
      setDaily(data);
      setActiveSection('');
    } catch {
      setDaily(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDaily(selectedDate);
  }, [loadDaily, selectedDate]);

  const navigateDate = (delta: number): void => {
    const base = daily?.date ?? selectedDate ?? today;
    const next = new Date(base);
    next.setDate(next.getDate() + delta);
    setSelectedDate(next.toISOString().slice(0, 10));
  };

  const refreshToday = (): void => {
    if (selectedDate === today) {
      void loadDaily(today);
      return;
    }
    setSelectedDate(today);
  };

  const totalArticles = daily
    ? daily.sections.reduce((sum, section) => sum + section.items.length, 0) + daily.flashes.length
    : 0;
  const sections = daily?.sections ?? [];
  const filteredSections = activeSection
    ? sections.filter((section) => section.label === activeSection)
    : sections;

  if (loading) {
    return <Skeleton rows={5} />;
  }

  if (!daily) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-4 py-20 text-center">
        <Newspaper className="h-12 w-12 text-[var(--oc-muted)]" aria-hidden="true" />
        <h2 className="mt-4 text-lg font-semibold text-[var(--oc-text)]">{t('daily.noResults')}</h2>
        <button
          type="button"
          onClick={refreshToday}
          disabled={loading}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-sm font-semibold text-cyan-700 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:text-cyan-100"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
          {t('daily.refreshToday')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg bg-[var(--oc-surface)] p-3 shadow-[var(--oc-shadow)]">
        <button
          type="button"
          onClick={(): void => navigateDate(-1)}
          className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]"
        >
          <ChevronLeft className="h-4 w-4" />
          {t('daily.prev')}
        </button>
        <div className="text-center">
          <div className="text-base font-semibold text-[var(--oc-text)]">{daily.date}</div>
          <div className="text-xs text-[var(--oc-muted-strong)]">{t('daily.articles', { count: totalArticles })}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshToday}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)] disabled:pointer-events-none disabled:opacity-30"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            {t('daily.refreshToday')}
          </button>
          <button
            type="button"
            onClick={(): void => navigateDate(1)}
            disabled={daily.date === today}
            className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)] disabled:pointer-events-none disabled:opacity-30"
          >
            {t('daily.next')}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={(): void => setActiveSection('')}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            !activeSection
              ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
              : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
          }`}
        >
          {t('daily.all')}
        </button>
        {sections.map((section) => (
          <button
            key={section.label}
            type="button"
            onClick={(): void => setActiveSection(activeSection === section.label ? '' : section.label)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
              activeSection === section.label
                ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
            }`}
          >
            {getCategoryLabel(section.label, t)} ({section.items.length})
          </button>
        ))}
      </div>

      {daily.lead && (
        <div className="rounded-lg bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
          <h2 className="text-base font-semibold text-[var(--oc-text)]">{daily.lead.title}</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--oc-text-soft)]">{daily.lead.leadParagraph}</p>
        </div>
      )}

      {filteredSections.map((section) => (
        <section key={section.label}>
          <h3 className="mb-2 text-sm font-semibold text-[var(--oc-muted-strong)]">
            {getCategoryLabel(section.label, t)}
          </h3>
          <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
            {section.items.map((item, index) => {
              const draft = toDailyDraft(item, section.label, daily.generatedAt);
              return (
                <DraftArticleCard
                  key={`${section.label}-${index}`}
                  draft={draft}
                  saved={savedUrls.includes(draft.url)}
                  savedFolders={savedFolders}
                  onFeedback={onFeedback}
                  onSave={onSave}
                  onOpen={onOpen}
                />
              );
            })}
          </div>
        </section>
      ))}

      {(!activeSection || activeSection === 'flash') && daily.flashes.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-[var(--oc-muted-strong)]">{t('daily.flashes')}</h3>
          <div className="grid grid-cols-1 gap-1.5 xl:grid-cols-2">
            {daily.flashes.map((flash, index) => (
              <a
                key={`flash-${index}`}
                href={flash.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 rounded-lg bg-[var(--oc-surface)] px-3 py-2 text-sm transition hover:bg-[var(--oc-surface-strong)]"
              >
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--oc-accent)]" />
                <span className="text-[var(--oc-text)]">{flash.title}</span>
                <span className="shrink-0 text-[11px] text-[var(--oc-muted)]">{flash.sourceName}</span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function DraftArticleCard({
  draft,
  saved,
  savedFolders,
  onFeedback,
  onSave,
  onOpen,
  badge,
}: {
  draft: ActionContentDraft;
  saved: boolean;
  savedFolders: string[];
  onFeedback: FeedPageProps['onFeedback'];
  onSave: FeedPageProps['onSave'];
  onOpen: FeedPageProps['onOpen'];
  badge?: string;
}): JSX.Element {
  const { t } = useI18n();
  const markerTimerRef = useRef<number | null>(null);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [locallySaved, setLocallySaved] = useState(false);
  const [rated, setRated] = useState<FeedbackRating | null>(null);
  const [marker, setMarker] = useState<string | null>(null);
  const savedState = saved || locallySaved;

  useEffect(() => () => {
    if (markerTimerRef.current !== null) {
      window.clearTimeout(markerTimerRef.current);
    }
  }, []);

  const showMarker = (message: string): void => {
    if (markerTimerRef.current !== null) {
      window.clearTimeout(markerTimerRef.current);
    }
    setMarker(message);
    markerTimerRef.current = window.setTimeout(() => {
      setMarker(null);
      markerTimerRef.current = null;
    }, 3000);
  };

  const target: ActionTarget = { contentDraft: draft };

  const handleSave = async (folder: string): Promise<void> => {
    const ok = await onSave(target, folder);
    if (!ok) return;
    setLocallySaved(true);
    showMarker(t('feedback.saved'));
  };

  const handleFeedback = async (rating: FeedbackRating, dismissReason?: DismissReason): Promise<void> => {
    const ok = await onFeedback(target, rating, dismissReason);
    if (!ok) return;
    setRated(rating);
    if (rating === 'positive' || rating === 'negative') {
      showMarker(t('feedback.remembered'));
    }
  };

  return (
    <article className="group rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] p-3 shadow-[var(--oc-shadow)] transition hover:border-[var(--oc-accent)]">
      <a
        href={draft.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(): void => { void onOpen(target); }}
        className="block"
      >
        <h4 className="text-sm font-semibold leading-5 text-[var(--oc-text)] group-hover:text-[var(--oc-accent-strong)]">
          {draft.title}
        </h4>
        <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[var(--oc-muted-strong)]">
          <span>{draft.sourceName}</span>
          {draft.publishedAt ? <span>{formatTimeAgo(draft.publishedAt, t)}</span> : null}
          {badge ? <span className="rounded bg-[var(--oc-chip)] px-1.5">{badge}</span> : null}
        </div>
        {draft.summary && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--oc-text-soft)]">{draft.summary}</p>
        )}
      </a>
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--oc-border)] pt-2">
        <div className="relative">
          <FeedbackBar
            disabled={rated !== null}
            saved={savedState}
            onSave={(): void => setFolderDialogOpen(true)}
            onFeedback={(rating, dismissReason): void => void handleFeedback(rating, dismissReason)}
          />
          <SaveFolderDialog
            open={folderDialogOpen}
            folders={savedFolders}
            onSelect={(folder): void => {
              setFolderDialogOpen(false);
              void handleSave(folder);
            }}
            onClose={(): void => setFolderDialogOpen(false)}
          />
        </div>
        {marker ? (
          <span className="shrink-0 rounded-md bg-[var(--oc-accent-soft)] px-2 py-1 text-xs font-semibold text-[var(--oc-accent-strong)]">
            {marker}
          </span>
        ) : rated ? (
          <span className="shrink-0 text-xs text-[var(--oc-muted)]">
            {t('feed.feedbackRecorded')}
          </span>
        ) : null}
      </div>
    </article>
  );
}

function UserFeedTabs({
  activeView,
  loading,
  onChange,
}: {
  activeView: UserFeedView;
  loading: boolean;
  onChange: (view: UserFeedView) => void;
}): JSX.Element {
  const { locale } = useI18n();
  const isZh = locale === 'zh';
  const items: Array<{ id: UserFeedView; label: string; hint: string; icon: JSX.Element }> = [
    {
      id: 'briefing',
      label: isZh ? 'AI日报' : 'AI Daily',
      hint: isZh ? 'AIHOT 每日精选' : 'AIHOT daily digest',
      icon: <Newspaper className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'fit',
      label: isZh ? '贴合我' : 'Fit me',
      hint: isZh ? '按偏好和记忆排序' : 'Ranked by your memory',
      icon: <Target className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'explore',
      label: isZh ? '探索' : 'Explore',
      hint: isZh ? '新来源和新主题' : 'New sources and themes',
      icon: <Compass className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="grid gap-2 rounded-lg bg-[var(--oc-surface-muted)] p-1 sm:grid-cols-3">
      {items.map((item) => {
        const active = item.id === activeView;
        return (
          <button
            key={item.id}
            type="button"
            disabled={loading && active}
            onClick={(): void => onChange(item.id)}
            className={`flex min-h-[58px] items-center gap-3 rounded-md px-3 py-2 text-left transition ${
              active
                ? 'bg-[var(--oc-surface)] text-[var(--oc-text)] shadow-[var(--oc-shadow)]'
                : 'text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface)] hover:text-[var(--oc-text)]'
            }`}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
              active ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]' : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)]'
            }`}>
              {loading && active ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : item.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{item.label}</span>
              <span className="block truncate text-xs text-[var(--oc-muted)]">{item.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function UserFeedActionBar({
  feedView,
  loading,
  batchIndex,
  batchCount,
  canShuffle,
  onShuffle,
  onLoadMore,
}: {
  feedView: UserFeedView;
  loading: boolean;
  batchIndex: number;
  batchCount: number;
  canShuffle: boolean;
  onShuffle: () => void;
  onLoadMore: () => Promise<void>;
}): JSX.Element {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh';
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] p-3 shadow-[var(--oc-shadow)] sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm text-[var(--oc-muted-strong)]">
        {feedView === 'fit'
          ? (isZh ? '按偏好排序的当前内容池' : 'Current local pool ranked by your memory')
          : (isZh ? '偏新来源与新主题的当前内容池' : 'Current local pool of newer sources and themes')}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-[var(--oc-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--oc-muted-strong)]">
          {batchCount > 1 ? `${batchIndex + 1}/${batchCount}` : '1/1'}
        </span>
        <button
          type="button"
          onClick={onShuffle}
          disabled={loading || !canShuffle}
          className="inline-flex items-center gap-2 rounded-md border border-[var(--oc-border-strong)] bg-[var(--oc-surface)] px-3 py-2 text-sm font-medium text-[var(--oc-text-soft)] transition hover:bg-[var(--oc-surface-muted)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {t('feed.shuffleBatch')}
        </button>
        <button
          type="button"
          onClick={(): void => { void onLoadMore(); }}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-sm font-semibold text-cyan-700 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:text-cyan-100"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          {t('feed.loadMore')}
        </button>
      </div>
    </div>
  );
}

function getRecommendationBatch<T>(items: T[], batchIndex: number, batchSize: number): T[] {
  const start = (batchIndex % Math.max(1, Math.ceil(items.length / batchSize))) * batchSize;
  return items.slice(start, start + batchSize);
}

function getCategoryLabel(
  label: string,
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): string {
  const lower = label.toLowerCase();
  if (lower.includes('model') || lower.includes('模型')) return t('daily.models');
  if (lower.includes('product') || lower.includes('产品')) return t('daily.products');
  if (lower.includes('industry') || lower.includes('行业')) return t('daily.industry');
  if (lower.includes('paper') || lower.includes('论文')) return t('daily.paper');
  if (lower.includes('tip') || lower.includes('技巧') || lower.includes('观点')) return t('daily.tip');
  return label;
}

function toDailyDraft(
  item: AIHOTDailySection['items'][number],
  sectionLabel: string,
  publishedAt: string,
): ActionContentDraft {
  return {
    title: item.title,
    url: item.sourceUrl,
    sourceId: 'aihot',
    sourceName: item.sourceName,
    summary: item.summary,
    publishedAt,
    categories: ['daily', sectionLabel],
  };
}

function algorithmModeLabel(mode: AlgorithmPreferences['mode'], locale: 'zh' | 'en'): string {
  const labels = {
    zh: {
      adjust: '调整算法',
      define: '定义算法',
      off: '禁用算法',
    },
    en: {
      adjust: 'Tune',
      define: 'Define',
      off: 'Off',
    },
  };
  return labels[locale][mode];
}

function formatTimeAgo(
  dateStr: string,
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): string {
  const then = new Date(dateStr).getTime();
  if (Number.isNaN(then)) return dateStr;
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 60) return t('time.justNow');
  if (diffSec < 3600) return t('time.minutesAgo', { count: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t('time.hoursAgo', { count: Math.floor(diffSec / 3600) });
  if (diffSec < 604800) return t('time.daysAgo', { count: Math.floor(diffSec / 86400) });
  return new Date(dateStr).toLocaleDateString();
}

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}
