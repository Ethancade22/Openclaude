/**
 * Pipeline types — 内容处理流水线
 *
 * 增量式内容处理：fetch → clean → dedup → summarize → match → push
 * 每个阶段暴露统计信息用于管道全景可视化。
 */

/** 流水线阶段 */
export type PipelineStage =
  | 'fetch'
  | 'clean'
  | 'dedup_url'
  | 'dedup_simhash'
  | 'dedup_embedding'
  | 'summarize'
  | 'extract_entities'
  | 'match_memory'
  | 'generate_recommendation'
  | 'push';

/** 单阶段处理结果 */
export interface StageResult {
  /** 阶段名 */
  stage: PipelineStage;
  /** 输入数量 */
  inputCount: number;
  /** 输出数量 */
  outputCount: number;
  /** 跳过数量 */
  skippedCount: number;
  /** 错误数量 */
  errorCount: number;
  /** 耗时 (ms) */
  durationMs: number;
  /** 阶段特有元数据 */
  meta?: Record<string, unknown>;
}

/** 流水线统计 — 用于管道全景可视化 */
export interface PipelineStats {
  /** 流水线运行 ID */
  runId: string;
  /** 触发时间 (ISO 8601) */
  triggeredAt: string;
  /** 完成时间 (ISO 8601) */
  completedAt?: string;
  /** 是否正在运行 */
  isRunning: boolean;
  /** 各阶段结果 */
  stages: StageResult[];
  /** 总输入 */
  totalInput: number;
  /** 最终推荐输出 */
  totalOutput: number;
}

export type AlgorithmMode = 'adjust' | 'define' | 'off';

export interface AlgorithmPreferences {
  /** 推荐模式：调参、定义规则、关闭个性化 */
  mode: AlgorithmMode;
  /** 默认新鲜度窗口，单位小时 */
  freshnessWindowHours: number;
  /** 旧内容可被保留的最低分数，仅 adjust/define 生效 */
  staleScoreThreshold: number;
  /** 每轮最多保留多少条旧内容，仅 adjust/define 生效 */
  maxStalePerRun: number;
  /** define 模式关注关键词 */
  focusKeywords: string[];
  /** define 模式排除关键词 */
  excludeKeywords: string[];
  /** 探索比例 0-1，0=纯贴合，1=纯探索，控制 explore 视图中新内容的权重 */
  explorationRatio: number;
}

export const DEFAULT_ALGORITHM_PREFERENCES: AlgorithmPreferences = {
  mode: 'adjust',
  freshnessWindowHours: 72,
  staleScoreThreshold: 0.62,
  maxStalePerRun: 5,
  focusKeywords: [],
  excludeKeywords: [],
  explorationRatio: 0.3,
};

/** 流水线配置 */
export interface PipelineConfig {
  /** 去重阈值 */
  dedup: {
    /** URL 去重 (精确匹配) */
    urlExactMatch: boolean;
    /** SimHash 相似度阈值 0-1 */
    simhashThreshold: number;
    /** Embedding 余弦相似度阈值 0-1 */
    embeddingThreshold: number;
  };
  /** 摘要配置 */
  summary: {
    /** 最大长度 (字符) */
    maxLength: number;
    /** 摘要风格 */
    style: 'concise' | 'detailed';
  };
  /** 推荐配置 */
  recommendation: {
    /** 每次推送最大数量 */
    maxPerRun: number;
    /** 最低推荐分数 */
    minScore: number;
    /** 默认 Why This 风格 */
    defaultReasonStyle: 'personal' | 'expert';
    /** 推荐算法与新鲜度策略 */
    algorithm: AlgorithmPreferences;
  };
  /** 调度配置 */
  schedule: {
    /** 自动运行间隔 (毫秒), 0 = 仅手动 */
    intervalMs: number;
    /** 每日最大推送数 */
    dailyMaxPush: number;
  };
}
