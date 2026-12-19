# eKagajSetu — Phase 1 API Reference

Base path: **`/api/v1`** · Runtime: Hono on Cloudflare Workers (production) / Bun (local) · Dependencies: hono + zod.

## 1. Base URL & versioning

| Environment | Base URL | Notes |
|---|---|---|
| Production (Cloudflare) | `https://<your-domain>/api/v1` (same-origin route) or `https://api.ekagajsetu.np/api/v1` | Worker route maps `/api/v1/*`; CORS origins from `wrangler.jsonc` |
| Local (Bun) | `http://localhost:3001/api/v1` | Direct, e.g. for curl |
| Local **through the sandbox gateway** | `http://<preview-host>/api/v1/…?XTransformPort=3001` | The frontend client appends `?XTransformPort=3001` (from `NEXT_PUBLIC_API_PORT`); the API ignores unknown query params |

Versioning: the version lives in the path (`/api/v1`) and is echoed by the `X-API-Version: v1` header on every response. `/api/v1` and `/api/v1/` are equivalent (Hono `strict: false`).

## 2. Response envelope

Every JSON response — success, error, 404, 500 — uses one of two shapes:

```jsonc
// success
{
  "success": true,
  "data": <payload>,
  "meta": { "page": 1, "per_page": 20, "total": 22, "total_pages": 2 },   // null for non-lists
  "requestId": "9f1c3e6a-…"
}

// error
{
  "success": false,
  "error": { "code": "NOT_FOUND", "message": "Service 'nope' not found", "details": [] },
  "requestId": "9f1c3e6a-…"
}
```

Standard headers on **every** response (including raw file downloads):

| Header | Value |
|---|---|
| `X-API-Version` | `v1` |
| `X-Request-Id` | UUIDv4 (or the echoed inbound `X-Request-Id` when it matches `^[\w.-]{8,128}$`) |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |

CORS (on `/api/*`): methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`; allow-headers `Authorization, Content-Type, X-Requested-With, X-Request-Id`; expose `X-Request-Id, X-API-Version`; `maxAge 86400`; origins from `CORS_ORIGINS` (`*` in development).

### Error codes

| Code | HTTP | Typical cause |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Bad JSON body, zod schema mismatch, bad query param (`page`, `per_page`, `sort`, `status`, `free`…) — `details` carries `{path, message, code}` issues |
| `UNAUTHORIZED` | 401 | Missing/invalid/expired Bearer token, bad credentials |
| `FORBIDDEN` | 403 | Wrong role, not the owner of the resource, suspended account, sandbox verify in production |
| `NOT_FOUND` | 404 | Unknown route or resource id/slug |
| `CONFLICT` | 409 | Duplicate email/phone/registration_no/slug/code, non-pending transaction verify |
| `PAYLOAD_TOO_LARGE` | 413 | Upload > 10 MB |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Upload extension not whitelisted, or Content-Type doesn't match the extension |
| `RATE_LIMITED` | 429 | Auth rate limit exceeded (includes `Retry-After` header) |
| `INTERNAL_ERROR` | 500 | Unhandled error (stack logged server-side) |

## 3. Authentication

Model: **PBKDF2-SHA256 passwords + opaque bearer session tokens.**

- Passwords: PBKDF2-SHA256, `PBKDF2_ITERATIONS` (default 100 000), 16-byte random salt, stored as `pbkdf2:<iter>:<saltB64>:<hashB64>`, verified with a constant-time compare.
- Tokens: 32 random bytes, base64url — returned **once** in the login/register response. Only `sha256(token)` is stored (`user_sessions.token_hash`).
- Sessions: TTL `SESSION_TTL_HOURS` (default 168 h = 7 days), carry IP + user-agent, revoked by `POST /auth/logout`. Suspension (`users.status != 'active'`) blocks token use with 403.
- Send as `Authorization: Bearer <token>`.

**Rate limiting:** the whole `/api/v1/auth/*` module is limited to **30 requests / minute / IP** (one shared bucket per IP; in-memory sliding window — per-isolate on Workers; Durable Objects planned for later phases). Exceeded → 429 with `Retry-After`.

| Endpoint | Auth | Body / query | Response `data` |
|---|---|---|---|
| `POST /api/v1/auth/register` | — | `{email, password (≥8), full_name (1–200), phone? (5–30), locale? (en\|ne)}` | `{user, token}` — user gets the `customer` role |
| `POST /api/v1/auth/login` | — | `{email, password}` | `{user (incl. roles[]), token}`; sets `last_login_at` |
| `POST /api/v1/auth/logout` | Bearer | — | `{revoked: true}` |
| `GET /api/v1/auth/me` | Bearer | — | `{user, roles[], permissions[]}` |

Errors: duplicate email/phone on register → 409; bad credentials → 401; non-active account → 403.

## 4. Pagination, sorting, filtering

| Concern | Syntax | Notes |
|---|---|---|
| Pagination | `?page=1&per_page=20` | `per_page` default 20, **max 100** (larger → 422). `meta` = `{page, per_page, total, total_pages}` |
| Sorting | `?sort=field` asc · `?sort=-field` desc | **Per-endpoint whitelists** (below); anything else → 422 |
| Boolean flags | `?free=1` / `?is_active=0` (also `true`/`false`) | invalid → 422 |
| Free-text search | `?q=…` | per-endpoint LIKE search |

Sort whitelists:

| Endpoint | Sortable fields |
|---|---|
| `GET /services` | `popularity`, `price_npr`, `processing_minutes`, `title_json` |
| `GET /users` | `created_at`, `full_name` |
| `GET /documents` | `created_at` |
| `GET /payments` | `created_at`, `amount_npr` |
| `GET /payments/invoices` | `created_at`, `total_npr` |

## 5. File uploads (R2 storage)

Applies to `POST /documents/:id/attachments` and `POST /companies/:id/documents` (multipart form):

- Field `file` is required (missing → 422 `VALIDATION_ERROR`); optional `attachment_type` / `doc_type` string (≤ 50 chars, defaults `supporting` / `other`).
- **Max size 10 MB** → 413 `PAYLOAD_TOO_LARGE`.
- **Allowed extensions/MIME:** `pdf` (application/pdf), `jpg`/`jpeg` (image/jpeg), `png` (image/png), `webp` (image/webp), `doc` (application/msword), `docx` (…wordprocessingml.document), `xls` (application/vnd.ms-excel), `xlsx` (…spreadsheetml.sheet), `zip` (application/zip). Unknown extension → 415; declared Content-Type must match the extension (empty or `application/octet-stream` — the curl default — is accepted and canonicalized).
- File names are sanitized (no paths/control chars, spaces → `-`, ≤ 120 chars) and stored under collision-free keys: `documents/<documentId>/attachments/<uuid>-<name>`, `companies/<companyId>/documents/<uuid>-<name>`.
- Downloads stream from R2 with `Content-Disposition: attachment` (UTF-8 + ASCII fallback), exact `Content-Type` / `Content-Length`, plus the standard API headers.
- **Ownership:** attachments/documents downloadable and deletable by the owning user or an admin only.

## 6. Endpoint reference (63 endpoints, 14 modules)

Auth column: `—` public · `Bearer` any authenticated user · `admin` admin role (also Bearer).

### 6.1 Index & health

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1` | — | API index | → `{name, version, environment, modules[14]}` |
| `GET /api/v1/health` | — | Liveness + dependency probe | → `{status: ok\|degraded, version, environment, timestamp, checks: {database: {status, appliedMigrations, tableCount}, storage: {status}}}` — **503** when degraded; storage probe = write/read/delete of a `health/probe-<uuid>` object |

### 6.2 auth — see §3

### 6.3 users (admin)

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/users` | admin | List users (paginated) | `?page&per_page`, `?sort=created_at\|full_name` (`-` desc), `?q` (matches full_name/email), `?status=active\|suspended\|deleted`, `?role=<slug>` → array of `{…public user, roles[]}` + `meta` |
| `GET /api/v1/users/:id` | admin | User detail | → `{…public user, roles[]}` |
| `PATCH /api/v1/users/:id` | admin | Update profile/status | `{full_name?, phone? (nullable), status? (active\|suspended\|deleted)}` → updated user + roles |

Public user projection (`PUBLIC_USER_COLUMNS` — never `password_hash`): `id, email, phone, full_name, locale, status, email_verified_at, phone_verified_at, last_login_at, created_at, updated_at`.

### 6.4 companies (auth; non-admin sees only own)

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/companies` | Bearer | List companies (paginated) | `?page&per_page` → company rows + `meta` (non-admin: own only) |
| `POST /api/v1/companies` | Bearer | Create company | `{name_en (required, ≤300), name_ne?, registration_no?, pan_vat_no?, company_type? (private\|public\|branch\|proprietorship\|ngo\|ingo), province?, district?, municipality?, ward_no? (1–35), street_address?, incorporated_at?}` → created row (201) |
| `GET /api/v1/companies/:id` | Bearer | Company detail (owner/admin) | → company row |
| `PATCH /api/v1/companies/:id` | Bearer | Partial update (same fields, all optional) | → updated row |
| `DELETE /api/v1/companies/:id` | Bearer | **Soft archive** (`status=archived`) | → archived row |
| `POST /api/v1/companies/:id/shareholders` | Bearer | Add shareholder | `{full_name (req), citizenship_no?, address?, share_percent? (0–100), share_type?, is_nominee?}` → row (201) |
| `GET /api/v1/companies/:id/shareholders` | Bearer | List shareholders | → array (created_at ASC) |
| `PATCH /api/v1/companies/:id/shareholders/:sid` | Bearer | Update shareholder | partial body → row |
| `DELETE /api/v1/companies/:id/shareholders/:sid` | Bearer | Remove shareholder | → `{deleted: true, id}` |
| `POST /api/v1/companies/:id/directors` | Bearer | Add director | `{full_name (req), citizenship_no?, position?, appointment_date?, resignation_date?, address?}` → row (201) |
| `GET /api/v1/companies/:id/directors` | Bearer | List directors | → array |
| `PATCH /api/v1/companies/:id/directors/:did` | Bearer | Update director | partial body → row |
| `DELETE /api/v1/companies/:id/directors/:did` | Bearer | Remove director | → `{deleted: true, id}` |
| `POST /api/v1/companies/:id/documents` | Bearer | Upload vault document | multipart `file` + optional `doc_type` → metadata row (201); rules in §5 |
| `GET /api/v1/companies/:id/documents` | Bearer | List vault documents | → array (created_at DESC) |
| `GET /api/v1/companies/documents/:docId/download` | Bearer | Download vault document (owner/admin) | → raw file stream |

### 6.5 Public catalogue — offices, categories, services, plans, CMS

Frontend byte-compatible shapes.

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/offices` | — | Public offices (active only — 9 seeded) | → `[{id, short, name:{en,ne}, icon, note:{en,ne}\|null}]` |
| `GET /api/v1/categories` | — | Service categories (7 seeded) | → `[{id:<slug>, label:{en,ne}, icon}]` |
| `GET /api/v1/services` | — | Catalogue (22 seeded) | `?page&per_page`, `?category=<slug>`, `?office=<short_code>`, `?q` (title/desc), `?free=1\|0`, `?is_active=1\|0` (default 1), `?sort=…` → items in the exact frontend `Service` shape `{id, slug, cat, icon, title, office, desc, free, price, mins, tag, docs, requirements, steps, faq}` + `meta` |
| `GET /api/v1/services/:slug` | — | Service detail | → one `Service` shape (active only) |
| `POST /api/v1/services` | admin | Create service (write-proof) | same `Service` input shape: `{slug (kebab-case), cat (category slug), office (short_code), title{en,ne}, desc{en,ne}, icon?, free?, price?, mins?, tag?, docs?, requirements?, steps?, faq?, is_active?, sort_order?}` → created `Service` (201) |
| `GET /api/v1/subscriptions/plans` | — | Pricing plans (4 seeded) | → exact frontend `PLANS` shape `[{id:<slug>, name, price:{daily,weekly,monthly,yearly}, quota:{…}, tagline, highlight, badge, features[], excluded[]}]` |
| `GET /api/v1/cms/pages` | — | CMS pages | → `[{…page, section_count}]` |
| `GET /api/v1/cms/pages/:slug` | — | Page + sections (original seeded objects in `data`) | → `{page, sections:[{id, section_key, data, sort_order}]}` — seeded pages: `blog`, `citizen-charter`, `faq` |
| `POST /api/v1/cms/pages` | admin | Create CMS page | `{slug (kebab-case), title{en,ne}, status? (draft\|published\|archived), seo_title?, seo_description?}` → page (201) |

### 6.6 templates (GET public, writes admin)

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/templates` | — | List templates (paginated) | `?service_id=`, `?page&per_page` → `[{id, service_id, code, title{en,ne}, description, file_format, is_active, created_at, updated_at}]` + `meta` |
| `GET /api/v1/templates/:id` | — | Template detail (**id or code**) | → `{template, fields[], versions[]}` — fields: `{id, template_id, field_key, label, field_type, is_required, validation, options, group_name, sort_order, created_at}`; versions newest-first |
| `POST /api/v1/templates` | admin | Create template | `{service_id? (id or slug), code (alphanumeric/._-), title{en,ne}, description?, file_format? (pdf\|docx\|both)}` → template (201) |
| `POST /api/v1/templates/:id/fields` | admin | Add form field | `{field_key (snake_case), label{en,ne}, field_type? (text\|textarea\|number\|date\|select\|checkbox\|file), is_required?, validation?, options?, group_name?, sort_order?}` → field (201) |
| `POST /api/v1/templates/:id/versions` | admin | Add template version | `{version_no?, changelog?, body_template?, status? (draft\|published\|archived)}` → version (201; `version_no` defaults to max+1) |

### 6.7 documents (auth; ownership enforced; admin sees all)

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/documents` | Bearer | List documents | `?page&per_page`, `?status=` (draft\|pending_payment\|generating\|generated\|submitted\|failed\|archived), `?sort=created_at` → `[{id, user_id, company_id, service_id, service:{slug,title}, template_id, title, status, current_version_no, created_at, updated_at}]` + `meta` |
| `POST /api/v1/documents` | Bearer | Create draft (+ version 1 + usage record) | `{service_id (id or slug, required), template_id? (id or code), company_id? (must own or admin), title?}` → document **with `versions[]`** (201) |
| `GET /api/v1/documents/:id` | Bearer | Document detail | → document + `versions[]` |
| `PATCH /api/v1/documents/:id` | Bearer | Update title/status | `{title?, status? (7 statuses)}` → updated document |
| `POST /api/v1/documents/:id/versions` | Bearer | Append version | `{field_data? (object)}` → `{document_id, version_no, versions[]}` (201) |
| `POST /api/v1/documents/:id/attachments` | Bearer | Upload attachment | multipart `file` + optional `attachment_type` → metadata row (201); rules in §5 |
| `GET /api/v1/documents/:id/attachments` | Bearer | List attachments | → array (created_at DESC) |
| `GET /api/v1/documents/attachments/:attId/download` | Bearer | Download attachment (owner/admin) | → raw file stream |
| `DELETE /api/v1/documents/attachments/:attId` | Bearer | Delete attachment (R2 object + row) | → `{deleted: true, id}` |

### 6.8 processes (auth) — read-model over documents

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/processes` | Bearer | Trackable processes | `?page&per_page` → `[{id, title, service:{slug,title}\|null, status, stage, current_version_no, created_at, updated_at}]` + `meta` |
| `GET /api/v1/processes/:documentId` | Bearer | Process detail + versions timeline | → `{id, title, service, status, stage, current_version_no, created_at, updated_at, versions[]}` |

Stage map: `draft→Filling`, `pending_payment→Payment`, `generating→Generating`, `generated→Ready`, `submitted→Submitted`, `failed→Failed` (`archived` passes through unchanged).

### 6.9 payments (sandbox until Phase 6)

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/payments/gateways` | — | Gateway catalogue | → `[{id, name, configured:false}]` — eSewa, Khalti, Connect IPS |
| `POST /api/v1/payments/initiate` | Bearer | Start a payment (sandbox) | `{gateway (esewa\|khalti\|connectips\|manual), amount_npr (integer ≥1), invoice_id? (own or admin)}` → `{transaction (pending), checkout_url: null, note: "Sandbox mode — gateway integration arrives in Phase 6"}` (201) |
| `POST /api/v1/payments/:id/verify` | Bearer | Sandbox settlement — **dev only, 403 when `ENVIRONMENT=production`** | — → `{transaction (success, gateway_txn_ref SBX-XXXXXXXX), sandbox: true}`; also marks the linked invoice `paid`. Only `pending` transactions (else 409) |
| `GET /api/v1/payments` | Bearer | Transactions (own; admin all) | `?page&per_page`, `?status=`, `?sort=created_at\|amount_npr` → rows + `meta` |
| `GET /api/v1/payments/invoices` | Bearer | Invoices (own; admin all) | `?page&per_page`, `?status=`, `?sort=created_at\|total_npr` → rows + `meta` |

### 6.10 subscriptions

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/subscriptions/plans` | — | Public plans | see §6.5 |
| `POST /api/v1/subscriptions` | Bearer | Subscribe | `{plan_id (id or slug), billing_period (daily\|weekly\|monthly\|yearly)}` → `{subscription (period-correct `ends_at`), plan, invoice (INV-YYYYMMDD-XXXX, due +7d; zero-price plans start `paid`)}` (201) |
| `GET /api/v1/subscriptions/me` | Bearer | Current subscription + plan | → `{subscription\|null, plan\|null}` — expires overdue active subscriptions on read |
| `GET /api/v1/subscriptions` | admin | All subscriptions (paginated) | `?page&per_page`, `?status=active\|expired\|cancelled\|past_due` → rows (joined with `user_email`, `plan_slug`) + `meta` |

### 6.11 admin

| Method & path | Auth | Description | Query / body → response |
|---|---|---|---|
| `GET /api/v1/admin/stats` | admin | Dashboard counters | → `{users, companies, services, documents, transactions, subscriptions, revenue_npr_total (SUM over successful transactions), recent_users[5], recent_documents[5]}` |
| `GET /api/v1/admin/audit-logs` | admin | Audit trail (paginated) | `?page&per_page`, `?entity_type=`, `?action=` → rows (joined `actor_email`) + `meta` |
| `GET /api/v1/admin/settings` | admin | All settings | → `[{key, value, type, description, updated_by, updated_at}]` |
| `PATCH /api/v1/admin/settings/:key` | admin | Upsert a setting | `{value: <any JSON>}` → `{key, value, type, updated_by, updated_at}` — key must match `^[a-z0-9_.-]+$` (≤100); type inferred (`number`/`boolean`/`json`/`string`) |

### 6.12 Audit trail (automatic)

Every **successful mutating (POST/PUT/PATCH/DELETE) authenticated** request under `/api/v1` writes an `audit_logs` row: `action = "METHOD /path"`, entity type/id derived from the path, actor id, IP, user-agent (≤512), request id. Failed mutations and unauthenticated calls are not audited; audit write failures never fail the request.

## 7. curl examples (local runtime on :3001)

```bash
# ── Health (expect: status ok, appliedMigrations 4, tableCount 33) ──
curl -s http://localhost:3001/api/v1/health | jq

# ── Login as the demo customer (dev seed) ──
curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@ekagajsetu.np","password":"Demo@12345"}' | jq
# → data.token — export it:
TOKEN=<paste-token>

# ── Who am I (roles + permissions) ──
curl -s http://localhost:3001/api/v1/auth/me -H "Authorization: Bearer $TOKEN" | jq

# ── Services with filters + sorting (expect meta.total = 22) ──
curl -s 'http://localhost:3001/api/v1/services?category=company&free=0&sort=-popularity&per_page=5' | jq '.meta, .data[0]'

# ── Create a document draft (service by slug) ──
curl -s -X POST http://localhost:3001/api/v1/documents \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"service_id":"company-registration","title":"My registration"}' | jq '.data.id, .data.versions'

# ── Upload an attachment (multipart; note the explicit MIME for curl) ──
curl -s -X POST "http://localhost:3001/api/v1/documents/<DOC_ID>/attachments" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@citizenship.pdf;type=application/pdf" \
  -F "attachment_type=citizenship" | jq

# ── Admin stats (login as admin@ekagajsetu.np first, use its token) ──
curl -s http://localhost:3001/api/v1/admin/stats -H "Authorization: Bearer $ADMIN_TOKEN" | jq

# ── Through the sandbox gateway instead (note the query param) ──
curl -s 'http://<preview-host>/api/v1/health?XTransformPort=3001' | jq
```

## 8. Client integration notes

The bundled frontend client (`src/lib/api/client.ts`) already implements all of this: `/api/v1` base, gateway param injection, Bearer header from `localStorage["ks-api-token"]`, 15 s timeout, envelope parsing into `ApiError{code, status, details}`, and a 401 interceptor (clears the token, dispatches `ks:unauthorized`). Reuse `api.get/post/patch/put/del/upload` rather than calling `fetch` directly.
