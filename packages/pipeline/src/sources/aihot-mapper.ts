/**
 * AIHOT → ContentItem 映射器
 *
 * 将 AIHOT API 返回的条目转换为 OpenClaude ContentItem 格式，
 * 同时提取实体（从 category + title/summary 中的知名实体）。
 */

import type { ContentItem, ExtractedEntity } from '@openclaude/shared';
import type { AIHOTItem, AIHOTCategory } from './aihot-client.js';
import { getAIHOTSourceId, inferAIHOTSourceType } from './aihot-client.js';

/** category → entity 映射表 */
const CATEGORY_ENTITY_MAP: Record<AIHOTCategory, { name: string; confidence: number }> = {
  'ai-models': { name: 'AI 模型', confidence: 0.7 },
  'ai-products': { name: 'AI 产品', confidence: 0.7 },
  industry: { name: '行业动态', confidence: 0.6 },
  paper: { name: '论文研究', confidence: 0.7 },
  tip: { name: '技巧观点', confidence: 0.6 },
};

/**
 * 知名实体模式匹配 — 从 title/summary 中提取常见公司/产品/技术名
 *
 * 简单的基于规则的提取，后续可升级为 NER 模型。
 * 按长度降序排列，避免短名匹配覆盖长名（如 "OpenAI" 先于 "AI"）。
 */
const KNOWN_ENTITIES: Array<{ pattern: RegExp; name: string; type: ExtractedEntity['type']; confidence: number }> = [
  // 公司/组织
  { pattern: /\bOpenAI\b/, name: 'OpenAI', type: 'org', confidence: 0.95 },
  { pattern: /\bAnthropic\b/, name: 'Anthropic', type: 'org', confidence: 0.95 },
  { pattern: /\bGoogle\b/, name: 'Google', type: 'org', confidence: 0.9 },
  { pattern: /\bDeepSeek\b/, name: 'DeepSeek', type: 'org', confidence: 0.95 },
  { pattern: /\bMeta\b/, name: 'Meta', type: 'org', confidence: 0.9 },
  { pattern: /\bMicrosoft\b/, name: 'Microsoft', type: 'org', confidence: 0.9 },
  { pattern: /\bApple\b/, name: 'Apple', type: 'org', confidence: 0.9 },
  { pattern: /\bNVIDIA\b/, name: 'NVIDIA', type: 'org', confidence: 0.9 },
  { pattern: /\bClaude\b/, name: 'Claude', type: 'tech', confidence: 0.9 },
  { pattern: /\bChatGPT\b/, name: 'ChatGPT', type: 'tech', confidence: 0.9 },
  { pattern: /\bGPT-?\d\b/, name: 'GPT', type: 'tech', confidence: 0.85 },
  { pattern: /\bGemini\b/, name: 'Gemini', type: 'tech', confidence: 0.9 },
  { pattern: /\bLlama\b/, name: 'Llama', type: 'tech', confidence: 0.9 },
  { pattern: /\bSora\b/, name: 'Sora', type: 'tech', confidence: 0.85 },
  { pattern: /\bMCP\b/, name: 'MCP', type: 'tech', confidence: 0.85 },
  { pattern: /SQLite/, name: 'SQLite', type: 'tech', confidence: 0.9 },
  { pattern: /向量搜索/, name: '向量搜索', type: 'concept', confidence: 0.8 },
  { pattern: /大语言模型|LLM/, name: '大语言模型', type: 'concept', confidence: 0.85 },
  { pattern: /RAG\b/, name: 'RAG', type: 'concept', confidence: 0.85 },
  { pattern: /Agent/, name: 'Agent', type: 'concept', confidence: 0.8 },
];

/** 将单个 AIHOT item 映射为 ContentItem */
export function mapAIHOTItem(item: AIHOTItem): ContentItem {
  const entities: ExtractedEntity[] = [];

  // 1. 从 category 提取实体
  if (item.category && CATEGORY_ENTITY_MAP[item.category]) {
    const catEntity = CATEGORY_ENTITY_MAP[item.category];
    entities.push({
      name: catEntity.name,
      type: 'concept',
      confidence: catEntity.confidence,
    });
  }

  // 2. 从 title + summary 提取知名实体
  const text = `${item.title} ${item.summary ?? ''}`;
  const seenNames = new Set(entities.map((e) => e.name));

  for (const { pattern, name, type, confidence } of KNOWN_ENTITIES) {
    if (pattern.test(text) && !seenNames.has(name)) {
      entities.push({ name, type, confidence });
      seenNames.add(name);
    }
  }

  // content 字段：AIHOT 不返回正文，用 summary 代替
  const content = item.summary ?? item.title;

  return {
    id: `aihot-${item.id}`,
    title: item.title,
    content,
    summary: item.summary ?? undefined,
    url: item.url,
    sourceId: getAIHOTSourceId(item.source),
    sourceType: inferAIHOTSourceType(item.source),
    contentType: 'article',
    meta: {
      author: item.source,
      publishedAt: item.publishedAt ?? undefined,
      language: 'zh',
      categories: item.category ? [item.category] : undefined,
    },
    fetchedAt: new Date().toISOString(),
    isRead: false,
    entities: entities.length > 0 ? entities : undefined,
  };
}

/** 批量映射 */
export function mapAIHOTItems(items: AIHOTItem[]): ContentItem[] {
  return items.map(mapAIHOTItem);
}
