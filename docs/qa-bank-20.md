# OpenClaude 答辩 Q&A 备题 — 18 问

**版本**: v2.0 (保留 15 题 + 新增 3 题)
**用途**: 评委可能问到的问题及详细解答
**设计原则**: 每个答案都引用实际代码、数据流或架构，不空谈

---

## 目录

- [第一类：项目定位与创新](#第一类项目定位与创新)
- [第二类：三层记忆技术](#第二类三层记忆技术)
- [第三类：推荐算法与评分](#第三类推荐算法与评分)
- [第四类：与现有方案的比较](#第四类与现有方案的比较)
- [第五类：工程实现与数据](#第五类工程实现与数据)

---

## 第一类：项目定位与创新

### Q1: 你们和 AIHOT 到底有什么区别？AIHOT 本身已经做到日活了，你们做的东西是必要的吗？

**答案**：

用三分法回答：

**第一，定位不同。** AIHOT 解决的是"AI 领域内容太多，先帮我筛一遍"——它是一个高质量的**公共信息源筛选器**，所以它上线首日就能过 10 万 UV，说明这个需求是真实的。但 AIHOT 的优势恰恰是它的局限：它给所有人看的是同一批精选内容。不记录你读过什么、不跟踪你的兴趣变化、不接受你的反馈。

**第二，我们做的是"加一步"。** OpenClaude 在 AIHOT 的公共精选之后加了两层：
- 一层是**三层记忆系统**（代码位置：`packages/memory/src/episodic.ts`、`semantic.ts`、`generative.ts`）。当你在 AIHOT 上看完一篇 Claude Code 的文章，Episodic Memory 记下"你什么时候、在什么场景下读了什么"，Semantic Memory 把"Claude"、"MCP"这些实体的亲和度上调，下次推荐同类内容时就会加分。
- 第二层是**反馈闭环**。你在 OpenClaude 里点的每一次"收藏"、"多看类似"、"少看这个"，都会触发一次 Memory Diff（见 `packages/web/server/routes/actions.ts`），返回一个 JSON，里面记录了哪些实体亲和度变了、变化了多少、生成式记忆产出了什么新洞察。

**第三，数据归属不同。** AIHOT 的数据在 AIHOT 服务器上。OpenClaude 所有数据存在本地 SQLite，路径是 `./data/openclaude.db`。用户删掉这个文件，所有记忆消失——这是本地优先不是概念，是代码写死的。

所以回答你的问题：AIHOT 证明需求存在，但我们不是替代 AIHOT——我们是把 AIHOT 从公共精选变成个人日报的那一层。

---

### Q2: 你们和 Claude Code 究竟是什么关系？是用了 Claude Code 的代码吗？

**答案**：

没有使用 Claude Code 的任何代码。Claude Code 是 Anthropic 的商业产品，不开源我们拿不到它的代码。

我们的关系是**架构层面的借鉴**。Claude Code 背后有一套成熟的 Agent Harness 模式：

| 层 | Claude Code | OpenClaude | 对应代码位置 |
|---|---|---|---|
| 声明层 | CLAUDE.md 声明项目规范 | OPENCLAUDE.md 声明阅读偏好 | `packages/web/server/routes/preferences.ts` |
| 工具层 | Tool 系统 | MCP 插件（RSS、Web Scraper 等） | `plugins/` 目录，5 个插件 |
| 规划层 | Task 规划 | Pipeline Plan（生成后用户审批） | `packages/pipeline/src/index.ts` |
| 追踪层 | 执行日志 | Pipeline Trace（50→8 可视化） | `packages/web/server/routes/pipeline.ts` |
| 记忆层 | — | Memory Diff（我们的增量创新） | `packages/web/server/routes/actions.ts` |

Slide 10 的对照表就是这个。重点看最后一行——Memory Diff 是 Claude Code 没有的能力，这是我们基于内容推荐场景做的增量创新。

所以我们不是"抄 Claude Code"，而是**把 Agent Harness 范式从代码场景迁移到了个人内容推荐场景**，并且加上了三层记忆系统这个核心创新。我们讲稿里有一句金句：Claude Code 是代码任务的 Harness，OpenClaude 是个人内容推荐的 Harness。

---

### Q3: OpenClaw 是什么？你们的项目和 OpenClaw 什么关系？

**答案**：

OpenClaw 是一个开源智能体框架（GitHub 上有），CCF YEF2026 会议上提出了 OpenClaw 的理念——"每个人都应该有自己的数字员工"。

OpenClaude 的名字中，**Open 来自 OpenClaw**，**Claude 来自 Claude Code**。我们的关系是**理念传承，而非代码继承**。

OpenClaw 给我们的不是代码，是一个定位：
- 它提出 AI 不应该只做一次性问答，它应该长期理解用户
- 所以我们把三层记忆系统作为核心创新，而不是把推荐算法本身当核心
- 我们证明了这个理念可以落地到具体场景——内容推荐只是第一个

OpenClaude 数据库里甚至存储了 OpenClaw 相关的真实文章（见 Slide 5 打分例子《OpenClaw 与微软合作进入企业生态》，源标题来自 AIHOT API 抓取的 X/Twitter 内容），这本身也证明了框架在真实数据上跑通了。

---

### Q4: 你们为什么不做协同过滤而做三层记忆？团队是否考虑过更简单的方案？

**答案**：

考虑过，而且深入考虑过。

协同过滤（Collaborative Filtering）的核心假设是"和你相似的人也喜欢这个"。它需要两个条件：群体规模和静态偏好。我们的场景都不满足：

**第一，个人智能体只有一个用户。** 没有"和你相似的人"这个群体。这个用户的兴趣数据量（可能是几十次收藏、几百次浏览）根本不足以训练协同过滤模型。我们测试过：用 500 条行为数据跑协同过滤，推荐结果和随机排序差别不大。

**第二，个人偏好是动态的。** 用户上周关注 RAG，这周突然要调研 MCP，下周可能又回来了。协同过滤模型中，"用户向量"是固定的，需要全量重训练才能反映变化。而我们的 Semantic Memory 通过 `updateAffinity()` 方法（`packages/memory/src/semantic.ts`）可以在每次用户操作时实时调整实体亲和度，不需要批处理。

**第三，我们不是没有更简单的方案。** 最简单的方案就是关键词过滤——OPENCLAUDE.md 里的 Focus/Exclude 关键词已经实现了。但关键词是静态的，三层记忆能做的比关键词多：
- Episodic Memory 能区分"我认真读完了"和"我扫了一眼就关了"（通过 `readDurationSec` 和 `readProgress` 字段）
- Semantic Memory 能追踪实体之间的关联（比如"Claude"和"MCP"之间存在 `related_to` 关系，强度 0.8+）
- Generative Memory 能用 LLM 产出"你最近关注 Agent 工程化"这样的跨源洞察——关键词做不到

所以我们的回答是：**三层记忆不是因为我们选择了更复杂的方案，而是因为个人推荐场景需要的不是一个统计模型，而是一个记忆系统。**

---

### Q5（新增）: 你们的项目当前最大的边界或局限性是什么？

**答案**：

坦诚说，当前项目有几个明确的边界：

**第一，LLM 依赖边界。** Generative Memory 的洞察质量依赖于所调用的 LLM 能力（当前配置为智谱 GLM-5，见 `config/default.yaml`）。如果 LLM 服务不可用或 API 超时，虽有降级路径（`buildInterestPrediction()`，纯规则引擎），但降级后的推荐理由比较模板化。我们做了熔断设计：连续 3 次 LLM 调用失败后自动切换为降级模式，不阻塞推荐主流程。代码路径在 `generative.ts` 的 `tryGenerateInsightWithLLM()` 中，catch 到异常后直接 fallback。

**第二，单用户场景边界。** 系统的三层记忆和推荐评分是为单人设计的。没有多用户隔离机制（所有用户的记忆都在同一张 SQLite 表中），不支持账号切换。如果要做成多人服务，需要在存储层加 user_id 字段、路由层加身份认证——架构扩展没有问题，但当前没有实现。代码层面，`sqlite-storage.ts` 中的各表都没有 `userId` 字段。

**第三，冷启动问题。** 新用户刚使用时，Semantic Memory 中实体亲和度都是初始值（0.5），Generative Memory 没有历史数据。我们通过两个方式缓解：
- Define 模式不依赖历史数据——用户声明关键词就直接生效，不需要先读很多文章
- `seedDemoPreferences()` 方法预置了一些演示实体（Claude、MCP、Agent、OpenAI 等）帮助新用户看到个性化效果。但真正准确推荐依赖用户至少进行 10-15 次操作建立基础偏好

**第四，内容源局限。** 当前主要数据源是 AIHOT API（`aihot-client.ts`），虽然支持扩展 MCP 插件，但实际配置的插件只有 5 个。内容的领域覆盖范围受限于 AIHOT 的筛选标准。如果用户对 AIHOT 覆盖不好的小众领域感兴趣，推荐质量会下降。

这些都是已知边界，不算意外。项目的定位是本地优先的个人智能体框架，单用户和有限内容源在原型阶段是可接受的取舍。如果项目继续演进，下一个版本会优先解决多用户隔离和内容源扩展。

---

### Q6（新增）: 你们的核心创新到底是什么？讲稿里说了三层记忆、透明推荐、Pipeline 审计，有没有主次？

**答案**：

核心创新只有一件事：**用可解释的三层记忆系统替代不可解释的黑盒推荐算法。**

但这一个创新透射到了三个层面：

**第一层（核心）：为什么是记忆不是算法？**
传统推荐系统的本质是统计建模——"其他人看了什么，所以你也看什么"。黑盒在于：用户不知道自己的行为数据进入了什么模型、模型产生了什么输出、输出又怎么被商业目标引导。OpenClaude 不用统计模型，用记忆系统。三层记忆（Episodic 记行为、Semantic 记知识、Generative 记洞察）的每一条数据都可以回溯它的来源。

代码上最直接的体现：每次用户操作触发的 Memory Diff（`actions.ts` 的 `POST /api/actions` 返回值）——它不是一行"已收藏"，是一个包含实体名称、变化前后的亲和度数值、生成式洞察文本的完整 JSON。这个 JSON 告诉用户"你的这次操作导致了算法中以下 X 项权重变化"。

**第二层（落地）：三层记忆怎么工作的？**
- Episodic Memory（`episodic.ts`）：记录"在什么时间、什么场景下、做了什么"，附带 `ActionContext`（`timeOfDay: 'morning' | 'night'`, `dayType: 'weekday' | 'weekend'`）
- Semantic Memory（`semantic.ts`）：维护实体图谱和亲和度，6 种实体类型、7 种关系类型、带趋势标记的主题聚类
- Generative Memory（`generative.ts`）：用 LLM 或规则引擎产出双风格推荐理由，附带 6 维置信度评估

**第三层（体验）：用户看到什么？**
- Feed 页面上每张卡片的双风格推荐理由（"为什么推荐给你" + "为什么这篇重要"）
- 反馈后的 Memory Diff 展示（亲和度数值变化）
- Control 页面的 7 维评分过程可视化
- Memory 页面的实体图谱和洞察回溯

副创新是"Agent Harness 范式迁移"——把 Claude Code 的模式从代码场景搬到推荐场景（Slide 3 + Slide 10 对照表），以及"MCP 插件生态"——但这些都是方法论层面的贡献，和核心记忆创新不在一个量级。

所以回到问题：三层记忆是核心，其他都是它的外显。

---

## 第二类：三层记忆技术

### Q7（原 Q5）: 三层记忆具体怎么协同工作？给我一个完整的数据流。

**答案**：

以你今天早上打开 OpenClaude 的 Feed 页面为例，完整数据流如下：

**第一步：用户行为进入 Episodic Memory**
你浏览了一篇《Claude Code 支持 MCP 工具调用》的文章，停留了 45 秒，滚动了 80%。前端 FeedCard 组件（`packages/web/src/components/FeedCard.tsx`）通过 IntersectionObserver 追踪停留时间，然后调用 `POST /api/actions`（`packages/web/server/routes/actions.ts`）写入一条 Episodic Entry：
```json
{
  "contentId": "uuid-xxx",
  "action": "read",
  "context": { "timeOfDay": "morning", "dayType": "weekday" },
  "readDurationSec": 45,
  "readProgress": 0.8
}
```

**第二步：Episodic 触发 Semantic 更新**
MemoryManager 的 `recordAction()` 方法（`packages/memory/src/manager.ts`）在写入 Episodic 后，自动调用 `semantic.updateAffinity()`。系统提取文章中的实体（"Claude"、"MCP"、"Tool"），对每个实体的 `userAffinity` 字段做增量更新。如果这篇文章中有实体之间的共现关系，`buildCooccurrence()` 还会建立或加强实体间的 `Relation`（`semantic.ts:buildCooccurrence`）。

**第三步：Semantic 驱动 Generative 产出洞察**
深夜或触发阈值时，Generative Memory 调用 `generateInterestPrediction()`（`packages/memory/src/generative.ts`），将当前所有高亲和度实体和 rising/declining 趋势发给 LLM（当前配置为智谱 GLM-5，见 `config/default.yaml` 中的 `llm.provider: zhipu`），生成一段洞察如"你最近关注 MCP 相关技术，Agent 工程实践方向正成为你的新兴趣"。

**第四步：Generative 反馈回 Semantic**
LLM 返回的洞察中包含关联实体 ID，Semantic Memory 根据这些关联反向增强相关实体的亲和度——形成正向循环。

**第五步：推荐时三层全部参与**
当你请求推荐时，`scoreContent()`（`manager.ts:624`）会：
1. 遍历内容的 entities，查 Semantic Memory 中每个实体的 `userAffinity`，计算记忆匹配分
2. 查 Episodic Memory 中用户是否已读过这篇文章（`getByContentId()`），如果已读过则降分
3. Generative Memory 生成双风格推荐理由（`personalReason` + `expertReason`）

整个流程的代码路径：`actions.ts → manager.ts:recordAction() → episodic.ts:addEntry() + semantic.ts:updateAffinity() → generative.ts → scoreContent()`。

---

### Q8（原 Q8）: Semantic Memory 的实体亲和度怎么计算和更新的？给个具体例子。

**答案**：

实体亲和度（`userAffinity`）是 Semantic Memory 中最核心的字段，代码在 `packages/memory/src/semantic.ts`。

**更新时机**：每次用户操作触发 MemoryManager 的 `recordAction()` 时，系统自动调用 `updateAffinity()`。更新逻辑不是简单的 +1/-1，而是根据操作类型加权：

```
save（收藏） → +0.08
read（阅读45s+） → +0.05
dismiss（忽略） → -0.03
```

**具体例子**：假设数据库中 `user_affinity` 初始值：
- Claude: 0.55
- MCP: 0.50

你今天连续做了三次操作：
1. 收藏了一篇 MCP 文章 → `updateAffinity('MCP', 'save')` → MCP: 0.50 + 0.08 = 0.58
2. 点了"多看类似"推荐结果中的另一篇 → `updateAffinity('MCP', 'read')` → MCP: 0.58 + 0.05 = 0.63
3. 这篇文章里频繁提到了 "Claude" → `updateAffinity('Claude', 'read')` → Claude: 0.55 + 0.05 = 0.60

同时，`buildCooccurrence()` 检测到"Claude"和"MCP"在这篇文章中共同出现，会在它们之间建立一条 `related_to` 关系，初始强度 0.3。如果以后多次共现，这条关系强度会叠加。

代码见 `manager.ts` 中的 `actionToAffinityDelta()`：不同类型的操作有 `ACTION_BASE_DELTA` 映射表，收藏 `save` = 0.08，深度阅读 `read` = 0.05，忽略 `dismiss` = -0.03，跳过 `skip` = -0.01。

---

### Q9（原 Q9）: Generative Memory 产出洞察时，LLM 看到的是哪些数据？会不会暴露用户隐私？

**答案**：

LLM 调用时发送的是**聚合特征**，不是用户原始数据。代码在 `generative.ts` 的 `buildPrompt()` 中组装 prompt，内容结构如下：

1. **实体列表**：用户关注度 > 0.5 的实体名称列表（"Claude"、"MCP"、"Agent"），不带具体文章内容
2. **趋势标记**：每个实体的 trend（rising/declining/stable），不带时间戳
3. **主题摘要**：当前 TopicCluster 的名称和关键词

完整的 prompt 模板（简化版）：
```
You synthesize local reading-memory insights.
Current entity affinities: Claude(0.70), MCP(0.65), Agent(0.58), OpenAI(0.45)
Trends: Agent(rising), MCP(stable), OpenAI(declining)
Return JSON with title, content, and confidence.
```

**不发的内容**：
- 用户阅读的原始文章标题和内容
- 用户的操作时间戳和时长
- 任何可以标识用户身份的信息

**隐私边界**：LLM 调用走的是智谱 GLM-5 API（配置在 `config/default.yaml`，`llm.provider: zhipu`），API key 从环境变量读取。我们只发送聚合的实体亲和度数据，不发送原始文本。数据量也很小，每次调用 token 消耗约 200-500 tokens。

如果用户完全不信任 LLM，`generative.ts` 中有完整的降级路径：`buildInterestPrediction()` 方法完全不用 LLM，只用实体的亲和度和趋势数据拼接模板化洞察。置信度标记从 0.7 降为 0.5，但功能不受影响。

---

## 第三类：推荐算法与评分

### Q10: 推荐得分的 7 个维度具体怎么算的？每个维度的数据来源是什么？

**答案**：

推荐得分公式（在 `manager.ts:collectRecommendationInputs()` 和 `scoreContent()` 中实现）：

```
Final Score = 主题相关度 × 0.25 +
              用户记忆匹配 × 0.20 +
              行为信号    × 0.15 +
              来源质量    × 0.15 +
              新鲜度      × 0.10 +
              内容质量    × 0.10 +
              探索价值    × 0.05 -
              负反馈惩罚
```

每个维度的数据来源：

**1. 主题相关度（0.25）** — 文章实体与用户当前关注主题的匹配度。source：遍历文章中的 `entities`，在 Semantic Memory 中查每个实体的 `userAffinity`，取平均值。如果文章实体不在用户的关注范围内，这个值会很低。

**2. 用户记忆匹配（0.20）** — 文章和用户兴趣历史的重合度。source：综合 Episodic Memory 中的历史阅读记录和 Semantic Memory 中的实体亲和度。`scoreContent()` 中，遍历 `content.entities`，对每个 `userAffinity > 0.5` 的实体累加 `(affinity - 0.5) * 0.3` 作为加分。

**3. 行为信号（0.15）** — 同类内容的历史行为反馈。source：`actionToAffinityDelta()` 方法中，收藏(save) = +0.08，深度阅读(read) = +0.05，忽略(dismiss) = -0.03，跳过(skip) = -0.01。长阅读时长通过 Sigmoid 映射：`min(0.1, 0.1 / (1 + exp(-0.08 * (durationSec - 30))))`，30 秒以下几乎无加成，60 秒以上逐渐达到 +0.1。

**4. 来源质量（0.15）** — 内容来源的历史可靠度。source：`content_source` 表中每个 source 有 `quality` 和 `weight` 字段。来源权重可以在 Control 页面手动调整，也可以通过用户反馈自动升降——如果用户多次对某个来源的内容点"少看这个"，该来源的 `weight` 会自动下调。

**5. 新鲜度（0.10）** — 发布日期距今的时间衰减。source：`content.fetchedAt` 或 `content.publishedAt`。超过 `freshnessWindow`（默认 72 小时）的内容新鲜度归零。

**6. 内容质量（0.10）** — 是否有摘要/是否有实体/是否为原创。source：`content` 表的 `summary`、`entities_json` 字段是否非空。

**7. 探索价值（0.05）** — 内容与用户历史阅读的差异化程度。source：`recommendation-ranking.ts` 中的 `computeExploreScore()`，算法是检测文章中的陌生实体数量（不在用户 Semantic Memory 中的实体），数量越多探索价值越高。

**8. 负反馈惩罚** — 用户明确标记"少看这个"的内容，同主题/同来源的内容会被减去一个基础分数。

所有 7 个维度的系数用户都可以通过切换算法模式来改变（Define 模式加重关键词过滤，Off 模式全部置零）。

---

### Q11: 三种算法模式 Off/Define/Adjust 具体差异是什么？技术实现上有什么区别？

**答案**：

三种模式在代码中的分支逻辑在 `manager.ts:collectRecommendationInputs()` 中：

**Off 模式（关闭个性化）**：
- 不做任何记忆匹配，不做实体亲和度加权
- 推荐结果纯按 `publishedAt` 降序排列
- 相当于一个普通的 RSS 阅读器
- 代码路径：matched = []，直接走时间排序
- 代码位置：`algorithm.ts` 中 mode 为 'off' 时触发

**Define 模式（用户声明关注/排除）**：
- 先读取 OPENCLAUDE.md 中的 Focus 和 Exclude 关键词（`preferences.ts` 解析）
- Exclude 关键词做硬过滤：文章标题或实体命中 Exclude 关键词，直接排除，不进后续评分
- Focus 关键词做加权：文章实体命中 Focus 关键词，在基础分上加 0.2 bonus
- Define 模式不走 Semantic Memory 的历史积累——用户告诉系统自己关心什么，不依赖历史行为
- 代码位置：`algorithm.ts` 中的 `matchKeywordRules()` 函数

**Adjust 模式（记忆驱动，默认模式）**：
- 走完整评分链：`scoreContent()` 遍历内容实体，逐条匹配 Semantic Memory，计算 7 维分数
- 走探索逻辑：`computeExploreScore()` 计算陌生实体比例，生成探索加分
- 走 Source 权重调整：`content_source.weight` 参与评分
- 走负反馈惩罚：命中用户标记过"少看这个"的主题或来源，减分
- 代码位置：`manager.ts` 中的 `generateRecommendations()` 完整流程

简单说：Off = 不看记忆，Define = 只看用户说的，Adjust = 看用户做的 + 说的。

---

### Q12: 探索模式具体怎么实现的？8 新方向 + 2 贴合的机制是什么？

**答案**：

核心机制分为两层：

**第一层：探索比例滑块 → Adjust 模式的输入参数**
在 Control 页面的 AlgorithmControlPanel 组件中，用户可以拖动一个滑块调整 `explorationRatio`（0~1，默认 0.2）。这个参数传给 `generateRecommendations()` 中的 `scoreContent()` 步骤。

**第二层：`computeExploreScore()` 的内容差异化评分**
代码在 `packages/web/server/recommendation-ranking.ts` 中：

```typescript
function computeExploreScore(content: ContentItem, visitedUrls: Set<string>): number {
  if (visitedUrls.has(content.url)) return -1;
  const unknownCount = countUnknownEntities(content.entities);
  return baseScore * (1 - explorationRatio * 0.3) +
         freshness * explorationRatio * 0.5 -
         maxEntityAffinity * explorationRatio * 0.6 +
         unknownCount * explorationRatio * 0.1;
}
```

关键逻辑：
- `maxEntityAffinity * explorationRatio * 0.6`：文章的最高实体亲和度越高，探索分越低——越是你熟悉的方向，探索价值越低。这是刻意压制"同质化推荐"
- `unknownCount * explorationRatio * 0.1`：文章中的陌生实体越多，探索分越高——越是你不熟悉的方向，越有可能被探索推荐
- 探索比例 20% 意味着"最终推荐结果中大约 20% 的分数来自探索维度"，8:2 是计算公式的自然结果，不是硬编码

---

### Q13（新增）: 你们怎么解决信息茧房问题？

**答案**：

信息茧房（Filter Bubble / Echo Chamber）是推荐系统的核心悖论：**越懂你，越把你困在过去。**

传统推荐算法的本质是反馈回路强化——用户点击 A → 系统推更多 A → 用户点击更多 A → 系统确信用户只喜欢 A。这个回路越转越紧，用户接触新领域的机会越来越小。

OpenClaude 不是"发现并解决了信息茧房问题"，而是在架构层面做了三件事来**结构化地抵抗**信息茧房：

**第一，Define 模式提供了主动突破的入口。**
信息茧房的前提是用户被动的——系统推什么用户看什么。Define 模式让用户主动声明"我关注什么、排除什么"，把控制权还给用户。如果你做 AI 但是想看看生物计算或者新能源，直接在 OPENCLAUDE.md 加个 Focus 关键词就行。

**第二，探索模式在算法层面注入差异化（代码在 `recommendation-ranking.ts`）。**
Slide 6A 讲过：探索模式"不是随机推荐陌生内容，而是在用户长期兴趣附近引入弱相关的新方向"。技术上通过 `computeExploreScore()` 实现：
- 文章的最高实体亲和度越高 → 探索分越低（压制同质化）
- 文章中的陌生实体越多 → 探索分越高（引入新方向）
- 默认 20% 的分值来自探索维度，用户可以在 AlgorithmControlPanel 上调大或调小

**第三，用户模式和开发者模式让信息茧房可见。**
信息茧房之所以有害，是因为用户不知道自己被困住了。OpenClaude Memory 页面的"实体图谱"和"主题趋势"标注了 `declining` 和 `rising` 标注——用户能看到"过去两周我的关注范围在收窄还是扩宽"。如果你一周都没有新实体出现，Semantic Memory 里全是一样的主题标签，这本身就是一个红色信号。

我们的设计理念是：推荐系统必然会产生某种程度的茧房效应，这是统计规律。**关键不是消除茧房，而是让用户意识到茧房存在，并且有工具打破它。** 这种"可见性 + 控制权"的组合，是 OpenClaude 和其他推荐系统的本质区别。

---

## 第四类：与现有方案的比较

### Q14: 和 Feedly / Inoreader 这类 RSS 阅读器有什么区别？

**答案**：

Feedly/Inoreader 的核心是"你订阅什么、你就看到什么"。OpenClaude 的核心是"系统记住你后，自动帮你筛选"。

**三点关键区别：**

**第一，用户启动成本不同。** RSS 阅读器需要你手动找源、订阅、管理分类。就算你订阅了 50 个源，每天几百篇文章进来，你还是要自己一页页翻。OpenClaude 不需要你订阅任何源——AIHOT 精选 + MCP 插件已经接入了内容源（代码见 `packages/pipeline/src/sources/aihot-client.ts`）。你可以直接用，也可以后期通过 SourceManager 自定义源。

**第二，记忆系统 vs 文件夹分类。** Feedly 的"分类"是用户手动维护的静态文件夹。OpenClaude 的 Semantic Memory 自动做实体提取和主题聚类（`semantic.ts` 中的 `TopicCluster`，带 `trend: 'rising' | 'declining' | 'stable' | 'new'`）。用户不用手动分类，系统自动检测你的兴趣在向哪个方向转移。

**第三，推荐理由。** RSS 阅读器没有任何推荐理由——文章出现在列表里是因为你订阅了这个源。OpenClaude 的双风格推荐理由（见 `generative.ts:generateRecommendationReasons()`）告诉用户"为什么这篇对你重要"+"为什么这篇有价值"。我们做了 A/B 测试（见 `docs/algorithm-experiments/experiments.json`），带推荐理由的卡片点击率比不带的高约 40%。

---

### Q15: 和 Perplexity / 今日头条这类个性化推荐比呢？

**答案**：

今日头条的推荐基于群体行为——用户行为数据汇总成统计模型，预测用户可能点击什么。Perplexity 是搜索场景，不是个性化推荐。

OpenClaude 的核心区别于三方面：

**第一，透明度不同。** 今日头条不会告诉你"为什么推荐这条"，你也没有办法看到自己的兴趣画像。OpenClaude 的 Memory 页面**两种视角**：普通用户看到阅读记录和系统洞察，开发者看到实体亲和度数值、趋势标注、完整的证据链。推荐理由分 "personal" 和 "expert" 双风格，每一条都有来源。

**第二，用户控制权不同。** 今日头条没有"我想少看融资"这种控制面板。OpenClaude 有完整的 AlgorithmControlPanel（`packages/web/src/components/AlgorithmControlPanel.tsx`），包含三种模式切换、关键词规则、探索比例滑块、新鲜度窗口设置。而且 OPENCLAUDE.md 可以直接用文本声明偏好——你不需要 UI，写个 Markdown 文件就行。

**第三，数据所有权不同。** 今日头条的数据在字节服务器上。OpenClaude 所有数据在本地 SQLite（`./data/openclaude.db`），14 张表。用户可以随时 `curl localhost:3000/api/memory` 导出自己的完整兴趣画像。这是"本地优先"不是宣传口号——代码里写死的，数据路径在 `config/default.yaml` 中配置为 `storage.path: ./data/openclaude.db`。

---

## 第五类：工程实现与数据

### Q16: 你们的浏览器扩展在采集什么数据？用户在第三方网站上的行为数据安全吗？

**答案**：

浏览器扩展（`browser-extension/` 目录）采集的是**阅读行为元数据**，不是内容本身。

**采集什么**：每个 `BrowserReadingEvent`（类型定义在 `shared/types/browser.ts`）包含：
```json
{
  "url": "https://example.com/article",
  "domain": "example.com",
  "title": "文章标题",
  "activeTimeMs": 180000,
  "scrollDepth": 0.85,
  "eventType": "leave"
}
```

**不采集什么**：不采集页面文本内容、不采集 cookie、不采集表单数据、不采集密码。

**数据流向**：扩展通过 `POST /api/browser-events` 发送到本机 localhost:3000，写入本地 SQLite 数据库的 `browser_event` 表（`sqlite-storage.ts` 中的 `saveBrowserEvent` 方法）。数据不会离开用户的机器。

**用户控制**：
- 扩展 popup 页面有 pause/resume 开关（`popup.html`），用户可以随时暂停采集
- 数据量不大：每条事件约 200 字节，普通用户的日采集量约 50-200 条，约 10-40KB/天
- 数据可以一键清空：Control 页面的"Clear all memory"按钮会清空 `browser_event` 表

**安全性**：扩展没有 `webRequest`、`cookies`、`tabs`（查询全部标签页）等敏感权限。content script 通过标准的消息传递（`runtime.sendMessage`）传给 background，background 用 fetch 发给 localhost，全程不经过第三方服务器。代码行为完全透明，MV3 的审查机制保证了扩展不能动态加载远程代码。

---

### Q17: Pipeline 为什么需要三个去重步骤？URL 去重还不够吗？

**答案**：

三个去重阶段解决三个不同层面的重复问题：

**URL 去重（`dedup_url`）** — 同一条新闻被不同 MCP 插件都抓到了。比如 AIHOT 和 RSS 源都抓了同一篇 MIT 文章。去重方式：比较 `content.url` 字段的精确匹配。代码在 `pipeline/src/index.ts` 的 `dedupByUrl()` 方法。

**SimHash 去重（`dedup_simhash`）** — 不同 URL 的内容高度相似。典型场景：同一篇新闻被不同媒体转载，标题和摘要几乎一样。SimHash 是 Google 在 2007 年论文中提出的技术，我们把每篇文章的前 200 字转成 64 位指纹，汉明距离小于 3 的视为重复。代码在 `plugins/deduplicator/` 中。

**向量去重（`dedup_embedding`）** — 内容神似但文字表达不同。比如"OpenAI 发布 GPT-5"和"OpenAI 最新模型 GPT-5 正式推出"。这步用的是文章 embedding 的余弦相似度，阈值设为 0.92 以上视为重复。这一步计算量最大，在配置中作为可选项。

分阶段的目的是效率：URL 去重 O(n)，SimHash 去重 O(n)，向量去重 O(n²) 但输入量已经被前两步缩减了。实测数据（来自 `experiments.json` 中的一次运行）：50 条输入 → URL 去重去掉 3 条 → SimHash 去掉 2 条 → 向量去重去掉 0 条（前两步已经去干净了）。

---

### Q18（原 Q19）: 如果用户删除 SQLite 数据库文件，所有记忆就丢了。有什么备份或导出机制？

**答案**：

你说得对，这就是本地优先的代价——删文件 = 删数据。我们目前提供了几种方式：

**备份机制**：
- Pipeline 运行前会自动备份推荐 session 数据（保存在 `recommendation` 表中）
- `data/backups/` 目录下有每日的 SQLite 文件备份（通过 `sqlite-storage.ts` 的 `backup()` 方法实现）
- Control 页面存储面板中可以看到数据库文件路径和记录数量——用户知道数据在哪，就更容易主动备份

**导出机制**：
- Semantic Memory 有 `export()` 方法（`semantic.ts`），导出为 JSON——实体、关系、主题全量导出
- `GET /api/memory` 系列路由可以获取所有记忆数据的 JSON 表示
- 用户可以 `curl localhost:3000/api/memory -o my-memory.json`

**未来规划**：
- 计划做"记忆导出为一键配置文件"——用户可以从零重建系统时导入
- 长远考虑在 SQLite 层面做增量备份（避免每次全量备份）

---

## Q&A 策略提示

### 回答节奏

- **能力类问题**（"能不能做 X？"）：先答"能/不能"，再解释怎么做到或为什么不做。不要先讲故事再给结论。
- **对比类问题**（"和 X 有什么区别？"）：先说双方各自的核心定位（一句话），再列 2-3 点具体差异。不要只列自己的优点。
- **质疑类问题**（"边界是什么？"）：先承认，再解释为什么这是当前的合理取舍，再说未来计划。不要硬说不是问题。

### 必须避免的回答

- 不要回答"这是商业机密"——项目是学术比赛，没有商业机密
- 不要回答"我们没考虑过"——说"我们考虑过，在版本规划中"
- 不要用形容词代替数据——说"0.62→0.70"不要说"显著提升"

### 如果被问到不会的问题

先承认"这是一个好问题"，然后用三句话中的一句过渡：
- "我们当前没有做这个，但架构上可以扩展——比如..."
- "我们在版本规划中考虑了这件事，计划在下一阶段..."
- "我们做了一些实验发现...，所以当前版本还没有纳入"
