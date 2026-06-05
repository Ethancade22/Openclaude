import type { SemanticEntity } from '@openclaude/shared';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface EntityTagProps {
  entity: SemanticEntity;
}

const typeLabelKey: Record<SemanticEntity['type'], MessageKey> = {
  person: 'entity.type.person',
  org: 'entity.type.org',
  tech: 'entity.type.tech',
  event: 'entity.type.event',
  concept: 'entity.type.concept',
  location: 'entity.type.location',
};

const typeStyles: Record<SemanticEntity['type'], {
  border: string;
  badge: string;
  bar: string;
}> = {
  person: {
    border: 'border-blue-500/50 hover:border-blue-400',
    badge: 'bg-blue-500/10 text-blue-200',
    bar: 'bg-blue-400',
  },
  org: {
    border: 'border-purple-500/50 hover:border-purple-400',
    badge: 'bg-purple-500/10 text-purple-200',
    bar: 'bg-purple-400',
  },
  tech: {
    border: 'border-green-500/50 hover:border-green-400',
    badge: 'bg-green-500/10 text-green-200',
    bar: 'bg-green-400',
  },
  event: {
    border: 'border-amber-500/50 hover:border-amber-400',
    badge: 'bg-amber-500/10 text-amber-200',
    bar: 'bg-amber-400',
  },
  concept: {
    border: 'border-pink-500/50 hover:border-pink-400',
    badge: 'bg-pink-500/10 text-pink-200',
    bar: 'bg-pink-400',
  },
  location: {
    border: 'border-cyan-500/50 hover:border-cyan-400',
    badge: 'bg-cyan-500/10 text-cyan-200',
    bar: 'bg-cyan-400',
  },
};

function affinityPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

export default function EntityTag({ entity }: EntityTagProps): JSX.Element {
  const { t } = useI18n();
  const percent = affinityPercent(entity.userAffinity);
  const style = typeStyles[entity.type];

  return (
    <article
      className={`
        min-w-0 rounded-xl border bg-gray-900/80 px-3 py-3
        transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.01]
        ${style.border}
      `}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-white">{entity.name}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${style.badge}`}>
          {t(typeLabelKey[entity.type])}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="w-9 text-right text-[11px] font-bold text-gray-300">{percent}%</span>
      </div>

      <div className="mt-2 text-[11px] text-gray-500">
        {t('entity.seen', { count: entity.frequency })}
      </div>
    </article>
  );
}
