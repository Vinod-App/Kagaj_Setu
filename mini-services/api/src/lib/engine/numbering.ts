/* ═══════════════════════════════════════════════════════════════
   Template engine — document numbering

   Configurable per template: scope (user | company | service |
   global), fiscal-year windows and a token pattern such as
   KS/{FY}/{PREFIX}/{SEQ}. Allocation is atomic: the counter row is
   bumped with UPDATE … RETURNING, so concurrent generations can
   never receive the same number (a UNIQUE(scope_type, scope_id,
   fiscal_year) guard plus a unique index on
   generated_documents.doc_number back this up).
   ═══════════════════════════════════════════════════════════════ */
import type { D1Database } from '../../types';
import { uuid } from '../ids';
import { logLine } from '../logger';
import type { TemplateSpec } from './types';
import { bsFiscalYear, todayBs } from './nepali';

export interface NumberingInput {
  db: D1Database;
  spec: TemplateSpec;
  userId: string;
  companyId: string | null;
  serviceId: string | null;
  /** override the BS date used for {FY} (defaults to today) */
  bsDate?: { year: number; month: number; day: number };
}

function padSeq(n: number): string {
  return String(n).padStart(4, '0');
}

/** Allocate the next document number for this template + context. */
export async function allocateDocumentNumber(input: NumberingInput): Promise<string | null> {
  const { spec, db, userId, companyId, serviceId } = input;
  const numbering = spec.numbering;
  if (!numbering?.enabled) return null;

  const bs = input.bsDate ?? todayBs();
  const fy = numbering.useFiscalYear ? bsFiscalYear(bs) : '';
  const adYear = String(bsToAdYear(bs));

  const scopeType = numbering.scope;
  const scopeId =
    scopeType === 'user' ? userId : scopeType === 'company' ? (companyId ?? `user:${userId}`) : scopeType === 'service' ? (serviceId ?? 'none') : '';

  /* 1 — try to bump an existing sequence row (atomic) */
  const updateSql = `
    UPDATE document_number_sequences
       SET last_number = last_number + 1, updated_at = ?
     WHERE scope_type = ? AND scope_id = ? AND fiscal_year = ? AND prefix = ?
    RETURNING last_number`;
  const bumped = await db
    .prepare(updateSql)
    .bind(new Date().toISOString(), scopeType, scopeId, fy, numbering.prefix)
    .first<{ last_number: number }>();

  let seq: number;
  if (bumped) {
    seq = bumped.last_number;
  } else {
    /* 2 — first allocation for this scope: insert; on UNIQUE clash, bump again */
    try {
      await db
        .prepare(
          `INSERT INTO document_number_sequences (id, scope_type, scope_id, fiscal_year, prefix, last_number, updated_at)
           VALUES (?,?,?,?,?,1,?)`
        )
        .bind(uuid(), scopeType, scopeId, fy, numbering.prefix, new Date().toISOString())
        .run();
      seq = 1;
    } catch (insertErr) {
      logLine('error', { message: 'numbering insert failed', scopeType, scopeId, fy, prefix: numbering.prefix, error: String(insertErr) });
      const retry = await db
        .prepare(updateSql)
        .bind(new Date().toISOString(), scopeType, scopeId, fy, numbering.prefix)
        .first<{ last_number: number }>();
      if (!retry) throw new Error('document number sequence allocation failed');
      seq = retry.last_number;
    }
  }

  return (numbering.pattern ?? 'KS/{FY}/{PREFIX}/{SEQ}')
    .replace(/\{SEQ\}/g, padSeq(seq))
    .replace(/\{FY\}/g, fy)
    .replace(/\{YYYY\}/g, adYear)
    .replace(/\{PREFIX\}/g, numbering.prefix ?? 'DOC')
    .replace(/\{USER\}/g, userId.slice(0, 8))
    .replace(/\{COMPANY\}/g, (companyId ?? 'personal').slice(0, 8))
    .replace(/\{SERVICE\}/g, (serviceId ?? 'svc').slice(0, 8));
}

function bsToAdYear(bs: { year: number; month: number; day: number }): number {
  /* fiscal-year display year: the AD year in which the BS fiscal year ends */
  return bs.month >= 4 ? bs.year - 66 : bs.year - 67;
}
