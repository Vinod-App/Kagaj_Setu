/* ── Phase: Company Objectives Library ──────────────────────────
   Admin-managed business-objective collections. A category (e.g.
   "Hotel and Hospitality") groups detailed Nepali objective
   paragraphs that visitors select when generating their company
   registration documents (प्रवन्धपत्र clause 4). Categories are
   the "objective collections"; items are the individual objective
   texts with optional English translations. Visitors may also type
   custom objectives — the library only feeds suggestions.
   ─────────────────────────────────────────────────────────────── */

CREATE TABLE IF NOT EXISTS objective_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title_ne TEXT NOT NULL,
  title_en TEXT NOT NULL,
  description_ne TEXT,
  description_en TEXT,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  /* whether visitors may EDIT the predefined objective texts after
     selecting them (they can always deselect/reorder/add custom) */
  allow_visitor_edit INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_objective_categories_active
  ON objective_categories(is_active, sort_order);

CREATE TABLE IF NOT EXISTS objective_items (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES objective_categories(id) ON DELETE CASCADE,
  text_ne TEXT NOT NULL,
  text_en TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_objective_items_category
  ON objective_items(category_id, is_active, sort_order);
