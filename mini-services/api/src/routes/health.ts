/* ── GET /api/v1/health — liveness + dependency checks ─────────── */

import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import { storageHealthCheck } from '../lib/storage';
import { pdfAvailable } from '../lib/engine/pdf-registry';

const health = new Hono<AppEnv>();

health.get('/', async (c) => {
  const version = c.env.API_VERSION ?? 'v1';
  const environment = c.env.ENVIRONMENT ?? 'development';

  // Database: count applied migrations + user tables.
  let databaseOk = true;
  let appliedMigrations = 0;
  let tableCount = 0;
  try {
    const migrations = await c.env.DB
      .prepare('SELECT COUNT(*) AS n FROM d1_migrations')
      .first<{ n: number }>();
    appliedMigrations = migrations?.n ?? 0;
    const tables = await c.env.DB
      .prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .first<{ n: number }>();
    tableCount = tables?.n ?? 0;
  } catch {
    databaseOk = false;
  }

  // Storage: write + read back + delete a probe object.
  const storageOk = await storageHealthCheck(c.env.BUCKET);

  // PDF: in-process renderer (local runtime) or HTTPS bridge (Workers).
  const pdf = pdfAvailable(c.env);

  const databaseStatus = databaseOk ? 'ok' : 'degraded';
  const storageStatus = storageOk ? 'ok' : 'degraded';
  const overall = databaseOk && storageOk ? 'ok' : 'degraded';

  return ok(
    c,
    {
      status: overall,
      version,
      environment,
      timestamp: new Date().toISOString(),
      checks: {
        database: { status: databaseStatus, appliedMigrations, tableCount },
        storage: { status: storageStatus },
        pdf: { status: pdf ? 'ok' : 'unavailable', note: pdf ? undefined : 'PDF bridge not configured — DOCX only' }
      }
    },
    null,
    overall === 'ok' ? 200 : 503
  );
});

export default health;
