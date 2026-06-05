# 第三阶段深度学习：三层记忆系统 (Memory)

## 📍 位置
`packages/memory/src/` 包含三层记忆的实现

## 🎯 核心概念
如何在内存中高效地维护用户的三层记忆，并支持快速查询和更新。

---

## 💭 Layer 1: Episodic Memory (情节记忆)

### 问题 1: EpisodicMemory 如何通过双索引实现快速查询？

**代码位置：** `packages/memory/src/episodic.ts` (line 16-46)

**答案：**

```typescript
export class EpisodicMemory {
  // 主索引：Entry ID → Entry
  private entries: Map<string, EpisodicEntry> = new Map();
  
  // 二级索引：Content ID → Entry IDs[]
  private byContent: Map<string, string[]> = new Map();

  write(params: {...}): EpisodicEntry {
    const entry: EpisodicEntry = {
      id: randomUUID(),
      contentId: params.contentId,
      action: params.action,
      context: params.context,
      ...
    };
    
    // 双向索引
    this.entries.set(entry.id, entry);
    
    const ids = this.byContent.get(params.contentId) ?? [];
    ids.push(entry.id);
    this.byContent.set(params.contentId, ids);
    
    return entry;
  }

  getByContentId(contentId: string): EpisodicEntry[] {
    const ids = this.byContent.get(contentId) ?? [];
    return ids
      .map((id) => this.entries.get(id))
      .filter((e): e is EpisodicEntry => e !== undefined);
  }
}
```

**为什么需要双索引？**

```
查询需求 1：获取某篇文章的所有用户行为
  例：getByContentId('article-123')
  需要：按 content ID 快速定位
  
查询需求 2：获取某条行为的详细信息
  例：getById('entry-456')
  需要：按 entry ID 快速定位

双索引结构：
  entries: Map<entryId, entry>       ← 支持查询需求 2
  byContent: Map<contentId, [ids]>   ← 支持查询需求 1

性能：
  getById(id)：O(1) 哈希查找
  getByContentId(id)：O(1) + O(n)，n = 该内容的记录数（通常 1-10）
```

**实际场景：**

```typescript
// 场景：用户阅读了文章 A，系统要记录行为并更新相关数据

const content = { id: 'article-123', title: '...' };

// 写入行为
const entry = episodic.write({
  contentId: 'article-123',
  action: 'read',
  context: { timeOfDay: 'morning', dayType: 'weekday', timestamp: '...' },
  readDurationSec: 120
});

// 后续查询：这篇文章用户看过多少次？
const entries = episodic.getByContentId('article-123');
// ← 快速返回：[entry1, entry2, entry3]

// 计算内容亲和度
const affinity = episodic.getContentAffinity('article-123');
// → 根据读取次数、保存、分享等行为计算
```

**内存占用：**

```
假设 1000 篇文章，每篇平均 5 个用户行为记录 = 5000 条记录

entries: 5000 个 entry 对象，每个 ~500 字节 = 2.5 MB
byContent: 1000 个数组，每个数组 ~5 个 ID = 40 KB

总计：~2.5 MB，非常高效
```

---

### 问题 2: getRecentStats() 如何计算用户的近期行为统计？

**代码位置：** `packages/memory/src/episodic.ts` (line 86-124)

**答案：**

```typescript
getRecentStats(hours: number = 24): {
  totalActions: number;
  readCount: number;
  saveCount: number;
  dismissCount: number;
  avgReadDurationSec: number;
  topTimeOfDay: TimeOfDay | null;
  topDayType: DayType | null;
} {
  // 1️⃣ 时间范围查询
  const since = new Date(Date.now() - hours * 3600_000).toISOString();
  const recent = this.query({
    timeRange: { from: since, to: new Date().toISOString() }
  });

  // 2️⃣ 按行为类型分类
  const readEntries = recent.filter((e) => e.action === 'read');
  const saveEntries = recent.filter((e) => e.action === 'save');
  const dismissEntries = recent.filter((e) => e.action === 'dismiss');

  // 3️⃣ 计算时间段频率（模式识别）
  const todCounts = new Map<TimeOfDay, number>();
  const dayTypeCounts = new Map<DayType, number>();
  
  for (const e of recent) {
    todCounts.set(
      e.context.timeOfDay,
      (todCounts.get(e.context.timeOfDay) ?? 0) + 1
    );
    dayTypeCounts.set(
      e.context.dayType,
      (dayTypeCounts.get(e.context.dayType) ?? 0) + 1
    );
  }

  // 4️⃣ 找出最常见的时间段
  const topTimeOfDay = [...todCounts.entries()]
    .sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  
  const topDayType = [...dayTypeCounts.entries()]
    .sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // 5️⃣ 计算平均阅读时长
  const totalReadDuration = readEntries.reduce(
    (sum, e) => sum + (e.readDurationSec ?? 0),
    0
  );
  const avgReadDurationSec = readEntries.length > 0
    ? totalReadDuration / readEntries.length
    : 0;

  return {
    totalActions: recent.length,
    readCount: readEntries.length,
    saveCount: saveEntries.length,
    dismissCount: dismissEntries.length,
    avgReadDurationSec,
    topTimeOfDay,
    topDayType,
  };
}
```

**实际应用场景：**

```typescript
// 场景：MemoryPage 展示用户的近期活动摘要

const stats24h = episodic.getRecentStats(24);

// UI 展示：
// 过去 24 小时：
// - 总行为数：42
// - 阅读：12 次，平均 5.2 分钟
// - 保存：5 次
// - 忽略：8 次
// - 最活跃时段：forenoon (工作间隙)
// - 最活跃日期：weekday

const stats7d = episodic.getRecentStats(24 * 7);  // 7 天
// 对比 7 天数据，分析长期趋势
```

**推荐算法的应用：**

```typescript
// 基于用户的活动模式调整推荐策略

if (stats.topTimeOfDay === 'morning') {
  // 用户早上活跃 → 推送快速、有趣的内容
  recommendations = recommendations
    .filter(r => r.content.readingTimeMin <= 5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
} else if (stats.topTimeOfDay === 'night') {
  // 用户晚上活跃 → 推送深度、长文
  recommendations = recommendations
    .filter(r => r.content.readingTimeMin >= 15)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
```

---

### 问题 3: getContentAffinity() 如何计算内容亲和度？

**代码位置：** `packages/memory/src/episodic.ts` (line 126-141)

**答案：**

```typescript
getContentAffinity(contentId: string): number {
  // 1️⃣ 获取该内容的所有用户行为
  const entries = this.getByContentId(contentId);
  if (entries.length === 0) return 0.5;  // 默认中性

  // 2️⃣ 根据行为类型计算分数
  let score = 0;
  for (const e of entries) {
    switch (e.action) {
      case 'save':
      case 'share':
        score += 1.0;  // 最强信号
        break;
      
      case 'read':
        // 区分深度阅读 vs 浅度阅读
        score += (e.readProgress ?? 0.5) > 0.5 ? 0.8 : 0.3;
        break;
      
      case 'annotate':
        score += 0.7;  // 强信号
        break;
      
      case 'view':
      case 'click':
        score += 0.1;  // 弱信号
        break;
      
      case 'dismiss':
      case 'skip':
        score -= 0.5;  // 负信号
        break;
    }
  }

  // 3️⃣ 正规化到 [0, 1]
  return Math.max(0, Math.min(1, 0.5 + score / (entries.length * 2)));
}
```

**行为权重解析：**

| 行为 | 权重 | 含义 | 例子 |
|------|------|------|------|
| save/share | 1.0 | 用户明确认可 | "我喜欢这个，保存了" |
| read (>50%) | 0.8 | 深度阅读 | 花 30 分钟读完文章 |
| read (≤50%) | 0.3 | 浅度阅读 | 读了一半就退出 |
| annotate | 0.7 | 主动做笔记 | "这个方法我以后会用" |
| view/click | 0.1 | 弱信号 | 点开看了一眼 |
| dismiss/skip | -0.5 | 明确拒绝 | 用户故意跳过 |

**计算例子：**

```
场景：计算文章 "Rust Best Practices" 的亲和度

用户行为历史：
  1. view (2024-01-01) → score += 0.1
  2. read (readProgress=0.8) (2024-01-02) → score += 0.8
  3. save (2024-01-03) → score += 1.0
  4. click (2024-01-05) → score += 0.1
  5. annotate (2024-01-05) → score += 0.7
  
总得分：score = 0.1 + 0.8 + 1.0 + 0.1 + 0.7 = 2.7
行为数：entries.length = 5

正规化公式：
  base = 0.5 (默认中性)
  delta = score / (entries.length * 2) = 2.7 / (5 * 2) = 0.27
  affinity = 0.5 + 0.27 = 0.77

→ 亲和度 0.77 (很高！用户很喜欢这篇)
```

**在推荐中的应用：**

```typescript
// 场景：计算推荐分数时考虑历史行为

async computeRecommendationScore(
  content: ContentItem,
  relatedEntities: SemanticEntity[]
): Promise<number> {
  // 基础分：根据新鲜度、质量等
  let score = 0.5;
  
  // 加分：用户历史喜欢相关实体
  for (const entity of relatedEntities) {
    score += entity.userAffinity * 0.1;
  }
  
  // 减分：用户历史不喜欢这类内容
  const contentAffinity = this.episodic.getContentAffinity(content.id);
  if (contentAffinity < 0.3) {
    score *= 0.5;  // 用户之前跳过过这类内容
  }
  
  return Math.min(1, score);
}
```

---

## 🧠 Layer 2: Semantic Memory (语义记忆)

### 问题 4: SemanticMemory 如何通过多个索引支持不同的查询？

**代码位置：** `packages/memory/src/semantic.ts` (line 15-20)

**答案：**

```typescript
export class SemanticMemory {
  // 主索引：Entity ID → Entity
  private entities: Map<string, SemanticEntity> = new Map();
  
  // 二级索引：Entity Name → Entity ID
  private nameIndex: Map<string, string> = new Map();
  
  // 关系列表
  private relations: SemanticRelation[] = [];
  
  // 三级索引：主题 ID → 主题
  private topics: Map<string, TopicCluster> = new Map();
  
  // 四级索引：Entity Type → Set<Entity IDs>
  private typeIndex: Map<EntityType, Set<string>> = new Map();
}
```

**为什么需要 4 个不同的索引？**

```
查询需求 1：按 Entity ID 获取详情
  例：getEntity('entity-123')
  索引：entities Map
  速度：O(1)

查询需求 2：按 Entity 名称查询（去重）
  例：getEntityByName('TensorFlow')
  索引：nameIndex Map
  速度：O(1)
  用途：避免创建重复实体

查询需求 3：按类型列出所有实体
  例：getEntitiesByType('tech')
  索引：typeIndex Map<type, Set<ids>>
  速度：O(n)，n = 该类型的实体数
  用途：推荐相关技术文章

查询需求 4：按名称前缀搜索
  例：searchEntities('Rust')
  索引：全表扫描 + 排序
  速度：O(n log n)
  用途：UI 搜索框自动完成
```

**实际代码流程：**

```typescript
// 1. 从文章提取实体
const entities = [
  { name: 'TensorFlow', type: 'tech', confidence: 0.95 },
  { name: 'Google', type: 'org', confidence: 0.92 }
];

// 2. 导入到语义记忆
for (const entity of entities) {
  semantic.addEntity({
    name: entity.name,
    type: entity.type,
    contentId: 'article-1'
  });
}

// 3. 后续查询

// 查询 1：获取所有技术实体
const allTech = semantic.getEntitiesByType('tech');
// → [TensorFlow, PyTorch, Rust, ...]

// 查询 2：查询 TensorFlow 的相关实体
const tfEntity = semantic.getEntityByName('TensorFlow');
// → 快速查到 entity ID，然后获取详情

// 查询 3：搜索 'Tensor' 开头的实体
const matches = semantic.searchEntities('Tensor');
// → [TensorFlow, TensorRT, ...]

// 查询 4：获取 TensorFlow 的相关内容
const relatedContents = tfEntity.contentIds;
// → ['article-1', 'article-5', 'article-12']
```

---

### 问题 5: addEntity() 如何处理重复实体的去重？

**代码位置：** `packages/memory/src/semantic.ts` (line 22-63)

**答案：**

```typescript
addEntity(params: {
  name: string;
  type: EntityType;
  description?: string;
  embedding?: number[];
  contentId?: string;
  attributes?: Record<string, string>;
}): SemanticEntity {
  // 1️⃣ 检查是否已存在
  const existingId = this.nameIndex.get(params.name);
  
  if (existingId) {
    // 2️⃣ 存在 → 更新
    const existing = this.entities.get(existingId)!;
    
    // 递增频率
    existing.frequency += 1;
    
    // 更新最后见到时间
    existing.lastSeenAt = new Date().toISOString();
    
    // 补充描述（如果新数据有）
    if (params.description && !existing.description) {
      existing.description = params.description;
    }
    
    // 补充关联内容
    if (params.contentId && !existing.contentIds.includes(params.contentId)) {
      existing.contentIds.push(params.contentId);
    }
    
    // 更新向量（新模型可能更准）
    if (params.embedding) {
      existing.embedding = params.embedding;
    }
    
    return existing;
  }

  // 3️⃣ 不存在 → 创建新实体
  const entity: SemanticEntity = {
    id: randomUUID(),
    name: params.name,
    type: params.type,
    description: params.description,
    embedding: params.embedding,
    frequency: 1,
    lastSeenAt: new Date().toISOString(),
    userAffinity: 0.5,  // 初始中性
    contentIds: params.contentId ? [params.contentId] : [],
    attributes: params.attributes,
  };

  // 4️⃣ 建立所有索引
  this.entities.set(entity.id, entity);
  this.nameIndex.set(params.name, entity.id);
  
  if (!this.typeIndex.has(params.type)) {
    this.typeIndex.set(params.type, new Set());
  }
  this.typeIndex.get(params.type)!.add(entity.id);
  
  return entity;
}
```

**去重场景：**

```
场景 1：同一篇文章提取多次

时刻 1：文章 A 提取实体 → ['TensorFlow', 'Google']
  → addEntity('TensorFlow') → 创建新实体，frequency = 1

时刻 2：文章 A 重新处理
  → addEntity('TensorFlow') → 找到已存在的实体
    → frequency = 2, lastSeenAt = 当前时间
    → 返回同一个实体对象

结果：不会创建重复，避免知识图谱混乱


场景 2：多篇文章提到同一实体

文章 A：提取 → addEntity('TensorFlow', 'tech', contentId='article-1')
文章 B：提取 → addEntity('TensorFlow', 'tech', contentId='article-2')
文章 C：提取 → addEntity('TensorFlow', 'tech', contentId='article-3')

结果：
  - frequency = 3
  - contentIds = ['article-1', 'article-2', 'article-3']
  - 系统知道这三篇文章都提到 TensorFlow
```

**数据演变：**

```
初始：
  nameIndex: {}
  entities: {}

处理文章 1:
  nameIndex: { 'TensorFlow': 'entity-123' }
  entities: { 'entity-123': {name: 'TensorFlow', frequency: 1, contentIds: ['article-1']} }

处理文章 2:
  nameIndex: { 'TensorFlow': 'entity-123' }
  entities: { 'entity-123': {name: 'TensorFlow', frequency: 2, contentIds: ['article-1', 'article-2']} }

处理文章 3:
  nameIndex: { 'TensorFlow': 'entity-123' }
  entities: { 'entity-123': {name: 'TensorFlow', frequency: 3, contentIds: ['article-1', 'article-2', 'article-3']} }
```

---

### 问题 6: updateAffinity() 如何在 [0, 1] 范围内保持数值？

**代码位置：** `packages/memory/src/semantic.ts` (line 84-88)

**答案：**

```typescript
updateAffinity(entityId: string, delta: number): void {
  const entity = this.entities.get(entityId);
  if (!entity) return;
  
  // 关键：使用 Math.max / Math.min 限制范围
  entity.userAffinity = Math.max(0, Math.min(1, entity.userAffinity + delta));
}
```

**为什么需要限制？**

```
userAffinity 代表用户对该实体的关注度，范围 [0, 1]：
  0.0 = 用户完全不感兴趣
  0.5 = 中性（默认）
  1.0 = 用户高度关注

如果不限制：
  userAffinity 可能变成 -0.5 或 2.5 → 无意义

通过 Math.max(0, ...) 确保 >= 0
通过 Math.min(1, ...) 确保 <= 1
```

**应用场景：**

```typescript
// 场景：用户保存了包含 TensorFlow 的文章

// 第 1 次保存
entity.userAffinity = 0.5
updateAffinity('tensorflow-entity', +0.2)
// → 0.5 + 0.2 = 0.7

// 第 2 次保存
entity.userAffinity = 0.7
updateAffinity('tensorflow-entity', +0.2)
// → 0.7 + 0.2 = 0.9

// 第 3 次保存
entity.userAffinity = 0.9
updateAffinity('tensorflow-entity', +0.2)
// → Math.min(1, 0.9 + 0.2) = Math.min(1, 1.1) = 1.0
// → 到达上限

// 用户忽略了一篇包含 TensorFlow 的文章
entity.userAffinity = 1.0
updateAffinity('tensorflow-entity', -0.3)
// → Math.max(0, 1.0 - 0.3) = 0.7
```

**推荐算法中的应用：**

```typescript
// 高亲和度实体 → 推荐更多相关内容
if (entity.userAffinity > 0.8) {
  // 积极推荐
  recommendations.push(...findRelatedContent(entity, topK=10));
} else if (entity.userAffinity > 0.5) {
  // 常规推荐
  recommendations.push(...findRelatedContent(entity, topK=5));
} else if (entity.userAffinity < 0.3) {
  // 限制推荐
  recommendations = recommendations.filter(
    r => !r.content.entities.some(e => e.name === entity.name)
  );
}
```

---

## 🆕 新增：MemoryManager 协调层（v2.0）

### 问题 7: MemoryManager 如何统一协调三层记忆？

**代码位置：** `packages/memory/src/manager.ts`

**答案：**

MemoryManager 是三层记忆的统一入口，上层组件（Pipeline、Web API）只与 MemoryManager 交互，不直接调用各层：

```typescript
export class MemoryManager {
  private episodic: EpisodicMemory;
  private semantic: SemanticMemory;
  private generative: GenerativeMemory;
  private storage: IStorage;

  // 核心 API 方法
  async recordAction(params: {
    content: ContentItem;
    action: UserAction;
    context: ActionContext;
  }): Promise<MemoryDiff>
  // 同时更新 Episodic + Semantic + 返回 MemoryDiff

  async recordEngagement(params: {
    contentId: string;
    action: 'like' | 'save' | 'dismiss';
  }): Promise<MemoryDiff>
  // 处理用户三档反馈，返回实体亲和度变化

  async ingestContent(content: ContentItem): Promise<IngestResult>
  // Pipeline 阶段后，将处理结果写入所有三层记忆

  async generateRecommendations(options: {
    contentPool: ScoredContent[];
    algorithm: AlgoMode;
  }): Promise<Recommendation[]>
  // 根据算法模式生成推荐列表

  async scoreContent(
    content: ContentItem,
    userEntities: SemanticEntity[],
    recentStats: RecentStats
  ): Promise<number>
  // 7 维评分公式
}
```

**为什么需要 MemoryManager？**

```
设计模式：Facade（外观模式）

问题：
  Pipeline → EpisodicMemory.record()
  Pipeline → SemanticMemory.importEntities()
  Pipeline → GenerativeMemory.generate()
  Pipeline → Storage.save()
  └─ 每次都要手动协调 4 个组件，极易出错

解决方案：
  Pipeline → MemoryManager.ingestContent(content)
  └─ 内部自动完成 4 步操作，保证原子性

优势：
  1. 上层代码简洁：一次调用完成所有记忆更新
  2. 事务一致性：要么全部成功，要么全部失败
  3. 可测试性：Mock MemoryManager 即可测试 Pipeline
```

**实际流程：**

```
用户保存了文章 A
  ↓
MemoryManager.recordEngagement({ contentId: 'A', action: 'save' })
  ↓ [内部步骤]
  步骤 1: 查询文章 A 的关联实体
    → [TensorFlow, Google]
  
  步骤 2: EpisodicMemory 写入行为
    → episodic.write({ contentId: 'A', action: 'save' })
  
  步骤 3: SemanticMemory 更新所有关联实体亲和度
    → semantic.updateAffinity('TensorFlow', +0.5)
    → semantic.updateAffinity('Google', +0.5)
  
  步骤 4: 查询更新后的值，计算 diff
    → TensorFlow: 0.65 → 0.95, delta: +0.30
    → Google: 0.45 → 0.70, delta: +0.25
  
  步骤 5: 返回 MemoryDiff
    → { entityChanges: [...], summary: "..." }
```

---

## 🆕 新增：生成式记忆置信度评估（v2.0）

### 问题 8: GenerativeMemory 如何生成双风格推荐理由并评估质量？

**代码位置：** `packages/memory/src/generative.ts`

**答案：**

```typescript
export class GenerativeMemory {
  // 主入口：为推荐内容生成双风格理由
  async generateRecommendationReasons(
    content: ContentItem,
    userEntities: SemanticEntity[],
    recentActions: EpisodicEntry[]
  ): Promise<{
    personalReason: string;  // 用户视角："你在关注 TensorFlow..."
    expertReason: string;    // 专家视角："本文在 Transformer..."
    confidence: number;      // 置信度 0-1
  }> {
    // 1. 评估置信度
    const confidence = await this.evaluateConfidence(
      content, userEntities, recentActions
    );

    // 2. 低置信度时使用模板（fallback）
    if (confidence < 0.35) {
      return this.generateFallbackReasons(content);
    }

    // 3. 高置信度时使用 LLM 生成
    const prompt = this.buildPrompt(content, userEntities, recentActions);
    const response = await this.callLLM(prompt);
    return this.parseResponse(response, confidence);
  }
}
```

**双风格理由的设计意图：**

```
personalReason（用户视角，主观）:
  示例："你最近关注 TensorFlow，这篇文章恰好深入介绍了它的新特性"
  特点：引用用户的个人行为历史
  目的：让用户感到"系统了解我"

expertReason（专家视角，客观）:
  示例："本文深入分析了 Transformer 架构的注意力机制改进，技术深度较高"
  特点：引用内容的客观价值
  目的：让用户感到"这篇有干货"

为什么需要两种？
  不同用户在不同场景下的偏好不同：
    初学者 → 更看重 personal（"适合我的水平"）
    专家 → 更看重 expert（"有技术深度"）
    晚上 → 更看重 personal（"轻松一点"）
    早上 → 更看重 expert（"高效获取信息"）
```

**Fallback 模板机制：**

```
当置信度 < 0.35 时，不调用 LLM，直接返回模板：

  新用户（无行为历史）：
    personal: "这是今天的热门内容，值得一看"
    expert: "本文来自 {{source}}，阅读时长约 {{minutes}} 分钟"

  已有少量行为：
    personal: "看你关注了 {{entity}}，这篇可能感兴趣"
    expert: "本文讨论了 {{topic}} 方向的新进展"

为什么需要 fallback？
  1. 成本控制：LLM 调用需要 token，低置信度时不准且浪费
  2. 新用户友好：新用户没有历史，强 LLM 理由没有意义
  3. 体验保护：不生成"猜测用户兴趣"的虚假理由
```

---

## 🆕 新增：7 维评分公式（v2.0）

### 问题 9: 推荐分数如何从 7 个维度综合计算？

**代码位置：** `packages/memory/src/manager.ts` 约 line 624 的 scoreContent()

**答案：**

```typescript
async scoreContent(
  content: ContentItem,
  userEntities: SemanticEntity[],
  recentStats: RecentStats
): Promise<number> {
  const weights = {
    topicRelevance: 0.25,    // 主题相关性
    memoryMatch: 0.20,       // 记忆匹配度
    behaviorSignals: 0.15,   // 行为信号强度
    sourceQuality: 0.15,     // 来源质量
    freshness: 0.10,         // 内容新鲜度
    contentQuality: 0.10,    // 内容质量
    explorationValue: 0.05,  // 探索价值
  };

  let score = 0;
  let totalWeight = 0;

  for (const [dimension, weight] of Object.entries(weights)) {
    const value = await this.computeDimension(content, dimension);
    score += value * weight;
    totalWeight += weight;
  }

  return score / totalWeight;  // 归一化到 0-1
}
```

**7 个维度的详细解释：**

```
topicRelevance (0.25) — 最大权重
  计算：内容主题与用户兴趣主题的匹配度
  数据源：SemanticMemory.topicClusters
  例子：用户关注 AI → AI 相关文章 topicRelevance = 0.9
  为什么权重最高？主题匹配是推荐最核心的依据

memoryMatch (0.20)
  计算：内容的实体与用户实体的亲和度均值
  数据源：SemanticEntity.userAffinity
  例子：TensorFlow(0.8) + Google(0.6) → avg = 0.7
  为什么独立于 topicRelevance？一篇文章可能匹配多个独立实体

behaviorSignals (0.15)
  计算：用户对同类内容的历史行为模式
  数据源：EpisodicMemory.getContentAffinity()
  例子：用户经常保存技术文章 → behaviorSignals = 0.8

sourceQuality (0.15)
  计算：文章来源的可信度和历史表现
  数据源：内容源的历史打开率、平均阅读时长
  例子：infoq.com → sourceQuality = 0.9

freshness (0.10)
  计算：内容的时效性衰减
  公式：Math.max(0, 1 - hoursSincePublish / (24 * 7))
  例子：发布 1 天 → freshness ≈ 0.86；发布 7 天 → freshness ≈ 0

contentQuality (0.10)
  计算：内容本身的特征（有摘要、有图片、长度适中）
  数据源：ContentItem 的字段完整性
  例子：有摘要 + 有封面图 → 0.8；只有标题 → 0.3

explorationValue (0.05)
  计算：内容与用户历史兴趣的差异度（反信息茧房）
  数据源：computeExploreScore()
  例子：用户只看 AI → 一篇体育新闻 explorationValue = 0.9
  权重最低但必不可少：保证用户能看到新领域的内容
```

**计算示例：**

```
文章 "Rust 在 AI 框架中的应用"

维度              得分    权重    加权
────────────────────────────────────────
topicRelevance    0.85   0.25    0.2125
memoryMatch       0.72   0.20    0.1440
behaviorSignals   0.60   0.15    0.0900
sourceQuality     0.80   0.15    0.1200
freshness         0.95   0.10    0.0950
contentQuality    0.70   0.10    0.0700
explorationValue  0.30   0.05    0.0150
────────────────────────────────────────
总分              0.75   1.00    0.7465

→ 推荐分数 0.75（较高，可以推荐）
```

---

## 🆕 新增：探索模式（v2.0）

### 问题 10: computeExploreScore() 如何打破信息茧房？

**代码位置：** `packages/web/server/recommendation-ranking.ts`

**答案：**

```typescript
function computeExploreScore(
  content: ContentItem,
  userEntities: SemanticEntity[]
): number {
  // 1. 获取用户最熟悉的前 K 个实体
  const topEntities = userEntities
    .sort((a, b) => b.userAffinity - a.userAffinity)
    .slice(0, 10);

  // 2. 计算内容与熟悉实体的重合度
  const contentEntityNames = new Set(
    content.entities?.map(e => e.name) ?? []
  );

  let overlap = 0;
  for (const entity of topEntities) {
    if (contentEntityNames.has(entity.name)) {
      overlap += entity.userAffinity;
    }
  }

  // 3. 重合度越低，探索价值越高
  const avgAffinity = overlap / Math.max(contentEntityNames.size, 1);
  return 1 - Math.min(1, avgAffinity);
}
```

**核心策略：8 新方向 + 2 贴合兴趣**

```
推荐池的组成：

  80% 探索内容（新方向）:
    来源：用户不常看的领域、新来源
    目的：拓展视野，发现新兴趣
    评分：explorationValue 高的内容
  
  20% 贴合内容（熟悉兴趣）:
    来源：用户历史高亲和度实体相关
    目的：保证基本阅读体验
    评分：topicRelevance + memoryMatch 高的内容

推荐列表最终排序：
  finalScore = weightedScore * (1 - exploreRatio) 
              + exploreScore * exploreRatio

  其中 exploreRatio = 0.8（默认 80% 探索）
  用户可以在 ControlPage 调整这个比例
```

**为什么需要探索模式？**

```
信息茧房问题：
  传统推荐系统 → 只看用户喜欢的 → 视野越来越窄
  OpenClaude 方案 → 主动引入 80% 新内容 → 发现新兴趣

实际例子：
  用户只看 AI 新闻 2 周了
  ┌─────────────────────────────────────────┐
  │ 传统推荐：AI 文章 × 10                  │
  │   → 用户越来越只了解 AI                 │
  ├─────────────────────────────────────────┤
  │ OpenClaude：AI × 2 + 体育 × 3 +         │
  │            科技 × 2 + 经济 × 1 +        │
  │            历史 × 1 + 生物 × 1          │
  │   → 用户发现也喜欢历史内容              │
  └─────────────────────────────────────────┘
```

---

## 🆕 新增：反馈循环与 MemoryDiff（v2.0）

### 问题 11: 用户反馈如何通过 MemoryDiff 形成完整循环？

**代码位置：** `packages/web/server/routes/actions.ts`

**答案：**

```
完整反馈循环：

用户操作 → POST /api/actions → MemoryDiff → 前端展示 → 用户理解系统变化
  └────────────────────── 下次推荐使用新亲和度 ──────────────────────┘

详细流程：
  用户点击"喜欢"按钮
    ↓
  ① POST /api/actions { contentId, action: 'like' }
    ↓
  ② MemoryManager.recordEngagement({ contentId, action: 'like' })
    ├─ 步骤 1: 查询文章关联实体
    ├─ 步骤 2: 每个实体 updateAffinity(+0.3)
    ├─ 步骤 3: 更新 TopicCluster 强度
    └─ 步骤 4: 持久化到 SQLite
    ↓
  ③ 返回 MemoryDiff:
    {
      entityChanges: [
        { entityName: "TensorFlow", delta: +0.30, ... },
        { entityName: "AI", delta: +0.20, ... }
      ],
      summary: "偏好信号已记录，TensorFlow 亲和度 +0.30"
    }
    ↓
  ④ FeedCard 组件展示变化：
    "系统已记录你的偏好 → TensorFlow 关注度提升"
    ↓
  ⑤ 下次 generateRecommendations() 时：
    TensorFlow 相关内容排名提升
```

**三档反馈的 AffinityDelta 映射：**

```
反馈按钮     API action     AffinityDelta    前端文字
──────────────────────────────────────────────────────
👍 喜欢      'like'         +0.3             "已增强关联"
💾 保存      'save'         +0.5             "已收藏到知识库"
👎 不感兴趣  'dismiss'      -0.4             "已降低关联"

为什么用 sigmoid 而非线性？
  actionToAffinityDelta() 函数：
    正反馈：delta = 1 / (1 + e^(-x)) 形状，先快后慢
    负反馈：delta = -1 / (1 + e^(-x))，对称设计
  
  效果：
    第一次保存 → +0.5（大幅上升）
    第十次保存 → +0.05（接近饱和）
    
  原因：
    防止用户偶尔误操作导致大幅偏差
    多次正向行为才累积到高亲和度
```

---

## 🧪 检查清单（更新 v2.0）

- [ ] 理解双索引在 EpisodicMemory 中的作用
- [ ] 能解释 getRecentStats() 的 5 个统计指标
- [ ] 理解行为权重在亲和度计算中的含义
- [ ] 知道 SemanticMemory 的 4 个索引各自的用途
- [ ] 理解 addEntity() 的去重机制
- [ ] 能解释 updateAffinity() 的边界保护
- [ ] **Q7: 理解 MemoryManager 的外观模式设计**
- [ ] **Q8: 能解释双风格理由 + 置信度 fallback 机制**
- [ ] **Q9: 知道 7 维评分公式的权重分配和含义**
- [ ] **Q10: 理解 8+2 探索模式如何打破信息茧房**
- [ ] **Q11: 能描述 MemoryDiff 的完整反馈循环**

---

## 🔗 下一步

学完第三阶段后，继续进入第四阶段：
1. 查看 `packages/pipeline/src/index.ts` 的完整流程
2. 查看 `packages/web/server/recommendation-ranking.ts` 的探索模式
3. 理解每个处理阶段的实现
4. 进入第四阶段：内容流水线
