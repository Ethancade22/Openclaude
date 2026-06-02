import { ExternalLink, Gauge, Sparkles } from 'lucide-react';
import type { ContentItem, DismissReason, FeedbackRating, Recommendation } from '@openclaude/shared';
import FeedbackBar from './FeedbackBar';
import ResolvedEvidencePanel from './ResolvedEvidencePanel';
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
  ) => void;
  onOpen: (recommendationId: string, contentId: string) => void;
  onToggleStyle: () => void;
}

export default function FeedCard({
  recommendation,
  content,
  onFeedback,
  onOpen,
  onToggleStyle,
}: FeedCardProps): JSX.Element {
  const { t } = useI18n();
  const { id, contentId, score, personalReason, expertReason, activeStyle, hasFeedback } = recommendation;
  const title = content?.title ?? t('feed.untitled');
  const url = content?.url ?? '#';
  const scorePercent = Math.round(score * 100);
  const reasonText = activeStyle === 'personal' ? personalReason : expertReason;
  const reasonLabel = activeStyle === 'personal' ? t('feed.personal') : t('feed.expert');
  const altLabel = activeStyle === 'personal' ? t('feed.expert') : t('feed.personal');
  const sourceLabel = content?.meta?.author ?? content?.sourceId ?? t('feed.unknownSource');

  return (
    <article className={`group rounded-lg border bg-gray-900/90 p-4 shadow-xl shadow-black/10 transition duration-200 ${
      hasFeedback ? 'border-gray-800 opacity-70' : 'border-gray-800 hover:border-cyan-500/40 hover:bg-gray-900'
    }`}>
      <div className="grid gap-4 lg:grid-cols-[1fr_104px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
            <span className="rounded bg-gray-950 px-2 py-1">{sourceLabel}</span>
            {content?.meta?.publishedAt && <span>{formatTimeAgo(content.meta.publishedAt, t)}</span>}
            {content?.meta?.readingTimeMin && <span>{t('time.minRead', { count: content.meta.readingTimeMin })}</span>}
          </div>

          <h2 className="mt-3 text-lg font-semibold leading-snug text-white">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(): void => onOpen(id, contentId)}
              className="inline-flex items-start gap-2 transition hover:text-cyan-200"
            >
              <span>{title}</span>
              <ExternalLink className="mt-1 h-4 w-4 flex-none text-gray-600 group-hover:text-cyan-400" aria-hidden="true" />
            </a>
          </h2>

          {content?.summary && (
            <p className="mt-3 line-clamp-3 text-sm leading-6 text-gray-400">{content.summary}</p>
          )}

          {content?.entities && content.entities.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {content.entities.slice(0, 6).map((entity) => (
                <span key={`${entity.name}-${entity.type}`} className="rounded-md border border-gray-800 bg-gray-950 px-2 py-1 text-[11px] text-gray-400">
                  {entity.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-gray-800 bg-gray-950 p-3">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Gauge className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            {t('feed.relevance')}
          </div>
          <div className="mt-2 text-3xl font-semibold text-white">{scorePercent}%</div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-800">
            <div className="h-full rounded-full bg-cyan-400" style={{ width: `${scorePercent}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-gray-800 bg-gray-950/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
            activeStyle === 'personal'
              ? 'bg-purple-500/15 text-purple-200'
              : 'bg-amber-500/15 text-amber-200'
          }`}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {reasonLabel}
          </span>
          <button
            type="button"
            onClick={onToggleStyle}
            className="text-xs font-medium text-cyan-300 transition hover:text-cyan-100"
          >
            {t('feed.switchTo', { style: altLabel })}
          </button>
        </div>
        <p className="mt-2 text-sm leading-6 text-gray-300">{reasonText}</p>
      </div>

      <div className="mt-4">
        <ResolvedEvidencePanel recommendation={recommendation} />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <FeedbackBar
          disabled={hasFeedback}
          onFeedback={(rating, dismissReason): void => onFeedback(id, contentId, rating, dismissReason)}
        />
        {hasFeedback && <span className="text-xs text-gray-600">{t('feed.feedbackRecorded')}</span>}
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
