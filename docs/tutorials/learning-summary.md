# 深度学习指南总结

## 📚 已完成的学习资源

你现在有 **3 份详细的深度学习文档**（v2.0 扩展版）：

1. **phase1-datamodel.md** — 第一阶段：数据模型
   - 15 个核心问题 + 代码实例（新增 5 个 v2.0 问题）
   - ContentItem, EpisodicEntry, SemanticEntity, Recommendation
   - BrowserReadingEvent, MemoryDiff, AlgorithmPreferences (新增)
   - 为什么需要 TimeOfDay, UserAction, sourceTrace

2. **phase2-storage.md** — 第二阶段：存储层
   - 10 个核心问题 + SQL 示例（新增 3 个 v2.0 问题）
   - SQLite 表设计，JSON 存储，参数化查询
   - browser_event, user_articles, llm_usage 表 (新增)
   - 事务和 UPSERT 操作

3. **phase3-memory.md** — 第三阶段：三层记忆
   - 11 个核心问题 + 算法分析（新增 5 个 v2.0 问题）
   - 双索引设计，去重机制，亲和度计算
   - MemoryManager 协调层, 7 维评分公式, 探索模式 (新增)
   - 生成式记忆置信度评估, MemoryDiff 反馈循环 (新增)

---

## 🧠 核心学习链路

### 第一阶段：理解数据
```
ContentItem
  ├─ 核心字段 (title, content, url)
  ├─ 元数据 (ContentMeta)
  └─ 处理标记 (simhash, embedding)

EpisodicEntry (用户行为)
  ├─ 行为类型 (view, read, save, dismiss)
  ├─ 情境标签 (TimeOfDay, DayType)
  └─ 溯源 (sourceTrace)

SemanticEntity (知识节点)
  ├─ 实体信息 (name, type, frequency)
  ├─ 用户关注 (userAffinity)
  └─ 关联内容 (contentIds)

Recommendation (推荐)
  ├─ 双风格理由 (personalReason, expertReason)
  └─ 证据 (episodic, semantic, generative)
```

### 第二阶段：数据如何落地
```
TypeScript 类型 → SQLite 映射
  ├─ boolean → INTEGER (0/1)
  ├─ 嵌套对象 → Flatten 到列 (ActionContext)
  ├─ 复杂结构 → JSON (ContentMeta, embedding)
  └─ 关系 → 外键

查询优化：
  ├─ 常查字段 → 独立列 + 索引
  ├─ 参数化查询 → 防 SQL 注入
  └─ 事务 → 原子性保证
```

### 第三阶段：内存中的高效结构
```
EpisodicMemory
  ├─ entries: 主索引 (ID → Entry)
  └─ byContent: 辅索引 (ContentID → [EntryIDs])
  → 支持 getById (O1) 和 getByContentId (O1+On)

SemanticMemory
  ├─ entities: 主索引 (ID → Entity)
  ├─ nameIndex: 去重索引 (Name → ID)
  ├─ typeIndex: 类型索引 (Type → Set<IDs>)
  └─ topics: 主题索引 (ID → TopicCluster)
  → 支持 4 种不同查询模式

MemoryManager (v2.0 新增)
  ├─ recordAction(): 三层记忆同步更新
  ├─ scoreContent(): 7 维加权评分
  ├─ ingestContent(): 全量内容处理入口
  └─ generateRecommendations(): 推荐列表生成

关键操作：
  ├─ addEntity() 自动去重
  ├─ updateAffinity() 边界保护
  ├─ importEntities() 批量导入
  └─ evaluateConfidence() 6 维置信度 (v2.0)
```

---

## 🎯 核心问题全解

### Phase 1: 数据模型 (15 问)
- [x] ContentItem 包含哪些字段？
- [x] ContentMeta 为什么需要分离？
- [x] TimeOfDay 为什么分为 5 个时间段？
- [x] EpisodicEntry 为什么包含 sourceTrace？
- [x] UserAction 为什么区分 'view' 和 'read'？
- [x] SemanticEntity 和 ExtractedEntity 的区别？
- [x] TopicCluster 的 trend 字段有什么用？
- [x] Recommendation 为什么有两种理由？
- [x] Pipeline 8 个阶段能否重新排序？
- [x] StageResult.meta 字段的诊断用途？
- [x] **BrowserReadingEvent 如何设计？** (Q11, v2.0)
- [x] **AlgorithmModes 三种模式的区别？** (Q12, v2.0)
- [x] **MemoryDiff 如何返回变化？** (Q13, v2.0)
- [x] **UserArticleMemory 如何设计？** (Q14, v2.0)
- [x] **ConfidenceSignals 6 维评分？** (Q15, v2.0)

### Phase 2: 存储层 (10 问)
- [x] boolean 为什么转换为 INTEGER？
- [x] ContentMeta 为什么用 JSON？
- [x] EpisodicEntry 如何 Flatten ActionContext？
- [x] 参数化查询和字符串拼接的区别？
- [x] ON CONFLICT DO UPDATE 为什么重要？
- [x] 为什么需要三层去重？
- [x] saveContents() 为什么要用 transaction？
- [x] **browser_event 表如何设计？** (Q8, v2.0)
- [x] **user_articles 表如何管理收藏？** (Q9, v2.0)
- [x] **llm_usage 表为何重要？** (Q10, v2.0)

### Phase 3: 三层记忆 (11 问)
- [x] EpisodicMemory 的双索引如何工作？
- [x] getRecentStats() 如何计算统计？
- [x] getContentAffinity() 的权重设计？
- [x] SemanticMemory 的 4 个索引各自用途？
- [x] addEntity() 如何去重？
- [x] updateAffinity() 如何保持 [0,1] 范围？
- [x] **MemoryManager 如何协调三层记忆？** (Q7, v2.0)
- [x] **GenerativeMemory 如何生成双风格理由？** (Q8, v2.0)
- [x] **7 维评分公式的权重？** (Q9, v2.0)
- [x] **探索模式如何打破信息茧房？** (Q10, v2.0)
- [x] **MemoryDiff 反馈循环？** (Q11, v2.0)

---

## 💡 高级学习问题

### Phase 1 进阶
**Q1.1:** ContentItem 的 embedding 字段是何时被填充的？
- 答案：在 Pipeline 的 `extract_entities` 或后续处理中

**Q1.2:** 如果 TimeOfDay 改为 3 段 (morning/afternoon/night) 会怎样？
- 答案：推荐精细度下降，无法区分上班间隙和工作时间

**Q1.3:** sourceTrace 的 recommendationId 能用来计算推荐准确率吗？
- 答案：可以，但只统计点击过的推荐，需要考虑展示偏差

### Phase 2 进阶
**Q2.1:** 为什么 SQLite 不用外键关联 episodic_entry 和 content？
- 答案：灵活性，允许记录已删除的内容行为；性能考虑

**Q2.2:** 如果 embedding 数组很大（2048 维），JSON 存储会不会很慢？
- 答案：会慢 20-30%，但因为 embedding 很少查询，权衡可接受

**Q2.3:** 如何检验 UPSERT 是否真的保留了历史数据？
- 答案：查询 episodic_entries count，应该保持不变

### Phase 3 进阶
**Q3.1:** 如果一个 Entity 出现 1 百万次，byContent 索引会不会崩溃？
- 答案：不会，但查询会慢，需要分页或聚合

**Q3.2:** addEntity() 去重是否区分大小写？
- 答案：区分，'TensorFlow' 和 'tensorflow' 是两个不同实体

**Q3.3:** userAffinity 从 0.5 开始，会不会导致偏差？
- 答案：会轻微偏向中性，但足够用 5-10 次操作来扭转

### v2.0 进阶
**Q4.1:** 浏览器扩展的 15 秒心跳间隔如何选定？
- 答案：平衡精度和性能。太密（1s）CPU 开销大，太疏（60s）丢失细粒度数据

**Q4.2:** exploreRatio = 0.8 是否太高？用户会不会觉得推荐不相关？
- 答案：会降低短期相关度，但长期拓宽视野。用户可自行在 ControlPage 调整

**Q4.3:** 置信度阈值 0.35 如何决定的？
- 答案：经验值。< 0.35 时 LLM 生成的理由质量差且成本高，不如用模板

---

## 🔄 实战练习

### 练习 1：手写 SQL 查询
**问题：** 查询用户在工作日 forenoon 保存过的所有内容

```sql
SELECT c.* FROM content c
JOIN episodic_entry e ON c.id = e.content_id
WHERE e.action = 'save'
  AND e.time_of_day = 'forenoon'
  AND e.day_type = 'weekday'
ORDER BY e.timestamp DESC;
```

### 练习 2：手写 TypeScript 代码
**问题：** 实现一个函数，计算某实体的"热度"（综合 frequency + recency + userAffinity）

```typescript
function computeEntityHeat(entity: SemanticEntity): number {
  const frequencyScore = Math.log(entity.frequency + 1) / 10;
  const daysSinceLastSeen = (
    new Date().getTime() - new Date(entity.lastSeenAt).getTime()
  ) / (1000 * 60 * 60 * 24);
  const recencyScore = Math.exp(-daysSinceLastSeen / 30);
  const affinityScore = entity.userAffinity;
  return (frequencyScore + recencyScore + affinityScore * 2) / 4;
}
```

### 练习 3：推荐场景设计
**问题：** 用户在 night 时段保存了 5 篇深度学习论文，系统应该如何推荐？

```
分析：
1. 时段 = night（深度阅读时间）
2. 行为 = save（强信号）
3. 主题 = 深度学习（形成新兴趣）

推荐策略：
1. 查询 SemanticEntity 中 "deep learning" 相关的所有论文
2. 按 userAffinity 排序
3. 筛选 readingTimeMin > 20 的深度文章
4. 在 night 时段推荐（3-5 篇）
5. 记录 sourceTrace 用于后续反馈
```

### 练习 4（v2.0 新增）：浏览器扩展数据流模拟
**问题：** 描述一条从用户打开页面到 MemoryManager 更新亲和度的完整链路

```
用户打开浏览器 → 访问一篇"Rust vs Go"文章

步骤 1: content.js 注入
  → 检测到页面加载完成
  → 记录 pageLoadTime、初始 scrollDepth = 0

步骤 2: 15 秒心跳
  → 每 15 秒检测 activeTimeMs 和 scrollDepth
  → visibilitychange 时暂停/恢复计时

步骤 3: background.js 批量发送
  → 累积 5 秒的心跳数据
  → POST /api/browser-events 发送

步骤 4: 服务端存储
  → 写入 browser_event 表
  → 累计 activeTimeMs = 180000 (3 分钟)

步骤 5: MemoryManager 处理
  → activeTimeMs > 120s → 视为深度阅读
  → 提取实体 "Rust" 和 "Go"
  → updateAffinity("Rust", +0.15)
  → updateAffinity("Go", +0.15)

步骤 6: 下次推荐
  → Rust 和 Go 相关内容排名提升
```

### 练习 5（v2.0 新增）：算法模式对比实验
**问题：** 同一个内容池，使用三种 AlgoMode 会得到怎样的推荐结果？

```
内容池：
  - 文章 A: AI 新闻 (含 "AI" 关键词)
  - 文章 B: Rust 教程 (含 "Rust" 关键词)
  - 文章 C: 体育新闻
  - 文章 D: AI 框架对比 (含 "AI" + "Rust")
  - 文章 E: 历史纪录片

用户设置：
  mode: 'define', focusKeywords: ['AI']
  历史行为：喜欢过 Rust 文章

Off 模式结果：
  A, B, C, D, E (按新鲜度排序)
  → 无任何个性化

Define 模式结果：
  A, D (只包含 "AI" 关键词)
  → 严格按规则过滤，无视历史行为

Adjust 模式结果：
  D (AI+Rust，最匹配), A (AI)，B (Rust历史)
  → 综合实体亲和度 + 主题匹配度排序
```

---

## 📊 三层记忆的完整数据流

```
用户阅读文章 A
  ↓
recordAction({
  content: articleA,
  action: 'read',
  context: deriveContext()
})
  ↓ [EpisodicMemory]
记录用户行为
  entry = {
    id: 'entry-1',
    contentId: 'article-a',
    action: 'read',
    context: { timeOfDay: 'morning', ... },
    readDurationSec: 120
  }
  ↓ [byContent 索引更新]
  episodic.byContent['article-a'] = ['entry-1']
  ↓
  ↓ [SemanticMemory]
  提取实体：[TensorFlow, Google, ...]
  ↓ [addEntity 逐个处理]
  tf_entity.frequency += 1
  tf_entity.lastSeenAt = now
  tf_entity.contentIds.push('article-a')
  ↓ [nameIndex 去重]
  nameIndex['TensorFlow'] = 'entity-123'
  ↓
  ↓ [GenerativeMemory]
  找相关实体：TensorFlow (userAffinity=0.8)
  评估置信度：entityAffinity=0.85, topicStrength=0.72, ...
  生成理由：
    personal: "你关注的 TensorFlow 在这篇文章中..."
    expert: "这篇论文在 Transformer 架构中..."
  ↓
  ↓ [MemoryDiff 返回 (v2.0)]
  {
    entityChanges: [{ entityName: "TensorFlow", delta: +0.15, ... }],
    summary: "阅读信号已记录"
  }
  ↓
  ↓ [持久化到 SQLite]
  INSERT episodic_entry (...)
  INSERT semantic_entity (...)
  UPDATE semantic_entity SET user_affinity = 0.85
```

---

## 🚀 建议的后续学习

### 立即可做：
1. 在 phase1-3 的基础上，自己写出第 4-6 阶段的深度分析
2. 打开浏览器扩展源码 (`browser-extension/`)，理解 content.js 和 background.js
3. 查看 `packages/web/src/pages/ControlPage.tsx` 理解三种算法模式
4. 在本地数据库中运行 SQL 查询，验证数据结构

### 中期目标：
1. 理解 Pipeline 的完整流程（第四阶段）
2. 跟踪一条推荐从生成到展示的完整链路
3. 修改推荐权重，测试对结果的影响
4. 理解 `recommendation-ranking.ts` 的探索模式

### 长期目标：
1. 为系统添加一个新的 UserAction 类型
2. 设计一个新的 TopicCluster 聚类算法
3. 优化 SemanticMemory 的查询性能
4. 扩展浏览器扩展功能（如高亮、笔记）

---

## 📝 检查清单

- [ ] 阅读 phase1-datamodel.md，理解 15 个核心问题
- [ ] 阅读 phase2-storage.md，理解 10 个核心问题
- [ ] 阅读 phase3-memory.md，理解 11 个核心问题
- [ ] 完成练习 1：手写 SQL 查询
- [ ] 完成练习 2：手写 TS 代码
- [ ] 完成练习 3：推荐场景设计
- [ ] 完成练习 4：浏览器扩展数据流模拟 (v2.0)
- [ ] 完成练习 5：算法模式对比实验 (v2.0)
- [ ] 尝试修改 TimeOfDay，重新运行系统
- [ ] 查看实际的 Pipeline 代码（第四阶段）
- [ ] 跟踪一条完整的推荐流程
- [ ] 理解浏览器扩展 + MemoryManager 的数据流
- [ ] 准备进入 Phase 4: Pipeline Engine

---

## 💬 遇到的疑惑？

如果你对某个部分不清楚：
1. 查看对应文档中的代码注释
2. 尝试在 VS Code 中打开相关源文件，逐行阅读
3. 运行 `pnpm build && pnpm test`，看测试用例如何使用这些 API
4. 查看实际的前端代码（packages/web/src/）如何调用这些 API
5. 查看浏览器扩展源码（browser-extension/）理解被动追踪

---

**现在你已经深度理解了 OpenClaude 的核心：数据模型 → 存储 → 记忆系统 + 新增 v2.0 特性！**

准备好进入第四阶段吗？👉 Pipeline Engine
