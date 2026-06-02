import { useCallback, useEffect, useState } from 'react';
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
  PipelineRunPlan,
  PipelineStats,
  Recommendation,
  SemanticEntity,
  TopicCluster,
  UserPreferenceProfile,
} from '@openclaude/shared';
import * as api from './api';
import { parseSlashCommand, SLASH_COMMAND_HELP } from './command-parser';
import Layout from './components/Layout';
import SlashCommandBar from './components/SlashCommandBar';
import { useI18n } from './i18n-context';
import ControlPage from './pages/ControlPage';
import FeedPage from './pages/FeedPage';
import MemoryPage from './pages/MemoryPage';

type Page = 'feed' | 'memory' | 'control';

interface FeedbackToast {
  message: string;
  type: 'success' | 'error' | 'info';
}

export default function App(): JSX.Element {
  const { t } = useI18n();
  const [currentPage, setCurrentPage] = useState<Page>('feed');
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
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
  const [algorithmPreferences, setAlgorithmPreferences] = useState<AlgorithmPreferences>(DEFAULT_ALGORITHM_PREFERENCES);
  const [preferenceProfile, setPreferenceProfile] = useState<UserPreferenceProfile | null>(null);
  const [pipelinePlan, setPipelinePlan] = useState<PipelineRunPlan | null>(null);
  const [commandResult, setCommandResult] = useState<CommandExecutionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackToast | null>(null);

  const showFeedback = useCallback((message: string, type: FeedbackToast['type'] = 'info'): void => {
    setFeedback({ message, type });
    window.setTimeout(() => setFeedback(null), 3500);
  }, []);

  const mergeContents = useCallback((items: ContentItem[]): void => {
    setContents((prev) => {
      const next = new Map(prev);
      for (const item of items) next.set(item.id, item);
      return next;
    });
  }, []);

  const refreshMemoryData = useCallback(async (): Promise<void> => {
    const [memRes, topicsRes, entitiesRes, actionsRes, insightsRes, graphRes, sourcesRes, pluginsRes] = await Promise.allSettled([
      api.getMemoryStats(),
      api.getTopics(),
      api.getEntities({ limit: 60 }),
      api.getRecentActions({ limit: 50 }),
      api.getInsights(),
      api.getMemoryGraph(),
      api.getSources(),
      api.getPlugins(),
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
  }, []);

  const loadAllData = useCallback(async (): Promise<void> => {
    try {
      const [recsRes, statsRes, runtimeRes, algorithmRes, preferenceRes] = await Promise.allSettled([
        api.getRecommendations(true),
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
    void loadAllData();
  }, [loadAllData]);

  const handleRunPipeline = useCallback(async (options: api.PipelineRunOptions): Promise<void> => {
    setLoading(true);
    try {
      const result = await api.runPipeline(options);
      setRecommendations(result.recommendations);
      setPipelineStats(result.stats);
      mergeContents(result.items);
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
  }, [mergeContents, refreshMemoryData, showFeedback, t]);

  const handleRunMock = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const result = await api.runMockPipeline();
      setRecommendations(result.recommendations);
      setPipelineStats(result.stats);
      mergeContents(result.items);
      await refreshMemoryData();
      showFeedback(t('toast.mockComplete', { recs: result.recommendations.length }), 'success');
      setCurrentPage('feed');
    } catch (err) {
      showFeedback(t('toast.mockFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    } finally {
      setLoading(false);
    }
  }, [mergeContents, refreshMemoryData, showFeedback, t]);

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
    recommendationId: string,
    contentId: string,
    rating: FeedbackRating,
    dismissReason?: DismissReason,
  ): Promise<void> => {
    try {
      await api.recordAction({ recommendationId, contentId, rating, dismissReason });
      setRecommendations((prev) => prev.map((rec) => rec.id === recommendationId ? { ...rec, hasFeedback: true } : rec));
      await refreshMemoryData();
      showFeedback(rating === 'negative' ? t('toast.feedbackAdjusted') : t('toast.feedbackRecorded'), rating === 'negative' ? 'info' : 'success');
    } catch (err) {
      showFeedback(t('toast.feedbackFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [refreshMemoryData, showFeedback, t]);

  const handleOpen = useCallback(async (recommendationId: string, contentId: string): Promise<void> => {
    try {
      await api.recordAction({ recommendationId, contentId, action: 'click' });
      await refreshMemoryData();
    } catch {
      // Opening the original article should not be blocked by analytics failure.
    }
  }, [refreshMemoryData]);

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
      await loadAllData();
      showFeedback(t('toast.memoryCleared'), 'success');
    } catch (err) {
      showFeedback(t('toast.clearFailed', { message: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }, [loadAllData, showFeedback, t]);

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
            onFeedback={(...args): void => void handleFeedback(...args)}
            onOpen={(...args): void => void handleOpen(...args)}
            onToggleStyle={(id): void => void handleToggleStyle(id)}
            algorithmPreferences={algorithmPreferences}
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
            onTopicChange={(...args): void => void handleTopicChange(...args)}
            onEntityChange={(...args): void => void handleEntityChange(...args)}
            onDeleteEntry={(id): void => void handleDeleteEntry(id)}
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
      commandBar={(
        <SlashCommandBar
          loading={loading}
          result={commandResult}
          onSubmit={(command): void => void handleCommandSubmit(command)}
        />
      )}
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
