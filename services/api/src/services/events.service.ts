import { EventEmitter } from 'node:events';
import type { Types } from 'mongoose';
import type { Role } from '../domain/constants.js';

/**
 * In-process change feed. Every mutation publishes a small "something changed"
 * event; connected clients (web via SSE, Android via SSE while foregrounded)
 * refetch the affected resources from the REST API. Events carry identifiers
 * only, never record contents.
 *
 * Scaling note: this bus is per API instance. A multi-instance deployment
 * should back it with Redis pub/sub or MongoDB change streams.
 */
export interface ChangeEvent {
  type: string; // e.g. application.updated
  resource: 'job' | 'application' | 'interview' | 'evaluation' | 'notification' | 'candidate' | 'user' | 'organization';
  resourceId?: string;
  organizationId?: string | null;
  /** Explicit recipients (e.g. the candidate) in addition to organization staff. */
  userIds?: string[];
  /** Limit organization delivery to these roles. Omit for all staff. */
  roles?: Role[];
  /** Deliver to every connected candidate (e.g. a job was published). */
  broadcastCandidates?: boolean;
  at: string;
}

class ChangeBus extends EventEmitter {
  publish(event: Omit<ChangeEvent, 'at'>): void {
    this.emit('change', { ...event, at: new Date().toISOString() } satisfies ChangeEvent);
  }
}

export const changeBus = new ChangeBus();
changeBus.setMaxListeners(10_000);

export function isRecipient(
  event: ChangeEvent,
  listener: { userId: string; role: Role; organizationId: string | null },
): boolean {
  if (event.userIds?.includes(listener.userId)) return true;
  if (listener.role === 'CANDIDATE') return Boolean(event.broadcastCandidates);
  if (!event.organizationId || event.organizationId !== listener.organizationId) return false;
  return !event.roles || event.roles.includes(listener.role);
}

export const idStr = (id: Types.ObjectId | string | null | undefined): string | undefined => (id ? String(id) : undefined);
