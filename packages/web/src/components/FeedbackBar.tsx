import { Bookmark, Circle, CircleCheck, CircleMinus, X } from 'lucide-react';
import type { DismissReason, FeedbackRating } from '@openclaude/shared';
import { useState } from 'react';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface FeedbackBarProps {
  disabled?: boolean;
  onFeedback: (rating: FeedbackRating, dismissReason?: DismissReason) => void;
}

const dismissReasons: Array<{ value: DismissReason; labelKey: MessageKey; hintKey: MessageKey }> = [
  { value: 'already_know', labelKey: 'feedback.alreadyKnow', hintKey: 'feedback.alreadyKnowHint' },
  { value: 'not_interested', labelKey: 'feedback.notInterested', hintKey: 'feedback.notInterestedHint' },
  { value: 'bad_source', labelKey: 'feedback.badSource', hintKey: 'feedback.badSourceHint' },
  { value: 'temp_skip', labelKey: 'feedback.tempSkip', hintKey: 'feedback.tempSkipHint' },
];

export default function FeedbackBar({ disabled, onFeedback }: FeedbackBarProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        disabled={disabled}
        onClick={(): void => onFeedback('positive')}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-green-500/30 bg-green-500/10 px-2 text-xs font-medium text-green-700 transition hover:bg-green-500/20 disabled:opacity-40 dark:text-green-200"
      >
        <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {t('feedback.valuable')}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={(): void => onFeedback('neutral')}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-2 text-xs font-medium text-[var(--oc-text-soft)] transition hover:bg-[var(--oc-surface-strong)] disabled:opacity-40"
      >
        <Circle className="h-3.5 w-3.5" aria-hidden="true" />
        {t('feedback.neutral')}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={(): void => onFeedback('positive')}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 text-xs font-medium text-cyan-700 transition hover:bg-cyan-500/20 disabled:opacity-40 dark:text-cyan-200"
      >
        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
        {t('feedback.save')}
      </button>

      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={(): void => setOpen((value) => !value)}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 text-xs font-medium text-red-700 transition hover:bg-red-500/20 disabled:opacity-40 dark:text-red-200"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {t('feedback.dismiss')}
        </button>
        {open && (
          <div className="absolute bottom-full left-0 z-20 mb-2 w-56 overflow-hidden rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] shadow-2xl shadow-black/20">
            {dismissReasons.map((reason) => (
              <button
                key={reason.value}
                type="button"
                onClick={(): void => {
                  setOpen(false);
                  onFeedback('negative', reason.value);
                }}
                className="flex w-full items-start gap-2 px-3 py-2 text-left transition hover:bg-[var(--oc-surface-muted)]"
              >
                <CircleMinus className="mt-0.5 h-3.5 w-3.5 flex-none text-red-500 dark:text-red-300" aria-hidden="true" />
                <span>
                  <span className="block text-xs font-medium text-[var(--oc-text)]">{t(reason.labelKey)}</span>
                  <span className="block text-[11px] text-[var(--oc-muted)]">{t(reason.hintKey)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
