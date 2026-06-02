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

## 🧪 检查清单

- [ ] 理解双索引在 EpisodicMemory 中的作用
- [ ] 能解释 getRecentStats() 的 5 个统计指标
- [ ] 理解行为权重在亲和度计算中的含义
- [ ] 知道 SemanticMemory 的 4 个索引各自的用途
- [ ] 理解 addEntity() 的去重机制
- [ ] 能解释 updateAffinity() 的边界保护

---

## 🔗 下一步

学完第三阶段后，继续进入第四阶段：
1. 查看 `packages/pipeline/src/index.ts` 的完整流程
2. 理解每个处理阶段的实现
3. 进入第四阶段：内容流水线
