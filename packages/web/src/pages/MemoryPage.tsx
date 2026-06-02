import { Brain, Clock3, Lightbulb, Network, Tags } from 'lucide-react';
import { useState } from 'react';
import type { ContentItem, EpisodicEntry, GenerativeInsight, SemanticEntity, TopicCluster } from '@openclaude/shared';
import type { MemoryGraphEdge, MemoryGraphNode, MemoryStatsResponse } from '../api';
import CommandBar from '../components/CommandBar';
import EntityTag from '../components/EntityTag';
import MemoryGraph from '../components/MemoryGraph';
import StatCard from '../components/StatCard';
import TimelineList from '../components/TimelineList';
import TopicBar from '../components/TopicBar';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

type MemoryTab = 'timeline' | 'graph' | 'topics' | 'insights';

interface MemoryPageProps {
  topics: TopicCluster[];
  entities: SemanticEntity[];
  recentActions: EpisodicEntry[];
  actionContents: Map<string, ContentItem>;
  insights: GenerativeInsight[];
  graph: { nodes: MemoryGraphNode[]; edges: MemoryGraphEdge[] };
  memoryStats: MemoryStatsResponse | null;
  onTopicChange: (id: string, userInterest: number) => void;
  onEntityChange: (id: string, userAffinity: number) => void;
  onDeleteEntry: (id: string) => void;
}

const tabs: Array<{ id: MemoryTab; labelKey: MessageKey; icon: JSX.Element }> = [
  { id: 'timeline', labelKey: 'memory.timeline', icon: <Clock3 className="h-4 w-4" /> },
  { id: 'graph', labelKey: 'memory.graph', icon: <Network className="h-4 w-4" /> },
  { id: 'topics', labelKey: 'memory.topics', icon: <Tags className="h-4 w-4" /> },
  { id: 'insights', labelKey: 'memory.insights', icon: <Lightbulb className="h-4 w-4" /> },
];

export default function MemoryPage({
  topics,
  entities,
  recentActions,
  actionContents,
  insights,
  graph,
  memoryStats,
  onTopicChange,
  onEntityChange,
  onDeleteEntry,
}: MemoryPageProps): JSX.Element {
  const [tab, setTab] = useState<MemoryTab>('timeline');
  const { t } = useI18n();

  return (
    <div className="space-y-4 animate-fade-in">
      <CommandBar
        title={t('memory.title')}
        subtitle={t('memory.subtitle')}
        metrics={[
          { label: t('metric.episodic'), value: memoryStats?.episodicCount ?? 0 },
          { label: t('metric.entities'), value: memoryStats?.semanticEntityCount ?? 0 },
          { label: t('metric.topics'), value: memoryStats?.topicCount ?? 0 },
          { label: t('metric.insights'), value: memoryStats?.generativeInsightCount ?? 0 },
        ]}
      />

      {memoryStats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label={t('metric.episodic')} value={memoryStats.episodicCount} color="blue" />
          <StatCard label={t('metric.entities')} value={memoryStats.semanticEntityCount} color="purple" />
          <StatCard label={t('metric.relations')} value={memoryStats.semanticRelationCount} color="amber" />
          <StatCard label={t('metric.topics')} value={memoryStats.topicCount} color="green" />
          <StatCard label={t('metric.insights')} value={memoryStats.generativeInsightCount} color="cyan" />
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-lg border border-gray-800 bg-gray-900/70 p-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={(): void => setTab(item.id)}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${
              tab === item.id
                ? 'bg-cyan-500/15 text-cyan-100'
                : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`}
          >
            {item.icon}
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      {tab === 'timeline' && (
        <TimelineList actions={recentActions} contents={actionContents} onDelete={onDeleteEntry} />
      )}

      {tab === 'graph' && <MemoryGraph nodes={graph.nodes} edges={graph.edges} />}

      {tab === 'topics' && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {topics.length === 0 ? (
            <EmptyState message={t('memory.emptyTopics')} />
          ) : topics.map((topic) => (
            <div key={topic.id} className="space-y-2">
              <TopicBar topic={topic} />
              <label className="block rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 text-xs text-gray-500">
                {t('memory.interest')} {Math.round(topic.userInterest * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={topic.userInterest}
                  onChange={(event): void => onTopicChange(topic.id, Number(event.target.value))}
                  className="mt-2 w-full accent-cyan-400"
                />
              </label>
            </div>
          ))}
        </div>
      )}

      {tab === 'insights' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {insights.length === 0 ? (
            <EmptyState message={t('memory.emptyInsights')} />
          ) : insights.map((insight) => (
            <article key={insight.id} className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
              <div className="flex items-center gap-2 text-xs text-amber-200">
                <Brain className="h-4 w-4" aria-hidden="true" />
                {insight.type}
              </div>
              <h3 className="mt-2 text-sm font-semibold text-white">{insight.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-400">{insight.content}</p>
              <div className="mt-3 text-xs text-gray-600">{t('memory.confidence', { value: Math.round(insight.confidence * 100) })}</div>
            </article>
          ))}
        </div>
      )}

      {tab === 'graph' && entities.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {entities.slice(0, 9).map((entity) => (
            <div key={entity.id} className="space-y-2">
              <EntityTag entity={entity} />
              <label className="block rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 text-xs text-gray-500">
                {t('memory.affinity')} {Math.round(entity.userAffinity * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={entity.userAffinity}
                  onChange={(event): void => onEntityChange(entity.id, Number(event.target.value))}
                  className="mt-2 w-full accent-green-400"
                />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ message }: { message: string }): JSX.Element {
  return (
    <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-10 text-center text-sm text-gray-500">
      {message}
    </div>
  );
}
