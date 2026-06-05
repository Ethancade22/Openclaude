# 第二阶段深度学习：存储层 (SQLite Storage)

## 📍 位置
`packages/storage/src/` 包含数据持久化的实现

## 🎯 核心概念
数据如何映射到 SQLite 表，以及如何安全地查询数据。

---

## 📋 核心概念：Type Mapping

### 问题 1: 为什么 TypeScript boolean 要转换为 SQLite 的 INTEGER？

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 153-155)

**答案：**

```typescript
function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}
```

**为什么需要转换？**

SQLite 本身**没有原生 BOOLEAN 类型**，只有：
- `INTEGER` (0-255)
- `TEXT`
- `REAL`
- `BLOB`

**所以映射规则：**

```
TypeScript         SQLite        JavaScript读取
─────────────────────────────────────────────
true      →       1       →       true (1 truthy)
false     →       0       →       false (0 falsy)
```

**代码中的应用：**

```typescript
// 保存
async saveContent(item: ContentItem): Promise<void> {
  this.db.prepare(`
    INSERT INTO content (..., is_read) 
    VALUES (..., ?)
  `).run(
    ...,
    boolToInt(item.isRead)  // true → 1
  );
}

// 读取
async getContent(id: string): Promise<ContentItem | undefined> {
  const row = this.db.prepare('SELECT * FROM content WHERE id = ?').get(id) as ContentRow;
  return {
    ...row,
    isRead: row.is_read === 1  // 1 → true
  };
}
```

**为什么不用 TEXT ('true'/'false')？**

| 方案 | 存储大小 | 查询效率 | 类型安全 |
|------|--------|--------|--------|
| INTEGER | 1 字节 | ⭐⭐⭐ 快 | ⭐⭐ 需强转 |
| TEXT | 4-5 字节 | ⭐ 慢 | ⭐⭐⭐ 直观 |

**SQLite 查询示例：**

```sql
-- INTEGER 方案
SELECT * FROM content WHERE is_read = 1;  -- 快速索引

-- TEXT 方案
SELECT * FROM content WHERE is_read = 'true';  -- 字符串匹配，较慢
```

---

### 问题 2: 为什么要用 JSON 存储 ContentMeta？

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 131-150)

**答案：**

```typescript
function toJson(value: unknown): string {
  return JSON.stringify(value);
}

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

// 使用
async saveContent(item: ContentItem): Promise<void> {
  this.db.prepare(`
    INSERT INTO content (..., meta_json, embedding_json, entities_json)
    VALUES (..., ?, ?, ?)
  `).run(
    ...,
    toJson(item.meta),           // {author, publishedAt, ...} → JSON string
    item.embedding ? toJson(item.embedding) : null,  // [0.1, 0.2, ...] → JSON
    item.entities ? toJson(item.entities) : null     // [{name, type, ...}] → JSON
  );
}
```

**为什么用 JSON？**

| 结构 | 用 JSON | 用单独列 |
|------|--------|---------|
| ContentMeta (6 字段) | ✅ 灵活 | ❌ 表太宽 |
| Embedding (768 维) | ✅ 紧凑 | ❌ 768 列？ |
| Entities[] (可变数) | ✅ 自然 | ❌ 无法设计 |

**具体场景：**

```
Different sources 有不同的元数据结构：

RSS 源：
  ContentMeta = {
    author: "John",
    publishedAt: "2024-01-01",
    categories: ["Tech", "AI"]
  }

Twitter API：
  ContentMeta = {
    author: "@handle",
    publishedAt: "2024-01-01"
    // 没有 categories
  }

GitHub Issue：
  ContentMeta = {
    author: "username",
    categories: ["bug", "enhancement"]
    // 没有 publishedAt
  }

用 JSON → 可以存储任意结构，无需迁移
用固定列 → 必须创建多个表或 NULL 充斥
```

**查询示例：**

```sql
-- 查询作者是"John"的文章
SELECT * FROM content 
WHERE json_extract(meta_json, '$.author') = 'John';

-- 查询包含"Tech"分类的文章
SELECT * FROM content 
WHERE json_array_length(json_extract(meta_json, '$.categories')) > 0
  AND json_array_contains(json_extract(meta_json, '$.categories'), 'Tech');
```

**性能考虑：**

- JSON 查询比直接列查询**慢 10-20%**
- 但元数据是**只读**，很少查询
- 核心查询（contentId, sourceId 等）用**独立列**

---

## 🗂️ 数据库表结构

### 问题 3: 为什么 episodic_entry 要分解 ActionContext 的字段？

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 50-63)

**答案：**

```typescript
type EpisodicRow = {
  id: string;
  content_id: string;
  action: EpisodicEntry['action'];
  time_of_day: EpisodicEntry['context']['timeOfDay'];      // 从 context 提取
  day_type: EpisodicEntry['context']['dayType'];            // 从 context 提取
  timestamp: string;                                        // 从 context 提取
  device: string | null;                                    // 从 context 提取
  read_duration_sec: number | null;
  read_progress: number | null;
  annotation: string | null;
  trigger_source: EpisodicEntry['triggerSource'];
  source_trace_json: string | null;
};
```

**TypeScript 中：**
```typescript
interface EpisodicEntry {
  id: string;
  contentId: string;
  action: UserAction;
  context: ActionContext;  // ← 嵌套对象
  readDurationSec?: number;
  ...
}

interface ActionContext {
  timeOfDay: TimeOfDay;
  dayType: DayType;
  timestamp: string;
  device?: string;
}
```

**为什么要 Flatten？**

```
好处：

1️⃣ 查询效率
   BadQuery:  WHERE json_extract(context_json, '$.timeOfDay') = 'morning'
   GoodQuery: WHERE time_of_day = 'morning'
   ↳ 好查询快 100 倍！

2️⃣ 索引能力
   -- 创建索引以加速查询
   CREATE INDEX idx_episodic_timeofday ON episodic_entry(time_of_day);
   
   -- JSON 索引支持差，而且慢

3️⃣ 统计查询常见
   SELECT time_of_day, COUNT(*) as count
   FROM episodic_entry
   GROUP BY time_of_day;
   ↳ 这是推荐算法的常用查询
```

**保留 JSON 的字段：**

```typescript
source_trace_json: string | null;
```

**为什么？**

```typescript
interface EpisodicEntry {
  sourceTrace: {
    recommendationId?: string;
    fromContentId?: string;
  };
}
```

- 这两个字段**可选且稀疏**
- 只在需要溯源时查询
- 放在 JSON 中不影响查询效率
- 但如果 Flatten 会增加 2 列 NULL 值

**存储设计原则：**

```
Frequently Queried → 独立列 + 索引
  例：time_of_day, action, timestamp

Metadata / 可选 → JSON
  例：source_trace, annotation

Large Arrays → JSON
  例：entities[], embedding[]
```

---

### 问题 4: 参数化查询 (?) 和字符串拼接有什么区别？

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 157-159)

**答案：**

```typescript
// ❌ 不安全：字符串拼接
function unsafeQuery(userId: string) {
  const query = `SELECT * FROM users WHERE id = '${userId}'`;
  // SQL Injection 风险！
  // 用户传入 "'; DROP TABLE users; --"
  // 查询变成："SELECT * FROM users WHERE id = ''; DROP TABLE users; --'"
}

// ✅ 安全：参数化查询
function safeQuery(userId: string) {
  const query = 'SELECT * FROM users WHERE id = ?';
  db.prepare(query).get(userId);
  // SQLite 自动转义，'?' 被替换为 userId 的值
}
```

**具体代码示例：**

```typescript
// 🔴 Bad - 来自 sqlite-storage.ts 的警告注释
function badSaveContent(item: ContentItem) {
  // ❌ 永远不要这样做
  const query = `
    INSERT INTO content (id, title, url)
    VALUES ('${item.id}', '${item.title}', '${item.url}')
  `;
  this.db.exec(query);
}

// 🟢 Good - 实际代码
async saveContent(item: ContentItem): Promise<void> {
  this.db.prepare(`
    INSERT INTO content (
      id, title, content, summary, url, source_id, source_type, content_type,
      meta_json, fetched_at, simhash, embedding_json, entities_json, is_read
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    item.id,
    item.title,
    item.content,
    item.summary ?? null,
    item.url,
    item.sourceId,
    item.sourceType,
    item.contentType,
    toJson(item.meta),
    item.fetchedAt,
    item.simhash ?? null,
    item.embedding ? toJson(item.embedding) : null,
    item.entities ? toJson(item.entities) : null,
    boolToInt(item.isRead),
  );
}
```

**SQL Injection 例子：**

```
用户输入恶意数据

Input: title = "Book', 1); DELETE FROM content; --"

❌ 拼接版本：
INSERT INTO content (id, title) VALUES ('1', 'Book', 1); DELETE FROM content; --')
                                                         ↑ 完成！表被清空

✅ 参数化版本：
INSERT INTO content (id, title) VALUES (?, ?)
实参数：['1', "Book', 1); DELETE FROM content; --"]
↳ 第二个参数被当作字符串字面量，安全
↳ 实际数据：id='1', title="Book', 1); DELETE FROM content; --"
```

**性能优势：**

```typescript
// 同一查询多次运行
const stmt = db.prepare('SELECT * FROM content WHERE source_id = ?');

stmt.get('rss-1');
stmt.get('rss-2');
stmt.get('rss-3');

// SQLite 编译查询一次，复用 3 次 ✅ 快
// 拼接方式要编译 3 次 ❌ 慢
```

---

## 💾 持久化流程

### 问题 5: ON CONFLICT(id) DO UPDATE 为什么很重要？

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 183-218)

**答案：**

```typescript
async saveContent(item: ContentItem): Promise<void> {
  this.db.prepare(`
    INSERT INTO content (
      id, title, content, ...
    ) VALUES (?, ?, ?, ...)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      content = excluded.content,
      ...
  `).run(...);
}
```

**这是什么？**

SQLite 的 **UPSERT** 语法 (UPDATE + INSERT)：

```
如果表中已存在 id = ? 的行：
  → 更新所有字段
否则：
  → 插入新行
```

**为什么需要？**

**场景 1：同一内容被重新抓取**

```
时间 T1: RSS 源抓取文章 A，存入数据库
  → INSERT INTO content VALUES (id='article-1', ...)

时间 T2: 后来摘要被更新，重新抓取同一 URL
  → 但 id 相同，插入会冲突！

解决方案：
  → UPSERT：摘要字段被更新，其他字段保持
  → 用户历史（EpisodicEntry）不受影响 ✅
```

**代码流程：**

```typescript
// 管道第一次处理
const item1 = {
  id: 'article-1',
  title: 'Rust Best Practices',
  summary: undefined,
  entities: undefined
};
await storage.saveContent(item1);
// → INSERT

// 管道第二次处理（摘要生成了）
const item2 = {
  id: 'article-1',  // 相同 ID！
  title: 'Rust Best Practices',
  summary: 'This article covers...',
  entities: [...]
};
await storage.saveContent(item2);
// → ON CONFLICT: 更新 summary, entities
//   → 不会创建重复记录
```

**vs 常见错误：**

```typescript
// ❌ 错误 1：不检查存在性
if (!await storage.getContent(id)) {
  await storage.saveContent(item);
}
// 问题：多线程下竞态条件，还是会重复

// ❌ 错误 2：删除重新插入
await storage.deleteContent(id);
await storage.saveContent(item);
// 问题：用户历史丢失！EpisodicEntry 变成孤立

// ✅ 正确：UPSERT
await storage.saveContent(item);
// 问题已解决：幂等操作，历史保留
```

---

## 🔍 查询模式

### 问题 6: 为什么需要三个不同的 dedup_* 表或字段？

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 30-34)

**答案：**

```typescript
interface ContentItem {
  url: string;            // 去重 1: URL 精确匹配
  simhash?: string;       // 去重 2: 内容指纹
  embedding?: number[];   // 去重 3: 语义向量
}
```

**三层去重的目的：**

```
URL 精确匹配
  ↓ 捕捉：直接复制的链接
  ↓ 例：https://example.com/article-1 (完全相同)

SimHash 相似度
  ↓ 捕捉：转载、改写的内容
  ↓ 例：同一篇文章被多家新闻网转载
  ↓ 特征：标题相同，但 HTML 格式不同

Embedding 向量相似度
  ↓ 捕捉：不同语言、不同角度但核心相似的内容
  ↓ 例：中文深度学习教程 vs 英文 AI 教程
  ↓ 特征：语义相似，但字面完全不同
```

**数据库设计：**

```sql
CREATE TABLE content (
  id TEXT PRIMARY KEY,
  url TEXT UNIQUE,           -- 去重 1: 直接索引
  simhash TEXT,              -- 去重 2: 用于比较
  embedding_json TEXT        -- 去重 3: JSON 数组
);

CREATE INDEX idx_url ON content(url);  -- 快速查找相同 URL
```

**查询示例：**

```typescript
// 去重 1：URL 精确匹配
async isDuplicate(url: string): Promise<boolean> {
  const row = this.db.prepare(
    'SELECT id FROM content WHERE url = ? LIMIT 1'
  ).get(url);
  return !!row;
}

// 去重 2：SimHash 相似度
async findSimilarBySimhash(simhash: string, threshold = 0.9): Promise<ContentItem[]> {
  // SQLite 没有向量函数，需要应用层实现
  const rows = this.db.prepare(
    'SELECT id, simhash FROM content WHERE simhash IS NOT NULL'
  ).all();
  
  return rows
    .filter(row => hamming_distance(row.simhash, simhash) > threshold)
    .map(row => mapContent(row));
}

// 去重 3：Embedding 相似度（需要向量数据库）
// SQLite 不支持，通常用 sqlite-vss 扩展
```

**性能优化：**

```sql
-- 三层去重的顺序（Pipeline 中）
1. URL 去重（快）→ 精确匹配，O(1) 索引查找
2. SimHash 去重（中）→ 字符串比较，O(n) 全表扫描
3. Embedding 去重（慢）→ 向量相似度，O(n·d) 计算

成本：O(1) + O(n) + O(n·d) = O(n·d)
节约：99% 内容在第一层被过滤
```

---

## 🔐 事务支持

### 问题 7: 为什么 saveContents() 要用 transaction()?

**代码位置：** `packages/storage/src/sqlite-storage.ts` (line 221-227)

**答案：**

```typescript
async saveContents(items: ContentItem[]): Promise<void> {
  await this.transaction(async () => {
    for (const item of items) {
      await this.saveContent(item);
    }
  });
}
```

**事务的作用：原子性 (All or Nothing)**

**场景：批量保存 100 篇文章**

```
不用事务：
  T1: 保存文章 1 ✅
  T2: 保存文章 2 ✅
  ...
  T50: 保存文章 50 ✅
  T51: 保存文章 51 ❌ 出错！磁盘满
  T52-100: 没保存
  
  → 状态混乱：50 篇成功，50 篇失败
  → 数据不一致 ❌

用事务：
  BEGIN TRANSACTION
    T1-T100: 一个接一个保存
  COMMIT (如果全部成功)
  或 ROLLBACK (如果任何一个失败)
  
  → 要么全部成功，要么全部失败
  → 数据一致 ✅
```

**代码示例：**

```typescript
// 模拟的 transaction 实现
private async transaction<T>(fn: () => Promise<T>): Promise<T> {
  try {
    this.db.exec('BEGIN TRANSACTION');
    const result = await fn();
    this.db.exec('COMMIT');
    return result;
  } catch (error) {
    this.db.exec('ROLLBACK');
    throw error;
  }
}

// 使用
await storage.saveContents([
  { id: '1', title: 'A', ... },
  { id: '2', title: 'B', ... },
  { id: '3', title: 'C', ... }  // 如果这个失败，1 和 2 也会回滚
]);
```

**为什么其他方法不用？**

```typescript
// 单条操作不需要事务
async saveContent(item: ContentItem): Promise<void> {
  this.db.prepare('INSERT INTO content (...)').run(...);
  // ✅ SQLite 默认给单条语句加事务
}

// 但多条操作需要显式事务
async saveContents(items: ContentItem[]): Promise<void> {
  await this.transaction(async () => {
    for (const item of items) {
      await this.saveContent(item);
    }
  });
}
```

---

## 🧪 检查清单

- [ ] 理解为什么 boolean → INTEGER
- [ ] 知道 ContentMeta 为什么用 JSON
- [ ] 理解 EpisodicEntry 如何 Flatten ActionContext
- [ ] 能解释参数化查询的安全性
- [ ] 理解 ON CONFLICT DO UPDATE 的作用
- [ ] 知道三层去重分别捕捉什么
- [ ] 理解事务的原子性作用

---

## 🆕 新增表结构（v2.0）

### 问题 8: browser_event 表如何设计以支持被动阅读追踪？

**代码位置：** `packages/storage/src/sqlite-storage.ts`

**答案：**

```typescript
// 表创建 SQL（简化）
await db.exec(`
  CREATE TABLE IF NOT EXISTS browser_event (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    referrer TEXT,
    active_time_ms INTEGER NOT NULL DEFAULT 0,
    scroll_depth REAL NOT NULL DEFAULT 0,
    scroll_max_depth REAL NOT NULL DEFAULT 0,
    event_type TEXT NOT NULL DEFAULT 'heartbeat',
    session_id TEXT NOT NULL,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    page_load_time INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX idx_browser_event_url ON browser_event(url);
  CREATE INDEX idx_browser_event_session ON browser_event(session_id);
  CREATE INDEX idx_browser_event_created ON browser_event(created_at);
`);
```

**为什么这样设计？**

```
字段设计权衡：

active_time_ms（整型，毫秒）
  ✓ 方便聚合：SUM(active_time_ms) 计算总阅读时长
  ✓ 精度：对 15 秒心跳来说，毫秒级精度足够
  ✗ 缺点：需要除 1000 才能得到秒

scroll_depth（REAL，百分比）
  ✓ 0-100 的百分比范围
  ✓ 可计算平均、最大滚动深度
  ✗ 注意：用户在页面底部 = 100，但不代表读完了

event_type（TEXT，非 ENUM）
  ✓ 未来可以扩展新事件类型
  ✓ SQLite 没有原生 ENUM，用 TEXT + 应用层校验
  ✗ 缺点：无法在数据库层面约束值

性能查询：
  SELECT 
    url,
    title,
    SUM(active_time_ms) as total_active_time,
    MAX(scroll_max_depth) as max_scroll_depth,
    COUNT(*) as heartbeat_count
  FROM browser_event
  WHERE created_at > datetime('now', '-7 days')
  GROUP BY url
  ORDER BY total_active_time DESC;
```

---

### 问题 9: user_articles 表如何管理用户的收藏和阅读历史？

**代码位置：** `packages/storage/src/sqlite-storage.ts`

**答案：**

```typescript
// 保存文件夹表
await db.exec(`
  CREATE TABLE IF NOT EXISTS save_folder (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// 用户文章记忆表
await db.exec(`
  CREATE TABLE IF NOT EXISTS user_articles (
    id TEXT PRIMARY KEY,
    content_id TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    saved_at TEXT NOT NULL DEFAULT (datetime('now')),
    folder_id TEXT,
    tags TEXT DEFAULT '[]',       -- JSON 数组
    notes TEXT,
    read_count INTEGER DEFAULT 1,
    last_read_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (folder_id) REFERENCES save_folder(id)
  );

  CREATE INDEX idx_user_articles_content_id ON user_articles(content_id);
  CREATE INDEX idx_user_articles_folder ON user_articles(folder_id);
  CREATE INDEX idx_user_articles_saved_at ON user_articles(saved_at);
`);
```

**设计要点：**

```
tags 字段使用 JSON 数组存储：
  原因：支持灵活多标签，避免多对多关联表
  查询技巧：使用 json_each() 函数
    例：SELECT * FROM user_articles 
        WHERE EXISTS (
          SELECT 1 FROM json_each(tags) 
          WHERE value = 'AI'
        );

FOREIGN KEY 的使用：
  folder_id → save_folder(id)
  好处：删除文件夹时级联处理
  注意：folder_id 允许 NULL（未归类的文章）

read_count 的更新策略：
  每次用户打开文章时 read_count += 1
  不是从 browser_event 表聚合
  → 确保即使没有浏览器扩展也能计数
```

---

### 问题 10: llm_usage 表为何重要？

**代码位置：** `packages/storage/src/sqlite-storage.ts`

**答案：**

```typescript
await db.exec(`
  CREATE TABLE IF NOT EXISTS llm_usage (
    id TEXT PRIMARY KEY,
    model TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    operation TEXT NOT NULL,
    timestamp TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX idx_llm_usage_operation ON llm_usage(operation);
  CREATE INDEX idx_llm_usage_timestamp ON llm_usage(timestamp);
`);
```

**为什么需要记录 LLM 用量？**

```
1. 成本控制
   - 每次 LLM 调用都记录 token 数和费用
   - 可以按 operation 汇总：推荐理由生成、总结、摘要等
   - 帮助识别最耗成本的环节

2. 性能监控
   - duration_ms 记录每次调用的耗时
   - 可以追踪 API 响应时间变化
   - 定位慢操作进行优化

3. 用量分析
   - 统计每天的 LLM 调用次数
   - 分析用户活跃度和系统负载的关系
   - 为容量规划提供数据

示例查询：
  -- 按操作类型汇总成本
  SELECT 
    operation,
    COUNT(*) as calls,
    SUM(total_tokens) as total_tokens,
    SUM(cost) as total_cost
  FROM llm_usage
  WHERE timestamp > datetime('now', '-7 days')
  GROUP BY operation
  ORDER BY total_cost DESC;
```

---

## 🧪 检查清单（新增 v2.0）

- [ ] 理解 browser_event 表的字段设计原理
- [ ] 能写出按 URL 聚合阅读时长的 SQL
- [ ] 理解 tags 字段用 JSON 存储的原因
- [ ] 知道 llm_usage 表如何帮助成本控制
- [ ] 能设计 save_folder 和 user_articles 的 JOIN 查询
