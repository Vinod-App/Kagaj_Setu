/* ── Audit trail writer ──────────────────────────────────────────
   Every authenticated mutation (POST/PATCH/PUT/DELETE under /api/v1)
   gets an audit_logs row. Failures are logged but never break the
   request — an audit write must not take a successful business
   operation down with it.
   ─────────────────────────────────────────────────────────────── */

import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { uuid } from './ids';
import { logError } from './logger';
import { clientIp } from './ratelimit';

export function entityFromPath(pathname: string): { entityType: string | null; entityId: string | null } {
  const segments = pathname.replace(/^\/api\/v1\/?/, '').split('/').filter(Boolean);
  return {
    entityType: segments[0] ?? null,
    entityId: segments[1] ?? null
  };
}

export async function writeAuditLog(c: Context<AppEnv>, actorUserId: string | null): Promise<void> {
  try {
    const url = new URL(c.req.url);
    const { entityType, entityId } = entityFromPath(url.pathname);
    await c.env.DB
      .prepare(
        `INSERT INTO audit_logs
           (id, actor_user_id, actor_type, action, entity_type, entity_id,
            ip_address, user_agent, context_json, request_id, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        uuid(),
        actorUserId,
        'user',
        `${c.req.method} ${url.pathname}`,
        entityType,
        entityId,
        clientIp(c),
        (c.req.header('user-agent') ?? '').slice(0, 512) || null,
        null,
        c.get('requestId'),
        new Date().toISOString()
      )
      .run();
  } catch (error) {
    logError({ message: 'audit_log_write_failed', requestId: c.get('requestId'), error });
  }
}

/* ── Phase 2: semantic security events ──────────────────────────
   Auth flows (login, OTP, password resets, staff changes…) write
   explicitly named events with structured context, independent of
   the generic method+path trail. Never throws — auditing must not
   take a business operation down with it.
   ─────────────────────────────────────────────────────────────── */

export interface SecurityEventInput {
  actorUserId: string | null;
  actorType?: 'user' | 'system' | 'gateway';
  action: string; // e.g. 'auth.login.success', 'staff.created'
  entityType?: string | null;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  context?: Record<string, unknown> | null;
}

export async function logSecurityEvent(db: import('../types').D1Database, event: SecurityEventInput): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs
           (id, actor_user_id, actor_type, action, entity_type, entity_id,
            ip_address, user_agent, context_json, request_id, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        uuid(),
        event.actorUserId,
        event.actorType ?? 'user',
        event.action,
        event.entityType ?? null,
        event.entityId ?? null,
        event.ipAddress ?? null,
        (event.userAgent ?? '').slice(0, 512) || null,
        event.context ? JSON.stringify(event.context) : null,
        event.requestId ?? null,
        new Date().toISOString()
      )
      .run();
  } catch (error) {
    logError({ message: 'security_event_write_failed', action: event.action, error });
  }
}
