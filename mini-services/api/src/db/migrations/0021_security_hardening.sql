-- 0021 — Security hardening (additive, non-destructive)
--
-- Adds:
--   • user_sessions.last_activity_at  → server-enforced 180s idle timeout
--   • user_sessions.absolute_expires_at → hard lifetime independent of idle
--   • user_sessions.mfa_verified      → whether this session cleared MFA
--   • password_history                → prevent reuse of recent passwords
--   • users.mfa_*                     → TOTP MFA for staff/admin accounts
--   • mfa_challenges                  → short-lived login MFA challenge tokens
--   • rate_limit_buckets              → D1-backed auth rate limiting
--
-- Existing rows are preserved. Idle clock is backfilled from created_at.

ALTER TABLE user_sessions ADD COLUMN last_activity_at TEXT;
ALTER TABLE user_sessions ADD COLUMN absolute_expires_at TEXT;
ALTER TABLE user_sessions ADD COLUMN mfa_verified INTEGER NOT NULL DEFAULT 0;

UPDATE user_sessions
   SET last_activity_at = COALESCE(last_activity_at, created_at),
       absolute_expires_at = COALESCE(absolute_expires_at, expires_at);

CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity ON user_sessions(last_activity_at);

CREATE TABLE IF NOT EXISTS password_history (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_password_history_user_id ON password_history(user_id, created_at);

ALTER TABLE users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN mfa_secret TEXT;
ALTER TABLE users ADD COLUMN mfa_recovery_codes TEXT;
ALTER TABLE users ADD COLUMN mfa_last_step INTEGER;
ALTER TABLE users ADD COLUMN mfa_enrolled_at TEXT;

CREATE TABLE IF NOT EXISTS mfa_challenges (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  portal      TEXT,
  expires_at  TEXT NOT NULL,
  consumed_at TEXT,
  attempts    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mfa_challenges_user_id ON mfa_challenges(user_id);
CREATE INDEX IF NOT EXISTS idx_mfa_challenges_expires_at ON mfa_challenges(expires_at);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_reset_at ON rate_limit_buckets(reset_at);
