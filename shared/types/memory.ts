/**
 * Memory types — 三层记忆系统
 *
 * Layer 1: Episodic Memory — 用户行为情境记录
 * Layer 2: Semantic Memory — 知识图谱 + 向量索引
 * Layer 3: Generative Memory — 跨源分析 + 推荐理由生成
 */

// ============================================================
// Layer 1: Episodic Memory (情节记忆)
// ============================================================

/** 一天中的时间段 — 用于情境标签 */
export type TimeOfDay =
  | 'morning'     // 6-9: 通勤/早间浏览
  | 'forenoon'    // 9-12: 工作间隙
  | 'afternoon'   // 12-18: 午后/工作
  | 'evening'     // 18-21: 晚间
  | 'night';      // 21-6: 深度阅读/睡前

/** 日期类型 */
export type DayType =
  | 'weekday'
  | 'weekend'
  | 'holiday';

/** 用户行为类型 */
export type UserAction =
  | 'view'        // 浏览
  | 'read'        // 深度阅读 (>30s)
  | 'save'        // 收藏
  | 'share'       // 分享
  | 'dismiss'     // 忽略
  | 'annotate'    // 标注
  | 'skip'        // 跳过
  | 'click';      // 点击链接

/** 情境上下文 — 记录用户行为发生的环境 */
export interface ActionContext {
  /** 时间段 */
  timeOfDay: TimeOfDay;
  /** 日期类型 */
  dayType: DayType;
  /** 具体时间 (ISO 8601) */
  timestamp: string;
  /** 来源设备/场景 (可选) */
  device?: string;
}

/** 情节记忆条目 — 记录用户在什么情境下做了什么 */
export interface EpisodicEntry {
  /** 唯一 ID */
  id: string;
  /** 关联内容 ID */
  contentId: string;
  /** 用户行为 */
  action: UserAction;
  /** 行为情境 */
  context: ActionContext;
  /** 阅读时长 (秒) */
  readDurationSec?: number;
  /** 阅读进度 0-1 */
  readProgress?: number;
  /** 用户标注文本 */
  annotation?: string;
  /** 触发来源 (推荐 / 主动搜索 / 订阅源浏览) */
  triggerSource: 'recommendation' | 'search' | 'feed_browse' | 'manual';
  /** 来源溯源 — 这条记忆是由什么触发的 */
  sourceTrace: {
    /** 来源推荐 ID (如果是推荐触发的) */
    recommendationId?: string;
    /** 来源内容 ID (如果是关联阅读) */
    fromContentId?: string;
  };
}

// ============================================================
// Layer 2: Semantic Memory (语义记忆)
// ============================================================

/** 实体类型 (与 content.ts 的 ExtractedEntity.type 一致) */
export type EntityType = 'person' | 'org' | 'tech' | 'event' | 'concept' | 'location';

/** 实体关系类型 */
export type RelationType =
  | 'related_to'       // 相关
  | 'part_of'          // 包含
  | 'author_of'        // 作者
  | 'mentions'         // 提及
  | 'competes_with'    // 竞争
  | 'evolved_from'     // 演化自
  | 'belongs_to';      // 归属

/** 知识图谱实体 */
export interface SemanticEntity {
  /** 唯一 ID */
  id: string;
  /** 实体名称 */
  name: string;
  /** 实体类型 */
  type: EntityType;
  /** 实体描述 */
  description?: string;
  /** 语义向量 */
  embedding?: number[];
  /** 出现频率 */
  frequency: number;
  /** 最近出现时间 (ISO 8601) */
  lastSeenAt: string;
  /** 用户关注度 0-1 (基于 Episodic 行为计算) */
  userAffinity: number;
  /** 关联内容 ID 列表 */
  contentIds: string[];
  /** 自定义属性 */
  attributes?: Record<string, string>;
}

/** 知识图谱关系 */
export interface SemanticRelation {
  /** 源实体 ID */
  fromEntityId: string;
  /** 目标实体 ID */
  toEntityId: string;
  /** 关系类型 */
  relationType: RelationType;
  /** 关系强度 0-1 */
  strength: number;
  /** 关系来源 (哪些内容建立了这个关系) */
  evidenceContentIds: string[];
  /** 建立时间 (ISO 8601) */
  establishedAt: string;
}

/** 主题聚类 */
export interface TopicCluster {
  /** 聚类 ID */
  id: string;
  /** 主题名称 */
  name: string;
  /** 主题关键词 */
  keywords: string[];
  /** 中心向量 */
  centroid?: number[];
  /** 包含的实体 ID */
  entityIds: string[];
  /** 包含的内容 ID */
  contentIds: string[];
  /** 用户兴趣度 0-1 */
  userInterest: number;
  /** 兴趣趋势 */
  trend: 'rising' | 'stable' | 'declining' | 'new';
}

// ============================================================
// Layer 3: Generative Memory (生成式记忆)
// ============================================================

/** 推荐理由风格 — 核心创新：双风格 Why This */
export type ReasonStyle =
  | 'personal'     // 个人相关性："因为你关注了 Rust"
  | 'expert';      // 专家判断："这篇重要因为..."

/** 置信度评估信号 */
export interface ConfidenceSignals {
  /** 实体亲和度：relatedEntityIds 的 userAffinity 均值 (0-1) */
  entityAffinity: number;
  /** 主题强度：关联 topic 的 userInterest 均值 + 趋势加成 (0-1) */
  topicStrength: number;
  /** 行为证据：关联内容上的 save/read 动作计数归一化 (0-1) */
  episodicEvidence: number;
  /** 内容亲和度：getContentAffinity() 均值 (0-1) */
  contentAffinity: number;
  /** 关系密度：关联实体间的 SemanticRelation 计数归一化 (0-1) */
  relationDensity: number;
  /** 信号广度：上述 5 项中非零项占比 (0-1) */
  signalBreadth: number;
}

/** 置信度评估元数据 */
export interface ConfidenceMeta {
  /** 各维度信号分数 */
  signals: ConfidenceSignals;
  /** 是否经过 LLM 校准 */
  llmCalibrated: boolean;
  /** 校准前的确定性基础置信度 */
  baseConfidence: number;
}

/** 生成式洞察 */
export interface GenerativeInsight {
  /** 唯一 ID */
  id: string;
  /** 洞察类型 */
  type: 'theme_synthesis' | 'interest_prediction' | 'connection_discovery' | 'trend_alert';
  /** 洞察标题 */
  title: string;
  /** 洞察正文 */
  content: string;
  /** 关联的实体/主题 */
  relatedEntityIds: string[];
  /** 关联的内容 */
  relatedContentIds: string[];
  /** 置信度 0-1 */
  confidence: number;
  /** 生成时间 (ISO 8601) */
  generatedAt: string;
  /** 置信度评估元数据（评估运行后填充） */
  confidenceMeta?: ConfidenceMeta;
}

/** 推荐条目 — 包含双风格 Why This */
export interface Recommendation {
  /** 唯一 ID */
  id: string;
  /** 推荐的内容 ID */
  contentId: string;
  /** 推荐分数 0-1 */
  score: number;
  /** 个人相关性推荐理由 */
  personalReason: string;
  /** 专家判断推荐理由 */
  expertReason: string;
  /** 当前显示的风格 */
  activeStyle: ReasonStyle;
  /** 推荐依据 (关联的记忆条目) */
  evidence: {
    /** 关联的情节记忆 */
    episodicEntryIds: string[];
    /** 关联的语义实体 */
    semanticEntityIds: string[];
    /** 关联的生成式洞察 */
    generativeInsightIds: string[];
  };
  /** 推荐时间 (ISO 8601) */
  recommendedAt: string;
  /** 用户是否已反馈 */
  hasFeedback: boolean;
}

// ============================================================
// Memory Manager 统一 API
// ============================================================

/** 记忆查询条件 */
export interface MemoryQuery {
  /** 时间范围 */
  timeRange?: {
    from: string;
    to: string;
  };
  /** 实体过滤 */
  entityIds?: string[];
  /** 行为类型过滤 */
  actions?: UserAction[];
  /** 时间段过滤 */
  timeOfDay?: TimeOfDay[];
  /** 限制数量 */
  limit?: number;
}

/** 记忆写入结果 */
export interface MemoryWriteResult {
  /** 写入的条目数 */
  count: number;
  /** 触发的副作用 (如：实体频率更新、兴趣分数重算) */
  sideEffects: string[];
  /** 写入的情节记忆条目（如有） */
  entry?: EpisodicEntry;
}
