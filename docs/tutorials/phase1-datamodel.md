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

## 🆕 新增共享类型（v2.0）

### 问题 11: BrowserReadingEvent 如何追踪用户的阅读行为？

**代码位置：** `shared/types/browser.ts`

**答案：**

浏览器扩展通过 Chrome MV3 的 content.js，在用户打开页面时自动追踪阅读行为：

```typescript
export interface BrowserReadingEvent {
  id?: string;
  url: string;
  title: string;
  referrer?: string;
  activeTimeMs: number;   // 页面活跃时间（毫秒）
  scrollDepth: number;    // 滚动深度 0-100
  scrollMaxDepth: number; // 最大滚动深度
  eventType: 'heartbeat' | 'visibility' | 'focused';
  // 心跳：每 15 秒检测一次
  // 可见性：页面隐藏/显示时触发
  // 聚焦：用户开始阅读时触发
  sessionId: string;
  browser: string;
  os: string;
  deviceType: string;
  pageLoadTime: number;
  updatedAt?: string;
}
```

**关键设计原理：**

```
追踪机制：
  用户在页面活跃 → 每 15 秒心跳检测 →
    content.js 读取 activeTimeMs / scrollDepth
      ↓
    background.js 批量打包（batchDuration 5000ms）
      ↓
    POST /api/browser-events 写入 browser_event 表
      ↓
    MemoryManager 根据阅读时长更新 affinity

字段设计考虑：
  activeTimeMs 而非 readDuration：
    被动追踪无法区分"正在读"和"挂后台"
    通过 visibilitychange 事件过滤非活跃时段
  
  scrollMaxDepth vs scrollDepth：
    scrollDepth = 当前滚动位置
    scrollMaxDepth = 本次会话最高位置
    区分"扫了一眼" vs "认真阅读到底部"
```

**实际应用场景：**

```typescript
// 场景：系统根据被动阅读数据调整推荐

// 用户打开了文章 A 但没有保存
// 系统追踪到：
//   activeTimeMs: 180000 (3 分钟)
//   scrollMaxDepth: 92 (读到了底部)

// MemoryManager 判断：
//   180s > 120s 阈值 → 视为"深读"
//   → 触发 updateAffinity(+0.15)

// 相比主动保存（+1.0）信号弱，但胜在不需要用户操作
```

---

### 问题 12: AlgorithmModes 如何控制推荐策略？

**代码位置：** `shared/types/user-memory.ts`

**答案：**

```typescript
export type AlgoMode = 'off' | 'define' | 'adjust';

export interface AlgorithmPreferences {
  mode: AlgoMode;
  customRules?: CustomRule[];
  // define 模式时生效的关键词规则
  focusKeywords?: string[];    // 必须包含
  excludeKeywords?: string[];  // 必须排除
}

export interface CustomRule {
  id: string;
  field: 'title' | 'content' | 'source';
  operator: 'contains' | 'not_contains' | 'matches';
  value: string;
}
```

**三种模式对比：**

```
Off（关闭个性化）:
  - 不读取任何用户记忆
  - 按源质量 + 新鲜度排序
  - 等同"无推荐算法"的原始排序

Define（规则定义）:
  - 只使用 focusKeywords / excludeKeywords
  - 不过滤用户历史行为
  - 适合想要特定信息（如"只看 AI 新闻"）

Adjust（记忆驱动，默认）:
  - 完整使用三层记忆系统
  - 结合用户行为历史 + 实体亲和度
  - 自动适配用户的兴趣变化
```

**实际场景：**

```typescript
// 场景 1：用户只关心 AI 新闻
// 设置 mode: 'define'
// focusKeywords: ['AI', '人工智能', 'machine learning']
// → 只有包含这些关键词的内容才会被推荐

// 场景 2：用户想看全网热点
// 设置 mode: 'off'
// → 无个性化过滤，按新鲜度排序

// 场景 3：默认推荐
// 设置 mode: 'adjust'
// → MemoryManager 根据历史行为 + 实体亲和度自动排序
```

---

### 问题 13: MemoryDiff 如何帮助用户理解系统变化？

**代码位置：** `shared/types/memory.ts` + `packages/web/server/routes/actions.ts`

**答案：**

当用户执行操作（保存/喜欢/忽略）后，API 返回 MemoryDiff，展示这次操作对记忆系统的影响：

```typescript
export interface MemoryDiff {
  entityChanges: EntityAffinityDelta[];
  // 受影响的实体列表

  topicChanges: TopicAffinityDelta[];
  // 受影响的主题列表

  summary: string;
  // 自然语言描述的变化摘要
}

export interface EntityAffinityDelta {
  entityId: string;
  entityName: string;
  entityType: EntityType;
  oldValue: number;
  newValue: number;
  delta: number;  // 变化量，范围 [-1, 1]
}
```

**三档反馈的信号映射：**

```
反馈操作        AffinityDelta    含义
─────────────────────────────────────────
like (喜欢)     +0.3             强正面信号
save (保存)     +0.5             最强正面信号
dismiss (忽略)  -0.4             中等负面信号

每个操作会触发多个实体的批量更新：
  like 一篇文章
    → TensorFlow +0.3 (实体)
    → AI +0.2 (主题)
    → 技术文章 +0.1 (分类)
```

**API 返回示例：**

```json
{
  "entityChanges": [
    {
      "entityName": "OpenClaw",
      "entityType": "org",
      "oldValue": 0.65,
      "newValue": 0.95,
      "delta": 0.30
    }
  ],
  "summary": "增强了与 OpenClaw 的关联度 (+0.30)"
}
```

---

### 问题 14: UserArticleMemory 如何保存用户的阅读收藏？

**代码位置：** `shared/types/user-memory.ts`

**答案：**

```typescript
export interface SaveFolder {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  articleCount: number;
}

export interface UserArticleMemory {
  id?: string;
  contentId: string;
  url: string;
  title: string;
  savedAt: string;
  folderId?: string;    // 可选：归入收藏夹
  tags?: string[];      // 用户自定义标签
  notes?: string;       // 用户笔记
  readCount: number;
  lastReadAt?: string;
}
```

**设计思路：**

```
收藏夹 vs 标签的双重组织方式：

  收藏夹（文件夹）：
    ├─ 类似浏览器的书签栏
    ├─ 层级结构，适合分类管理
    └─ 一篇文章属于一个文件夹

  标签：
    ├─ 灵活标记，不限数量
    ├─ 适合跨分类检索
    └─ 一篇文章可以有多个标签

  存储方式：
    user_articles 表 + save_folder 表
    外键关联 folderId
```

---

### 问题 15: ConfidenceSignals 如何评估推荐理由的质量？

**代码位置：** `packages/memory/src/generative.ts`

**答案：**

```typescript
export interface ConfidenceSignals {
  entityAffinity: number;    // 实体亲和度信号 0-1
  topicStrength: number;     // 主题强度信号 0-1
  episodicEvidence: number;  // 行为证据信号 0-1
  contentAffinity: number;   // 内容亲和信号 0-1
  relationDensity: number;   // 关系密度信号 0-1
  signalBreadth: number;     // 信号广度 0-1
}
```

**6 维信号的评分标准：**

```
维度              高(>0.7)        中(0.3-0.7)     低(<0.3)
──────────────────────────────────────────────────────────
entityAffinity  用户关注该实体    一般关注         不熟悉
topicStrength   热门主题          稳定主题         新兴/冷门
episodicEvidence 多次正向行为     少量行为         无/负向行为
contentAffinity 历史喜欢同类      中性             跳过同类
relationDensity 实体关系紧密     少量关联         独立实体
signalBreadth   5+ 维度有信号     3-4 维           1-2 维

最终置信度 = 6 维度的加权平均
如果置信度 < 0.35 → 使用模板生成理由（fallback）
```

**实际场景：**

```typescript
// 场景：系统判断"为什么推荐这篇 Rust 文章"

const signals = await generative.evaluateConfidence(
  content,
  userEntities,
  recentActions
);

// 结果：
// {
//   entityAffinity: 0.85,    用户关注 Rust
//   topicStrength: 0.72,     编程语言是稳定主题
//   episodicEvidence: 0.60,  用户保存过 2 篇 Rust 文章
//   contentAffinity: 0.55,   历史对技术文章中性偏好
//   relationDensity: 0.45,   Rust 与系统编程相关
//   signalBreadth: 0.83,     6 维中有 5 维有效
// }

// 置信度 = avg ≈ 0.67 > 0.35
// → 使用 LLM 生成个性化推荐理由（personal + expert 双风格）
// 如果用户是新用户，置信度可能 < 0.35
// → fallback：使用模板 "根据你的兴趣推荐了这篇"
```

---

## 🧪 检查清单（新增 v2.0）

- [ ] 理解 BrowserReadingEvent 的 15 秒心跳机制
- [ ] 能解释三种 AlgoMode 的区别（Off/Define/Adjust）
- [ ] 知道 MemoryDiff 如何返回实体亲和度变化
- [ ] 理解 SaveFolder + UserArticleMemory 的设计
- [ ] 能解释 ConfidenceSignals 的 6 维评分标准
- [ ] 知道置信度 < 0.35 时的 fallback 机制
