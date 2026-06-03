import { ChevronDown, ChevronRight, Database, Lightbulb, Network } from 'lucide-react';
import { useState } from 'react';
import type { Recommendation } from '@openclaude/shared';
import { getRecommendationEvidence, type EvidenceResponse } from '../api';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';
import InlineError from './InlineError';

interface ResolvedEvidencePanelProps {
  recommendation: Recommendation;
  compact?: boolean;
}

export default function ResolvedEvidencePanel({ recommendation, compact = false }: ResolvedEvidencePanelProps): JSX.Element {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [evidence, setEvidence] = useState<EvidenceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(): Promise<void> {
    const next = !open;
    setOpen(next);
    if (!next || evidence || loading) return;
    setLoading(true);
    setError(null);
    try {
      setEvidence(await getRecommendationEvidence(recommendation.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const rawCounts = recommendation.evidence;

  return (
    <div className="rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)]">
      <button
        type="button"
        onClick={(): void => void toggle()}
        className={`flex w-full items-center justify-between gap-3 text-left text-xs text-[var(--oc-text-soft)] transition hover:bg-[var(--oc-surface-strong)] ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2'}`}
      >
        <span className="inline-flex items-center gap-2">
          {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
          {t('evidence.chain')}
        </span>
        <span className="truncate text-[var(--oc-muted)]">
          {t('evidence.counts', {
            episodic: rawCounts.episodicEntryIds.length,
            semantic: rawCounts.semanticEntityIds.length,
            insight: rawCounts.generativeInsightIds.length,
          })}
        </span>
      </button>

      {open && (
        <div className={`space-y-3 border-t border-[var(--oc-border)] ${compact ? 'p-2.5' : 'p-3'}`}>
          {loading && <div className="text-xs text-[var(--oc-muted)]">{t('evidence.resolving')}</div>}
          {error && <InlineError message={error} />}
          {evidence && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              <EvidenceBlock
                icon={<Database className="h-4 w-4" />}
                title={t('evidence.episodic')}
                color="blue"
                items={evidence.evidence.episodic.map((entry) => `${actionLabel(entry.action, t)} · ${new Date(entry.context.timestamp).toLocaleString()}`)}
                empty={t('evidence.emptyEpisodic')}
              />
              <EvidenceBlock
                icon={<Network className="h-4 w-4" />}
                title={t('evidence.semantic')}
                color="green"
                items={evidence.evidence.semanticEntities.map((entity) => `${entity.name} (${Math.round(entity.userAffinity * 100)}%)`)}
                empty={t('evidence.emptySemantic')}
              />
              <EvidenceBlock
                icon={<Lightbulb className="h-4 w-4" />}
                title={t('evidence.generative')}
                color="amber"
                items={evidence.evidence.generativeInsights.map((insight) => insight.title)}
                empty={t('evidence.emptyGenerative')}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function actionLabel(
  action: string,
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): string {
  switch (action) {
    case 'save': return t('action.save');
    case 'read': return t('action.read');
    case 'click': return t('action.click');
    case 'dismiss': return t('action.dismiss');
    case 'skip': return t('action.skip');
    case 'view': return t('action.view');
    default: return action;
  }
}

function EvidenceBlock({
  icon,
  title,
  color,
  items,
  empty,
}: {
  icon: JSX.Element;
  title: string;
  color: 'blue' | 'green' | 'amber';
  items: string[];
  empty: string;
}): JSX.Element {
  const colors = {
    blue: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-200',
    green: 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-200',
    amber: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200',
  };

  return (
    <div className={`rounded-lg border p-3 ${colors[color]}`}>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
        {icon}
        {title}
      </div>
      {items.length === 0 ? (
        <div className="text-xs opacity-70">{empty}</div>
      ) : (
        <ul className="space-y-1">
          {items.slice(0, 5).map((item) => (
            <li key={item} className="truncate text-xs opacity-90">{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
