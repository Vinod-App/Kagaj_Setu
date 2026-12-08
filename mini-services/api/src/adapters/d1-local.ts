/* ── D1Database adapter over bun:sqlite (local development) ──────
   Implements the exact structural subset of the Cloudflare D1
   client API used by the application (see src/types.ts), so route
   code written against c.env.DB runs unchanged on both runtimes.
   ─────────────────────────────────────────────────────────────── */

import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { D1Database, D1PreparedStatement, D1Result } from '../types';

type BindValue = null | string | number | bigint | Uint8Array;

/** Normalize a JS value into something bun:sqlite can bind. */
function toBindable(value: unknown): BindValue {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return value;
  if (value instanceof Uint8Array) return value;
  return String(value);
}

/** Map SQLite output values (e.g. BigInt) to JSON-safe JS values. */
function normalizeValue(value: unknown): unknown {
  if (typeof value === 'bigint') return Number(value);
  return value;
}

function normalizeRow(row: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (row === null || row === undefined) return null;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(row)) {
    out[key] = normalizeValue(row[key]);
  }
  return out;
}

/**
 * Split a SQL script into individual statements on ';', respecting
 * single/double-quoted strings AND line/block comments (a semicolon
 * inside a comment never splits). Chunks that contain no executable
 * SQL after comment-stripping (e.g. a file header banner) are
 * dropped — bun:sqlite refuses to prepare comment-only statements.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const next = sql[i + 1] ?? '';
    if (inLineComment) {
      current += char;
      if (char === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      current += char;
      if (char === '*' && next === '/') {
        current += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && char === '-' && next === '-') {
      inLineComment = true;
      current += char;
      continue;
    }
    if (!inSingleQuote && !inDoubleQuote && char === '/' && next === '*') {
      inBlockComment = true;
      current += char;
      continue;
    }
    if (char === "'" && !inDoubleQuote) inSingleQuote = !inSingleQuote;
    else if (char === '"' && !inSingleQuote) inDoubleQuote = !inDoubleQuote;
    if (char === ';' && !inSingleQuote && !inDoubleQuote) {
      statements.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  statements.push(current);
  return statements.map((s) => s.trim()).filter((s) => s.length > 0 && hasExecutableSql(s));
}

/** True when the statement has non-comment content left after stripping comments. */
export function hasExecutableSql(statement: string): boolean {
  return statement
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim()
    .length > 0;
}

/** Statement with comments stripped (for pragma/keyword detection). */
export function stripSqlComments(statement: string): string {
  return statement
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim();
}

class LocalStatement implements D1PreparedStatement {
  private readonly params: unknown[] = [];

  constructor(
    private readonly db: Database,
    private readonly sql: string
  ) {}

  bind(...values: unknown[]): D1PreparedStatement {
    this.params.push(...values);
    return this;
  }

  private statement() {
    return this.db.prepare(this.sql);
  }

  private args(): BindValue[] {
    return this.params.map(toBindable);
  }

  /** Synchronous execution — used by run() and batch(). */
  runSync(): D1Result {
    const startedAt = performance.now();
    const info = this.statement().run(...this.args());
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes),
        last_row_id: Number(info.lastInsertRowid),
        duration: performance.now() - startedAt
      }
    };
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const row = this.statement().get(...this.args()) as Record<string, unknown> | null | undefined;
    return normalizeRow(row) as T | null;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const startedAt = performance.now();
    const rows = this.statement().all(...this.args()) as Record<string, unknown>[];
    return {
      results: rows.map((row) => normalizeRow(row) as T),
      success: true,
      meta: { changes: 0, last_row_id: 0, duration: performance.now() - startedAt }
    };
  }

  async run(): Promise<D1Result> {
    return this.runSync();
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const rows = this.statement().values(...this.args()) as unknown[][];
    return rows.map((row) => row.map(normalizeValue)) as T[];
  }
}

/**
 * Local D1 implementation. Enables the SQLite features the schema
 * relies on (foreign keys, WAL) and mirrors D1 semantics:
 *   • batch() = all statements inside ONE transaction
 *   • exec()  = multi-statement script execution
 *
 * Phase 2 additions — safe parent-table rebuilds (see migration 0005):
 *   • setForeignKeys()      toggles FK enforcement (only effective
 *                            OUTSIDE a transaction, matching SQLite)
 *   • setLegacyAlterTable() stops RENAME from rewriting REFERENCES
 *                            clauses in child tables
 *   • foreignKeyViolations() PRAGMA foreign_key_check row count
 */
export class D1Local implements D1Database {
  private readonly db: Database;

  constructor(readonly path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path, { create: true });
    this.db.exec('PRAGMA foreign_keys = ON');
    this.db.exec('PRAGMA journal_mode = WAL');
  }

  /** Toggle FK enforcement. No-op inside a transaction (SQLite rule). */
  setForeignKeys(enabled: boolean): void {
    this.db.exec(enabled ? 'PRAGMA foreign_keys = ON' : 'PRAGMA foreign_keys = OFF');
  }

  /** Toggle legacy ALTER TABLE RENAME semantics (no FK-clause rewrite). */
  setLegacyAlterTable(enabled: boolean): void {
    this.db.exec(enabled ? 'PRAGMA legacy_alter_table = ON' : 'PRAGMA legacy_alter_table = OFF');
  }

  /** Number of foreign-key violations in the whole database (0 = clean). */
  foreignKeyViolations(): number {
    const rows = this.db.query('PRAGMA foreign_key_check').all() as unknown[];
    return rows.length;
  }

  /** Fold the write-ahead log back into the main database file and
   *  truncate it. The sandbox persists this repository through git,
   *  so keeping the tracked .db file self-contained (WAL nearly
   *  empty) makes every point-in-time snapshot safe to restore. */
  checkpointWal(): void {
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      /* busy readers can block a checkpoint — retried on the next tick */
    }
  }

  prepare(sql: string): D1PreparedStatement {
    return new LocalStatement(this.db, sql);
  }

  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    const locals = statements.map((s) => {
      if (!(s instanceof LocalStatement)) {
        throw new Error('batch() only accepts statements created by this D1Local instance');
      }
      return s as LocalStatement;
    });
    this.db.exec('BEGIN');
    try {
      const results = locals.map((s) => s.runSync() as D1Result<T>);
      this.db.exec('COMMIT');
      return results;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async exec(sql: string): Promise<void> {
    for (const statement of splitSqlStatements(sql)) {
      this.db.exec(statement);
    }
  }

  /**
   * Execute pre-split statements SEQUENTIALLY inside one transaction.
   * Unlike batch() — which prepares every statement upfront — this
   * allows later statements to depend on DDL executed by earlier ones
   * (table renames / rebuilds). All-or-nothing: ROLLBACK on failure.
   */
  runScriptStatements(statements: string[]): void {
    this.db.exec('BEGIN');
    try {
      for (const statement of statements) this.db.exec(statement);
      this.db.exec('COMMIT');
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        /* already rolled back / no transaction */
      }
      throw error;
    }
  }

  close(): void {
    this.db.close();
  }
}
