/* ── ID / reference generators ────────────────────────────────── */

import type { D1Database } from '../types';

/** RFC 4122 v4 UUID — canonical id for all rows. */
export function uuid(): string {
  return crypto.randomUUID();
}

function ymd(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Invoice number: INV-YYYYMMDD-XXXX.
 * XXXX is the next per-day sequence (count of today's invoices + 1),
 * verified against the table so re-runs / deletes cannot collide.
 */
export async function nextInvoiceNo(db: D1Database, date = new Date()): Promise<string> {
  const prefix = `INV-${ymd(date)}-`;
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM invoices WHERE invoice_no LIKE ?')
    .bind(`${prefix}%`)
    .first<{ n: number }>();
  let sequence = (row?.n ?? 0) + 1;
  for (let attempt = 0; attempt < 200; attempt++, sequence++) {
    const candidate = `${prefix}${String(sequence).padStart(4, '0')}`;
    const exists = await db.prepare('SELECT 1 AS one FROM invoices WHERE invoice_no = ?').bind(candidate).first();
    if (!exists) return candidate;
  }
  // Pathological fallback — random suffix keeps the UNIQUE constraint happy.
  return `${prefix}${uuid().slice(0, 4).toUpperCase()}`;
}

/** Deterministic formatter when the sequence is already known. */
export function invoiceNo(sequence: number, date = new Date()): string {
  return `INV-${ymd(date)}-${String(sequence).padStart(4, '0')}`;
}

/** Support ticket number: TKT-YYYYMMDD-XXXX. */
export function ticketNo(sequence: number, date = new Date()): string {
  return `TKT-${ymd(date)}-${String(sequence).padStart(4, '0')}`;
}
