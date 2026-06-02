import { MousePointer, Trash2 } from 'lucide-react';
import type { ContentItem, EpisodicEntry } from '@openclaude/shared';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface TimelineListProps {
  actions: EpisodicEntry[];
  contents: Map<string, ContentItem>;
  onDelete?: (id: string) => void;
}

export default function TimelineList({ actions, contents, onDelete }: TimelineListProps): JSX.Element {
  const { t } = useI18n();

  if (actions.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-10 text-center text-sm text-gray-500">
        {t('timeline.empty')}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {actions.map((action) => {
        const content = contents.get(action.contentId);
        return (
          <div key={action.id} className="grid gap-3 rounded-lg border border-gray-800 bg-gray-900/70 p-3 transition hover:border-gray-700 md:grid-cols-[120px_1fr_auto]">
            <div>
              <div className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${actionClass(action.action)}`}>
                <MousePointer className="h-3.5 w-3.5" aria-hidden="true" />
                {actionLabel(action.action, t)}
              </div>
              <div className="mt-2 text-[11px] text-gray-500">{action.context.timeOfDay}</div>
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-gray-100">
                {content?.title ?? action.contentId}
              </div>
              <div className="mt-1 text-xs text-gray-500">
                {new Date(action.context.timestamp).toLocaleString()}
                {action.sourceTrace.recommendationId && (
                  <span className="ml-2 text-cyan-400/80">rec {action.sourceTrace.recommendationId.slice(0, 8)}</span>
                )}
              </div>
            </div>
            {onDelete && (
              <button
                type="button"
                onClick={(): void => onDelete(action.id)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-800 text-gray-500 transition hover:border-red-500/50 hover:text-red-300"
                title={t('timeline.delete')}
                aria-label={t('timeline.delete')}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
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

function actionClass(action: string): string {
  switch (action) {
    case 'save': return 'border border-green-500/30 bg-green-500/10 text-green-200';
    case 'read':
    case 'click':
      return 'border border-blue-500/30 bg-blue-500/10 text-blue-200';
    case 'dismiss':
    case 'skip':
      return 'border border-red-500/30 bg-red-500/10 text-red-200';
    default:
      return 'border border-gray-700 bg-gray-800 text-gray-300';
  }
}
