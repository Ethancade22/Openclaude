import { Newspaper } from 'lucide-react';
import type { AlgorithmPreferences, ContentItem, DismissReason, FeedbackRating, Recommendation } from '@openclaude/shared';
import CommandBar from '../components/CommandBar';
import FeedCard from '../components/FeedCard';
import Skeleton from '../components/Skeleton';
import { useI18n } from '../i18n-context';

interface FeedPageProps {
  recommendations: Recommendation[];
  contents: Map<string, ContentItem>;
  loading: boolean;
  onFeedback: (
    recommendationId: string,
    contentId: string,
    rating: FeedbackRating,
    dismissReason?: DismissReason,
  ) => void;
  onOpen: (recommendationId: string, contentId: string) => void;
  onToggleStyle: (id: string) => void;
  algorithmPreferences: AlgorithmPreferences;
}

export default function FeedPage({
  recommendations,
  contents,
  loading,
  onFeedback,
  onOpen,
  onToggleStyle,
  algorithmPreferences,
}: FeedPageProps): JSX.Element {
  const { locale, t } = useI18n();

  if (loading && recommendations.length === 0) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Skeleton rows={3} />
      </div>
    );
  }

  if (recommendations.length === 0) {
    return (
      <div className="animate-fade-in">
        <CommandBar
          title={t('feed.title')}
          subtitle={t('feed.subtitle.empty')}
        metrics={[
          { label: t('metric.recs'), value: 0 },
          { label: t('metric.memory'), value: 'idle' },
          { label: t('metric.algorithm'), value: algorithmModeLabel(algorithmPreferences.mode, locale) },
        ]}
        />
        <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-4 py-20 text-center">
          <Newspaper className="h-12 w-12 text-[var(--oc-muted)]" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-[var(--oc-text)]">{t('feed.empty.title')}</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-[var(--oc-muted-strong)]">
            {t('feed.empty.body')}
          </p>
        </div>
      </div>
    );
  }

  const responded = recommendations.filter((rec) => rec.hasFeedback).length;

  return (
    <div className="space-y-4 animate-fade-in">
      <CommandBar
        title={t('feed.title')}
        subtitle={t('feed.subtitle.ready')}
        metrics={[
          { label: t('metric.recs'), value: recommendations.length },
          { label: t('metric.responded'), value: responded },
          { label: t('metric.hydrated'), value: contents.size },
          { label: t('metric.algorithm'), value: algorithmModeLabel(algorithmPreferences.mode, locale) },
          { label: t('metric.window'), value: t('algorithm.windowValue', { hours: algorithmPreferences.freshnessWindowHours }) },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        {recommendations.map((rec) => (
          <FeedCard
            key={rec.id}
            recommendation={rec}
            content={contents.get(rec.contentId)}
            onFeedback={onFeedback}
            onOpen={onOpen}
            onToggleStyle={(): void => onToggleStyle(rec.id)}
          />
        ))}
      </div>
    </div>
  );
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
