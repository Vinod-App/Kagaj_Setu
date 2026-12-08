/* ── JSON-line logger (stdout, one JSON object per line) ──────── */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function parseLevel(raw: string | undefined): LogLevel {
  const value = (raw ?? 'info').toLowerCase();
  return value in LEVEL_RANK ? (value as LogLevel) : 'info';
}

/**
 * Emit a single JSON log line. `configuredLevel` comes from the per-request
 * env (c.env.LOG_LEVEL) or process env at startup so the same code works on
 * Workers (no `process`) and Bun.
 */
export function logLine(
  level: LogLevel,
  fields: Record<string, unknown>,
  configuredLevel?: string
): void {
  const threshold = LEVEL_RANK[parseLevel(configuredLevel)];
  if (LEVEL_RANK[level] < threshold) return;
  const line = { ts: new Date().toISOString(), level, ...fields };
  const text = safeStringify(line);
  if (level === 'error') console.error(text);
  else if (level === 'warn') console.warn(text);
  else console.log(text);
}

/** Always-on error logging (unhandled errors, audit failures). */
export function logError(fields: Record<string, unknown>): void {
  console.error(safeStringify({ ts: new Date().toISOString(), level: 'error', ...fields }));
}

function safeStringify(value: Record<string, unknown>): string {
  try {
    return JSON.stringify(value, (_key, v: unknown) =>
      v instanceof Error ? { name: v.name, message: v.message, stack: v.stack } : v
    );
  } catch {
    return JSON.stringify({ ts: new Date().toISOString(), level: 'error', message: 'log_serialization_failed' });
  }
}
