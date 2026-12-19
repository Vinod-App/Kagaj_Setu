-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0006: Phase 3 (public portal, government
-- services detail fields, CMS media/testimonials/nav/contact).
-- Applied identically by the local Bun runner and wrangler d1.
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Service detail fields (Phase 3 §5) ─────────────────────
-- purpose / eligibility: bilingual prose; attachments: bilingual
-- list of documents the applicant must attach; related: slugs of
-- related document services resolved on read.
ALTER TABLE services ADD COLUMN purpose_json TEXT;
ALTER TABLE services ADD COLUMN eligibility_json TEXT;
ALTER TABLE services ADD COLUMN attachments_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE services ADD COLUMN related_json TEXT NOT NULL DEFAULT '[]';

-- ── 2. CMS pages: SEO metadata (Phase 3 §4) ───────────────────
ALTER TABLE cms_pages ADD COLUMN og_image TEXT;
ALTER TABLE cms_pages ADD COLUMN canonical_url TEXT;
ALTER TABLE cms_pages ADD COLUMN schema_type TEXT;

-- ── 3. Media library (R2-backed banners & images) ────────────
CREATE TABLE IF NOT EXISTS cms_media (
  id          TEXT PRIMARY KEY,
  r2_key      TEXT NOT NULL UNIQUE,
  file_name   TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  alt_text    TEXT,
  purpose     TEXT NOT NULL DEFAULT 'general', -- general | banner | hero | og | blog
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cms_media_purpose ON cms_media(purpose);

-- ── 4. Testimonials (public portal section) ──────────────────
CREATE TABLE IF NOT EXISTS testimonials (
  id          TEXT PRIMARY KEY,
  quote_json  TEXT NOT NULL,
  author_name TEXT NOT NULL,
  role_json   TEXT,
  initials    TEXT,
  rating      INTEGER NOT NULL DEFAULT 5 CHECK(rating BETWEEN 1 AND 5),
  is_active   INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_testimonials_active ON testimonials(is_active, sort_order);

-- ── 5. Contact messages (public contact form) ────────────────
CREATE TABLE IF NOT EXISTS contact_messages (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT,
  subject    TEXT NOT NULL,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','resolved')),
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON contact_messages(status);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON contact_messages(created_at);

-- ── 6. Newsletter subscribers (footer) ───────────────────────
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  locale     TEXT NOT NULL DEFAULT 'en' CHECK(locale IN ('en','ne')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── 7. Managed navigation (header + footer) ──────────────────
CREATE TABLE IF NOT EXISTS cms_nav_items (
  id         TEXT PRIMARY KEY,
  location   TEXT NOT NULL CHECK(location IN ('header','footer','footer-company','footer-legal')),
  label_json TEXT NOT NULL,
  href       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active  INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_cms_nav_items_location ON cms_nav_items(location, is_active, sort_order);
