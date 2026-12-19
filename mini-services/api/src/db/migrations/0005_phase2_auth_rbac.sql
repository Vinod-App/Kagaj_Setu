-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0005: Phase 2 authentication & RBAC
--
-- Contents:
--   1. users table rebuild (email becomes NULLABLE for phone-OTP
--      accounts) + account_type / must_change_password /
--      password_set_at columns.
--   2. verification_tokens  — email verification + password reset
--   3. otp_codes            — mobile OTP login/registration
--   4. registration_tokens  — phone-OTP → complete registration
--   5. login_attempts       — brute-force lockout bookkeeping
--   6. user_permissions     — direct grants (custom sub-users)
--   7. user_module_restrictions — per-user module deny-list
--   8. settings module permissions
--   9. Phase 2 RBAC roles (super_admin, admin, manager, technician,
--      accountant, document_specialist, support, sub_user)
--  10. role_permissions matrix
--  11. legacy 'staff' role remapped to 'technician' and retired
--
-- Runtime notes:
--   • Cloudflare D1 (wrangler): PRAGMA defer_foreign_keys is honored;
--     on a fresh production database the users table is empty, so the
--     rebuild is trivially lossless.
--   • Local Bun runner: the marker below switches the runner to the
--     verified-safe path (foreign_keys=OFF outside the transaction +
--     legacy_alter_table=ON), which preserves every child row in the
--     development database.
-- @ekagajsetu:foreign-keys-off
-- ═══════════════════════════════════════════════════════════════

PRAGMA defer_foreign_keys = ON;

-- ── 1. users rebuild ────────────────────────────────────────────
-- email becomes nullable (phone-first accounts), plus the Phase 2
-- account-type and password-lifecycle columns.
ALTER TABLE users RENAME TO users_old_rebuild;

CREATE TABLE users (
  id                  TEXT PRIMARY KEY,
  email               TEXT UNIQUE COLLATE NOCASE,
  phone               TEXT UNIQUE,
  password_hash       TEXT NOT NULL,
  full_name           TEXT NOT NULL,
  locale              TEXT NOT NULL DEFAULT 'en' CHECK(locale IN ('en','ne')),
  account_type        TEXT NOT NULL DEFAULT 'individual'
                      CHECK(account_type IN ('individual','company','lawyer','consultant','accountant','professional_service')),
  email_verified_at   TEXT,
  phone_verified_at   TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  password_set_at     TEXT,
  status              TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','deleted')),
  last_login_at       TEXT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT
);

INSERT INTO users (id, email, phone, password_hash, full_name, locale, account_type,
                   email_verified_at, phone_verified_at, must_change_password, password_set_at,
                   status, last_login_at, created_at, updated_at)
SELECT id, email, phone, password_hash, full_name, locale, 'individual',
       email_verified_at, phone_verified_at, 0, created_at,
       status, last_login_at, created_at, updated_at
  FROM users_old_rebuild;

DROP TABLE users_old_rebuild;

CREATE INDEX IF NOT EXISTS idx_users_status     ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);
CREATE INDEX IF NOT EXISTS idx_users_account_type ON users(account_type);

-- ── 2. verification_tokens ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS verification_tokens (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK(type IN ('email_verify','password_reset')),
  token_hash   TEXT NOT NULL UNIQUE,
  expires_at   TEXT NOT NULL,
  consumed_at  TEXT,
  requested_ip TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_verification_tokens_user_id ON verification_tokens(user_id, type);
CREATE INDEX IF NOT EXISTS idx_verification_tokens_expires ON verification_tokens(expires_at);

-- ── 3. otp_codes ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS otp_codes (
  id           TEXT PRIMARY KEY,
  phone        TEXT NOT NULL,
  user_id      TEXT REFERENCES users(id) ON DELETE SET NULL,
  purpose      TEXT NOT NULL CHECK(purpose IN ('login','registration')),
  code_hash    TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  consumed_at  TEXT,
  requested_ip TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_otp_codes_phone   ON otp_codes(phone, created_at);
CREATE INDEX IF NOT EXISTS idx_otp_codes_expires ON otp_codes(expires_at);

-- ── 4. registration_tokens ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS registration_tokens (
  id          TEXT PRIMARY KEY,
  phone       TEXT NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TEXT NOT NULL,
  consumed_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_registration_tokens_phone ON registration_tokens(phone);

-- ── 5. login_attempts ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS login_attempts (
  id          TEXT PRIMARY KEY,
  identifier  TEXT NOT NULL,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  ip_address  TEXT,
  success     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_identifier ON login_attempts(identifier, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip         ON login_attempts(ip_address, created_at);

-- ── 6. user_permissions (direct grants for custom sub-users) ───
CREATE TABLE IF NOT EXISTS user_permissions (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
  granted_at    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, permission_id)
);
CREATE INDEX IF NOT EXISTS idx_user_permissions_permission_id ON user_permissions(permission_id);

-- ── 7. user_module_restrictions ────────────────────────────────
CREATE TABLE IF NOT EXISTS user_module_restrictions (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module        TEXT NOT NULL,
  restricted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  restricted_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, module)
);

-- ── 8. settings + documents module permissions ───────────────
-- The Phase 1 seed catalog had no 'documents' module; Phase 2 RBAC
-- (document specialist / technician / manager) depends on it.
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'settings.view', 'settings', 'view', 'View permission for the Settings module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'settings.edit', 'settings', 'edit', 'Edit permission for the Settings module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'users.delete', 'users', 'delete', 'Delete permission for the Users module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'documents.view',   'documents', 'view',   'View permission for the Documents module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'documents.create', 'documents', 'create', 'Create permission for the Documents module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'documents.edit',   'documents', 'edit',   'Edit permission for the Documents module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'documents.delete', 'documents', 'delete', 'Delete permission for the Documents module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'documents.export', 'documents', 'export', 'Export permission for the Documents module', datetime('now'));
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
VALUES (lower(hex(randomblob(16))), 'documents.approve','documents', 'approve','Approve permission for the Documents module', datetime('now'));

-- ── 9. Phase 2 RBAC roles ──────────────────────────────────────
-- 'admin' and 'customer' were previously dev-seed-only; a fresh
-- production database needs them from migrations (production never
-- runs the seed).
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'admin',    'Admin',    'प्रशासक',   'Manages application operations', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'customer', 'Customer', 'ग्राहक',     'Registered customer', 0, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'super_admin',         'Super Admin',          'सर्वोच्च प्रशासक',   'Complete system authority', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'manager',             'Manager',              'प्रबन्धक',           'Manages assigned departments and services', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'technician',          'Technician',           'प्राविधिक',          'Handles assigned document and service operations', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'accountant',          'Accountant',           'लेखापाल',           'Payments, invoices and financial reports', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'document_specialist', 'Document Specialist',  'कागजात विशेषज्ञ',   'Document templates and document processing', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'support',             'Support',              'सहयोग',             'User support and tickets', 1, datetime('now'), datetime('now'));
INSERT OR IGNORE INTO roles (id, slug, name_en, name_ne, description, is_system, created_at, updated_at) VALUES
  (lower(hex(randomblob(16))), 'sub_user',            'Custom Sub-user',      'सहायक प्रयोगकर्ता', 'Individually assigned permissions only', 1, datetime('now'), datetime('now'));

-- ── 9b. Full permission catalog (migration-owned) ──────────────
-- Phase 1 kept the module×action catalog in the dev seed, so a
-- production database (which never seeds) had an empty RBAC
-- surface. Phase 2 makes the catalog migration-owned; the seed's
-- INSERT OR IGNORE of the same slugs is now purely self-healing.
WITH mods(module) AS (VALUES ('dashboard'),('services'),('templates'),('users'),('roles'),
                           ('billing'),('payments'),('cms'),('support'),('audit')),
     acts(action) AS (VALUES ('view'),('create'),('edit'),('delete'),('export'),('approve'))
INSERT OR IGNORE INTO permissions (id, slug, module, action, description, created_at)
SELECT lower(hex(randomblob(16))), module || '.' || action, module, action,
       action || ' permission for the ' || module || ' module', datetime('now')
FROM mods CROSS JOIN acts;

-- ── 10. role_permissions matrix ────────────────────────────────
-- super_admin + admin: every permission.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.slug IN ('super_admin','admin');

-- manager: read everything they can reach; run services/templates/
-- documents/cms; approve + export documents; support read; user read.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON (
    p.action = 'view'
    OR (p.module IN ('services','templates','documents','cms') AND p.action IN ('create','edit'))
    OR (p.module = 'documents' AND p.action IN ('export','approve'))
    OR (p.module = 'support'   AND p.action = 'view')
  )
 WHERE r.slug = 'manager';

-- technician: work the document pipeline.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON (
    (p.module IN ('dashboard','services','templates') AND p.action = 'view')
    OR (p.module = 'documents' AND p.action IN ('view','create','edit','export'))
  )
 WHERE r.slug = 'technician';

-- accountant: money in, money out, reports.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON (
    (p.module IN ('dashboard','users','audit') AND p.action = 'view')
    OR (p.module = 'billing'  AND p.action IN ('view','export'))
    OR (p.module = 'payments' AND p.action IN ('view','create','edit','export'))
  )
 WHERE r.slug = 'accountant';

-- document_specialist: own the template library + document pipeline.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON (
    (p.module IN ('dashboard','services') AND p.action = 'view')
    OR (p.module = 'templates' AND p.action IN ('view','create','edit','approve','export'))
    OR (p.module = 'documents' AND p.action IN ('view','create','edit','approve','export'))
    OR (p.module = 'cms' AND p.action IN ('view','create','edit'))
  )
 WHERE r.slug = 'document_specialist';

-- support: tickets + user lookup.
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
  ON (
    (p.module IN ('dashboard','users') AND p.action = 'view')
    OR (p.module = 'support' AND p.action IN ('view','create','edit'))
  )
 WHERE r.slug = 'support';

-- sub_user: intentionally empty — permissions come from direct
-- user_permissions grants minus user_module_restrictions.

-- ── 11. retire the Phase 1 'staff' role ────────────────────────
-- Existing holders are remapped to 'technician' (closest Phase 2
-- equivalent) before the role row is removed.
INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at)
SELECT ur.user_id,
       (SELECT id FROM roles WHERE slug = 'technician'),
       ur.granted_at
  FROM user_roles ur
  JOIN roles r ON r.id = ur.role_id
 WHERE r.slug = 'staff';

DELETE FROM role_permissions WHERE role_id IN (SELECT id FROM roles WHERE slug = 'staff');
DELETE FROM user_roles       WHERE role_id IN (SELECT id FROM roles WHERE slug = 'staff');
DELETE FROM roles            WHERE slug = 'staff';
