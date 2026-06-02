import { useState } from 'react';
import type { Recommendation } from '@openclaude/shared';
import { useI18n } from '../i18n-context';

interface EvidencePanelProps {
  recommendation: Recommendation;
}

interface EvidenceSection {
  label: string;
  ids: string[];
  tone: 'blue' | 'green' | 'amber';
}

const toneClasses: Record<EvidenceSection['tone'], {
  border: string;
  bg: string;
  text: string;
  chip: string;
}> = {
  blue: {
    border: 'border-blue-500/30',
    bg: 'bg-blue-500/10',
    text: 'text-blue-200',
    chip: 'bg-blue-500/10 text-blue-200 border-blue-500/20',
  },
  green: {
    border: 'border-green-500/30',
    bg: 'bg-green-500/10',
    text: 'text-green-200',
    chip: 'bg-green-500/10 text-green-200 border-green-500/20',
  },
  amber: {
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/10',
    text: 'text-amber-200',
    chip: 'bg-amber-500/10 text-amber-200 border-amber-500/20',
  },
};

export default function EvidencePanel({ recommendation }: EvidencePanelProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  const sections: EvidenceSection[] = [
    {
      label: t('evidence.episodic'),
      ids: recommendation.evidence.episodicEntryIds,
      tone: 'blue',
    },
    {
      label: t('evidence.semantic'),
      ids: recommendation.evidence.semanticEntityIds,
      tone: 'green',
    },
    {
      label: t('evidence.generative'),
      ids: recommendation.evidence.generativeInsightIds,
      tone: 'amber',
    },
  ];
  const total = sections.reduce((sum, section) => sum + section.ids.length, 0);

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/60">
      <button
        type="button"
        onClick={(): void => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs text-gray-400 transition-colors hover:text-gray-200"
        aria-expanded={open}
      >
        <span className="font-medium">{t('evidence.chain')}</span>
        <span className="flex items-center gap-2">
          <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[11px] text-gray-300">
            {t('evidence.links', { count: total })}
          </span>
          <span>{open ? '▲' : '▼'}</span>
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-800 p-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {sections.map((section, index) => {
              const tone = toneClasses[section.tone];
              return (
                <div key={section.label} className="relative">
                  <div className={`rounded-lg border p-3 ${tone.border} ${tone.bg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${tone.text}`}>{section.label}</span>
                      <span className="rounded-full bg-gray-950/50 px-2 py-0.5 text-[11px] text-gray-300">
                        {section.ids.length}
                      </span>
                    </div>
                    {section.ids.length === 0 ? (
                      <p className="mt-3 text-xs text-gray-500">{t('evidence.noIds')}</p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {section.ids.slice(0, 6).map((id) => (
                          <span key={id} className={`rounded-full border px-2 py-0.5 text-[10px] font-mono ${tone.chip}`}>
                            {id.slice(0, 8)}
                          </span>
                        ))}
                        {section.ids.length > 6 && (
                          <span className="rounded-full border border-gray-700 bg-gray-800 px-2 py-0.5 text-[10px] text-gray-400">
                            +{section.ids.length - 6}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {index < sections.length - 1 && (
                    <div className="hidden md:block absolute -right-2 top-1/2 h-px w-4 bg-gray-700" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
