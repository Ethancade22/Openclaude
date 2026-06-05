import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_ALGORITHM_PREFERENCES } from '@openclaude/shared';
import type {
  AlgorithmPreferences,
  CommandExecutionResult,
  ContentItem,
  ContentSource,
  DismissReason,
  EpisodicEntry,
  FeedbackRating,
  GenerativeInsight,
  MemoryDiff,
  PipelineRunPlan,
  PipelineStats,
  Recommendation,
  SemanticEntity,
  TopicCluster,
  UserArticleSaveRequest,
  UserFeedView,
  UserMemoryResponse,
  UserPreferenceProfile,
} from '@openclaude/shared';
import * as api from './api';
import { parseSlashCommand, SLASH_COMMAND_HELP } from './command-parser';
import Layout, { type FeedbackToast } from './components/Layout';
import SlashCommandBar from './components/SlashCommandBar';
import { useI18n } from './i18n-context';
import ControlPage from './pages/ControlPage';
import FeedPage from './pages/FeedPage';
import MemoryPage from './pages/MemoryPage';

type Page = 'feed' | 'memory' | 'control';
type FeedActionTarget = api.ActionTarget;

export default function App(): JSX.Element {
  const { t } = useI18n();
  const [currentPage, setCurrentPage] = useState<Page>('feed');
  const [developerMode, setDeveloperMode] = useState(false);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [feedView, setFeedView] = useState<UserFeedView>('briefing');
  const [contents, setContents] = useState<Map<string, ContentItem>>(new Map());
  const [pipelineStats, setPipelineStats] = useState<PipelineStats | null>(null);
  const [memoryStats, setMemoryStats] = useState<api.MemoryStatsResponse | null>(null);
  const [topics, setTopics] = useState<TopicCluster[]>([]);
  const [entities, setEntities] = useState<SemanticEntity[]>([]);
  const [recentActions, setRecentActions] = useState<EpisodicEntry[]>([]);
  const [actionContents, setActionContents] = useState<Map<string, ContentItem>>(new Map());
  const [insights, setInsights] = useState<GenerativeInsight[]>([]);
  const [graph, setGraph] = useState<{ nodes: api.MemoryGraphNode[]; edges: api.MemoryGraphEdge[] }>({ nodes: [], edges: [] });
  const [sources, setSources] = useState<ContentSource[]>([]);
  const [plugins, setPlugins] = useState<api.PluginInfo[]>([]);
  const [runtimeStatus, setRuntimeStatus] = useState<api.RuntimeStatus | null>(null);
  const [userMemory, setUserMemory] = useState<UserMemoryResponse | null>(null);
  const [algorithmPreferences, setAlgorithmPreferences] = useState<AlgorithmPreferences>(DEFAULT_ALGORITHM_PREFERENCES);
  const [preferenceProfile, setPreferenceProfile] = useState<UserPreferenceProfile | null>(null);
  const [pipelinePlan, setPipelinePlan] = useState<PipelineRunPlan | null>(null);
  const [commandResult, setCommandResult] = useState<CommandExecutionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackToast | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback((next: string | FeedbackToast, type: FeedbackToast['type'] = 'info'): void => {
    const toast = typeof next === 'string' ? { message: next, type } : next;
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(toast);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, toast.durationMs ?? (toast.memoryDiff?.changes?.length ? 6500 : 3500));
  }, []);

  useEffect(() => () => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
  }, []);

  const mergeContents = useCallback((items: ContentItem[]): void => {
    setContents((prev) => {
      const next = new Map(prev);
      for (const item of items) next.set(item.id, item);
      return next;
    });
  }, []);

  const refreshMemoryData = useCallback(async (): Promise<void> => {
    const [memRes, topicsRes, entitiesRes, actionsRes, insightsRes, graphRes, sourcesRes, pluginsRes, userMemoryRes] = await Promise.allSettled([
      api.getMemoryStats(),
      api.getTopics(),
      api.getEntities({ limit: 60 }),
      api.getRecentActions({ limit: 50 }),
      api.getInsights(),
      api.getMemoryGraph(),
      api.getSources(),
      api.getPlugins(),
      api.getUserMemory(120),
    ]);

    if (memRes.status === 'fulfilled') setMemoryStats(memRes.value);
    if (topicsRes.status === 'fulfilled') setTopics(topicsRes.value.topics);
    if (entitiesRes.status === 'fulfilled') setEntities(entitiesRes.value.entities);
    if (actionsRes.status === 'fulfilled') {
      setRecentActions(actionsRes.value.actions);
      setActionContents(new Map((actionsRes.value.contents ?? []).map((item) => [item.id, item])));
    }
    if (insightsRes.status === 'fulfilled') setInsights(insightsRes.value.insights);
    if (graphRes.status === 'fulfilled') setGraph(graphRes.value);
    if (sourcesRes.status === 'fulfilled') setSources(sourcesRes.value.sources);
    if (pluginsRes.status === 'fulfilled') setPlugins(pluginsRes.value.plugins);
    if (userMemoryRes.status === 'fulfilled') setUserMemory(userMemoryRes.value);
  }, []);

  const loadAllData = useCallback(async (view: UserFeedView): Promise<void> => {
    try {
      const [recsRes, statsRes, runtimeRes, algorithmRes, preferenceRes] = await Promise.allSettled([
        api.getRecommendations(true, view),
        api.getPipelineStats(),
        api.getRuntimeStatus(),
        api.getAlgorithmPreferences(),
        api.getPreferenceProfile(),
      ]);

      if (recsRes.status === 'fulfilled') {
        setRecommendations(recsRes.value.recommendations);
        mergeContents(recsRes.value.contents ?? []);
      }
      if (statsRes.status === 'fulfilled') setPipelineStats(statsRes.value);
      if (runtimeRes.status === 'fulfilled') setRuntimeStatus(runtimeRes.value);
      if (algorithmRes.status === 'fulfilled') setAlgorithmPreferences(algorithmRes.value);
      if (preferenceRes.status === 'fulfilled') setPreferenceProfile(preferenceRes.value);
      await refreshMemoryData();
    } catch (err) {
      showFeedback(t('toast.loadFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [mergeContents, refreshMemoryData, showFeedback, t]);

  useEffect(() => {
    setLoading(true);
    void loadAllData(feedView).finally(() => setLoading(false));
  }, [feedView, loadAllData]);

  useEffect(() => {
    if (!developerMode && currentPage === 'control') {
      setCurrentPage('feed');
    }
  }, [currentPage, developerMode]);

  const handleRunPipeline = useCallback(async (options: api.PipelineRunOptions): Promise<void> => {
    setLoading(true);
    try {
      const result = await api.runPipeline(options);
      setPipelineStats(result.stats);
      mergeContents(result.items);
      const ranked = await api.getRecommendations(true, feedView).catch(() => null);
      setRecommendations(ranked?.recommendations ?? result.recommendations);
      mergeContents(ranked?.contents ?? []);
      await refreshMemoryData();
      showFeedback(t('toast.pipelineComplete', {
        recs: result.recommendations.length,
        items: result.items.length,
      }), 'success');
      setCurrentPage('feed');
    } catch (err) {
      showFeedback(t('toast.pipelineFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    } finally {
      setLoading(false);
    }
  }, [feedView, mergeContents, refreshMemoryData, showFeedback, t]);

  const handleRunMock = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const result = await api.runMockPipeline();
      setPipelineStats(result.stats);
      mergeContents(result.items);
      const ranked = await api.getRecommendations(true, feedView).catch(() => null);
      setRecommendations(ranked?.recommendations ?? result.recommendations);
      mergeContents(ranked?.contents ?? []);
      await refreshMemoryData();
      showFeedback(t('toast.mockComplete', { recs: result.recommendations.length }), 'success');
      setCurrentPage('feed');
    } catch (err) {
      showFeedback(t('toast.mockFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    } finally {
      setLoading(false);
    }
  }, [feedView, mergeContents, refreshMemoryData, showFeedback, t]);

  const handleRunBackfill = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const result = await api.backfillPipeline();
      setPipelineStats(result.stats);
      mergeContents(result.items);
      const ranked = await api.getRecommendations(true, feedView).catch(() => null);
      setRecommendations(ranked?.recommendations ?? result.recommendations);
      mergeContents(ranked?.contents ?? []);
      await refreshMemoryData();
      showFeedback(t('toast.backfillComplete', {
        recs: result.recommendations.length,
        items: result.items.length,
      }), 'success');
      setCurrentPage('feed');
    } catch (err) {
      showFeedback(t('toast.backfillFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    } finally {
      setLoading(false);
    }
  }, [feedView, mergeContents, refreshMemoryData, showFeedback, t]);

  const handleCreatePipelinePlan = useCallback(async (options: api.PipelineRunOptions): Promise<void> => {
    setLoading(true);
    try {
      const plan = await api.createPipelinePlan(options);
      setPipelinePlan(plan);
      setPreferenceProfile(plan.preferenceProfile);
      setCurrentPage('control');
      showFeedback(`推荐计划已生成：${plan.algorithmPreferences.mode}`, 'success');
    } catch (err) {
      showFeedback(`推荐计划生成失败：${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [showFeedback]);

  const handleRunPlannedPipeline = useCallback(async (): Promise<void> => {
    if (!pipelinePlan) return;
    const options = toPipelineRunOptions(pipelinePlan.options);
    if (options.source === 'mock') {
      await handleRunMock();
      return;
    }
    await handleRunPipeline(options);
  }, [handleRunMock, handleRunPipeline, pipelinePlan]);

  const handleFeedback = useCallback(async (
    target: FeedActionTarget,
    rating: FeedbackRating,
    dismissReason?: DismissReason,
  ): Promise<boolean> => {
    try {
      const result = await api.recordAction({ ...target, rating, dismissReason });
      if (target.recommendationId) {
        setRecommendations((prev) => prev.map((rec) => rec.id === target.recommendationId ? { ...rec, hasFeedback: true } : rec));
      }
      await refreshMemoryData();
      showFeedback({
        message: rating === 'positive'
          ? t('toast.moreLikeThis')
          : rating === 'negative'
            ? t('toast.lessLikeThis')
            : t('toast.feedbackRecorded'),
        type: rating === 'negative' ? 'info' : 'success',
        memoryDiff: result.memoryDiff,
      });
      return true;
    } catch (err) {
      showFeedback(t('toast.feedbackFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
      return false;
    }
  }, [refreshMemoryData, showFeedback, t]);

  const handleFeedViewChange = useCallback((view: UserFeedView): void => {
    setFeedView(view);
  }, []);

  const handleSaveArticle = useCallback(async (target: FeedActionTarget, folder: string): Promise<boolean> => {
    const article = resolveActionTargetArticle(target, contents);
    if (!article) return false;
    try {
      const previousFolder = userMemory?.articles.find((entry) => entry.url === article.url)?.savedCategory;
      await Promise.all([
        api.recordAction({ ...target, action: 'save' }),
        api.saveUserArticle(toActionTargetSaveRequest(article, folder)),
      ]);
      await refreshMemoryData();
      showFeedback({
        message: t('toast.savedTo', { folder }),
        type: 'success',
        memoryDiff: buildArticleMemoryDiff('save', article.title, folder, previousFolder),
      });
      return true;
    } catch (err) {
      showFeedback(t('toast.feedbackFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
      return false;
    }
  }, [contents, refreshMemoryData, showFeedback, t, userMemory]);

  const handleUnsaveArticle = useCallback(async (url: string): Promise<void> => {
    try {
      const previousArticle = userMemory?.articles.find((article) => article.url === url);
      await api.saveUserArticle({ url, saved: false });
      await refreshMemoryData();
      showFeedback({
        message: t('toast.unsaved'),
        type: 'info',
        memoryDiff: buildArticleMemoryDiff('unsave', previousArticle?.title ?? url, undefined, previousArticle?.savedCategory),
      });
    } catch (err) {
      showFeedback(t('toast.feedbackFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [refreshMemoryData, showFeedback, t, userMemory]);

  const handleMoveToFolder = useCallback(async (url: string, folder: string): Promise<void> => {
    try {
      const previousArticle = userMemory?.articles.find((article) => article.url === url);
      await api.saveUserArticle({ url, saved: true, savedCategory: folder });
      await refreshMemoryData();
      showFeedback({
        message: t('toast.movedTo', { folder }),
        type: 'success',
        memoryDiff: buildArticleMemoryDiff('move', previousArticle?.title ?? url, folder, previousArticle?.savedCategory),
      });
    } catch (err) {
      showFeedback(t('toast.feedbackFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [refreshMemoryData, showFeedback, t, userMemory]);

  const handleOpen = useCallback(async (target: FeedActionTarget): Promise<void> => {
    try {
      await api.recordAction({ ...target, action: 'click' });
      await refreshMemoryData();
    } catch {
      // Opening the original article should not be blocked by analytics failure.
    }
  }, [refreshMemoryData]);

  const handleLoadMoreFeedView = useCallback(async (view: UserFeedView): Promise<void> => {
    if (view === 'fit') {
      await handleRunPipeline({ source: 'aihot', mode: 'selected', take: 50 });
      return;
    }
    if (view === 'explore') {
      await handleRunPipeline({ source: 'aihot', mode: 'all', fullSync: false, pageSize: 50, maxPages: 1 });
    }
  }, [handleRunPipeline]);

  const handleToggleStyle = useCallback(async (id: string): Promise<void> => {
    try {
      const updated = await api.toggleStyle(id);
      setRecommendations((prev) => prev.map((rec) => rec.id === id ? updated : rec));
    } catch (err) {
      showFeedback(t('toast.toggleFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [showFeedback, t]);

  const handleClearMemory = useCallback(async (): Promise<void> => {
    try {
      await api.clearMemory();
      setRecommendations([]);
      setContents(new Map());
      setPipelineStats(null);
      await loadAllData(feedView);
      showFeedback(t('toast.memoryCleared'), 'success');
    } catch (err) {
      showFeedback(t('toast.clearFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [feedView, loadAllData, showFeedback, t]);

  const handleSeedDemo = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const result = await api.seedDemo();
      await refreshMemoryData();
      showFeedback(t('toast.seeded', { entities: result.entities, topics: result.topics }), 'success');
    } catch (err) {
      showFeedback(t('toast.seedFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    } finally {
      setLoading(false);
    }
  }, [refreshMemoryData, showFeedback, t]);

  const handleTopicChange = useCallback(async (id: string, userInterest: number): Promise<void> => {
    setTopics((prev) => prev.map((topic) => topic.id === id ? { ...topic, userInterest } : topic));
    try {
      await api.updateTopic(id, { userInterest });
      const graphRes = await api.getMemoryGraph();
      setGraph(graphRes);
    } catch (err) {
      showFeedback(t('toast.topicFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [showFeedback, t]);

  const handleEntityChange = useCallback(async (id: string, userAffinity: number): Promise<void> => {
    setEntities((prev) => prev.map((entity) => entity.id === id ? { ...entity, userAffinity } : entity));
    try {
      await api.updateEntity(id, { userAffinity });
      const graphRes = await api.getMemoryGraph();
      setGraph(graphRes);
    } catch (err) {
      showFeedback(t('toast.entityFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [showFeedback, t]);

  const handleDeleteEntry = useCallback(async (id: string): Promise<void> => {
    try {
      await api.deleteMemoryEntry(id);
      await refreshMemoryData();
      showFeedback(t('toast.entryDeleted'), 'success');
    } catch (err) {
      showFeedback(t('toast.deleteFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [refreshMemoryData, showFeedback, t]);

  const handleSourceUpdate = useCallback(async (id: string, updates: Partial<ContentSource>): Promise<void> => {
    setSources((prev) => prev.map((source) => source.id === id ? { ...source, ...updates } : source));
    try {
      await api.updateSource(id, updates);
    } catch (err) {
      showFeedback(t('toast.sourceFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
      await refreshMemoryData();
    }
  }, [refreshMemoryData, showFeedback, t]);

  const handleAlgorithmPreferencesUpdate = useCallback(async (preferences: AlgorithmPreferences): Promise<void> => {
    setAlgorithmPreferences(preferences);
    try {
      const updated = await api.updateAlgorithmPreferences(preferences);
      setAlgorithmPreferences(updated);
      showFeedback(t('toast.algorithmSaved'), 'success');
    } catch (err) {
      showFeedback(t('toast.algorithmFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
      const current = await api.getAlgorithmPreferences().catch(() => null);
      if (current) setAlgorithmPreferences(current);
    }
  }, [showFeedback, t]);

  const handleCommandSubmit = useCallback(async (input: string): Promise<void> => {
    const parsed = parseSlashCommand(input);

    if (parsed.kind === 'invalid') {
      setCommandResult(parsed.result);
      return;
    }

    if (parsed.kind === 'help') {
      setCommandResult({
        status: 'info',
        message: '可用 Slash 命令',
        details: SLASH_COMMAND_HELP,
      });
      return;
    }

    if (parsed.kind === 'prefs') {
      try {
        const profile = preferenceProfile ?? await api.getPreferenceProfile();
        setPreferenceProfile(profile);
        setCommandResult({
          status: 'info',
          message: profile.exists ? 'OPENCLAUDE.md 已加载' : 'OPENCLAUDE.md 不存在',
          details: [
            `关注：${profile.focusKeywords.join(', ') || '-'}`,
            `排除：${profile.excludeKeywords.join(', ') || '-'}`,
            `规则：${profile.recommendationNotes.join(' / ') || '-'}`,
          ],
        });
      } catch (err) {
        setCommandResult({
          status: 'error',
          message: `读取偏好失败：${err instanceof Error ? err.message : String(err)}`,
        });
      }
      return;
    }

    if (parsed.kind === 'algorithm') {
      const next: AlgorithmPreferences = {
        ...algorithmPreferences,
        mode: parsed.mode,
        focusKeywords: parsed.focusKeywords ?? algorithmPreferences.focusKeywords,
        excludeKeywords: parsed.excludeKeywords ?? algorithmPreferences.excludeKeywords,
      };
      await handleAlgorithmPreferencesUpdate(next);
      setCurrentPage('control');
      setCommandResult({
        status: 'success',
        message: `算法已切换为 ${next.mode}`,
        details: [
          `关注：${next.focusKeywords.join(', ') || '-'}`,
          `排除：${next.excludeKeywords.join(', ') || '-'}`,
        ],
      });
      return;
    }

    if (parsed.kind === 'plan') {
      await handleCreatePipelinePlan(parsed.options);
      setCommandResult({
        status: 'success',
        message: '推荐计划已生成',
        details: [`source=${parsed.options.source ?? 'aihot'}`, `mode=${parsed.options.mode ?? 'selected'}`],
      });
      return;
    }

    if (parsed.kind === 'run') {
      if (parsed.options.source === 'mock') {
        await handleRunMock();
      } else {
        await handleRunPipeline(parsed.options);
      }
      setCommandResult({
        status: 'success',
        message: '流水线命令已执行',
        details: [`source=${parsed.options.source ?? 'aihot'}`, `mode=${parsed.options.mode ?? 'selected'}`],
      });
    }
  }, [
    algorithmPreferences,
    handleAlgorithmPreferencesUpdate,
    handleCreatePipelinePlan,
    handleRunMock,
    handleRunPipeline,
    preferenceProfile,
  ]);

  const handlePluginAction = useCallback(async (name: string, action: 'start' | 'stop' | 'restart' | 'health'): Promise<void> => {
    try {
      await api.pluginAction(name, action);
      const res = await api.getPlugins();
      setPlugins(res.plugins);
      showFeedback(t('toast.pluginDone', { action, name }), 'success');
    } catch (err) {
      showFeedback(t('toast.pluginFailed', { action, message: err instanceof Error ? err.message : String(err) }), 'error');
      const res = await api.getPlugins().catch(() => null);
      if (res) setPlugins(res.plugins);
    }
  }, [showFeedback, t]);

  const renderPage = (): JSX.Element => {
    switch (currentPage) {
      case 'feed':
        return (
          <FeedPage
            recommendations={recommendations}
            contents={contents}
            loading={loading}
            feedView={feedView}
            onFeedViewChange={(view): void => void handleFeedViewChange(view)}
            onFeedback={handleFeedback}
            onSave={handleSaveArticle}
            onOpen={handleOpen}
            onToggleStyle={(id): void => void handleToggleStyle(id)}
            onLoadMoreView={handleLoadMoreFeedView}
            algorithmPreferences={algorithmPreferences}
            developerMode={developerMode}
            savedFolders={userMemory?.savedCategories ?? []}
            savedUrls={userMemory?.savedArticles.map((article) => article.url) ?? []}
            onNavigateToControl={(): void => setCurrentPage('control')}
          />
        );
      case 'memory':
        return (
          <MemoryPage
            topics={topics}
            entities={entities}
            recentActions={recentActions}
            actionContents={actionContents}
            insights={insights}
            graph={graph}
            memoryStats={memoryStats}
            developerMode={developerMode}
            userMemory={userMemory}
            preferenceProfile={preferenceProfile}
            onTopicChange={(...args): void => void handleTopicChange(...args)}
            onEntityChange={(...args): void => void handleEntityChange(...args)}
            onDeleteEntry={(id): void => void handleDeleteEntry(id)}
            onUnsaveArticle={(url): void => void handleUnsaveArticle(url)}
            onMoveToFolder={(...args): void => void handleMoveToFolder(...args)}
          />
        );
      case 'control':
        return (
          <ControlPage
            pipelineStats={pipelineStats}
            sources={sources}
            plugins={plugins}
            memoryStats={memoryStats}
            recommendations={recommendations}
            contents={contents}
            runtimeStatus={runtimeStatus}
            algorithmPreferences={algorithmPreferences}
            pipelinePlan={pipelinePlan}
            onRunPipeline={(options): void => void handleRunPipeline(options)}
            onRunMock={(): void => void handleRunMock()}
            onRunBackfill={(): void => void handleRunBackfill()}
            onCreatePlan={(options): void => void handleCreatePipelinePlan(options)}
            onRunPlan={(): void => void handleRunPlannedPipeline()}
            onClearMemory={(): void => void handleClearMemory()}
            onSeedDemo={(): void => void handleSeedDemo()}
            onSourceUpdate={(...args): void => void handleSourceUpdate(...args)}
            onAlgorithmPreferencesUpdate={(preferences): void => void handleAlgorithmPreferencesUpdate(preferences)}
            onPluginAction={(...args): void => void handlePluginAction(...args)}
            loading={loading}
          />
        );
    }
  };

  return (
    <Layout
      currentPage={currentPage}
      onPageChange={setCurrentPage}
      feedback={feedback}
      developerMode={developerMode}
      onDeveloperModeChange={setDeveloperMode}
      commandBar={developerMode ? (
        <SlashCommandBar
          loading={loading}
          result={commandResult}
          onSubmit={(command): void => void handleCommandSubmit(command)}
        />
      ) : undefined}
    >
      {renderPage()}
    </Layout>
  );
}

function toPipelineRunOptions(options: PipelineRunPlan['options']): api.PipelineRunOptions {
  return {
    ...options,
    category: options.category as api.PipelineRunOptions['category'] | undefined,
  };
}

function toActionTargetSaveRequest(article: ResolvedActionTargetArticle, folder: string): UserArticleSaveRequest {
  return {
    url: article.url,
    title: article.title,
    domain: parseDomain(article.url),
    sourceId: article.sourceId,
    sourceName: article.sourceName,
    summary: article.summary,
    topics: article.topics,
    entities: article.entities,
    contentId: article.contentId,
    saved: true,
    savedCategory: folder,
  };
}

function parseDomain(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

interface ResolvedActionTargetArticle {
  contentId?: string;
  title: string;
  url: string;
  sourceId: string;
  sourceName?: string;
  summary?: string;
  topics: string[];
  entities: string[];
}

function resolveActionTargetArticle(
  target: FeedActionTarget,
  contents: Map<string, ContentItem>,
): ResolvedActionTargetArticle | null {
  if (target.contentId) {
    const content = contents.get(target.contentId);
    if (!content) return null;
    return {
      contentId: content.id,
      title: content.title,
      url: content.url,
      sourceId: content.sourceId,
      sourceName: content.meta?.author,
      summary: content.summary,
      topics: content.meta?.categories ?? [],
      entities: (content.entities ?? []).map((entity) => entity.name),
    };
  }

  if (!target.contentDraft) return null;
  return {
    title: target.contentDraft.title,
    url: target.contentDraft.url,
    sourceId: target.contentDraft.sourceId,
    sourceName: target.contentDraft.sourceName,
    summary: target.contentDraft.summary,
    topics: target.contentDraft.categories ?? [],
    entities: [],
  };
}

function buildArticleMemoryDiff(
  kind: MemoryDiff['kind'],
  title: string,
  nextFolder?: string,
  previousFolder?: string,
): MemoryDiff {
  if (kind === 'save') {
    return {
      kind,
      changes: [
        {
          scope: 'article',
          metric: 'saved',
          target: title,
          before: false,
          after: true,
        },
        {
          scope: 'article',
          metric: 'saved_category',
          target: title,
          before: previousFolder,
          after: nextFolder,
        },
      ],
    };
  }

  if (kind === 'move') {
    return {
      kind,
      changes: [
        {
          scope: 'article',
          metric: 'saved_category',
          target: title,
          before: previousFolder,
          after: nextFolder,
        },
      ],
    };
  }

  return {
    kind: 'unsave',
    changes: [
      {
        scope: 'article',
        metric: 'saved',
        target: title,
        before: true,
        after: false,
      },
      {
        scope: 'article',
        metric: 'saved_category',
        target: title,
        before: previousFolder,
        after: undefined,
      },
    ],
  };
}
