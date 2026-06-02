# OpenClaude 三层记忆系统 — 深度设计文档

> 记忆系统是 OpenClaude 的核心创新。三层记忆不是独立的存储模块，而是通过 `MemoryManager` 形成级联更新的认知架构。

---

## 目录

1. [设计哲学](#1-设计哲学)
2. [Layer 1: Episodic Memory (情节记忆)](#2-layer-1-episodic-memory)
3. [Layer 2: Semantic Memory (语义记忆)](#3-layer-2-semantic-memory)
4. [Layer 3: Generative Memory (生成式记忆)](#4-layer-3-generative-memory)
5. [跨层级联: recordAction 全流程](#5-跨层级联-recordaction-全流程)
6. [持久化机制](#6-持久化机制)
7. [推荐理由生成 (Why This)](#7-推荐理由生成)
8. [数据流全景图](#8-数据流全景图)

---

## 1. 设计哲学

传统推荐系统的记忆是扁平的——"你点了 A，所以推荐 B"。OpenClaude 的三层记忆模仿人类认知：

| 人类认知 | OpenClaude 对应 | 作用 |
|----------|-----------------|------|
| "我昨晚睡前看了那篇 Rust 文章" | Episodic Memory | 记录行为发生的时间、场景、上下文 |
| "Rust 是一种系统编程语言，和 C++ 竞争" | Semantic Memory | 积累实体知识和它们的关系 |
| "你最近对 Agent 架构的兴趣在上升，可能想看这篇" | Generative Memory | 跨源综合分析，预测兴趣，生成推荐理由 |

三层之间的关系不是"并行"，而是"级联"——一次用户行为同时更新三层，形成认知闭环。

---

## 2. Layer 1: Episodic Memory

### 2.1 记录什么

Episodic Memory 记录用户在**什么情境**下对**什么内容**做了**什么行为**。

```typescript
interface EpisodicEntry {
  id: string;
  contentId: string;          // 关联的内容
  action: UserAction;          // 用户行为
  context: ActionContext;      // 情境标签
  readDurationSec?: number;    // 阅读时长
  readProgress?: number;       // 阅读进度 0-1
  annotation?: string;         // 用户标注
  triggerSource: TriggerSource; // 触发来源
  sourceTrace: SourceTrace;     // 来源溯源
}
```

### 2.2 ActionContext — 情境标签

每个行为都自动打上情境标签，通过 `deriveContext()` 函数从当前时间推导：

```typescript
interface ActionContext {
  timeOfDay: TimeOfDay;   // 一天中的时间段
  dayType: DayType;       // 日期类型
  timestamp: string;      // ISO 8601 精确时间
  device?: string;        // 来源设备 (可选)
}
```

**TimeOfDay 分段规则：**

| 时间段 | 小时 | 场景假设 |
|--------|------|----------|
| `morning` | 6-9 | 通勤 / 早间浏览 |
| `forenoon` | 9-12 | 工作间隙 |
| `afternoon` | 12-18 | 午后 / 工作中 |
| `evening` | 18-21 | 晚间休闲 |
| `night` | 21-6 | 深度阅读 / 睡前 |

**DayType 判定：** 周六日 → `weekend`，其他 → `weekday`。

### 2.3 triggerSource — 行为触发来源

记录用户是怎么到达这个内容的，用于推荐溯源：

| triggerSource | 说明 |
|---------------|------|
| `recommendation` | 来自系统推荐 |
| `search` | 主动搜索 |
| `feed_browse` | 浏览订阅源 |
| `manual` | 手动输入/其他 |

### 2.4 sourceTrace — 来源溯源

```typescript
interface SourceTrace {
  recommendationId?: string;   // 如果是推荐触发的，记录推荐 ID
  fromContentId?: string;      // 如果是关联阅读，记录来源内容 ID
}
```

这让系统能回答"用户为什么看这篇内容"——是推荐引擎引导的，还是用户自己发现的。

### 2.5 核心方法

| 方法 | 用途 |
|------|------|
| `write(params)` | 写入一条情节记忆，自动生成 UUID |
| `getById(id)` | 按 ID 查询 |
| `getByContentId(contentId)` | 查询某个内容的全部行为记录 |
| `query(filter)` | 多维过滤查询（时间范围、行为类型、时段） |
| `getRecentStats(hours)` | 获取近期行为统计（阅读数、收藏数、平均阅读时长等） |
| `getContentAffinity(contentId)` | 计算内容亲和度分数（0-1，基于行为强度加权） |
| `export()` / `import(entries)` | 完整导出/导入 |

### 2.6 行为强度映射

`getContentAffinity()` 的行为计分规则：

| 行为 | 分数 | 说明 |
|------|------|------|
| `save` / `share` | +1.0 | 强正向信号 |
| `read` (进度>50%) | +0.8 | 深度阅读 |
| `read` (进度<=50%) | +0.3 | 浅阅读 |
| `annotate` | +0.7 | 主动标注 |
| `view` / `click` | +0.1 | 弱正向信号 |
| `dismiss` / `skip` | -0.5 | 负向信号 |

---

## 3. Layer 2: Semantic Memory

### 3.1 记录什么

Semantic Memory 构建用户兴趣领域的**知识图谱**——实体、关系、主题聚类。

#### 3.1.1 实体 (SemanticEntity)

```typescript
interface SemanticEntity {
  id: string;
  name: string;               // 实体名称 (唯一，nameIndex 去重)
  type: EntityType;           // person | org | tech | event | concept | location
  description?: string;
  embedding?: number[];        // 语义向量
  frequency: number;           // 出现频率
  lastSeenAt: string;          // 最近出现时间
  userAffinity: number;        // 用户关注度 0-1 (核心指标)
  contentIds: string[];        // 关联内容
  attributes?: Record<string, string>;
}
```

**nameIndex 去重机制：** 通过 `Map<string, string>` (name → entityId) 确保同名实体不会重复创建。如果实体已存在，更新 frequency 和 lastSeenAt。

#### 3.1.2 关系 (SemanticRelation)

```typescript
interface SemanticRelation {
  fromEntityId: string;
  toEntityId: string;
  relationType: RelationType;     // related_to | part_of | author_of | mentions | competes_with | evolved_from | belongs_to
  strength: number;                // 关系强度 0-1
  evidenceContentIds: string[];    // 哪些内容建立了这个关系
  establishedAt: string;
}
```

**共现关系自动建立：** `ingestContent()` 时，如果一篇内容中出现多个实体，自动为每对实体创建 `related_to` 关系 (strength=0.3)。

#### 3.1.3 主题聚类 (TopicCluster)

```typescript
interface TopicCluster {
  id: string;
  name: string;               // 主题名称
  keywords: string[];          // 关键词列表
  centroid?: number[];         // 中心向量
  entityIds: string[];         // 包含的实体
  contentIds: string[];        // 包含的内容
  userInterest: number;        // 用户兴趣度 0-1
  trend: 'rising' | 'stable' | 'declining' | 'new';  // 趋势
}
```

### 3.2 亲和度评分 (userAffinity)

每个实体的 `userAffinity` 是 Semantic Memory 的核心指标，范围 0-1，初始值 0.5。

**更新规则 — actionToAffinityDelta()：**

| 用户行为 | Delta | 说明 |
|----------|-------|------|
| `save` / `share` | +0.15 | 最强正向信号 |
| `read` | +0.10 | 深度阅读 |
| `annotate` | +0.08 | 主动标注 |
| `view` / `click` | +0.02 | 弱正向信号 |
| `dismiss` / `skip` | -0.10 | 负向信号 |

更新逻辑：`entity.userAffinity = clamp(0, 1, entity.userAffinity + delta)`

### 3.3 向量检索

`searchByEmbedding()` 支持基于 embedding 的语义相似度检索：

```typescript
searchByEmbedding(
  embedding: number[],    // 查询向量
  threshold: number = 0.7,  // 最低相似度
  limit: number = 10
): Array<{ entity: SemanticEntity; similarity: number }>
```

相似度计算使用余弦相似度 (cosine similarity)：

```
similarity = dot(a, b) / (||a|| * ||b||)
```

### 3.4 Topic 自动发现

`MemoryManager.autoDiscoverTopics()` 的逻辑：

1. 按 EntityType (person/org/tech/concept) 分组
2. 筛选 `userAffinity > 0.6` 的高亲和度实体
3. 如果某类型有 >= 2 个高亲和度实体，创建 TopicCluster
4. 从 Episodic Memory 查询最近 7 天的行为
5. 根据行为数量计算 trend：
   - > 3 次关联行为 → `rising`
   - > 0 次 → `stable`
   - 0 次 → `declining`

### 3.5 索引结构

Semantic Memory 维护多个内存索引加速查询：

| 索引 | 类型 | 用途 |
|------|------|------|
| `entities: Map<id, Entity>` | 主存储 | ID → 实体 |
| `nameIndex: Map<name, id>` | 去重索引 | 名称 → ID |
| `typeIndex: Map<type, Set<id>>` | 类型索引 | 按类型批量查询 |
| `topics: Map<id, TopicCluster>` | 主题存储 | 主题管理 |
| `relations: Relation[]` | 关系列表 | 关系查询 |

---

## 4. Layer 3: Generative Memory

### 4.1 记录什么

Generative Memory 不记录事实，而是**综合分析 + 预测 + 生成解释**。

#### 4.1.1 洞察类型 (GenerativeInsight)

```typescript
interface GenerativeInsight {
  id: string;
  type: InsightType;          // 洞察类型
  title: string;               // 洞察标题
  content: string;             // 洞察正文
  relatedEntityIds: string[];
  relatedContentIds: string[];
  confidence: number;          // 置信度 0-1
  generatedAt: string;
}
```

四种洞察类型：

| type | 说明 | 触发条件 |
|------|------|----------|
| `theme_synthesis` | 主题综合分析 | Topic trend 为 `rising` |
| `interest_prediction` | 兴趣趋势预测 | 有 rising/declining topics |
| `connection_discovery` | 跨源关联发现 | 多源内容共享实体 |
| `trend_alert` | 趋势预警 | 实体频率突增 |

#### 4.1.2 推荐 (Recommendation)

```typescript
interface Recommendation {
  id: string;
  contentId: string;
  score: number;                // 推荐分数 0-1
  personalReason: string;       // 个人相关性理由
  expertReason: string;         // 专家判断理由
  activeStyle: ReasonStyle;     // 当前展示风格
  evidence: {
    episodicEntryIds: string[];   // 行为证据
    semanticEntityIds: string[];  // 实体证据
    generativeInsightIds: string[]; // 洞察证据
  };
  recommendedAt: string;
  hasFeedback: boolean;
}
```

### 4.2 主题综合 (theme_synthesis)

`generateThemeInsight()` 的生成逻辑：

1. 输入：一个 rising 趋势的 TopicCluster + 关联内容 + 关联实体
2. 输出：描述该主题的发展状况
3. 当前实现使用模板生成（未来可切换到 LLM）

示例输出：
> "tech_cluster 主题综合：检测到 tech_cluster 领域有 5 篇新内容，涉及 Rust、Agent、MCP 等关键实体。主题趋势：rising。"

### 4.3 兴趣预测 (interest_prediction)

`generateInterestPrediction()` 的生成逻辑：

1. 输入：rising topics + declining topics
2. 输出：兴趣变化趋势描述

示例输出：
> "兴趣趋势预测：你最近对 tech_cluster、concept_cluster 的关注度在上升。而 news_cluster 的关注度在下降。"

### 4.4 LLM 集成

Generative Memory 支持通过配置启用 LLM 生成：

```typescript
interface GenerativeConfig {
  enableLLM: boolean;           // 是否启用 LLM
  llmEndpoint?: string;         // LLM API 地址 (DeepSeek)
  llmModel?: string;            // 模型名
  llmApiKeyEnvVar?: string;     // API Key 环境变量名
  maxInsights: number;          // 最大洞察数
}
```

当前默认 `enableLLM: false`，使用模板生成。启用后可以生成更自然、更有洞察力的推荐理由。

---

## 5. 跨层级联: recordAction 全流程

`MemoryManager.recordAction()` 是三层记忆的核心入口。一次调用，三层同步更新：

```mermaid
sequenceDiagram
    participant User as 用户
    participant Manager as MemoryManager
    participant Episodic as EpisodicMemory
    participant Semantic as SemanticMemory
    participant Generative as GenerativeMemory
    participant Storage as SQLite

    User->>Manager: recordAction({content, action, context})

    rect rgb(230, 245, 255)
        Note over Manager,Episodic: Layer 1: 情节记忆
        Manager->>Episodic: write({contentId, action, context, ...})
        Episodic-->>Manager: EpisodicEntry
        Note right of Manager: sideEffects: ["episodic:uuid"]
    end

    rect rgb(230, 255, 230)
        Note over Manager,Semantic: Layer 2: 语义记忆
        alt content 有 entities
            Manager->>Semantic: importEntities(entities, contentId)
            Semantic-->>Manager: SemanticEntity[]

            loop 每个匹配的实体
                Manager->>Semantic: updateAffinity(entityId, delta)
                Note right of Semantic: userAffinity += delta
            end
            Note right of Manager: sideEffects: ["semantic:entities_imported", "semantic:affinity_updated:Rust"]
        end
    end

    rect rgb(255, 230, 255)
        Note over Manager,Storage: 持久化 (异步)
        Manager->>Storage: persistAction(entry, entities)
        Note right of Storage: saveEpisodicEntry<br/>updateEntityAffinity
    end

    Manager-->>User: MemoryWriteResult {count, sideEffects, entry}
```

### MemoryWriteResult

每次 recordAction 返回操作结果，包含副作用追踪：

```typescript
interface MemoryWriteResult {
  count: number;           // 写入的条目数
  sideEffects: string[];   // 触发的副作用列表
  entry?: EpisodicEntry;   // 写入的情节记忆条目
}
```

示例 sideEffects：
```json
[
  "episodic:550e8400-e29b-41d4-a716-446655440000",
  "semantic:entities_imported",
  "semantic:affinity_updated:Rust",
  "semantic:affinity_updated:Agent"
]
```

---

## 6. 持久化机制

### 6.1 启动时加载

`MemoryManager.loadFromStorage()` 从 SQLite 加载全部数据到内存：

```
SQLite → loadFromStorage()
  ├── episodic_entries → episodic.import(entries)
  ├── entities (all types) → semantic.import({entities, relations, topics})
  ├── topic_clusters → semantic.import({entities, relations, topics})
  └── insights → generative.import(insights)
```

### 6.2 行为写入

`persistAction()` 在 recordAction 中异步调用（不阻塞主流程）：

```
recordAction() → persistAction(entry, entities)  // async, fire-and-forget
  ├── storage.saveEpisodicEntry(entry)
  └── for each entity: storage.updateEntityAffinity(id, affinity)
```

### 6.3 内容持久化

`persistContent()` 批量保存内容项：

```
Pipeline → persistContent(items)
  └── storage.saveContents(items)
```

### 6.4 推荐持久化

`persistRecommendations()` 保存推荐结果：

```
Pipeline → persistRecommendations(recs)
  └── for each rec: storage.saveRecommendation(rec)
```

### 6.5 完整导出/导入

`exportAll()` / `importAll()` 支持全量数据迁移：

```typescript
// 导出
const backup = manager.exportAll();
// { episodic: [...], semantic: {entities, relations, topics}, generative: [...] }

// 导入
manager.importAll(backup);
```

---

## 7. 推荐理由生成

### 7.1 双风格 Why This

这是 Generative Memory 的核心创新。每个推荐同时生成两种风格的理由：

| 风格 | 定位 | 示例 |
|------|------|------|
| **personal** | 个人相关性 | "因为你关注了 Rust、Agent（亲和度 87%）；属于你感兴趣的 tech_cluster 主题；和你收藏的 2 篇内容相关。" |
| **expert** | 专家判断 | "涉及 Rust、Agent 等高频关注实体，Rust 和 Agent 是高频共现实体；tech_cluster 领域正在升温；来源：张三；摘要：Rust 在 Agent 领域的应用正在快速增长..." |

### 7.2 personalReason 生成逻辑

`buildPersonalReason()` 按优先级拼接理由：

1. **实体匹配**：从关联实体中筛选 `userAffinity > 0.6` 的，显示亲和度百分比
2. **主题匹配**：从关联主题中筛选 `userInterest > 0.5` 的
3. **行为证据**：
   - 有收藏行为 → "和你收藏的 N 篇内容相关"
   - 有深度阅读行为 → "和你[在morning]深度阅读的 N 篇内容相关（平均 X 分钟）"
4. **分类标签**：映射 AI 领域分类 (ai-models→模型发布, ai-products→产品更新, ...)
5. **兜底**：没有匹配 → "来自 {sourceType} 源，可能是你感兴趣的内容"

### 7.3 expertReason 生成逻辑

`buildExpertReason()` 从全局知识角度解释：

1. **高频实体**：筛选 `frequency > 2` 的实体，提到共现关系
2. **升温主题**：筛选 `trend === 'rising'` 的主题
3. **来源信息**：作者名
4. **内容摘要**：截取前 60 字符

### 7.4 推荐评分算法

`scoreContent()` 的评分逻辑：

```
初始分数 = 0.5
for each 实体 in content.entities:
  if 实体.userAffinity > 0.5:
    score += (userAffinity - 0.5) * 0.3

if 用户已读/收藏过该内容:
  score -= 0.3    // 避免重复推荐

score = clamp(0, 1, score)
```

---

## 8. 数据流全景图

```mermaid
flowchart TB
    subgraph Input["数据输入"]
        UserAction["用户行为<br/>view/read/save/share/dismiss"]
        NewContent["新内容 ContentItem"]
    end

    subgraph Processing["MemoryManager 统一处理"]
        RA["recordAction()"]
        IC["ingestContent()"]
        GR["generateRecommendations()"]
        GBI["generateBatchInsights()"]
        ADT["autoDiscoverTopics()"]
    end

    subgraph L1["Layer 1: Episodic"]
        E_Write["episodic.write()"]
        E_Query["episodic.query()"]
        E_Stats["episodic.getRecentStats()"]
    end

    subgraph L2["Layer 2: Semantic"]
        S_Import["semantic.importEntities()"]
        S_Affinity["semantic.updateAffinity()"]
        S_Relation["semantic.addRelation()"]
        S_Topic["semantic.upsertTopic()"]
        S_Search["semantic.searchByEmbedding()"]
    end

    subgraph L3["Layer 3: Generative"]
        G_Theme["generative.generateThemeInsight()"]
        G_Predict["generative.generateInterestPrediction()"]
        G_Reason["generative.generateRecommendationReasons()"]
    end

    subgraph Output["输出"]
        Rec["Recommendation[]<br/>score + personalReason + expertReason"]
        Insight["GenerativeInsight[]<br/>主题综合 + 兴趣预测"]
        RecQuery["MemoryQuery 结果<br/>episodic + insights"]
    end

    subgraph Persist["持久化"]
        PA["persistAction()"]
        PC["persistContent()"]
        PR["persistRecommendations()"]
    end

    UserAction --> RA
    NewContent --> IC

    RA --> E_Write
    RA --> S_Import
    RA --> S_Affinity
    RA --> PA

    IC --> S_Import
    IC --> S_Relation
    IC --> PC

    GR --> E_Query
    GR --> S_Search
    GR --> G_Reason
    GR --> PR

    GBI --> G_Theme
    GBI --> G_Predict

    ADT --> S_Topic
    ADT --> E_Query

    G_Reason --> Rec
    G_Theme --> Insight
    G_Predict --> Insight
```

### 关键路径总结

| 场景 | 调用链 | 涉及层级 |
|------|--------|----------|
| 用户阅读一篇文章 | `recordAction()` → Episodic.write + Semantic.updateAffinity + persistAction | L1 + L2 |
| 新内容入库 | `ingestContent()` → Semantic.importEntities + Semantic.addRelation | L2 |
| 生成推荐 | `generateRecommendations()` → Episodic.query + Semantic.search + Generative.generateReasons | L1 + L2 + L3 |
| 批量洞察 | `generateBatchInsights()` → Semantic.listTopics + Generative.generateThemeInsight/Prediction | L2 + L3 |
| 话题发现 | `autoDiscoverTopics()` → Semantic.getEntitiesByType + Episodic.query + Semantic.upsertTopic | L1 + L2 |
