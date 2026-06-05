import { BookMarked, Brain, Clock3, Eye, FileText, Lightbulb, Network, Tags } from 'lucide-react';
import { useState } from 'react';
import type { ContentItem, EpisodicEntry, GenerativeInsight, SemanticEntity, TopicCluster, UserArticleMemory, UserMemoryResponse, UserPreferenceProfile } from '@openclaude/shared';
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
  developerMode: boolean;
  userMemory: UserMemoryResponse | null;
  preferenceProfile: UserPreferenceProfile | null;
  onTopicChange: (id: string, userInterest: number) => void;
  onEntityChange: (id: string, userAffinity: number) => void;
  onDeleteEntry: (id: string) => void;
  onUnsaveArticle?: (url: string) => void;
  onMoveToFolder?: (url: string, folder: string) => void;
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
  developerMode,
  userMemory,
  preferenceProfile,
  onTopicChange,
  onEntityChange,
  onDeleteEntry,
  onUnsaveArticle,
  onMoveToFolder,
}: MemoryPageProps): JSX.Element {
  const [tab, setTab] = useState<MemoryTab>('timeline');
  const { t } = useI18n();

  if (!developerMode) {
    return (
      <UserMemoryLibrary
        userMemory={userMemory}
        preferenceProfile={preferenceProfile}
        insights={insights}
        onUnsave={onUnsaveArticle}
        onMoveToFolder={onMoveToFolder}
      />
    );
  }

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

function UserMemoryLibrary({
  userMemory,
  preferenceProfile,
  insights,
  onUnsave,
  onMoveToFolder,
}: {
  userMemory: UserMemoryResponse | null;
  preferenceProfile: UserPreferenceProfile | null;
  insights: GenerativeInsight[];
  onUnsave?: (url: string) => void;
  onMoveToFolder?: (url: string, folder: string) => void;
}): JSX.Element {
  const { locale } = useI18n();
  const isZh = locale === 'zh';
  const [activeTab, setActiveTab] = useState<'reading' | 'insights'>('reading');

  const profile = userMemory?.profile ?? preferenceProfile;
  const articles = userMemory?.articles ?? [];
  const savedArticles = userMemory?.savedArticles ?? [];
  const browsedArticles = articles.filter((article) => article.visitCount > 0 || !article.savedAt);

  const tabItems: Array<{ id: 'reading' | 'insights'; label: string; icon: JSX.Element }> = [
    { id: 'reading', label: isZh ? '我的阅读' : 'My Reading', icon: <BookMarked className="h-4 w-4" /> },
    { id: 'insights', label: isZh ? '系统洞察' : 'System Insights', icon: <Lightbulb className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Tab switcher */}
      <div className="grid gap-2 rounded-lg bg-[var(--oc-surface-muted)] p-1 sm:grid-cols-2">
        {tabItems.map((item) => {
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(): void => setActiveTab(item.id)}
              className={`flex min-h-[48px] items-center gap-3 rounded-md px-3 py-2 text-left transition ${
                active
                  ? 'bg-[var(--oc-surface)] text-[var(--oc-text)] shadow-[var(--oc-shadow)]'
                  : 'text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface)] hover:text-[var(--oc-text)]'
              }`}
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                active ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]' : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)]'
              }`}>
                {item.icon}
              </span>
              <span className="text-sm font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'reading' ? (
        <ReadingTab
          browsedArticles={browsedArticles}
          savedArticles={savedArticles}
          domains={userMemory?.domains.length ?? 0}
          onUnsave={onUnsave}
          onMoveToFolder={onMoveToFolder}
        />
      ) : (
        <InsightsTab
          profile={profile}
          insights={insights}
        />
      )}
    </div>
  );
}

function ReadingTab({
  browsedArticles,
  savedArticles,
  domains,
  onUnsave,
  onMoveToFolder,
}: {
  browsedArticles: UserArticleMemory[];
  savedArticles: UserArticleMemory[];
  domains: number;
  onUnsave?: (url: string) => void;
  onMoveToFolder?: (url: string, folder: string) => void;
}): JSX.Element {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh';
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());

  const allTopics = [...new Set(savedArticles.flatMap((a) => a.topics))].sort();

  const folderMap = new Map<string, UserArticleMemory[]>();
  for (const article of savedArticles) {
    const folder = article.savedCategory ?? (isZh ? '未分类' : 'Uncategorized');
    if (!folderMap.has(folder)) folderMap.set(folder, []);
    folderMap.get(folder)!.push(article);
  }

  const filteredSaved = savedArticles.filter((article) => {
    const matchesSearch = !searchQuery
      || article.title.toLowerCase().includes(searchQuery.toLowerCase())
      || (article.summary ?? '').toLowerCase().includes(searchQuery.toLowerCase())
      || article.topics.some((tp) => tp.toLowerCase().includes(searchQuery.toLowerCase()))
      || article.entities.some((en) => en.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesTopic = !activeTopic || article.topics.includes(activeTopic);
    const matchesFolder = !activeFolder || (article.savedCategory ?? (isZh ? '未分类' : 'Uncategorized')) === activeFolder;
    return matchesSearch && matchesTopic && matchesFolder;
  });

  const filteredFolderMap = new Map<string, UserArticleMemory[]>();
  for (const article of filteredSaved) {
    const folder = article.savedCategory ?? (isZh ? '未分类' : 'Uncategorized');
    if (!filteredFolderMap.has(folder)) filteredFolderMap.set(folder, []);
    filteredFolderMap.get(folder)!.push(article);
  }

  const filteredBrowsed = browsedArticles.filter((article) => {
    if (!searchQuery) return true;
    return article.title.toLowerCase().includes(searchQuery.toLowerCase())
      || (article.summary ?? '').toLowerCase().includes(searchQuery.toLowerCase());
  });

  const toggleFolder = (folder: string): void => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folder)) next.delete(folder);
      else next.add(folder);
      return next;
    });
  };

  return (
    <>
      <section className="grid gap-3 md:grid-cols-3">
        <UserMetric icon={<Eye className="h-4 w-4" />} label={isZh ? '浏览过' : 'Browsed'} value={browsedArticles.length} />
        <UserMetric icon={<BookMarked className="h-4 w-4" />} label={isZh ? '已收藏' : 'Saved'} value={savedArticles.length} />
        <UserMetric icon={<Network className="h-4 w-4" />} label={isZh ? '来源' : 'Domains'} value={domains} />
      </section>

      <section className="rounded-lg bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e): void => setSearchQuery(e.target.value)}
            placeholder={t('memory.searchPlaceholder')}
            className="w-full rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-4 py-2.5 text-sm text-[var(--oc-text)] placeholder-[var(--oc-muted)] transition focus:border-[var(--oc-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--oc-accent-soft)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={(): void => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
            >
              &times;
            </button>
          )}
        </div>
        {allTopics.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={(): void => setActiveTopic(null)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                !activeTopic
                  ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                  : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
              }`}
            >
              {t('memory.allTopics')}
            </button>
            {allTopics.slice(0, 12).map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={(): void => setActiveTopic(activeTopic === topic ? null : topic)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  activeTopic === topic
                    ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                    : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1fr_0.85fr]">
        <ArticleSection
          title={t('memory.browsed')}
          empty={isZh ? '还没有浏览记录。' : 'No browsing records yet.'}
          articles={filteredBrowsed.slice(0, 10)}
          emptySearch={searchQuery ? t('memory.noResults') : undefined}
        />

        <section className="rounded-lg bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--oc-text)]">{t('memory.saved')}</h2>
            {savedArticles.length > 0 && (
              <span className="text-xs text-[var(--oc-muted)]">{savedArticles.length}</span>
            )}
          </div>

          {folderMap.size > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={(): void => setActiveFolder(null)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  !activeFolder
                    ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                    : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
                }`}
              >
                {isZh ? '全部' : 'All'}
              </button>
              {[...folderMap.keys()].map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={(): void => setActiveFolder(activeFolder === folder ? null : folder)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    activeFolder === folder
                      ? 'bg-[var(--oc-accent-soft)] text-[var(--oc-accent-strong)]'
                      : 'bg-[var(--oc-chip)] text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]'
                  }`}
                >
                  {folder} ({folderMap.get(folder)!.length})
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 space-y-3">
            {filteredSaved.length === 0 ? (
              <div className="rounded-lg bg-[var(--oc-surface-muted)] px-4 py-8 text-center text-sm text-[var(--oc-muted)]">
                {savedArticles.length === 0
                  ? (isZh ? '还没有收藏文章。' : 'No saved articles yet.')
                  : (isZh ? '没有匹配的文章。' : 'No matching articles.')}
              </div>
            ) : activeFolder ? (
              <div className="space-y-2">
                {(filteredFolderMap.get(activeFolder) ?? []).map((article) => (
                  <UserArticleRow
                    key={article.url}
                    article={article}
                    showCategory={false}
                    onUnsave={onUnsave}
                    onMoveToFolder={onMoveToFolder}
                    allFolders={[...folderMap.keys()]}
                  />
                ))}
              </div>
            ) : (
              [...filteredFolderMap.entries()].map(([folder, arts]) => (
                <div key={folder}>
                  <button
                    type="button"
                    onClick={(): void => toggleFolder(folder)}
                    className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs font-semibold text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-muted)]"
                  >
                    <span className={`transition ${collapsedFolders.has(folder) ? '-rotate-90' : ''}`}>&#9662;</span>
                    {folder}
                    <span className="font-normal text-[var(--oc-muted)]">({arts.length})</span>
                  </button>
                  {!collapsedFolders.has(folder) && (
                    <div className="mt-1.5 space-y-2 pl-3">
                      {arts.map((article) => (
                        <UserArticleRow
                          key={article.url}
                          article={article}
                          showCategory={false}
                          onUnsave={onUnsave}
                          onMoveToFolder={onMoveToFolder}
                          allFolders={[...folderMap.keys()]}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </section>
    </>
  );
}

function InsightsTab({
  profile,
  insights,
}: {
  profile: UserPreferenceProfile | null;
  insights: GenerativeInsight[];
}): JSX.Element {
  const { locale } = useI18n();
  const isZh = locale === 'zh';
  const [showRaw, setShowRaw] = useState(false);

  return (
    <>
      <section className="grid gap-3 md:grid-cols-2">
        <UserMetric icon={<FileText className="h-4 w-4" />} label="OPENCLAUDE.md" value={profile?.exists ? (isZh ? '已加载' : 'Loaded') : (isZh ? '未找到' : 'Missing')} />
        <UserMetric icon={<Lightbulb className="h-4 w-4" />} label={isZh ? '洞察' : 'Insights'} value={insights.length} />
      </section>

      <section className="rounded-lg bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
        <h2 className="text-base font-semibold text-[var(--oc-text)]">{isZh ? '系统记住了什么' : 'What the system remembers'}</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-[var(--oc-text-soft)]">
          {profile?.exists
            ? (isZh ? '偏好来自 OPENCLAUDE.md，洞察来自你的浏览和收藏行为。' : 'Preferences from OPENCLAUDE.md, insights from your browsing and saves.')
            : (isZh ? '还没有找到 OPENCLAUDE.md，当前主要使用浏览和收藏信号。' : 'OPENCLAUDE.md is missing, so browsing and saved items are the main signals.')}
        </p>
        {profile?.path && (
          <div className="mt-2 max-w-full rounded-md bg-[var(--oc-surface-muted)] px-3 py-2 font-mono text-[11px] text-[var(--oc-muted-strong)] md:max-w-sm">
            <div className="truncate">{profile.path}</div>
          </div>
        )}

        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <PreferenceGroup title={isZh ? '关注' : 'Focus'} items={profile?.focusKeywords ?? []} />
          <PreferenceGroup title={isZh ? '排除' : 'Exclude'} items={profile?.excludeKeywords ?? []} />
          <PreferenceGroup title={isZh ? '规则' : 'Notes'} items={profile?.recommendationNotes ?? []} />
        </div>

        {profile?.rawMarkdown && (
          <div className="mt-3">
            <button
              type="button"
              onClick={(): void => setShowRaw((value) => !value)}
              className="rounded-md bg-[var(--oc-surface-muted)] px-3 py-2 text-xs font-semibold text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-text)]"
            >
              {showRaw ? (isZh ? '收起原文' : 'Hide source') : (isZh ? '查看 OPENCLAUDE.md' : 'View OPENCLAUDE.md')}
            </button>
            {showRaw && (
              <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-[var(--oc-surface-muted)] p-3 text-xs leading-5 text-[var(--oc-text-soft)]">
                {profile.rawMarkdown}
              </pre>
            )}
          </div>
        )}

        {insights.length > 0 && (
          <div className="mt-4 space-y-2">
            {insights.slice(0, 2).map((insight) => (
              <InsightCard key={insight.id} insight={insight} isZh={isZh} />
            ))}
            {insights.length > 2 && (
              <ExpandableInsights insights={insights.slice(2)} isZh={isZh} />
            )}
          </div>
        )}
      </section>
    </>
  );
}

function UserMetric({ icon, label, value }: { icon: JSX.Element; label: string; value: number | string }): JSX.Element {
  return (
    <article className="rounded-lg bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--oc-muted-strong)]">
        <span className="text-[var(--oc-accent-strong)]">{icon}</span>
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold text-[var(--oc-text)]">{value}</div>
    </article>
  );
}

function PreferenceGroup({ title, items }: { title: string; items: string[] }): JSX.Element {
  return (
    <div className="rounded-lg bg-[var(--oc-surface-muted)] p-3">
      <div className="text-xs font-semibold text-[var(--oc-muted-strong)]">{title}</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items.length === 0 ? (
          <span className="text-xs text-[var(--oc-muted)]">-</span>
        ) : items.slice(0, 8).map((item) => (
          <span key={item} className="rounded-md bg-[var(--oc-surface)] px-2 py-1 text-xs text-[var(--oc-text-soft)]">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function ArticleSection({
  title,
  empty,
  articles,
  showCategory,
  onUnsave,
  emptySearch,
}: {
  title: string;
  empty: string;
  articles: UserArticleMemory[];
  showCategory?: boolean;
  onUnsave?: (url: string) => void;
  emptySearch?: string;
}): JSX.Element {
  return (
    <section className="rounded-lg bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)]">
      <h2 className="text-sm font-semibold text-[var(--oc-text)]">{title}</h2>
      <div className="mt-3 space-y-2">
        {articles.length === 0 ? (
          <div className="rounded-lg bg-[var(--oc-surface-muted)] px-4 py-8 text-center text-sm text-[var(--oc-muted)]">
            {emptySearch ?? empty}
          </div>
        ) : articles.map((article) => (
          <UserArticleRow key={article.url} article={article} showCategory={showCategory} onUnsave={onUnsave} />
        ))}
      </div>
    </section>
  );
}

function UserArticleRow({
  article,
  showCategory,
  onUnsave,
  onMoveToFolder,
  allFolders,
}: {
  article: UserArticleMemory;
  showCategory?: boolean;
  onUnsave?: (url: string) => void;
  onMoveToFolder?: (url: string, folder: string) => void;
  allFolders?: string[];
}): JSX.Element {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh';
  const [moveOpen, setMoveOpen] = useState(false);
  const readingStatus = formatReadingStatus(article.activeTimeMs, article.visitCount, t);
  const scrollDepth = article.maxScrollDepth > 0 ? `${Math.round(article.maxScrollDepth * 100)}%` : undefined;
  return (
    <article className="group rounded-lg bg-[var(--oc-surface-muted)] px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="line-clamp-2 text-sm font-semibold leading-5 text-[var(--oc-text)] transition hover:text-[var(--oc-accent-strong)]"
          >
            {article.title}
          </a>
          <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[var(--oc-muted-strong)]">
            <span>{article.domain}</span>
            {readingStatus ? <span>{readingStatus}</span> : null}
            {scrollDepth ? <span>{scrollDepth}</span> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {showCategory && article.savedCategory && (
            <span className="rounded-md bg-[var(--oc-chip)] px-2 py-1 text-[11px] font-medium text-[var(--oc-muted-strong)]">
              {article.savedCategory}
            </span>
          )}
          {onMoveToFolder && allFolders && allFolders.length > 1 && (
            <div className="relative">
              <button
                type="button"
                onClick={(): void => setMoveOpen((v) => !v)}
                aria-label={isZh ? '移动到' : 'Move to'}
                title={isZh ? '移动到文件夹' : 'Move to folder'}
                className="rounded-md px-1.5 py-1 text-[11px] text-[var(--oc-muted)] opacity-0 transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-accent-strong)] group-hover:opacity-100"
              >
                &#8942;
              </button>
              {moveOpen && (
                <div className="absolute right-0 top-full z-20 mt-1 w-36 overflow-hidden rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] shadow-xl">
                  {allFolders.filter((f) => f !== (article.savedCategory ?? (isZh ? '未分类' : 'Uncategorized'))).map((folder) => (
                    <button
                      key={folder}
                      type="button"
                      onClick={(): void => { setMoveOpen(false); onMoveToFolder(article.url, folder); }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[var(--oc-text)] transition hover:bg-[var(--oc-surface-muted)]"
                    >
                      {folder}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {onUnsave && (
            <button
              type="button"
              onClick={(): void => onUnsave(article.url)}
              aria-label={t('memory.unsave')}
              title={t('memory.unsave')}
              className="rounded-md px-1.5 py-1 text-[11px] text-[var(--oc-muted)] opacity-0 transition hover:bg-[var(--oc-surface-strong)] hover:text-[var(--oc-accent-strong)] group-hover:opacity-100"
            >
              &times;
            </button>
          )}
        </div>
      </div>
      {article.summary && (
        <p className="mt-2 line-clamp-2 text-xs leading-5 text-[var(--oc-text-soft)]">{article.summary}</p>
      )}
      {(article.topics.length > 0 || article.entities.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[...article.topics, ...article.entities].slice(0, 5).map((item) => (
            <span key={item} className="rounded bg-[var(--oc-surface)] px-2 py-0.5 text-[11px] text-[var(--oc-muted-strong)]">
              {item}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

function insightLabel(type: GenerativeInsight['type'], isZh: boolean): string {
  const map: Record<GenerativeInsight['type'], [string, string]> = {
    theme_synthesis: ['主题', 'Theme'],
    interest_prediction: ['兴趣', 'Interest'],
    connection_discovery: ['关联', 'Connection'],
    trend_alert: ['趋势', 'Trend'],
  };
  return map[type][isZh ? 0 : 1];
}

function InsightCard({ insight, isZh }: { insight: GenerativeInsight; isZh: boolean }): JSX.Element {
  return (
    <div className="rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
          insight.type === 'trend_alert'
            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            : insight.type === 'connection_discovery'
              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
              : insight.type === 'interest_prediction'
                ? 'bg-green-500/15 text-green-700 dark:text-green-300'
                : 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
        }`}>
          {insightLabel(insight.type, isZh)}
        </span>
        <span className="text-xs font-semibold text-[var(--oc-text)]">{insight.title}</span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--oc-text-soft)]">{insight.content}</p>
    </div>
  );
}

function ExpandableInsights({ insights, isZh }: { insights: GenerativeInsight[]; isZh: boolean }): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      {expanded && insights.map((insight) => (
        <InsightCard key={insight.id} insight={insight} isZh={isZh} />
      ))}
      <button
        type="button"
        onClick={(): void => setExpanded((v) => !v)}
        className="w-full rounded-lg border border-dashed border-[var(--oc-border)] py-2 text-xs font-medium text-[var(--oc-muted-strong)] transition hover:bg-[var(--oc-surface-muted)] hover:text-[var(--oc-text)]"
      >
        {expanded
          ? (isZh ? '收起' : 'Collapse')
          : (isZh ? `还有 ${insights.length} 条洞察` : `${insights.length} more insights`)}
      </button>
    </>
  );
}

function formatReadingStatus(
  ms: number,
  visitCount: number,
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): string | undefined {
  if (ms <= 0) {
    return visitCount > 0 ? t('memory.opened') : undefined;
  }
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.round(seconds / 60)}min`;
}

function EmptyState({ message }: { message: string }): JSX.Element {
  return (
    <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-10 text-center text-sm text-gray-500">
      {message}
    </div>
  );
}

