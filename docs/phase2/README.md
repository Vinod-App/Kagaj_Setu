# eKagajSetu — Phase 2 Documentation

> Phase 2 delivered complete production-grade authentication and role-based access
> control for eKagajSetu, with the approved Arena AI login, registration and
> dashboard UI preserved 1:1 and connected to the real backend.

## What Phase 2 delivered

| Area | Result |
|---|---|
| User authentication | Registration (email+password **and** passwordless phone-OTP), email verification, mobile OTP verification, login by **email or mobile** + password, login by OTP, logout, logout-all, forgot/reset/change password, session management (list/revoke), sliding session renewal, account suspension |
| Session security | HTTP-only `ks_session` cookie (Secure + SameSite in production), readable `ks_csrf` cookie + `X-CSRF-Token` double-submit, origin/host validation, **zero tokens in localStorage**, per-user session cap (10), PBKDF2-SHA256 password hashing |
| Account types | individual · company · lawyer · consultant · accountant · professional_service — selected during registration onboarding, editable from the profile |
| RBAC | 8 staff roles (super_admin, admin, manager, technician, accountant, document_specialist, support, sub_user) + customer, 68 permissions across 12 modules, role grants ∪ direct user grants − per-user module restrictions, enforced **server-side on every protected route** |
| Sub-user management | Admin can create staff, assign roles/departments/offices, grant individual permissions, restrict modules, activate/deactivate (sessions auto-revoked), reset access (revoke sessions + temp password + forced change), view per-staff activity |
| Account security | Login lockout (5 failures / 15 min → HTTP 423), OTP expiry (5 min) + attempt caps (5), single-use hashed reset/verification tokens, forced password rotation on staff reset, full audit trail, non-enumerating forgot-password, generic credential errors |
| Admin bootstrap | One-time, environment-protected Super Admin setup (`BOOTSTRAP_TOKEN` + `bun run bootstrap`) — **no default admin password exists anywhere**; the endpoint permanently closes once a super_admin exists |
| Dashboards | User/Staff dashboard shows the real logged-in user (name, initials, account type), verification banners, real document/company counts, working logout. Admin panel: permission-filtered navigation, real stats, real users/roles/audit managers, access-denied view for non-staff |
| Verification | 62/62 automated backend scenarios + full browser E2E (login, registration, OTP, verification, admin gating, permissions) |

## Documentation index

| Document | Contents |
|---|---|
| [AUTH.md](AUTH.md) | Every auth flow step-by-step, endpoint reference, cookie/CSRF model, account types, error codes, curl examples |
| [SECURITY.md](SECURITY.md) | Threat-model coverage, RBAC role × permission matrix, sub-user management rules, privilege-escalation guards, audit events, bootstrap procedure, environment variables |

## New database objects (migration 0005)

- `users` rebuilt: `email` now nullable (phone-first accounts), new columns
  `account_type`, `must_change_password`, `password_set_at`
- `verification_tokens` — email verification + password reset (hashed, single-use, expiring)
- `otp_codes` — mobile OTP (hashed, 5-min TTL, attempt-capped)
- `registration_tokens` — phone-OTP → registration continuation (15-min, single-use)
- `login_attempts` — lockout bookkeeping
- `user_permissions` — direct permission grants (custom sub-users)
- `user_module_restrictions` — per-user module deny-list
- RBAC data: 8 staff roles + admin/customer as migration-owned rows, full 68-permission
  catalog, complete role×permission matrix, legacy `staff` role retired

## New API endpoints (all under `/api/v1/auth` and `/api/v1/admin`)

```
POST   /auth/register             POST   /auth/otp/request
POST   /auth/login                POST   /auth/otp/verify
POST   /auth/logout               POST   /auth/forgot-password
POST   /auth/logout-all           POST   /auth/reset-password
GET    /auth/me                   POST   /auth/change-password
PATCH  /auth/me                   GET    /auth/sessions
POST   /auth/verify-email         DELETE /auth/sessions/:id
POST   /auth/resend-verification  POST   /auth/bootstrap
GET    /admin/roles               GET    /admin/permissions
GET    /admin/staff               POST   /admin/staff
GET    /admin/staff/:id           PATCH  /admin/staff/:id
POST   /admin/staff/:id/reset-access
GET    /admin/staff/:id/activity
```

## Local development quick start

```bash
# 1. API worker (migrations + seed run automatically)
cd mini-services/api
cp .env.example .env            # set BOOTSTRAP_TOKEN (openssl rand -base64 32)
bun install && bun run dev      # listens on :3001

# 2. One-time Super Admin bootstrap
BOOTSTRAP_EMAIL=you@example.com bun run bootstrap

# 3. Frontend (Next.js) — from the project root
bun run dev                     # listens on :3000; preview via the gateway on :81

# 4. Regression suite (62 scenarios)
cd mini-services/api && bun scripts/verify-phase2.ts
```

Dev-only affordances (never active when `ENVIRONMENT=production`): the OTP code and
verification/reset tokens are returned in API responses so flows are testable without
an email/SMS provider.

## Verified accounts (development database only)

| Account | Password | Role |
|---|---|---|
| superadmin@ekagajsetu.np | *(generated by bootstrap, printed once)* | super_admin |
| demo@ekagajsetu.np | Demo@12345 | customer (phone 9812345678, OTP-login enabled) |

No other privileged accounts exist. The Phase 1 dev admin/staff seeds were removed
(seed v2) and are deleted from upgraded databases automatically.
