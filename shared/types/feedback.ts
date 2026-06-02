/**
 * Feedback types — 用户反馈系统
 *
 * 透明推荐系统的反馈机制：
 * - 三档反馈 (正面 / 负面 / 中性)
 * - 不感兴趣时的原因标签 (4 种)
 * - 反馈驱动记忆更新和权重调整
 */

/** 反馈评级 */
export type FeedbackRating =
  | 'positive'
  | 'negative'
  | 'neutral';

/** 不感兴趣的原因标签 — 让算法可精确调整 */
export type DismissReason =
  | 'already_know'       // (a) 已会 — 降低同主题内容权重
  | 'not_interested'     // (b) 不关心子方向 — 降低该子方向权重
  | 'bad_source'         // (c) 来源差 — 降低该源质量评分
  | 'temp_skip';         // (d) 暂时不看 — 临时降低，不持久影响

/** 用户反馈记录 */
export interface UserFeedback {
  /** 唯一 ID */
  id: string;
  /** 关联的推荐 ID */
  recommendationId: string;
  /** 关联的内容 ID */
  contentId: string;
  /** 反馈评级 */
  rating: FeedbackRating;
  /** 不感兴趣原因 (rating=negative 时必填) */
  dismissReason?: DismissReason;
  /** 用户自由文本反馈 */
  comment?: string;
  /** 反馈时间 (ISO 8601) */
  createdAt: string;
}

/** 权重调整策略 — DismissReason 映射到不同的权重调整 */
export interface WeightAdjustment {
  /** 触发的原因 */
  reason: DismissReason;
  /** 目标维度 */
  dimension: 'topic' | 'source' | 'entity' | 'temporal';
  /** 调整目标 ID */
  targetId: string;
  /** 权重变化量 (-1 到 1, 负=降低) */
  delta: number;
  /** 是否永久 */
  permanent: boolean;
  /** 过期时间 (ISO 8601, 仅 permanent=false 时) */
  expiresAt?: string;
}
