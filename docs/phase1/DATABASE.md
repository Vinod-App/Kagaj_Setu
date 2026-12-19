# eKagajSetu — Phase 1 Database Reference

> SQLite / Cloudflare D1 dialect. **32 domain tables** in 4 migrations under `mini-services/api/src/db/migrations/`, plus the `d1_migrations` tracking table created by the runner (33 tables total — what `GET /health` reports as `tableCount`).

## 1. Conventions

| Convention | Detail |
|---|---|
| Primary keys | `id TEXT PRIMARY KEY` — UUIDv4 generated in app code (`crypto.randomUUID()`), never autoincrement |
| Timestamps | ISO-8601 TEXT (UTC). `created_at TEXT NOT NULL DEFAULT (datetime('now'))`, `updated_at TEXT` set by the app on writes |
| Bilingual content | JSON TEXT columns suffixed `_json` holding `{en, ne}` (`Bi`); lists (`requirements_json`, `steps_json`, `faq_json`, `features_json`, …) hold JSON arrays |
| Booleans | INTEGER `0`/`1` |
| Money | INTEGER `*_npr` (whole rupees; no paisa) |
| Foreign keys | Declared with explicit `ON DELETE` behavior — `CASCADE` (children die with parent), `SET NULL` (keep history, drop link), `RESTRICT` (protect referents) |
| Enforcement | Local runtime sets `PRAGMA foreign_keys = ON` (+ WAL journal); D1 enforces FKs natively |
| Soft state | `status` CHECK columns everywhere; user deletion is a status, company deletion is `archived` |

## 2. Entity–relationship diagram (all 32 tables)

```mermaid
erDiagram
    %% ── 0001 core ──────────────────────────────────────────────
    users ||--o{ user_sessions : "opens"
    users ||--o{ user_roles : "granted"
    roles ||--o{ user_roles : "includes"
    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "included in"
    users ||--o| staff_profiles : "extends (0..1)"
    government_offices |o--o{ staff_profiles : "assigned office (SET NULL)"

    %% ── 0002 company + government catalogue ────────────────────
    users ||--o{ companies : "owns"
    companies ||--o{ company_shareholders : "has"
    companies ||--o{ company_directors : "has"
    companies ||--o{ company_documents : "stores in R2"
    users |o--o{ company_documents : "uploaded by (SET NULL)"
    service_categories ||--o{ services : "groups (RESTRICT)"
    government_offices ||--o{ services : "administers (RESTRICT)"
    services ||--o{ service_requirements : "requires"

    %% ── 0003 documents + business ──────────────────────────────
    services |o--o{ document_templates : "templated by (SET NULL)"
    document_templates ||--o{ document_template_versions : "versioned"
    document_templates ||--o{ document_fields : "defines fields"
    users ||--o{ generated_documents : "owns"
    companies |o--o{ generated_documents : "subject of (SET NULL)"
    services |o--o{ generated_documents : "for service (SET NULL)"
    document_templates |o--o{ generated_documents : "uses template (SET NULL)"
    generated_documents ||--o{ document_versions : "has versions"
    users |o--o{ document_versions : "created by (SET NULL)"
    generated_documents ||--o{ document_attachments : "has attachments"
    users |o--o{ document_attachments : "uploaded by (SET NULL)"
    users ||--o{ subscriptions : "subscribes"
    subscription_plans ||--o{ subscriptions : "plan of (RESTRICT)"
    users ||--o{ invoices : "billed"
    subscriptions |o--o{ invoices : "for subscription (SET NULL)"
    users ||--o{ transactions : "pays"
    subscriptions |o--o{ transactions : "for subscription (SET NULL)"
    invoices |o--o{ transactions : "settles invoice (SET NULL)"
    users ||--o{ usage_records : "consumes quota"
    services |o--o{ usage_records : "on service (SET NULL)"
    generated_documents |o--o{ usage_records : "for document (SET NULL)"

    %% ── 0004 system ────────────────────────────────────────────
    cms_pages ||--o{ cms_sections : "contains"
    users ||--o{ notifications : "receives"
    users ||--o{ support_tickets : "opens"
    users |o--o{ support_tickets : "assigned to (SET NULL)"
    users |o--o{ audit_logs : "actor (SET NULL)"
    users |o--o{ system_settings : "updated by (SET NULL)"

    users {
        string id PK
        string email UK
        string status
    }
    roles {
        string id PK
        string slug UK
    }
    permissions {
        string id PK
        string slug UK
        string module
        string action
    }
    staff_profiles {
        string id PK
        string user_id FK,UK
        string office_id FK
    }
    companies {
        string id PK
        string owner_user_id FK
        string status
    }
    government_offices {
        string id PK
        string short_code UK
        int is_active
    }
    service_categories {
        string id PK
        string slug UK
    }
    services {
        string id PK
        string slug UK
        string category_id FK
        string office_id FK
    }
    generated_documents {
        string id PK
        string user_id FK
        string status
    }
    document_templates {
        string id PK
        string code UK
        string service_id FK
    }
    subscription_plans {
        string id PK
        string slug UK
    }
    invoices {
        string id PK
        string invoice_no UK
    }
    transactions {
        string id PK
        string gateway_txn_ref UK
    }
    cms_pages {
        string id PK
        string slug UK
    }
    system_settings {
        string key PK
    }
```

> Cardinality notation: `||--o{` one-to-many (required), `|o--o{` one-to-many from an optional link (FK is nullable / `ON DELETE SET NULL`), `||--o|` one-to-zero-or-one.

## 3. Full table reference

### 3.1 Core — `0001_core.sql` (users, RBAC, sessions)

#### `users`

Every account (customer, staff, admin). One row per person; email is case-insensitively unique.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK (UUIDv4) |
| `email` | TEXT | NOT NULL, UNIQUE, `COLLATE NOCASE` |
| `phone` | TEXT | UNIQUE (nullable) |
| `password_hash` | TEXT | NOT NULL — `pbkdf2:<iterations>:<saltB64>:<hashB64>` |
| `full_name` | TEXT | NOT NULL |
| `locale` | TEXT | NOT NULL DEFAULT `'en'`, CHECK `en`/`ne` |
| `email_verified_at` | TEXT | nullable (verification flow is future phase) |
| `phone_verified_at` | TEXT | nullable |
| `status` | TEXT | NOT NULL DEFAULT `'active'`, CHECK `active`/`suspended`/`deleted` |
| `last_login_at` | TEXT | set by `POST /auth/login` |
| `created_at` | TEXT | NOT NULL DEFAULT `datetime('now')` |
| `updated_at` | TEXT | nullable |

Indexes: `idx_users_status (status)`, `idx_users_created_at (created_at)`.
Related: `user_sessions`, `user_roles`, `staff_profiles`, and owner of `companies`, `generated_documents`, `subscriptions`, `invoices`, `transactions`, `usage_records`, `notifications`, `support_tickets`, `audit_logs`. `password_hash` is **never** selected into API responses (`PUBLIC_USER_COLUMNS` projection).

#### `roles`

RBAC roles. Seeded system roles: `admin`, `staff`, `customer` (`is_system = 1` for admin/staff).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `slug` | TEXT | NOT NULL UNIQUE |
| `name_en` / `name_ne` | TEXT | NOT NULL / nullable |
| `description` | TEXT | nullable |
| `is_system` | INTEGER | NOT NULL DEFAULT 0 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

#### `permissions`

Flat `module.action` slugs. Seeded: 10 modules (Dashboard, Services, Templates, Users, Roles, Billing, Payments, CMS, Support, Audit) × 6 actions (View, Create, Edit, Delete, Export, Approve) = **60 permissions**.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `slug` | TEXT | NOT NULL UNIQUE (e.g. `services.view`) |
| `module` | TEXT | NOT NULL |
| `action` | TEXT | NOT NULL |
| `description` | TEXT | nullable |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Constraint: `UNIQUE(module, action)`.

#### `user_roles`

Join table user ↔ role. Composite PK `(user_id, role_id)`; both FKs `ON DELETE CASCADE`. `granted_at TEXT DEFAULT (datetime('now'))`. Index `idx_user_roles_role_id`.

#### `role_permissions`

Join table role ↔ permission. Composite PK `(role_id, permission_id)`; both FKs `ON DELETE CASCADE`. Index `idx_role_permissions_permission_id`. Seed policy: **admin → all 60 permissions; staff → View/Create/Edit (30); customer → none.**

#### `staff_profiles`

Optional 1:1 extension for staff accounts.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | NOT NULL UNIQUE, FK `users` CASCADE |
| `employee_code` | TEXT | UNIQUE (seeded staff: `KS-0001`) |
| `department` / `designation` | TEXT | nullable |
| `office_id` | TEXT | FK `government_offices` SET NULL |
| `is_active` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Index: `idx_staff_profiles_office_id`.
> Note: `office_id` forward-references `government_offices`, which is created in migration 0002. SQLite permits the DDL (FK targets are resolved at write time), and the seeded profile stores NULL — no ordering issue in practice.

#### `user_sessions`

Bearer sessions. The API stores **only `sha256(token)`** — the raw 32-byte token is returned to the client exactly once at login/register.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK (session id, echoed in `AuthUser.sessionId`) |
| `user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `token_hash` | TEXT | NOT NULL UNIQUE (sha256 hex) |
| `ip_address` | TEXT | nullable (captured at issue) |
| `user_agent` | TEXT | nullable, truncated to 512 chars |
| `expires_at` | TEXT | NOT NULL (issue + `SESSION_TTL_HOURS`, default 168 h) |
| `revoked_at` | TEXT | nullable (set by `POST /auth/logout`) |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Indexes: `idx_user_sessions_user_id`, `idx_user_sessions_expires_at`.

### 3.2 Company + government catalogue — `0002_company_government.sql`

#### `companies`

The company vault. **Ownership:** `owner_user_id` — non-admin API access is restricted to the owner; admins see all. `DELETE /companies/:id` sets `status='archived'` (never a hard delete).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `owner_user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `name_en` | TEXT | NOT NULL |
| `name_ne` | TEXT | nullable |
| `registration_no` | TEXT | UNIQUE (nullable) — duplicate insert → 409 CONFLICT |
| `pan_vat_no` | TEXT | nullable |
| `company_type` | TEXT | CHECK `private`/`public`/`branch`/`proprietorship`/`ngo`/`ingo` |
| `province` / `district` / `municipality` / `street_address` | TEXT | nullable |
| `ward_no` | INTEGER | nullable |
| `status` | TEXT | NOT NULL DEFAULT `'active'`, CHECK `active`/`archived` |
| `incorporated_at` | TEXT | nullable |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Indexes: `idx_companies_owner_user_id`, `idx_companies_registration_no`.

#### `company_shareholders`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `company_id` | TEXT | NOT NULL, FK `companies` CASCADE |
| `full_name` | TEXT | NOT NULL |
| `citizenship_no` | TEXT | nullable |
| `address` | TEXT | nullable |
| `share_percent` | REAL | CHECK null or 0–100 |
| `share_type` | TEXT | nullable |
| `is_nominee` | INTEGER | DEFAULT 0 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Index: `idx_company_shareholders_company_id`. Managed via `POST/GET /companies/:id/shareholders`, `PATCH/DELETE /companies/:id/shareholders/:sid` (hard delete allowed for rows).

#### `company_directors`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `company_id` | TEXT | NOT NULL, FK `companies` CASCADE |
| `full_name` | TEXT | NOT NULL |
| `citizenship_no` | TEXT | nullable |
| `position` | TEXT | nullable |
| `appointment_date` / `resignation_date` | TEXT | nullable |
| `address` | TEXT | nullable |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Index: `idx_company_directors_company_id`.

#### `company_documents`

R2-backed company vault files (registration certificates, PAN/VAT papers, …).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `company_id` | TEXT | NOT NULL, FK `companies` CASCADE |
| `r2_key` | TEXT | NOT NULL — `companies/<companyId>/documents/<uuid>-<safeName>` |
| `file_name` | TEXT | NOT NULL (original name) |
| `mime_type` | TEXT | NOT NULL (validated canonical MIME) |
| `size_bytes` | INTEGER | NOT NULL |
| `doc_type` | TEXT | NOT NULL DEFAULT `'other'` (free-form, ≤ 50 chars) |
| `uploaded_by` | TEXT | FK `users` SET NULL |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Indexes: `idx_company_documents_company_id`, `idx_company_documents_uploaded_by`. Download: `GET /companies/documents/:docId/download` (owner/admin).

#### `government_offices`

Offices that administer services. Public list (`GET /offices`) returns only `is_active = 1` (9 seeded offices). Services reference a few office labels outside the public list ("OCR / IRD", "Court / Notary", …) — those are seeded as `is_active = 0` helper rows so the `services.office_id` FK holds **without** changing the public list.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `name_json` | TEXT | NOT NULL — `{en, ne}` |
| `short_code` | TEXT | NOT NULL UNIQUE (e.g. `OCR`) |
| `office_type` | TEXT | NOT NULL DEFAULT `'department'` (seed sets `court` for court offices) |
| `icon` | TEXT | DEFAULT `'building'` |
| `note_json` | TEXT | nullable `{en, ne}` |
| `website` | TEXT | nullable |
| `is_active` | INTEGER | DEFAULT 1 |
| `sort_order` | INTEGER | DEFAULT 0 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

#### `service_categories`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `slug` | TEXT | NOT NULL UNIQUE — the public `id` in `GET /categories` |
| `label_json` | TEXT | NOT NULL `{en, ne}` |
| `icon` | TEXT | nullable |
| `sort_order` | INTEGER | DEFAULT 0 |
| `is_active` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Seeded categories (7): `company`, `amend`, `tax`, `court`, `contract`, `local`, `ip`. The frontend-only `all` pseudo-category is never a row.

#### `services`

The public catalogue. 22 seeded services; API responses use the exact frontend `Service` shape (`{id, slug, cat, icon, title, office, desc, free, price, mins, tag, docs, requirements, steps, faq}`).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `slug` | TEXT | NOT NULL UNIQUE (kebab-case) |
| `category_id` | TEXT | NOT NULL, FK `service_categories` RESTRICT |
| `office_id` | TEXT | NOT NULL, FK `government_offices` RESTRICT |
| `icon` | TEXT | nullable |
| `title_json` / `desc_json` | TEXT | NOT NULL `{en, ne}` |
| `tag_json` | TEXT | nullable `{en, ne}` |
| `is_free` | INTEGER | NOT NULL DEFAULT 0 |
| `price_npr` | INTEGER | NOT NULL DEFAULT 0 |
| `processing_minutes` | INTEGER | nullable (exposed as `mins`) |
| `docs_generated` | INTEGER | DEFAULT 0 (exposed as `docs`) |
| `requirements_json` / `steps_json` / `faq_json` | TEXT | NOT NULL DEFAULT `'[]'` — arrays of `{en,ne}` / `{q,a}` |
| `popularity` | INTEGER | DEFAULT 0 (seed mirrors lifetime `docs`) |
| `is_active` | INTEGER | DEFAULT 1 (`GET /services` defaults to 1) |
| `sort_order` | INTEGER | DEFAULT 0 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Indexes: `idx_services_category_id`, `idx_services_office_id`, `idx_services_is_free`, `idx_services_popularity`. Sort whitelist: `popularity`, `price_npr`, `processing_minutes`, `title_json`.

#### `service_requirements`

Structured per-service requirements (Phase 1 keeps requirements embedded in `services.requirements_json`; this table is scaffolded for the future template/requirement builder).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `service_id` | TEXT | NOT NULL, FK `services` CASCADE |
| `title_json` | TEXT | NOT NULL |
| `description_json` | TEXT | nullable |
| `doc_type` | TEXT | DEFAULT `'document'` |
| `is_mandatory` | INTEGER | DEFAULT 1 |
| `sort_order` | INTEGER | DEFAULT 0 |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Index: `idx_service_requirements_service_id`.

### 3.3 Documents + business — `0003_documents_business.sql`

#### `document_templates`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `service_id` | TEXT | FK `services` SET NULL (nullable) |
| `code` | TEXT | NOT NULL UNIQUE (alphanumeric/`._-`) |
| `title_json` | TEXT | NOT NULL |
| `description_json` | TEXT | nullable |
| `file_format` | TEXT | NOT NULL DEFAULT `'pdf'`, CHECK `pdf`/`docx`/`both` |
| `is_active` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Index: `idx_document_templates_service_id`. `GET /templates/:id` accepts **id or code**.

#### `document_template_versions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `template_id` | TEXT | NOT NULL, FK `document_templates` CASCADE |
| `version_no` | INTEGER | NOT NULL |
| `changelog` | TEXT | nullable |
| `body_template_json` | TEXT | nullable — the future render source |
| `status` | TEXT | NOT NULL DEFAULT `'draft'`, CHECK `draft`/`published`/`archived` |
| `published_at` | TEXT | set when status becomes `published` |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Constraint: `UNIQUE(template_id, version_no)`.

#### `document_fields`

Wizard form definition per template.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `template_id` | TEXT | NOT NULL, FK `document_templates` CASCADE |
| `field_key` | TEXT | NOT NULL (snake_case) |
| `label_json` | TEXT | NOT NULL `{en, ne}` |
| `field_type` | TEXT | NOT NULL DEFAULT `'text'`, CHECK `text`/`textarea`/`number`/`date`/`select`/`checkbox`/`file` |
| `is_required` | INTEGER | DEFAULT 0 |
| `validation_json` | TEXT | nullable (zod-style rules) |
| `options_json` | TEXT | nullable (select options) |
| `group_name` | TEXT | nullable |
| `sort_order` | INTEGER | DEFAULT 0 |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Constraint: `UNIQUE(template_id, field_key)`.

#### `generated_documents`

The core document record. **Ownership:** `user_id`; non-admin API access is owner-only, admin sees all. Status lifecycle: `draft → pending_payment → generating → generated → submitted` (plus `failed`, `archived`).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `company_id` | TEXT | FK `companies` SET NULL |
| `service_id` | TEXT | FK `services` SET NULL |
| `template_id` | TEXT | FK `document_templates` SET NULL |
| `title` | TEXT | NOT NULL (defaults to the service title EN) |
| `status` | TEXT | NOT NULL DEFAULT `'draft'`, CHECK the 7 statuses above |
| `current_version_no` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Indexes: `idx_generated_documents_user_id`, `_status`, `_company_id`, `_service_id`, `_template_id`.

#### `document_versions`

Immutable snapshots of wizard field data.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `document_id` | TEXT | NOT NULL, FK `generated_documents` CASCADE |
| `version_no` | INTEGER | NOT NULL |
| `field_data_json` | TEXT | NOT NULL DEFAULT `'{}'` |
| `created_by` | TEXT | FK `users` SET NULL |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Constraint: `UNIQUE(document_id, version_no)`. `POST /documents` creates version 1 (`{}`); `POST /documents/:id/versions` appends `current_version_no + 1` and bumps the parent.

#### `document_attachments`

R2-backed supporting files per document.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `document_id` | TEXT | NOT NULL, FK `generated_documents` CASCADE |
| `r2_key` | TEXT | NOT NULL — `documents/<documentId>/attachments/<uuid>-<safeName>` |
| `file_name` | TEXT | NOT NULL |
| `mime_type` | TEXT | NOT NULL |
| `size_bytes` | INTEGER | NOT NULL |
| `attachment_type` | TEXT | NOT NULL DEFAULT `'supporting'` (free-form, ≤ 50 chars) |
| `uploaded_by` | TEXT | FK `users` SET NULL |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Indexes: `idx_document_attachments_document_id`, `idx_document_attachments_uploaded_by`. `DELETE /documents/attachments/:attId` removes the R2 object **and** the row.

#### `subscription_plans`

Seeded from the frontend `PLANS` dictionary (4 plans). `GET /subscriptions/plans` returns the exact frontend shape (`{id, name, price{daily,weekly,monthly,yearly}, quota, tagline, highlight, badge, features, excluded}`).

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `slug` | TEXT | NOT NULL UNIQUE (public `id`) |
| `name_json` / `tagline_json` / `badge_json` | TEXT | NOT NULL / nullable / nullable |
| `price_daily` / `price_weekly` / `price_monthly` / `price_yearly` | INTEGER | DEFAULT 0 |
| `quota_json` | TEXT | nullable — `{daily, weekly, monthly, yearly}` strings |
| `features_json` / `excluded_json` | TEXT | NOT NULL DEFAULT `'[]'` |
| `highlight` | INTEGER | DEFAULT 0 |
| `sort_order` | INTEGER | DEFAULT 0 |
| `is_active` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

#### `subscriptions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `plan_id` | TEXT | NOT NULL, FK `subscription_plans` RESTRICT |
| `status` | TEXT | NOT NULL DEFAULT `'active'`, CHECK `active`/`expired`/`cancelled`/`past_due` |
| `billing_period` | TEXT | NOT NULL DEFAULT `'monthly'`, CHECK `daily`/`weekly`/`monthly`/`yearly` |
| `starts_at` | TEXT | NOT NULL |
| `ends_at` | TEXT | nullable — set to start + 1 day/week/month/year at creation |
| `auto_renew` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Indexes: `idx_subscriptions_user_id`, `idx_subscriptions_plan_id`. `GET /subscriptions/me` lazily flips overdue `active` rows to `expired`.

#### `invoices`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `subscription_id` | TEXT | FK `subscriptions` SET NULL |
| `invoice_no` | TEXT | NOT NULL UNIQUE — `INV-YYYYMMDD-XXXX` (per-day sequence, collision-checked) |
| `subtotal_npr` | INTEGER | NOT NULL DEFAULT 0 |
| `discount_npr` / `tax_npr` | INTEGER | DEFAULT 0 |
| `total_npr` | INTEGER | NOT NULL DEFAULT 0 |
| `status` | TEXT | NOT NULL DEFAULT `'unpaid'`, CHECK `unpaid`/`paid`/`void`/`overdue` |
| `issued_at` / `due_at` / `paid_at` | TEXT | due = issue + 7 days; `paid` set by sandbox verify or zero-amount plans |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Indexes: `idx_invoices_user_id`, `idx_invoices_subscription_id`.

#### `transactions`

Payment records. Phase 1 is sandbox: `POST /payments/initiate` inserts `pending`; `POST /payments/:id/verify` (dev-only) flips to `success` and marks the linked invoice `paid`.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `subscription_id` | TEXT | FK `subscriptions` SET NULL |
| `invoice_id` | TEXT | FK `invoices` SET NULL |
| `gateway` | TEXT | NOT NULL, CHECK `esewa`/`khalti`/`connectips`/`manual` |
| `gateway_txn_ref` | TEXT | UNIQUE (sandbox sets `SBX-XXXXXXXX`) |
| `amount_npr` | INTEGER | NOT NULL |
| `currency` | TEXT | NOT NULL DEFAULT `'NPR'` |
| `status` | TEXT | NOT NULL DEFAULT `'pending'`, CHECK `pending`/`success`/`failed`/`refunded` |
| `raw_payload_json` | TEXT | nullable gateway payload |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Indexes: `idx_transactions_user_id`, `_status`, `_subscription_id`, `_invoice_id`.

#### `usage_records`

Metering rows (quota enforcement is a later phase). `POST /documents` writes one with `usage_type = 'document_created'`.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `user_id` | TEXT | NOT NULL, FK `users` CASCADE |
| `service_id` | TEXT | FK `services` SET NULL |
| `document_id` | TEXT | FK `generated_documents` SET NULL |
| `usage_type` | TEXT | NOT NULL |
| `quantity` | INTEGER | DEFAULT 1 |
| `quota_included` | INTEGER | DEFAULT 0 |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Indexes: `idx_usage_records_user_id`, `_created_at`, `_service_id`, `_document_id`.

### 3.4 System — `0004_system.sql` (CMS, notifications, support, audit, settings)

#### `cms_pages`

Seeded pages: `blog`, `citizen-charter`, `faq`.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `slug` | TEXT | NOT NULL UNIQUE |
| `title_json` | TEXT | NOT NULL |
| `status` | TEXT | NOT NULL DEFAULT `'published'`, CHECK `draft`/`published`/`archived` |
| `seo_title` / `seo_description` | TEXT | nullable |
| `published_at` | TEXT | nullable |
| `created_at` / `updated_at` | TEXT | default now / nullable |

#### `cms_sections`

The original frontend objects are preserved verbatim in `data_json` (blog posts, charter rows, FAQs) so `GET /cms/pages/:slug` returns byte-compatible data.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `page_id` | TEXT | NOT NULL, FK `cms_pages` CASCADE |
| `section_key` | TEXT | NOT NULL (`post-1`, `charter-3`, `faq-6`, …) |
| `title_json` / `body_json` | TEXT | nullable |
| `data_json` | TEXT | nullable — original seeded object |
| `sort_order` | INTEGER | DEFAULT 0 |
| `is_active` | INTEGER | DEFAULT 1 |
| `created_at` / `updated_at` | TEXT | default now / nullable |

Constraints: `UNIQUE(page_id, section_key)`; index `idx_cms_sections_page_id`.

#### `notifications`

Scaffolded (no routes yet). Channel CHECK: `in_app`/`email`/`sms`; `type` NOT NULL; `title_json`/`body_json`/`data_json` nullable; `read_at`, `sent_at` nullable; index `idx_notifications_user_id`.

#### `support_tickets`

Scaffolded (no routes yet). `ticket_no` UNIQUE (format helper `TKT-YYYYMMDD-XXXX` exists in `src/lib/ids.ts`); `subject` NOT NULL; priority CHECK `low`/`normal`/`high`/`urgent` (default `normal`); status CHECK `open`/`pending`/`resolved`/`closed` (default `open`); `assigned_to` FK users SET NULL; `resolved_at` nullable. Indexes: `user_id`, `status`, `assigned_to`.

#### `audit_logs`

Written by the app-level middleware for every **successful mutating authenticated** `/api/v1` request. Audit failures are logged but never break the request.

| Column | Type | Constraints / default |
|---|---|---|
| `id` | TEXT | PK |
| `actor_user_id` | TEXT | FK `users` SET NULL |
| `actor_type` | TEXT | NOT NULL DEFAULT `'user'`, CHECK `user`/`system`/`gateway` |
| `action` | TEXT | NOT NULL — `"METHOD /path"` (e.g. `PATCH /api/v1/users/abc`) |
| `entity_type` | TEXT | first path segment after `/api/v1` (e.g. `users`) |
| `entity_id` | TEXT | second path segment when present |
| `ip_address` | TEXT | nullable |
| `user_agent` | TEXT | nullable, ≤ 512 chars |
| `context_json` | TEXT | nullable |
| `request_id` | TEXT | correlates with `X-Request-Id` and request logs |
| `created_at` | TEXT | NOT NULL DEFAULT now |

Indexes: `idx_audit_logs_actor_user_id`, `idx_audit_logs_entity_type`, `idx_audit_logs_created_at`. Read via `GET /admin/audit-logs` (filters `entity_type`, `action`).

#### `system_settings`

Key–value JSON store (site metadata + the seed marker).

| Column | Type | Constraints / default |
|---|---|---|
| `key` | TEXT | PK (alphanumeric/`._-`, ≤ 100 chars via API validation) |
| `value_json` | TEXT | NOT NULL (JSON-encoded value) |
| `type` | TEXT | DEFAULT `'string'` (`number`/`boolean`/`json` inferred by `PATCH /admin/settings/:key`) |
| `description` | TEXT | nullable |
| `updated_by` | TEXT | FK `users` SET NULL |
| `updated_at` | TEXT | nullable |

Seeded keys: `site_name` = `"eKagajSetu"`, `support_email` = `"support@ekagajsetu.np"`, `support_phone` = `"+977-1-5912044"`, and the seed marker `seed_version`.

### 3.5 `d1_migrations` (runner-managed tracking table)

Created by the migration runner itself (not part of any migration file):

```sql
CREATE TABLE IF NOT EXISTS d1_migrations (
  name       TEXT PRIMARY KEY,   -- migration file name, e.g. '0001_core.sql'
  applied_at TEXT NOT NULL       -- ISO timestamp
);
```

## 4. Migration system

### 4.1 The four files

| File | Domain | Tables |
|---|---|---|
| `0001_core.sql` | Users, RBAC, sessions | `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `staff_profiles`, `user_sessions` (7) |
| `0002_company_government.sql` | Company vault + government catalogue | `companies`, `company_shareholders`, `company_directors`, `company_documents`, `government_offices`, `service_categories`, `services`, `service_requirements` (8) |
| `0003_documents_business.sql` | Documents + billing | `document_templates`, `document_template_versions`, `document_fields`, `generated_documents`, `document_versions`, `document_attachments`, `subscription_plans`, `subscriptions`, `transactions`, `invoices`, `usage_records` (11) |
| `0004_system.sql` | CMS, notifications, support, audit, settings | `cms_pages`, `cms_sections`, `notifications`, `support_tickets`, `audit_logs`, `system_settings` (6) |

### 4.2 How tracking works (local runner — `src/db/migrate.ts`)

1. `CREATE TABLE IF NOT EXISTS d1_migrations` (bootstraps the tracker).
2. Read `src/db/migrations/*.sql` **sorted by filename**.
3. Load `SELECT name FROM d1_migrations` → the already-applied set.
4. For each pending file: split the SQL into statements (quote-aware `splitSqlStatements`), append an `INSERT INTO d1_migrations …` bookkeeping statement, and execute everything via `db.batch()` — **one transaction per migration file**, so a crash can never leave a half-applied migration recorded (the batch rolls back wholesale).
5. Returns `{ applied: [...], skipped: [...] }` (logged at boot: `{"message":"migrations","applied":[],"skipped":["0001_core.sql",…]}`).

Production uses `wrangler d1 migrations apply kagazsetu --remote`, which applies the **same files** from `migrations_dir` (`src/db/migrations`) with its own tracking — do not mix the two trackers; each runtime tracks independently against its own database.

### 4.3 Idempotency guarantees

- All DDL is `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` — re-running a file is a no-op.
- The runner is name-tracked and transactional (above).
- **Never** edit a shipped migration file — add a new `0005_*.sql` instead (both trackers key on the filename; edits to applied files are invisible to them and drift the schema).

## 5. Seed system (`src/db/seed.ts`)

**Dev-only.** `runSeed` returns `{seeded: false, reason: 'production environment — seed skipped'}` immediately when `ENVIRONMENT=production`. The dev seed:

1. **Marker-guarded** — reads `system_settings.seed_version`; when it equals `SEED_VERSION` (currently `'1'`), the seed is skipped. The marker row itself is upserted (`ON CONFLICT … DO UPDATE`) so bumping `SEED_VERSION` re-runs the seed.
2. **INSERT OR IGNORE everywhere** — every insert targets natural unique keys (office `short_code`, category `slug`, service `slug`, plan `slug`, page `slug`, `section (page_id, section_key)`, permission `slug`, role `slug`, user `email`), so a partially-seeded database is *repaired*, never duplicated.
3. **FK-safe re-seeds** — dev users are looked up by email first and their existing ids reused, so `user_roles` / `staff_profiles` FKs survive re-seeds.

### 5.1 What gets seeded (from `src/db/seed-data.json`)

| Data | Count | Notes |
|---|---|---|
| `government_offices` | 9 active + inactive helpers | helpers cover service office labels not in the public list (seeded `is_active = 0`) |
| `service_categories` | 7 | `all` is frontend-only, never a row |
| `services` | **22** | exact frontend `Service` shape; `popularity` mirrors `docs` |
| `subscription_plans` | 4 | exact frontend `PLANS` shape |
| `cms_pages` | 3 | `blog`, `citizen-charter`, `faq` |
| `cms_sections` | 15 | 3 posts + 6 charter rows + 6 FAQs; original objects preserved in `data_json` |
| `permissions` | 60 | 10 modules × 6 actions |
| `roles` | 3 | admin (all 60 perms), staff (View/Create/Edit = 30), customer (0) |
| `system_settings` | 3 + marker | site_name, support_email, support_phone, `seed_version` |
| dev users | 3 | admin / staff / demo (see [LOCAL-DEVELOPMENT.md](LOCAL-DEVELOPMENT.md)) |

`seed-data.json` is **generated** by `bun run seed:extract` from the approved frontend dictionary (`upload/ekagajsetu-audit/src/lib/data.ts`), guaranteeing API responses match the shapes the preserved UI renders.

## 6. Commands

| Task | Local (Bun) | Production (Cloudflare) |
|---|---|---|
| Apply pending migrations | automatic on boot, or `bun run db:migrate:local` (from `mini-services/api`) | `wrangler d1 migrations apply kagazsetu --remote` |
| Migrate + seed, no server | `bun run db:seed:local` | **never** — seeding is dev-only and self-blocks in production |
| Regenerate seed data | `bun run seed:extract` | n/a (development tool) |
| Inspect database | `sqlite3 mini-services/api/data/kagazsetu.db` (or delete the `data/` dir to reset) | `wrangler d1 execute ekagajsetu --remote --command "SELECT …"` / `wrangler d1 insights ekagajsetu` |

### Safety rules

1. **Never seed in production.** `ENVIRONMENT=production` disables seeding at the code level — keep it that way; do not run `db:seed:local` against anything but `./data/`.
2. **Never re-run destructive scripts.** Migrations are additive (`CREATE … IF NOT EXISTS`); do not write `DROP`/`DELETE` "fix-up" scripts against production data — add a new forward-only migration instead.
3. **Never edit an applied migration file.** Both trackers (local `d1_migrations` rows and wrangler's) key on filenames; edited files are silently skipped.
4. Resetting local dev is a directory delete: `rm -rf mini-services/api/data/` (SQLite db + WAL/SHM + R2 files). The next boot re-migrates and re-seeds.
5. Forcing a re-seed without a full reset: delete the marker (`sqlite3 data/kagazsetu.db "DELETE FROM system_settings WHERE key='seed_version'"`) or bump `SEED_VERSION` in `src/db/seed.ts`. INSERT OR IGNORE makes this safe.
