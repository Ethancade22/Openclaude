import type { TopicCluster } from '@openclaude/shared';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface TopicBarProps {
  topic: TopicCluster;
}

const trendStyles: Record<TopicCluster['trend'], {
  labelKey: MessageKey;
  bar: string;
  border: string;
  text: string;
  chip: string;
}> = {
  rising: {
    labelKey: 'topic.rising',
    bar: 'bg-green-400',
    border: 'border-green-500/40 hover:border-green-400/70',
    text: 'text-green-300',
    chip: 'bg-green-500/10 text-green-200 border-green-500/20',
  },
  new: {
    labelKey: 'topic.new',
    bar: 'bg-purple-400',
    border: 'border-purple-500/40 hover:border-purple-400/70',
    text: 'text-purple-300',
    chip: 'bg-purple-500/10 text-purple-200 border-purple-500/20',
  },
  stable: {
    labelKey: 'topic.stable',
    bar: 'bg-blue-400',
    border: 'border-blue-500/40 hover:border-blue-400/70',
    text: 'text-blue-300',
    chip: 'bg-blue-500/10 text-blue-200 border-blue-500/20',
  },
  declining: {
    labelKey: 'topic.declining',
    bar: 'bg-gray-400',
    border: 'border-gray-700 hover:border-gray-500',
    text: 'text-gray-300',
    chip: 'bg-gray-800 text-gray-300 border-gray-700',
  },
};

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

export default function TopicBar({ topic }: TopicBarProps): JSX.Element {
  const { t } = useI18n();
  const percent = clampPercent(topic.userInterest);
  const style = trendStyles[topic.trend];

  return (
    <article
      className={`
        rounded-xl border bg-gray-900/80 p-4 shadow-lg shadow-black/10
        transition-all duration-300 hover:-translate-y-0.5 ${style.border}
      `}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white">{topic.name}</h3>
          <p className="mt-1 text-xs text-gray-500">
            {t('topic.entitiesContents', { entities: topic.entityIds.length, contents: topic.contentIds.length })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${style.chip}`}>
            {t(style.labelKey)}
          </span>
          <span className={`text-sm font-bold tabular-nums ${style.text}`}>{percent}%</span>
        </div>
      </div>

      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-gray-800 ring-1 ring-white/5">
        <div
          className={`h-full origin-left rounded-full transition-all duration-700 ease-out ${style.bar}`}
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {topic.keywords.slice(0, 8).map((keyword) => (
          <span
            key={keyword}
            className="rounded-full border border-gray-700/80 bg-gray-800/70 px-2 py-0.5 text-[11px] text-gray-300"
          >
            {keyword}
          </span>
        ))}
      </div>
    </article>
  );
}
