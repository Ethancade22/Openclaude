/**
 * Content types — 内容模型
 *
 * ContentItem 是系统中流转的核心数据单元，所有插件和模块围绕它工作。
 * FetchResult 是 MCP 插件 fetch 工具的标准返回格式。
 */

/** 内容源类型 */
export type SourceType =
  | 'rss'
  | 'web'
  | 'api'
  | 'file'
  | 'manual';

/** 内容类型 */
export type ContentType =
  | 'article'
  | 'tweet'
  | 'paper'
  | 'video'
  | 'podcast'
  | 'note';

/** 内容元信息 */
export interface ContentMeta {
  /** 作者 */
  author?: string;
  /** 发布时间 (ISO 8601) */
  publishedAt?: string;
  /** 预估阅读时长 (分钟) */
  readingTimeMin?: number;
  /** 内容语言 */
  language?: string;
  /** 原始分类标签 */
  categories?: string[];
  /** 封面图 URL */
  coverImage?: string;
}

/** 核心内容单元 — 系统中流转的基本数据结构 */
export interface ContentItem {
  /** 全局唯一 ID */
  id: string;
  /** 标题 */
  title: string;
  /** 正文 (纯文本或 Markdown) */
  content: string;
  /** 摘要 (由 Summarizer 生成) */
  summary?: string;
  /** 原始 URL */
  url: string;
  /** 内容源 ID */
  sourceId: string;
  /** 内容源类型 */
  sourceType: SourceType;
  /** 内容类型 */
  contentType: ContentType;
  /** 元信息 */
  meta: ContentMeta;
  /** 抓取时间 (ISO 8601) */
  fetchedAt: string;
  /** 去重指纹 (SimHash) */
  simhash?: string;
  /** 语义向量 (embedding) */
  embedding?: number[];
  /** 实体抽取结果 */
  entities?: ExtractedEntity[];
  /** 是否已被用户阅读 */
  isRead: boolean;
}

/** 实体抽取结果 */
export interface ExtractedEntity {
  /** 实体名称 */
  name: string;
  /** 实体类型 */
  type: 'person' | 'org' | 'tech' | 'event' | 'concept' | 'location';
  /** 置信度 0-1 */
  confidence: number;
}

/** 内容源元数据 — MCP 插件注册时提供 */
export interface ContentSource {
  /** 源 ID (由系统分配) */
  id: string;
  /** 插件 manifest 中的 name */
  pluginName: string;
  /** 显示名称 */
  displayName: string;
  /** 源类型 */
  sourceType: SourceType;
  /** 源描述 (主题、内容类型等) */
  description: string;
  /** RSS feed URL 或其他入口 */
  feedUrl?: string;
  /** 更新频率 (毫秒)，0 = 仅手动 */
  refreshIntervalMs: number;
  /** 上次拉取时间 (ISO 8601) */
  lastFetchedAt?: string;
  /** 源质量评分 0-1 */
  qualityScore: number;
  /** 是否启用 */
  enabled: boolean;
  /** 用户自定义权重 (推荐算法用) */
  userWeight: number;
}

/** MCP 插件 fetch 工具的标准返回 */
export interface FetchResult {
  /** 是否成功 */
  success: boolean;
  /** 抓取到的内容列表 */
  items: ContentItem[];
  /** 错误信息 (失败时) */
  error?: string;
  /** 本次拉取的元信息 */
  meta: {
    /** 源 ID */
    sourceId: string;
    /** 拉取时间 */
    fetchedAt: string;
    /** 新增数量 */
    newCount: number;
    /** 去重后数量 */
    dedupedCount: number;
    /** 是否还有更多 */
    hasMore: boolean;
  };
}
