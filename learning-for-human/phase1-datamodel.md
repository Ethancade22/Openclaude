# 第一阶段深度学习：数据模型 (Shared Types)

## 📍 位置
`shared/types/` 包含系统中的全局类型定义

## 🎯 核心概念
所有代码围绕这些类型工作。理解数据结构 = 理解系统的骨骼。

---

## 💾 核心数据单元：ContentItem

### 问题 1: ContentItem 包含哪些字段？

**代码位置：** `shared/types/content.ts` (line 41-71)

**答案：**

```typescript
interface ContentItem {
  id: string;              // UUID，全局唯一
  title: string;           // 标题
  content: string;         // 正文（纯文本或 Markdown）
  summary?: string;        // 摘要（由 Summarizer 生成）
  url: string;             // 原始 URL（来源）
  sourceId: string;        // 内容源 ID（来自哪个插件）
  sourceType: SourceType;  // RSS / Web / API / File / Manual
  contentType: ContentType;// Article / Tweet / Paper / Video / Podcast / Note
  meta: ContentMeta;       // 元数据对象
  fetchedAt: string;       // 抓取时间（ISO 8601）
  simhash?: string;        // 去重用的指纹
  embedding?: number[];    // 语义向量（用于相似度匹配）
  entities?: ExtractedEntity[]; // 提取的人物/组织/技术等
  isRead: boolean;         // 用户是否阅读过
}
```

### 问题 2: ContentMeta 存储什么信息？为什么需要分离？

**代码位置：** `shared/types/content.ts` (line 26-39)

**答案：**

ContentMeta 存储**元数据**：

```typescript
interface ContentMeta {
  author?: string;              // 作者
  publishedAt?: string;         // 发布时间（ISO 8601）
  readingTimeMin?: number;      // 预估阅读时长
  language?: string;            // 内容语言
  categories?: string[];        // 原始分类标签
  coverImage?: string;          // 封面图 URL
}
```

**为什么分离？**
- **关注点分离：** 核心内容字段 vs 辅助信息
- **灵活性：** 不同源的元数据结构不同，可选字段避免强制所有源提供相同信息
- **存储优化：** SQLite 中 `meta_json` 存储为 JSON，便于扩展

**实际场景：**
- RSS 源有 `publishedAt`, `author`, `categories`
- Twitter API 可能没有 `readingTimeMin`
- YouTube 有 `coverImage`, 但没有 `readingTimeMin`

---

## 🧠 三层记忆数据类型

### 问题 3: 为什么需要 TimeOfDay 分为 5 个时间段？

**代码位置：** `shared/types/memory.ts` (line 14-19)

**答案：**

```typescript
export type TimeOfDay =
  | 'morning'     // 6-9: 通勤/早间浏览
  | 'forenoon'    // 9-12: 工作间隙
  | 'afternoon'   // 12-18: 午后/工作
  | 'evening'     // 18-21: 晚间
  | 'night';      // 21-6: 深度阅读/睡前
```

**为什么需要细分？**

时间段直接影响用户的**浏览行为和偏好**：

| 时间段 | 用户状态 | 推荐策略 |
|--------|--------|--------|
| morning (6-9) | 通勤中，快速浏览 | 推短、有趣的内容（tweets, news） |
| forenoon (9-12) | 工作间隙，片段阅读 | 推技术文章、行业动态 |
| afternoon (12-18) | 深度工作时间 | 推深度文章、论文 |
| evening (18-21) | 娱乐时间，放松 | 推故事、评论 |
| night (21-6) | 睡前深阅读 | 推长文、深度分析 |

**推荐算法举例：**
```
同一篇深度论文：
- 早上推送：用户"skip"的概率 80%
- 晚上推送：用户"read"的概率 60%
```

**数据库查询示例：**
```sql
-- 查询用户晚上喜欢读什么？
SELECT content_id, COUNT(*) as read_count
FROM episodic_entries
WHERE action = 'read' 
  AND time_of_day = 'night'
GROUP BY content_id
ORDER BY read_count DESC
LIMIT 10;
```

---

### 问题 4: EpisodicEntry 为什么包含 sourceTrace？

**代码位置：** `shared/types/memory.ts` (line 50-75)

**答案：**

```typescript
interface EpisodicEntry {
  id: string;
  contentId: string;
  action: UserAction;
  context: ActionContext;
  triggerSource: 'recommendation' | 'search' | 'feed_browse' | 'manual';
  sourceTrace: {
    recommendationId?: string;    // 这条推荐是由什么触发的？
    fromContentId?: string;       // 从哪篇文章的链接打开？
  };
}
```

**sourceTrace 的作用：溯源和反馈循环**

**场景 1：链式阅读**
```
用户读了文章 A
  → 点击了文章 A 中的链接
    → 打开了文章 B
      → 记录：{action: 'read', sourceTrace: {fromContentId: 'A'}}

系统可以发现："用户从 A 推导出对 B 的兴趣"
```

**场景 2：推荐反馈**
```
系统推荐 ID "rec-123" 给用户
  → 用户点击了
    → 记录：{action: 'read', sourceTrace: {recommendationId: 'rec-123'}}

系统可以评估："这条推荐质量好吗？"
```

**实际应用：**
```typescript
// 计算"推荐命中率"
const hitCount = episodic.query({
  actions: ['read'],
  limit: 100
}).filter(e => e.sourceTrace.recommendationId).length;

// 发现"内容链"
const relatedContent = episodic.query({
  contentId: 'article-A'
}).filter(e => e.sourceTrace.fromContentId === 'article-A')
  .map(e => e.contentId);
```

---

### 问题 5: UserAction 有 8 种，为什么要区分 'view' 和 'read'？

**代码位置：** `shared/types/memory.ts` (line 28-36)

**答案：**

```typescript
export type UserAction =
  | 'view'     // 浏览（快速扫一眼）
  | 'read'     // 深度阅读 (>30s)
  | 'save'     // 收藏
  | 'share'    // 分享
  | 'dismiss'  // 忽略
  | 'annotate' // 标注
  | 'skip'     // 跳过
  | 'click';   // 点击链接
```

**为什么区分？**

| 行为 | 用户参与度 | 应用 |
|------|---------|------|
| view (浏览) | 低 | "用户看到了这个标题" |
| read (阅读) | 高 | "用户花 >30s 阅读内容" |
| dismiss (忽略) | 低 | "用户故意跳过" |
| save (收藏) | 高 | "用户认为重要" |
| annotate (标注) | 最高 | "用户主动做笔记" |

**推荐权重示例：**
```typescript
const actionToWeight = {
  'view': 0.1,      // 弱信号
  'read': 0.4,      // 中等信号
  'save': 0.8,      // 强信号
  'click': 0.5,     // 中等信号
  'dismiss': -0.3,  // 负信号
  'share': 0.9,     // 最强信号
  'annotate': 1.0,  // 终极信号
  'skip': -0.2,     // 弱负信号
};
```

**数据库统计查询：**
```sql
-- 计算用户的"参与度评分"
SELECT 
  action,
  COUNT(*) as count,
  CASE 
    WHEN action = 'read' THEN COUNT(*) * 0.4
    WHEN action = 'save' THEN COUNT(*) * 0.8
    WHEN action = 'annotate' THEN COUNT(*) * 1.0
  END as weighted_score
FROM episodic_entries
WHERE timestamp > datetime('now', '-7 days')
GROUP BY action;
```

---

## 🌐 Semantic Memory (语义记忆)

### 问题 6: SemanticEntity 和 ExtractedEntity 有什么区别？

**代码位置：** 
- `shared/types/content.ts` (line 74-81) - ExtractedEntity
- `shared/types/memory.ts` (line 95-116) - SemanticEntity

**答案：**

```typescript
// ExtractedEntity：从单篇内容中提取
interface ExtractedEntity {
  name: string;                           // "TensorFlow"
  type: 'person' | 'org' | 'tech' | ...;
  confidence: number;                     // 置信度 0-1
}

// SemanticEntity：系统中的知识节点
interface SemanticEntity {
  id: string;                    // "entity-tf-001"（系统分配）
  name: string;                  // "TensorFlow"
  type: EntityType;
  description?: string;          // 详细描述
  embedding?: number[];          // 768维向量
  frequency: number;             // 在文库中出现了 42 次
  lastSeenAt: string;            // 最后见到时间
  userAffinity: number;          // 用户关注度 0-1
  contentIds: string[];          // 关联的所有内容 ID
  attributes?: Record<string, string>; // 自定义属性
}
```

**生命周期：**

```
文章 → NER 提取器 → ExtractedEntity[]
              ↓
         去重 & 合并
              ↓
       SemanticEntity (保存到系统知识库)
              ↓
        绑定用户数据 (userAffinity 等)
              ↓
     参与推荐算法 & 知识图谱
```

**实际代码流程：**

```typescript
// 1. 管道抽取实体
const extractedEntities: ExtractedEntity[] = [
  { name: 'TensorFlow', type: 'tech', confidence: 0.95 },
  { name: 'Google', type: 'org', confidence: 0.92 }
];

// 2. 语义层导入
semantic.importEntities(extractedEntities, contentId);
// 内部处理：
//   - 去重（TensorFlow 已存在？）
//   - 创建或更新 SemanticEntity
//   - 增加 frequency, 更新 lastSeenAt

// 3. 用户行为触发亲和度更新
if (userAction === 'save') {
  const tfEntity = semantic.getEntity('tensorflow');
  tfEntity.userAffinity += 0.1;  // 用户保存了包含 TensorFlow 的文章
}

// 4. 知识图谱使用
const relatedEntities = semantic.getRelations('tensorflow');
// → 推荐包含相关实体（PyTorch, DeepLearning 等）的文章
```

---

### 问题 7: TopicCluster 的 'trend' 字段有什么用？

**代码位置：** `shared/types/memory.ts` (line 135-152)

**答案：**

```typescript
interface TopicCluster {
  id: string;
  name: string;
  keywords: string[];
  centroid?: number[];
  entityIds: string[];
  contentIds: string[];
  userInterest: number;        // 用户兴趣度 0-1
  trend: 'rising' | 'stable' | 'declining' | 'new';
}
```

**trend 字段的作用：追踪用户兴趣的动态**

```
userInterest 在上升 → trend = 'rising'
  (推荐更多相关内容，捕捉用户新兴趣)

userInterest 在下降 → trend = 'declining'
  (推荐减少，不强推)

userInterest 稳定 → trend = 'stable'
  (定期推荐，保持供给)

新发现的主题 → trend = 'new'
  (谨慎推荐，测试用户反应)
```

**计算方式（示例）：**

```typescript
function calculateTrend(
  topic: TopicCluster,
  pastInterest: number  // 7 天前的兴趣度
): TopicCluster['trend'] {
  const delta = topic.userInterest - pastInterest;
  
  if (delta > 0.2) return 'rising';      // 兴趣上升超过 20%
  if (delta < -0.2) return 'declining';  // 兴趣下降超过 20%
  if (topic.userInterest < 0.1) return 'new';  // 全新主题
  return 'stable';
}
```

**UI 呈现（MemoryPage 中）：**

```typescript
// trending_up 图标 + "Rust 兴趣上升"
// trending_down 图标 + "Web3 兴趣下降"
// trending_flat 图标 + "Node.js 兴趣稳定"
// new_label 图标 + "Go 新主题"
```

---

## 🎯 Generative Memory (生成式记忆)

### 问题 8: 为什么 Recommendation 有 personalReason 和 expertReason 两个理由？

**代码位置：** `shared/types/memory.ts` (line 184-210)

**答案：**

```typescript
interface Recommendation {
  id: string;
  contentId: string;
  score: number;
  personalReason: string;      // "因为你最近保存了 5 篇 Rust 文章"
  expertReason: string;         // "这篇文章被引用 100 次，被认为是 Rust 最佳实践指南"
  activeStyle: ReasonStyle;     // 当前显示哪种风格
  evidence: {
    episodicEntryIds: string[];
    semanticEntityIds: string[];
    generativeInsightIds: string[];
  };
  recommendedAt: string;
  hasFeedback: boolean;
}
```

**两种理由的目的：透明性 + 多维度**

| 风格 | 用途 | 代表什么 |
|------|------|---------|
| personalReason | "为什么推荐你" | 用户的行为历史 |
| expertReason | "为什么这篇好" | 内容的客观价值 |

**用户场景：**

```
用户看到推荐文章，可以点击 "Why This?" 按钮
  → 默认显示 personalReason（用户相关性）
  → 用户可以切换到 expertReason（内容价值）
```

**具体例子：**

```typescript
// 场景：推荐论文"Attention Is All You Need"

personalReason: "你在过去 3 个月保存了 7 篇 NLP 相关论文，这篇文章涉及你关注的核心概念。"

expertReason: "这篇论文是 Transformer 架构的奠基之作，被引用超过 100,000 次，被认为是 NLP 领域最重要的论文之一。"

// 用户可能的反应：
// - 只关心 personalReason → 信任系统了解自己
// - 只关心 expertReason → 信任系统的品味判断
// - 两个都看 → 充分信任系统的推荐
```

**实现位置（MemoryPage 中）：**

```tsx
<FeedCard>
  <h3>{recommendation.content.title}</h3>
  <p>{recommendation.personalReason}</p>
  <button onClick={() => toggleStyle('expert')}>
    Switch to expert reason →
  </button>
</FeedCard>
```

---

## 🔄 Pipeline Types

### 问题 9: Pipeline 有 8 个阶段，为什么顺序是这样的？能否重新排序？

**代码位置：** `shared/types/pipeline.ts` (line 8-19)

**答案：**

```typescript
export type PipelineStage =
  | 'fetch'                    // 1. 获取
  | 'clean'                    // 2. 清理
  | 'dedup_url'                // 3. URL 去重
  | 'dedup_simhash'            // 4. 内容去重
  | 'dedup_embedding'          // 5. 语义去重
  | 'summarize'                // 6. 生成摘要
  | 'extract_entities'         // 7. 提取实体
  | 'match_memory'             // 8. 匹配记忆
  | 'generate_recommendation'  // 9. 生成推荐
  | 'push';                    // 10. 推送
```

**为什么这个顺序？**

```
fetch
  ↓ (获得原始内容)
clean
  ↓ (移除 HTML, 脚本, 格式化)
dedup_url
  ↓ (快速过滤：完全相同的 URL)
dedup_simhash
  ↓ (过滤：内容相似的文章，如转载)
dedup_embedding
  ↓ (过滤：语义相似的文章)
summarize
  ↓ (生成摘要，用于展示 & 后续处理)
extract_entities
  ↓ (提取知识实体，用于记忆系统)
match_memory
  ↓ (查询用户历史，计算相关性)
generate_recommendation
  ↓ (生成推荐理由，计算推荐分数)
push
  ↓ (发送给用户)
```

**为什么不能重新排序？**

| 调换 | 问题 |
|------|------|
| 先 extract_entities 再 dedup | 浪费计算：重复内容也被提取实体 |
| 先 generate_recommendation 再 summarize | 错误：推荐理由需要摘要作为上下文 |
| 先 match_memory 再 clean | 噪音：清理前的脏数据导致匹配失误 |

**关键依赖：**

```
summarize 必须 → 在 extract_entities 之前
  (实体提取用摘要，减少噪音)

extract_entities 必须 → 在 match_memory 之前
  (记忆匹配需要实体信息)

match_memory 必须 → 在 generate_recommendation 之前
  (推荐理由需要匹配结果)
```

---

### 问题 10: StageResult 为什么需要 'meta' 字段？

**代码位置：** `shared/types/pipeline.ts` (line 22-37)

**答案：**

```typescript
interface StageResult {
  stage: PipelineStage;
  inputCount: number;     // 这个阶段输入了多少项
  outputCount: number;    // 输出了多少项
  skippedCount: number;   // 跳过了多少项
  errorCount: number;     // 出错了多少项
  durationMs: number;     // 耗时多少毫秒
  meta?: Record<string, unknown>;  // 阶段特有的元数据
}
```

**meta 的用途：存储阶段特有的诊断信息**

**示例：**

```typescript
// dedup_simhash 阶段
meta: {
  averageSimhash: "0.87",
  deduped_count: 12,
  threshold: 0.9
}

// summarize 阶段
meta: {
  avgSummaryLength: 156,
  aiModel: "gpt-3.5-turbo",
  avgDurationPerItem: 520  // ms
}

// match_memory 阶段
meta: {
  avgRelevanceScore: 0.64,
  entitiesMatched: 234,
  topicMatches: 18
}

// generate_recommendation 阶段
meta: {
  recommendationsGenerated: 15,
  avgConfidence: 0.72,
  failedReasons: {
    "low_score": 5,
    "duplicate": 3
  }
}
```

**在 UI 中的应用（PipelineViz 组件）：**

```tsx
// 用户可以展开每个阶段，看详细统计
<StageRow stage={result.stage} meta={result.meta}>
  Input: {result.inputCount} → Output: {result.outputCount}
  Skipped: {result.skippedCount}, Errors: {result.errorCount}
  Duration: {result.durationMs}ms
  
  {result.meta && (
    <DetailedStats stats={result.meta} />
  )}
</StageRow>
```

---

## 🧪 检查清单

- [ ] 能解释 ContentItem 的 10 个核心字段
- [ ] 理解 TimeOfDay 与用户行为的关联
- [ ] 知道为什么要区分 'view' 和 'read'
- [ ] 理解 sourceTrace 的溯源作用
- [ ] 能解释 EpisodicEntry vs SemanticEntity
- [ ] 知道 TopicCluster.trend 如何影响推荐策略
- [ ] 理解双风格理由的设计意图
- [ ] 能说出 Pipeline 8 个阶段的正确顺序及原因
- [ ] 理解 StageResult.meta 的诊断用途

---

## 🔗 下一步

学完第一阶段后，继续查看实际代码实现：
1. 查看 `packages/memory/src/episodic.ts` 如何实现 EpisodicMemory
2. 查看 `packages/storage/src/sqlite-storage.ts` 如何映射类型到数据库表
3. 进入第二阶段：存储层
