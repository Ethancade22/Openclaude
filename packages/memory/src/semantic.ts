/**
 * Semantic Memory — 语义记忆 (Layer 2)
 */

import type {
  SemanticEntity,
  SemanticRelation,
  EntityType,
  RelationType,
  TopicCluster,
  ExtractedEntity,
} from '@openclaude/shared';
import { randomUUID } from 'node:crypto';

export class SemanticMemory {
  private entities: Map<string, SemanticEntity> = new Map();
  private nameIndex: Map<string, string> = new Map();
  private relations: SemanticRelation[] = [];
  private topics: Map<string, TopicCluster> = new Map();
  private typeIndex: Map<EntityType, Set<string>> = new Map();

  addEntity(params: {
    name: string;
    type: EntityType;
    description?: string;
    embedding?: number[];
    contentId?: string;
    attributes?: Record<string, string>;
  }): SemanticEntity {
    const existingId = this.nameIndex.get(params.name);
    if (existingId) {
      const existing = this.entities.get(existingId)!;
      existing.frequency += 1;
      existing.lastSeenAt = new Date().toISOString();
      if (params.description && !existing.description) existing.description = params.description;
      if (params.contentId && !existing.contentIds.includes(params.contentId)) {
        existing.contentIds.push(params.contentId);
      }
      if (params.embedding) existing.embedding = params.embedding;
      return existing;
    }

    const entity: SemanticEntity = {
      id: randomUUID(),
      name: params.name,
      type: params.type,
      description: params.description,
      embedding: params.embedding,
      frequency: 1,
      lastSeenAt: new Date().toISOString(),
      userAffinity: 0.5,
      contentIds: params.contentId ? [params.contentId] : [],
      attributes: params.attributes,
    };

    this.entities.set(entity.id, entity);
    this.nameIndex.set(params.name, entity.id);
    if (!this.typeIndex.has(params.type)) {
      this.typeIndex.set(params.type, new Set());
    }
    this.typeIndex.get(params.type)!.add(entity.id);
    return entity;
  }

  importEntities(entities: ExtractedEntity[], contentId: string): SemanticEntity[] {
    return entities.map((e) => this.addEntity({ name: e.name, type: e.type, contentId }));
  }

  getEntity(id: string): SemanticEntity | undefined {
    return this.entities.get(id);
  }

  getEntityByName(name: string): SemanticEntity | undefined {
    const id = this.nameIndex.get(name);
    return id ? this.entities.get(id) : undefined;
  }

  getEntitiesByType(type: EntityType): SemanticEntity[] {
    const ids = this.typeIndex.get(type);
    if (!ids) return [];
    return [...ids].map((id) => this.entities.get(id)).filter((e): e is SemanticEntity => e !== undefined);
  }

  updateAffinity(entityId: string, delta: number): void {
    const entity = this.entities.get(entityId);
    if (!entity) return;
    entity.userAffinity = Math.max(0, Math.min(1, entity.userAffinity + delta));
  }

  searchEntities(query: string, limit: number = 10): SemanticEntity[] {
    const lowerQuery = query.toLowerCase();
    return [...this.entities.values()]
      .filter((e) => e.name.toLowerCase().includes(lowerQuery))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, limit);
  }

  searchByEmbedding(embedding: number[], threshold: number = 0.7, limit: number = 10): Array<{ entity: SemanticEntity; similarity: number }> {
    const results: Array<{ entity: SemanticEntity; similarity: number }> = [];
    for (const entity of this.entities.values()) {
      if (!entity.embedding) continue;
      const similarity = cosineSimilarity(embedding, entity.embedding);
      if (similarity >= threshold) {
        results.push({ entity, similarity });
      }
    }
    return results.sort((a, b) => b.similarity - a.similarity).slice(0, limit);
  }

  addRelation(params: {
    fromEntityId: string;
    toEntityId: string;
    relationType: RelationType;
    strength?: number;
    evidenceContentId?: string;
  }): SemanticRelation {
    const relation: SemanticRelation = {
      fromEntityId: params.fromEntityId,
      toEntityId: params.toEntityId,
      relationType: params.relationType,
      strength: params.strength ?? 0.5,
      evidenceContentIds: params.evidenceContentId ? [params.evidenceContentId] : [],
      establishedAt: new Date().toISOString(),
    };
    this.relations.push(relation);
    return relation;
  }

  getRelations(entityId: string): SemanticRelation[] {
    return this.relations.filter((r) => r.fromEntityId === entityId || r.toEntityId === entityId);
  }

  getRelatedEntities(entityId: string, relationType?: RelationType): Array<{ entity: SemanticEntity; relation: SemanticRelation }> {
    return this.relations
      .filter((r) => {
        if (relationType && r.relationType !== relationType) return false;
        return r.fromEntityId === entityId || r.toEntityId === entityId;
      })
      .map((r) => {
        const relatedId = r.fromEntityId === entityId ? r.toEntityId : r.fromEntityId;
        const entity = this.entities.get(relatedId);
        return entity ? { entity, relation: r } : null;
      })
      .filter((item): item is { entity: SemanticEntity; relation: SemanticRelation } => item !== null);
  }

  upsertTopic(params: {
    id?: string;
    name: string;
    keywords: string[];
    entityIds?: string[];
    contentIds?: string[];
    centroid?: number[];
  }): TopicCluster {
    const id = params.id ?? randomUUID();
    const existing = this.topics.get(id);
    const topic: TopicCluster = {
      id,
      name: params.name,
      keywords: params.keywords,
      centroid: params.centroid,
      entityIds: params.entityIds ?? existing?.entityIds ?? [],
      contentIds: params.contentIds ?? existing?.contentIds ?? [],
      userInterest: existing?.userInterest ?? 0.5,
      trend: existing?.trend ?? 'new',
    };
    this.topics.set(id, topic);
    return topic;
  }

  listTopics(): TopicCluster[] {
    return [...this.topics.values()];
  }

  updateTopicInterest(topicId: string, interest: number, trend: TopicCluster['trend']): void {
    const topic = this.topics.get(topicId);
    if (!topic) return;
    topic.userInterest = interest;
    topic.trend = trend;
  }

  export(): { entities: SemanticEntity[]; relations: SemanticRelation[]; topics: TopicCluster[] } {
    return {
      entities: [...this.entities.values()],
      relations: [...this.relations],
      topics: [...this.topics.values()],
    };
  }

  import(data: { entities: SemanticEntity[]; relations: SemanticRelation[]; topics: TopicCluster[] }): void {
    for (const entity of data.entities) {
      this.entities.set(entity.id, entity);
      this.nameIndex.set(entity.name, entity.id);
      if (!this.typeIndex.has(entity.type)) this.typeIndex.set(entity.type, new Set());
      this.typeIndex.get(entity.type)!.add(entity.id);
    }
    this.relations = data.relations;
    for (const topic of data.topics) this.topics.set(topic.id, topic);
  }

  clear(): void {
    this.entities.clear();
    this.nameIndex.clear();
    this.relations = [];
    this.topics.clear();
    this.typeIndex.clear();
  }

  get stats() {
    return {
      entityCount: this.entities.size,
      relationCount: this.relations.length,
      topicCount: this.topics.size,
    };
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
