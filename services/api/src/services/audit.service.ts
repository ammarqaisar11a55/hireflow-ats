import type { Request } from 'express';
import type { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../config/logger.js';

export interface AuditEntry {
  organizationId?: Types.ObjectId | null;
  actorId?: Types.ObjectId | null;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: Types.ObjectId | null;
  previousValues?: unknown;
  newValues?: unknown;
  metadata?: unknown;
  req?: Request;
}

const SENSITIVE_KEYS = /password|token|secret|hash/i;

function scrub(value: unknown): unknown {
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(scrub);
  if (value instanceof Date) return value;
  if (typeof (value as { toHexString?: unknown }).toHexString === 'function') return String(value);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEYS.test(k) ? '[redacted]' : scrub(v);
  }
  return out;
}

/** Writes an immutable audit record. Failures are logged but never break the business action. */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await AuditLog.create({
      organizationId: entry.organizationId ?? entry.req?.auth?.organizationId ?? null,
      actorId: entry.actorId ?? entry.req?.auth?.userId ?? null,
      actorRole: entry.actorRole ?? entry.req?.auth?.role,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      previousValues: scrub(entry.previousValues) ?? null,
      newValues: scrub(entry.newValues) ?? null,
      metadata: scrub(entry.metadata) ?? null,
      ip: entry.req?.ip,
      userAgent: entry.req?.get('user-agent')?.slice(0, 400),
      timestamp: new Date(),
    });
  } catch (err) {
    logger.error({ err, action: entry.action }, 'Failed to write audit log');
  }
}
