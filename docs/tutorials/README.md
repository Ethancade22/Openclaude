# 📚 OpenClaude 深度学习指南 - 导航目录

## 🎯 你的学习现状

你现在有了 **3 份深度学习文档**，共 **30+ 个核心问题**，每个都带有完整的代码示例、场景分析和应用案例。

> **v2.0 更新：** 本指南已根据项目新增功能扩展——覆盖浏览器扩展、生成式记忆置信度评估、算法控制面板、探索模式、MemoryDiff、7 维评分公式、用户记忆、主题与国际化等新特性。

---

## 📖 文档导航

### 📄 Phase 1: 数据模型 (shared/types/)
📍 **文件位置：** phase1-datamodel.md

**包含内容：**
- ContentItem 的 10 个核心字段
- ContentMeta 的分离设计
- TimeOfDay 与用户行为的关联
- EpisodicEntry 的溯源机制 (sourceTrace)
- 8 种 UserAction 的权重设计
- SemanticEntity vs ExtractedEntity
- TopicCluster 的趋势分析 (trend)
- Recommendation 的双风格理由
- Pipeline 8 个阶段的正确顺序
- StageResult.meta 的诊断用途

**核心概念图：**
```
数据流向：
MCP 插件提取 ExtractedEntity
  ↓
导入为 SemanticEntity（知识库）
  ↓
计算用户关注度 (userAffinity)
  ↓
参与推荐算法
  ↓
生成 Recommendation（双风格理由）
  ↓
记录 EpisodicEntry（用户行为）
  ↓
用于下次推荐调整
```

**何时阅读：**
- 初次了解项目时 ⭐⭐⭐ 必读
- 不理解某个类型定义时
- 设计新的数据结构时

---

### 📄 Phase 2: 存储层 (packages/storage/)
📍 **文件位置：** phase2-storage.md

**包含内容：**
- SQLite 中 boolean → INTEGER 的映射
- ContentMeta 为什么用 JSON
- EpisodicEntry 的 Flatten 设计
- 参数化查询的安全性和性能
- ON CONFLICT DO UPDATE 的 UPSERT 模式
- 三层去重（URL → SimHash → Embedding）
- 事务的原子性保证

**核心概念图：**
```
类型映射：
TypeScript 类型 ────┬──→ SQLite 列 (常查)
                    │
                    └──→ JSON (复杂)

boolean           ─→ INTEGER (0/1)
ActionContext     ─→ Flatten 4 列 + JSON
ContentMeta       ─→ JSON (灵活)
embedding[]       ─→ JSON (大数组)
```

**何时阅读：**
- 需要写数据库查询时 ⭐⭐⭐ 必读
- 理解性能优化原因时
- 调试数据一致性问题时

---

### 📄 Phase 3: 三层记忆系统 (packages/memory/)
📍 **文件位置：** phase3-memory.md

**包含内容：**
- EpisodicMemory 的双索引设计
- getRecentStats() 的 5 个统计指标
- getContentAffinity() 的行为权重
- SemanticMemory 的 4 个多索引
- addEntity() 的去重机制
- updateAffinity() 的边界保护 [0,1]
- **记忆协调层 MemoryManager** — 三层记忆的统一入口
- **生成式记忆 GenerativeMemory** — 双风格推荐理由 + 6 维置信度评估
- **7 维评分公式** — 从 topicRelevance 到 explorationValue
- **探索模式** — 8 新方向 + 2 贴合兴趣，打破信息茧房

**核心概念图：**
```
内存索引：
EpisodicMemory:
  entries ────────────→ ID → Entry (O1)
  byContent ──────────→ ContentID → [EntryIDs] (O1+On)

SemanticMemory:
  entities ───────────→ ID → Entity (O1)
  nameIndex ──────────→ Name → ID (O1, 去重)
  typeIndex ──────────→ Type → Set<IDs> (On, 按类型)
  topics ─────────────→ ID → TopicCluster (O1)

MemoryManager (协调层):
  recordAction() ─────→ Episodic + Semantic 同步更新
  scoreContent() ─────→ 7 维加权评分
  ingestContent() ────→ 全量内容处理入口
  generateRecommendations() → 生成推荐列表

GenerativeMemory:
  buildPrompt() ──────→ LLM 提示词组装
  evaluateConfidence() → 6 维置信度评分
  generateRecommendationReasons() → 双风格理由

操作复杂度：
  addEntity → O1 去重 + On 索引更新
  getByContentId → O1 查索引 + On 映射
  updateAffinity → O1 查找 + 范围限制
  scoreContent → O(n) 7 维加权计算
```

**何时阅读：**
- 理解推荐算法的基础时 ⭐⭐⭐ 必读
- 需要优化查询性能时
- 扩展记忆系统功能时

---

### 📄 综合总结
📍 **文件位置：** learning-summary.md

**包含内容：**
- 23 个核心问题的快速索引
- 6 个高级思考问题
- 3 个实战练习（SQL + TS + 场景设计）
- 三层记忆的完整数据流
- 后续学习建议
- 检查清单

**何时阅读：**
- 学完三个阶段后 ✅ 巩固理解
- 需要快速回顾时
- 准备进入 Phase 4 前

---

## 🎓 学习路径推荐

### 🟢 初学者路径 (2 小时)
```
1. 阅读 phase1-datamodel.md (45 分钟)
   └─ 重点：问题 1-5 (ContentItem, EpisodicEntry, TimeOfDay)

2. 查看实际代码
   ├─ shared/types/memory.ts (10 分钟)
   ├─ shared/types/content.ts (5 分钟)
   └─ shared/types/pipeline.ts (5 分钟)

3. 运行 pnpm build && pnpm test (30 分钟)

4. 阅读 learning-summary.md 的问题 1-8 (10 分钟)
```

**你将理解：** 数据长什么样，为什么要这样设计

---

### 🟡 中级开发者路径 (4 小时)
```
1. 完成初学者路径 (2 小时)

2. 阅读 phase2-storage.md (60 分钟)
   └─ 重点：问题 1-4 (boolean, JSON, 参数化查询)

3. 查看 SQLite 表结构
   ├─ 打开 packages/storage/src/index.ts (10 分钟)
   ├─ 查看 SCHEMA 常量 (10 分钟)
   └─ 验证表结构和索引 (10 分钟)

4. 手写一些 SQL 查询 (20 分钟)
   └─ 练习 1: 查询用户在工作日 forenoon 保存的内容

5. 阅读 phase3-memory.md (40 分钟)
   └─ 重点：问题 1-3 (EpisodicMemory, stats, affinity)
```

**你将理解：** 数据如何存储和查询，推荐分数如何计算

---

### 🔴 高级开发者路径 (8 小时)
```
1. 完成中级开发者路径 (4 小时)

2. 深度阅读所有文档 (90 分钟)
   ├─ phase1 问题 6-10
   ├─ phase2 问题 5-7
   ├─ phase3 问题 4-6
   └─ 理解所有进阶问题

3. 完成所有实战练习 (30 分钟)
   ├─ 练习 1: SQL 查询 ✓
   ├─ 练习 2: TypeScript 函数
   └─ 练习 3: 推荐场景设计

4. 修改代码并验证 (30 分钟)
   ├─ 试试改变 TimeOfDay 的分段
   ├─ 修改 UserAction 的权重
   └─ 观察系统行为变化

5. **新增功能专题（v2.0）(90 分钟)**
   ├─ 浏览器扩展：content.js + background.js (30 分钟)
   ├─ 算法控制面板：Off / Define / Adjust (30 分钟)
   └─ MemoryManager 协调层 + 评分公式 (30 分钟)

6. 准备进入 Phase 4 (20 分钟)
   └─ 扫一眼 packages/pipeline/src/index.ts
```

**你将理解：** 系统的全局设计，能够做出有根据的优化和扩展

---

## 🔍 快速查找

### 如果你想了解...

#### "为什么系统要这样设计？"
→ 查看 **phase1-datamodel.md** 中的问题 3-7
- 为什么要 TimeOfDay？ (Q3)
- 为什么要 sourceTrace？ (Q4)
- 为什么要区分 view/read？ (Q5)

#### "某个功能怎么实现的？"
→ 查看 **phase3-memory.md** 中的问题 2-4
- 最近行为统计怎么算？ (Q2)
- 内容亲和度怎么算？ (Q3)
- 多索引支持怎么做？ (Q4)

#### "数据怎么从 TypeScript 到数据库？"
→ 查看 **phase2-storage.md** 中的问题 1-3
- boolean 怎么映射？ (Q1)
- 为什么用 JSON？ (Q2)
- ActionContext 怎么 Flatten？ (Q3)

#### "SQL 查询怎么写？"
→ 查看 **phase2-storage.md** 中的问题 4-6
- 参数化查询怎么写？ (Q4)
- 三层去重怎么做？ (Q6)

#### "推荐算法怎么工作？"
→ 查看 **phase3-memory.md** 中的问题 2-3
- 如何计算用户模式？ (Q2)
- 如何计算内容相关性？ (Q3)
- 查看 **phase1-datamodel.md** 中的问题 8
- Recommendation 的双理由是什么？ (Q8)

#### "新功能：浏览器扩展怎么工作？"
→ 查看 **phase2-storage.md** 新问题 8
- browser_event 表设计
- 15 秒心跳检测、滚动深度追踪
- content.js + background.js 的通信机制

#### "新功能：算法控制面板的三个模式？"
→ 查看 **phase3-memory.md** 新问题 7-8
- Off / Define / Adjust 三种模式
- 探索模式：8 新方向 + 2 贴合兴趣
- OPENCLAUDE.md 用户偏好文件

#### "新功能：推荐分数怎么算？"
→ 查看 **phase3-memory.md** 新问题 9
- 7 维评分公式权重分配
- topicRelevance 0.25, memoryMatch 0.20, behaviorSignals 0.15...
- 置信度评估：6 维信号评分

#### "新功能：MemoryDiff 是什么？"
→ 查看 **phase3-memory.md** 新问题 10
- POST /api/actions 返回的增量结构
- entityAffinityDelta 的变化追踪
- 三档反馈的 AffinityDelta 映射

---

## 📊 学习进度追踪

### Phase 1: 数据模型
- [ ] Q1: ContentItem 字段
- [ ] Q2: ContentMeta 分离
- [ ] Q3: TimeOfDay 分段
- [ ] Q4: sourceTrace 溯源
- [ ] Q5: view vs read
- [ ] Q6: 实体去重
- [ ] Q7: 趋势分析
- [ ] Q8: 双风格理由
- [ ] Q9: Pipeline 顺序
- [ ] Q10: 诊断元数据

### Phase 2: 存储层
- [ ] Q1: boolean 映射
- [ ] Q2: JSON 存储
- [ ] Q3: Flatten 设计
- [ ] Q4: 参数化查询
- [ ] Q5: UPSERT 操作
- [ ] Q6: 三层去重
- [ ] Q7: 事务管理

### Phase 3: 三层记忆
- [ ] Q1: 双索引设计
- [ ] Q2: 统计指标
- [ ] Q3: 权重计算
- [ ] Q4: 多索引查询
- [ ] Q5: 去重机制
- [ ] Q6: 范围保护
- [ ] **Q7: MemoryManager 协调层**
- [ ] **Q8: GenerativeMemory 双风格理由**
- [ ] **Q9: 7 维评分公式**
- [ ] **Q10: 探索模式（8+2）**

### Phase 4: 新增功能（v2.0）
- [ ] **Q1: 浏览器扩展数据流**
- [ ] **Q2: 算法控制 Off/Define/Adjust**
- [ ] **Q3: MemoryDiff 增量结构**
- [ ] **Q4: 置信度评估 6 维信号**
- [ ] **Q5: 用户记忆（收藏夹 + 浏览历史）**
- [ ] **Q6: 主题与国际化**
- [ ] **Q7: OPENCLAUDE.md 偏好文件**

**进度：** ___ / 30+ 核心问题掌握

---

## 🎯 推荐的代码阅读顺序

```
Step 1️⃣: shared/types/
  ├─ memory.ts (理解三层记忆的类型)
  ├─ content.ts (理解 ContentItem)
  ├─ pipeline.ts (理解流水线阶段)
  ├─ browser.ts (理解浏览器事件类型) ← v2.0
  ├─ user-memory.ts (理解用户记忆类型) ← v2.0
  └─ usage.ts (理解 LLM 用量) ← v2.0

Step 2️⃣: packages/memory/src/
  ├─ manager.ts (理解 MemoryManager 协调层) ← v2.0
  ├─ episodic.ts (理解行为记录)
  ├─ semantic.ts (理解知识图谱)
  └─ generative.ts (理解推荐理由生成 + 置信度评估) ← v2.0 增强

Step 3️⃣: packages/storage/src/
  ├─ index.ts (理解 IStorage 接口)
  └─ sqlite-storage.ts (理解实现细节 + 新表 browser_event/user_articles)

Step 4️⃣: 新增功能代码 ← v2.0
  ├─ browser-extension/ (Chrome MV3 扩展)
  ├─ packages/web/server/recommendation-ranking.ts (推荐排序)
  ├─ packages/web/server/routes/browser-events.ts (浏览器事件 API)
  ├─ packages/web/server/routes/actions.ts (MemoryDiff 返回)
  └─ packages/web/server/routes/user-memory.ts (用户记忆 API)

Step 5️⃣: packages/pipeline/src/
  ├─ index.ts (理解流水线编排)
  └─ 各个阶段的实现

Step 6️⃣: packages/web/src/ + packages/web/server/
  ├─ App.tsx (理解状态管理)
  ├─ pages/FeedPage.tsx (Feed 三视图：Briefing/Fit/Explore)
  ├─ pages/MemoryPage.tsx (用户模式/开发者模式)
  ├─ pages/ControlPage.tsx (算法控制面板) ← v2.0
  ├─ components/ThemePicker.tsx (主题切换) ← v2.0
  └─ server/routes/*.ts (理解所有 API)
```

---

## 💡 学习技巧

### 1. 不要只读，要运行
```bash
# 编译和测试
pnpm build
pnpm test

# 在开发环境中运行
pnpm dev

# 这样你会看到实际的数据流
```

### 2. 修改代码，观察效果
```typescript
// 试试改这里
const todCounts = new Map<TimeOfDay, number>();
// 如果改成只有 3 个时间段会怎样？

// 试试改这里
case 'save': score += 1.0;
// 改成 2.0 会怎样？推荐变化吗？
```

### 3. 画图理解流程
```
建议在纸上或 Excalidraw 画出：
1. 数据模型的关系图
2. 内存索引的结构
3. 推荐算法的计算流程
```

### 4. 跟踪一个具体例子
```
选一个真实的用户行为：
"用户 9:30 AM 保存了一篇关于 Rust 的文章"

然后追问：
1. EpisodicEntry 如何记录？
2. SemanticEntity 如何更新？
3. 数据库表如何修改？
4. 下次推荐会如何变化？
```

---

## ❓ 常见问题

**Q: 我应该按什么顺序阅读？**
A: Phase 1 → Phase 2 → Phase 3。先理解数据，再理解存储，再理解计算。

**Q: 可以直接跳过某个阶段吗？**
A: 不建议。Phase 1 是基础，Phase 2 依赖 Phase 1，Phase 3 依赖 Phase 1-2。

**Q: 哪个问题最重要？**
A: Phase 3 的 Q2 和 Q3（统计和权重），这是推荐算法的核心。

**Q: 我怎么知道自己理解了？**
A: 试试自己写出代码（不看文档），能正确运行就说明理解了。

**Q: 下一步该学什么？**
A: Phase 4: Pipeline Engine (内容处理流水线)。文档会在后续提供。

---

## 🚀 现在就开始吧！

选择你的起点：

- 👶 **我是初学者** → 从 **phase1-datamodel.md** 问题 1-5 开始
- 👨‍💻 **我有编程经验** → 从 **phase2-storage.md** 开始
- 🏆 **我想完全掌握** → 按照 **高级开发者路径** 来

---

**Ready? 打开相应的文档，开始你的深度学习之旅！** 🎓
