# eKagajSetu — Security & RBAC Reference (Phase 2)

## 1. Requirement → control mapping

| Requirement | Control |
|---|---|
| Secure password hashing | PBKDF2-SHA256, 16-byte random salt, 100 000 iterations (configurable), constant-time verification |
| HTTP-only cookies, no localStorage tokens | `ks_session` HttpOnly cookie; verified in-browser (`document.cookie` exposes only `ks_csrf`) |
| SameSite / Secure / CSRF | SameSite auto (None+Secure in prod/HTTPS, Lax otherwise) + double-submit CSRF header + origin/hostname validation |
| Login attempt limits | 5 failures / 15 min per identifier → HTTP 423 lockout; every attempt recorded in `login_attempts` |
| Rate limiting | `/auth/*` module limiter (default 30 req/min/IP, `AUTH_RATE_LIMIT_PER_MIN`), OTP 3/phone/10 min, forgot-password 5/identifier/hour, verification resend 1/min/account, bootstrap 5/min/IP via module limiter |
| OTP expiration | 5-minute TTL, hashed at rest, 5-attempt cap, single-use, superseded by newer requests |
| Secure password reset tokens | 32-byte random, sha256-hashed at rest, 60-minute TTL, single-use, all sessions revoked on use |
| Session expiration | TTL (default 168 h) enforced in SQL (`expires_at > now`), sliding renewal, 10-session cap |
| Logout from all sessions | `POST /auth/logout-all` (also fired automatically by suspension, deletion, reset-access, password reset) |
| Account verification | Email tokens (24 h) + phone OTP (5 min), both single-use + hashed |
| Account suspension | `status='suspended'` blocks login and every authenticated request; sessions revoked instantly |
| Audit logging | Every auth event, staff change, and authenticated mutation written to `audit_logs` (see §5) |
| Secure error handling | Generic credential errors, non-enumerating forgot-password, no stack traces in responses |
| Server-side permission checks | `requirePermission(slug)` middleware on every protected route (§3); frontend menu hiding is cosmetic only |
| No hardcoded admin password | No privileged seed accounts; bootstrap requires an env secret and permanently closes after first use |

## 2. Roles

| Role | slug | Authority |
|---|---|---|
| Super Admin | `super_admin` | Complete system authority (bypasses all permission checks; only role that can manage super_admins) |
| Admin | `admin` | Manages application operations (all 68 permissions) |
| Manager | `manager` | Manages assigned departments and services |
| Technician | `technician` | Handles assigned document and service operations |
| Accountant | `accountant` | Payments, invoices and financial reports |
| Document Specialist | `document_specialist` | Document templates and document processing |
| Support | `support` | User support and tickets |
| Custom Sub-user | `sub_user` | No role grants — individually assigned permissions only |
| Customer | `customer` | Owns their own data; no admin permissions |

## 3. Permission model

```
effective_permission(user, "module.action")
  = true   if user has role super_admin
  = false  if module ∈ user.restrictedModules      (deny-list wins)
  = true   if "module.action" ∈ role grants (user_roles × role_permissions)
            ∪ direct grants (user_permissions)
  = false  otherwise
```

- 12 modules: dashboard, services, templates, documents, users, roles, billing,
  payments, cms, support, audit, settings — × actions view/create/edit/delete/
  export/approve = **68 permissions** (migration-owned catalog).
- All effective grants + restrictions are **preloaded onto the authenticated
  user at session-load time**, so every check is a single in-memory comparison
  — no route can "forget" to query permissions.
- Route guards (examples): `/users` → `users.view`/`users.edit`; `/admin/stats`
  → `dashboard.view`; `/admin/audit-logs` → `audit.view`; `/admin/settings` →
  `settings.view`/`settings.edit`; staff management → `users.*` + `roles.edit`;
  cross-user record visibility (companies/documents/payments/processes) →
  `super_admin` or `users.view`.

### Role × permission matrix (seeded by migration 0005)

| Role | Permissions (counts) |
|---|---|
| super_admin | all 68 |
| admin | all 68 |
| manager | 22 — every module.view; services/templates/documents/cms create+edit; documents export+approve |
| technician | 7 — dashboard/services/templates view; documents view/create/edit/export |
| accountant | 9 — dashboard/users/audit view; billing view/export; payments view/create/edit/export |
| document_specialist | 15 — dashboard/services view; templates & documents full pipeline (view/create/edit/approve/export); cms view/create/edit |
| support | 5 — dashboard/users view; support view/create/edit |
| sub_user | 0 (individual grants only) |
| customer | 0 |

## 4. Sub-user management & escalation guards

Admin capabilities (`/admin/staff*`): create staff, assign roles, assign
department/designation/office, grant individual permissions, restrict modules,
activate/deactivate, reset access (revoke sessions + temp password + forced
rotation), view per-staff activity.

Anti-escalation rules (server-enforced):

1. Only a **super_admin** can create, assign, or modify the `super_admin` role.
2. Non-super admins **cannot grant a permission they do not hold themselves**.
3. Non-super admins cannot assign `admin` unless they hold it.
4. Nobody can change their **own** roles, permissions, restrictions or status.
5. **super_admin accounts are untouchable** by non-super admins (including
   suspension via `/users/:id`).
6. Deactivating/suspending any account revokes all its sessions immediately.
7. `reset-access` revokes sessions and (optionally) issues a temporary password
   with `must_change_password=1` — which then blocks every API except the
   password-change allow-list.

## 5. Audit events

Every row carries actor, IP, user-agent, request id and structured context.
Named events written by Phase 2 (in addition to the Phase 1 method+path trail):

`auth.bootstrap` · `auth.register` · `auth.login.success` · `auth.login.failed`
· `auth.login.locked` · `auth.logout` · `auth.logout_all` ·
`auth.otp_requested` · `auth.otp_verified` · `auth.email_verified` ·
`auth.verification_resent` · `auth.password_reset_requested` ·
`auth.password_reset` · `auth.password_change` · `auth.profile_update` ·
`auth.session_revoked` · `staff.created` · `staff.updated` ·
`staff.access_reset` · `user.updated`

Query via `GET /admin/audit-logs` (filter by `action`, `entity_type`,
`actor_user_id`) or per-staff via `GET /admin/staff/:id/activity`.

## 6. Initial Super Admin bootstrap

```bash
cd mini-services/api
# .env:  BOOTSTRAP_TOKEN=$(openssl rand -base64 32)
BOOTSTRAP_EMAIL=ops@ekagajsetu.np bun run bootstrap
# → password generated & printed once (or provide BOOTSTRAP_PASSWORD)
```

Server-side guarantees (`POST /auth/bootstrap`):

1. Requires `BOOTSTRAP_TOKEN` to be set in the API environment and a
   constant-time match with the request. While unset, the endpoint is disabled.
2. Works **only while zero super_admin accounts exist**; afterwards it returns
   `409 CONFLICT` forever.
3. The created account starts email-verified with `password_set_at` stamped.
4. The event `auth.bootstrap` (actor_type `system`) is audit-logged, including
   denied attempts (`auth.bootstrap.denied`).

Production (Cloudflare): `wrangler secret put BOOTSTRAP_TOKEN` — never a
plaintext var (see `wrangler.jsonc`).

## 7. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `BOOTSTRAP_TOKEN` | *(unset)* | One-time Super Admin bootstrap secret |
| `SESSION_TTL_HOURS` | `168` | Session lifetime |
| `PBKDF2_ITERATIONS` | `100000` | Password hashing cost |
| `OTP_TTL_SECONDS` | `300` | Mobile OTP lifetime |
| `OTP_MAX_ATTEMPTS` | `5` | Wrong-OTP attempts per code |
| `LOGIN_MAX_FAILURES` | `5` | Failures before lockout |
| `LOGIN_LOCKOUT_MINUTES` | `15` | Lockout window |
| `PASSWORD_RESET_TTL_MINUTES` | `60` | Reset token lifetime |
| `MAX_SESSIONS_PER_USER` | `10` | Concurrent session cap |
| `COOKIE_SECURE` | `auto` | `auto`/`true`/`false` Secure attribute |
| `COOKIE_SAMESITE` | `auto` | `auto` (None when Secure, else Lax)/`Lax`/`None`/`Strict` |
| `AUTH_RATE_LIMIT_PER_MIN` | `30` | Auth module requests/min/IP (raise for automated runs) |

## 8. Production hardening checklist

- [ ] `ENVIRONMENT=production` (disables dev token/OTP disclosure and the seed)
- [ ] `wrangler secret put BOOTSTRAP_TOKEN`; run bootstrap once; verify 409 afterwards
- [ ] Real email + SMS providers wired to the verification/OTP/notification
      send points (single integration seam, currently dev-inline)
- [ ] `COOKIE_SECURE=true`, `COOKIE_SAMESITE=None`, HTTPS everywhere
- [ ] Consider a Durable-Object-backed rate limiter for multi-isolate deploys
      (the current limiter is per-isolate — fine for single-worker Phase 2)
- [ ] Review audit retention/archival policy for `audit_logs`
