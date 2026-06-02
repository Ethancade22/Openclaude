/**
 * Session Manager — 会话管理
 *
 * 支持创建/恢复/销毁 session，消息历史保存在内存中。
 * 持久化由 Storage 层负责。
 */

import type { AgentMessage, Session, AgentStatus } from '@openclaude/shared';
import { randomUUID } from 'node:crypto';

export class SessionManager {
  private sessions: Map<string, Session> = new Map();

  /** 创建新会话 */
  create(params?: {
    userId?: string;
    type?: Session['meta']['type'];
    tags?: string[];
  }): Session {
    const now = new Date().toISOString();
    const session: Session = {
      id: randomUUID(),
      messages: [],
      status: 'idle',
      createdAt: now,
      lastActiveAt: now,
      meta: {
        userId: params?.userId ?? 'default',
        type: params?.type ?? 'chat',
        tags: params?.tags,
      },
    };
    this.sessions.set(session.id, session);
    return session;
  }

  /** 获取会话 */
  get(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  /** 恢复会话 (从外部数据) */
  restore(session: Session): void {
    this.sessions.set(session.id, { ...session });
  }

  /** 向会话追加消息 */
  appendMessage(sessionId: string, message: AgentMessage): void {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);
    session.messages.push(message);
    session.lastActiveAt = new Date().toISOString();
  }

  /** 设置会话状态 */
  setStatus(sessionId: string, status: AgentStatus): void {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);
    session.status = status;
    session.lastActiveAt = new Date().toISOString();
  }

  /** 获取会话消息历史 */
  getMessages(sessionId: string): AgentMessage[] {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`Session not found: ${sessionId}`);
    return [...session.messages];
  }

  /** 列出所有会话 */
  list(): Session[] {
    return [...this.sessions.values()];
  }

  /** 销毁会话 */
  destroy(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /** 清除所有会话 */
  clear(): void {
    this.sessions.clear();
  }
}
