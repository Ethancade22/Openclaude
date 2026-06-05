import { ExternalLink, Gauge, Sparkles } from 'lucide-react';
import type { ContentItem, DismissReason, FeedbackRating, Recommendation } from '@openclaude/shared';
import { useEffect, useRef, useState } from 'react';
import FeedbackBar from './FeedbackBar';
import ResolvedEvidencePanel from './ResolvedEvidencePanel';
import SaveFolderDialog from './SaveFolderDialog';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface FeedCardProps {
  recommendation: Recommendation;
  content?: ContentItem;
  onFeedback: (
    recommendationId: string,
    contentId: string,
    rating: FeedbackRating,
    dismissReason?: DismissReason,
  ) => Promise<boolean>;
  onSave: (recommendationId: string, contentId: string, folder: string) => Promise<boolean>;
  onOpen: (recommendationId: string, contentId: string) => Promise<void>;
  onToggleStyle: () => void;
  developerMode: boolean;
  savedFolders?: string[];
  saved?: boolean;
}

export default function FeedCard({
  recommendation,
  content,
  onFeedback,
  onSave,
  onOpen,
  onToggleStyle,
  developerMode,
  savedFolders = [],
  saved = false,
}: FeedCardProps): JSX.Element {
  const { t } = useI18n();
  const cardRef = useRef<HTMLElement>(null);
  const dwellStartRef = useRef<number>(0);
  const dwellAccumRef = useRef<number>(0);
  const markerTimerRef = useRef<number | null>(null);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [locallySaved, setLocallySaved] = useState(false);
  const [marker, setMarker] = useState<string | null>(null);
  const savedState = saved || locallySaved;

  useEffect(() => () => {
    if (markerTimerRef.current !== null) {
      window.clearTimeout(markerTimerRef.current);
    }
  }, []);

  // Track visible dwell time via IntersectionObserver
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          dwellStartRef.current = Date.now();
        } else if (dwellStartRef.current > 0) {
          dwellAccumRef.current += Date.now() - dwellStartRef.current;
          dwellStartRef.current = 0;
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      // On unmount, report accumulated dwell time if > 5s
      const total = dwellAccumRef.current + (dwellStartRef.current > 0 ? Date.now() - dwellStartRef.current : 0);
      if (total > 5000) {
        const sec = Math.round(total / 1000);
        // Fire-and-forget: record dwell time as a weak 'view' signal
        fetch('/api/actions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recommendationId: recommendation.id,
            contentId: recommendation.contentId,
            action: 'view',
            readDurationSec: sec,
          }),
        }).catch(() => { /* dwell time reporting is best-effort */ });
      }
    };
  }, [recommendation.id, recommendation.contentId]);
  const showMarker = (message: string): void => {
    if (developerMode) return;
    if (markerTimerRef.current !== null) {
      window.clearTimeout(markerTimerRef.current);
    }
    setMarker(message);
    markerTimerRef.current = window.setTimeout(() => {
      setMarker(null);
      markerTimerRef.current = null;
    }, 3000);
  };

  const handleSave = async (folder: string): Promise<void> => {
    const ok = await onSave(id, contentId, folder);
    if (!ok) return;
    setLocallySaved(true);
    showMarker(t('feedback.saved'));
  };

  const handleFeedback = async (rating: FeedbackRating, dismissReason?: DismissReason): Promise<void> => {
    const ok = await onFeedback(id, contentId, rating, dismissReason);
    if (ok && (rating === 'positive' || rating === 'negative')) {
      showMarker(t('feedback.remembered'));
    }
  };

  const { id, contentId, score, personalReason, expertReason, activeStyle, hasFeedback } = recommendation;
  const title = content?.title ?? t('feed.untitled');
  const url = content?.url ?? '#';
  const scorePercent = Math.round(score * 100);
  const reasonText = activeStyle === 'personal' ? personalReason : expertReason;
  const reasonLabel = activeStyle === 'personal' ? t('feed.personal') : t('feed.expert');
  const altLabel = activeStyle === 'personal' ? t('feed.expert') : t('feed.personal');
  const sourceLabel = content?.meta?.author ?? content?.sourceId ?? t('feed.unknownSource');

  return (
    <article ref={cardRef} className={`group rounded-lg border bg-[var(--oc-surface)] p-3 shadow-[var(--oc-shadow)] transition duration-200 ${
      hasFeedback ? 'border-[var(--oc-border)] opacity-75' : 'border-[var(--oc-border)] hover:border-cyan-500/45'
    }`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-[var(--oc-muted)]">
            <span className="max-w-[14rem] truncate rounded bg-[var(--oc-chip)] px-2 py-0.5 text-[var(--oc-muted-strong)]">{sourceLabel}</span>
            {content?.meta?.publishedAt && <span className="whitespace-nowrap">{formatTimeAgo(content.meta.publishedAt, t)}</span>}
            {content?.meta?.readingTimeMin && <span className="whitespace-nowrap">{t('time.minRead', { count: content.meta.readingTimeMin })}</span>}
          </div>

          <h2 className="mt-2 line-clamp-2 text-base font-semibold leading-snug text-[var(--oc-text)]">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(): void => { void onOpen(id, contentId); }}
              className="inline-flex items-start gap-2 transition hover:text-cyan-700 dark:hover:text-cyan-200"
            >
              <span>{title}</span>
              <ExternalLink className="mt-0.5 h-3.5 w-3.5 flex-none text-[var(--oc-muted)] group-hover:text-cyan-500" aria-hidden="true" />
            </a>
          </h2>

          {content?.summary && (
            <p className={`mt-2 text-[var(--oc-text-soft)] ${
              developerMode ? 'line-clamp-2 text-xs leading-5' : 'line-clamp-4 text-sm leading-6'
            }`}>{content.summary}</p>
          )}

          {content?.entities && content.entities.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {content.entities.slice(0, 3).map((entity) => (
                <span key={`${entity.name}-${entity.type}`} className="rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-2 py-0.5 text-[11px] text-[var(--oc-muted-strong)]">
                  {entity.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {developerMode && (
          <div className="w-[82px] shrink-0 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] p-2">
            <div className="flex items-center gap-1 text-[10px] text-[var(--oc-muted)]">
              <Gauge className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              {t('feed.relevance')}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--oc-text)]">{scorePercent}%</div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--oc-border)]">
              <div className="h-full rounded-full bg-cyan-500 dark:bg-cyan-400" style={{ width: `${scorePercent}%` }} />
            </div>
          </div>
        )}
      </div>

      {developerMode && (
        <div className="mt-3 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
              activeStyle === 'personal'
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-200'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-200'
            }`}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {reasonLabel}
            </span>
            <button
              type="button"
              onClick={onToggleStyle}
              className="text-xs font-medium text-cyan-700 transition hover:text-cyan-900 dark:text-cyan-300 dark:hover:text-cyan-100"
            >
              {t('feed.switchTo', { style: altLabel })}
            </button>
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--oc-text-soft)]">{reasonText}</p>
        </div>
      )}

      {developerMode && (
        <div className="mt-3">
          <ResolvedEvidencePanel recommendation={recommendation} compact />
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="relative">
          <FeedbackBar
            disabled={hasFeedback}
            saved={savedState}
            onSave={(): void => setFolderDialogOpen(true)}
            onFeedback={(rating, dismissReason): void => void handleFeedback(rating, dismissReason)}
          />
          <SaveFolderDialog
            open={folderDialogOpen}
            folders={savedFolders}
            onSelect={(folder): void => { setFolderDialogOpen(false); void handleSave(folder); }}
            onClose={(): void => setFolderDialogOpen(false)}
          />
        </div>
        {marker && !developerMode ? (
          <span className="shrink-0 rounded-md bg-[var(--oc-accent-soft)] px-2 py-1 text-xs font-semibold text-[var(--oc-accent-strong)]">
            {marker}
          </span>
        ) : null}
        {hasFeedback && !marker && <span className="shrink-0 text-xs text-[var(--oc-muted)]">{t('feed.feedbackRecorded')}</span>}
      </div>
    </article>
  );
}

function formatTimeAgo(dateStr: string, t: (key: MessageKey, params?: Record<string, string | number>) => string): string {
  const then = new Date(dateStr).getTime();
  if (Number.isNaN(then)) return dateStr;
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 60) return t('time.justNow');
  if (diffSec < 3600) return t('time.minutesAgo', { count: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t('time.hoursAgo', { count: Math.floor(diffSec / 3600) });
  if (diffSec < 604800) return t('time.daysAgo', { count: Math.floor(diffSec / 86400) });
  return new Date(dateStr).toLocaleDateString();
}
