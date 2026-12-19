# eKagajSetu — Authentication Reference (Phase 2)

## 1. Session model

```
Browser ── cookie ks_session (HttpOnly, SameSite, Secure in prod) ──► API
       ── cookie ks_csrf   (readable by JS, for double-submit)    ──► API
       ── header X-CSRF-Token: <ks_csrf value> on every mutation  ──► API

API clients may instead use:  Authorization: Bearer <token>
```

- The session token is 32 random bytes (base64url), handed to the browser exactly
  once inside an **HttpOnly** cookie. The database stores only `sha256(token)`.
- **Tokens are never stored in or readable from JavaScript** (`document.cookie`
  shows only `ks_csrf`), never in localStorage.
- Cookie attributes (configurable, see [SECURITY.md](SECURITY.md#environment-variables)):
  - `Secure` — automatically on in production, or whenever the request arrived
    over HTTPS (detected via `X-Forwarded-Proto` / `Origin` / `Referer`).
  - `SameSite` — `None` when Secure (iframe/preview friendly), else `Lax`.
  - `Max-Age` — the session TTL (default 168 h).
- Bearer authentication is intended for non-browser API clients and bypasses CSRF
  (an explicit credential, not an ambient one).
- **Sliding renewal**: any authenticated request that passes the session's
  half-life extends `expires_at` by a full TTL (best-effort).
- **Session cap**: 10 concurrent active sessions per user; the oldest is evicted.
- **Suspension/reset effects**: suspending or deleting a user, resetting a staff
  member's access, or completing a password reset revokes every active session
  immediately; password change revokes all *other* sessions.

## 2. Flows

### 2.1 Registration — email + password

```
POST /api/v1/auth/register
{ "email": "a@b.com", "password": "•••", "full_name": "Name",
  "account_type": "individual", "locale": "en" }
→ 201 { user, dev_verification_token? }   + session cookies
```
- Password ≥ 8 chars, PBKDF2-SHA256 (100 000 iterations default).
- Email-verification token created (24 h, single-use, sha256-hashed).
- In development the token is returned as `dev_verification_token` for testing;
  production sends it by email (provider integration is out of Phase 2 scope).

### 2.2 Registration — phone OTP (passwordless)

```
POST /api/v1/auth/otp/request   { "phone": "98XXXXXXXX" }
→ 200 { purpose: "registration", expires_in: 300, dev_otp_code? }

POST /api/v1/auth/otp/verify    { "phone": "98XXXXXXXX", "code": "123456" }
→ 200 { registration_token }              (15 min, single-use)

POST /api/v1/auth/register
{ "phone": "98XXXXXXXX", "registration_token": "…", "full_name": "Name" }
→ 201 { user }  + session cookies          (phone_verified_at set)
```
- The account is created **without a password** (a random unusable secret is
  stored). `password_set_at` stays NULL, which authorizes setting the first
  password via `change-password` without a current password.
- OTP codes: 6 digits, sha256(`phone:code`), 5-minute TTL, max 5 wrong attempts
  per code, a new request supersedes older unconsumed codes.
- OTP request rate limits: 3 per phone / 10 min + the module-wide IP limiter.

### 2.3 Login — identifier + password

```
POST /api/v1/auth/login  { "identifier": "a@b.com | 98XXXXXXXX", "password": "•••" }
→ 200 { user, permissions }  + session cookies
```
- The identifier is detected as email (pattern) or Nepali mobile (normalized —
  `+977`/`977`/leading `0` tolerated, stored as 10 digits).
- **Lockout**: 5 failed attempts within 15 min (per identifier) → `423
  ACCOUNT_LOCKED` with the retry window, even with the correct password.
- Generic `Invalid credentials` error (no user enumeration).
- Suspended/deleted accounts → `403 FORBIDDEN`.

### 2.4 Login — phone OTP

Same as §2.2 first two calls. When the phone belongs to an existing active user,
`purpose` is `login` and a successful verify returns
`{ authenticated: true, user, permissions }` + session cookies (and stamps
`phone_verified_at` if it was NULL).

### 2.5 Email verification

```
POST /api/v1/auth/verify-email        { "token": "…" }   → 200 { verified: true }
POST /api/v1/auth/resend-verification (authenticated)   → 200 { sent, dev_verification_token? }
```
Tokens are single-use and hashed at rest. Resend is limited to 1/minute/account.

### 2.6 Forgot / reset password

```
POST /api/v1/auth/forgot-password  { "identifier": "email|phone" }
→ 200 { message }            (identical response whether or not the account exists)
   development adds dev_reset_token (60 min, single-use)

POST /api/v1/auth/reset-password   { "token": "…", "new_password": "•••" }
→ 200 { reset: true, revoked_sessions: n }     (all sessions revoked)
```

### 2.7 Change password (authenticated)

```
POST /api/v1/auth/change-password
{ "current_password": "…", "new_password": "…" }   → 200 { changed, revoked_other_sessions }
```
- `current_password` is required whenever a password exists
  (`password_set_at` non-NULL). OTP-only accounts set their first password
  without it.
- Other sessions are revoked; the current one survives.

### 2.8 Profile & sessions

```
GET    /auth/me        → { user, roles, permissions, restricted_modules,
                           active_sessions, is_staff }
PATCH  /auth/me        → { full_name?, phone?, locale?, account_type? }
                          (phone change clears phone_verified_at)
GET    /auth/sessions  → [{ id, ip_address, user_agent, created_at,
                           expires_at, current }]
DELETE /auth/sessions/:id → revoke one (owner-checked)
POST   /auth/logout       → revoke current, cookies cleared
POST   /auth/logout-all   → revoke every session, cookies cleared
```

### 2.9 Forced password rotation

Staff created (or reset) by an admin get `must_change_password = 1`. While set,
every API except the allow-list (`change-password`, `me`, `logout`,
`logout-all`, `sessions*`) returns `403 PASSWORD_CHANGE_REQUIRED`.

## 3. CSRF protection

For cookie-authenticated `POST/PUT/PATCH/DELETE` requests:

1. **Double-submit** — the `X-CSRF-Token` header must equal the `ks_csrf` cookie
   (constant-time comparison).
2. **Origin validation** — any `Origin` header must match the request hostname
   (hostname-only comparison: cookies are port-agnostic, so the
   security-equivalent comparison ignores ports; `Host`, `X-Forwarded-Host`
   and the request URL are all accepted as the source of truth).

Bearer requests are exempt (no ambient credential). Unauthenticated mutations
(login/register/otp) are exempt (no session cookie yet) — they carry no ambient
authority to abuse.

## 4. Account types

`individual` · `company` · `lawyer` · `consultant` · `accountant` ·
`professional_service` — chosen during registration (the preserved register
form renders a 6-option picker in the existing design language), stored in
`users.account_type`, editable via `PATCH /auth/me`.

## 5. Error codes (auth)

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHORIZED` | 401 | Missing/invalid session, bad credentials, expired/used token |
| `FORBIDDEN` | 403 | Suspended account, CSRF failure, cross-origin, RBAC denial |
| `ACCOUNT_LOCKED` | 423 | Login lockout (retry window included in the message) |
| `PASSWORD_CHANGE_REQUIRED` | 403 | Forced rotation pending |
| `VALIDATION_ERROR` | 422 | Zod schema violations (details array) |
| `CONFLICT` | 409 | Duplicate email/phone, bootstrap already closed |
| `RATE_LIMITED` | 429 | Rate limit hit (`Retry-After` header) |

## 6. curl examples

```bash
# login (cookie jar)
curl -c jar -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"demo@ekagajsetu.np","password":"Demo@12345"}'

# authenticated request
curl -b jar http://localhost:3001/api/v1/auth/me

# cookie mutation (CSRF header required)
CSRF=$(awk '$6=="ks_csrf" {print $7}' jar)
curl -b jar -X POST http://localhost:3001/api/v1/auth/logout \
  -H "X-CSRF-Token: $CSRF"

# phone OTP login (development returns the code)
curl -s -X POST http://localhost:3001/api/v1/auth/otp/request \
  -H 'Content-Type: application/json' -d '{"phone":"9812345678"}'
```
