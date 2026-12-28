# Google sign-in (OAuth 2.0) setup

## Current production setup (2026-12-28)

The custom domain **`https://ekagajsetu.com`** is live on Cloudflare and
is now the canonical origin for eKagajSetu.

`mini-services/api/wrangler.jsonc` pins the production OAuth values to
that domain:

```jsonc
"GOOGLE_REDIRECT_URI": "https://ekagajsetu.com/api/v1/auth/oauth/google/callback",
"APP_BASE_URL": "https://ekagajsetu.com"
```

This means the "Sign in with Google" button always sends Google the
callback `https://ekagajsetu.com/api/v1/auth/oauth/google/callback`,
regardless of whether the app was opened on the apex domain or on the
`kagaj-setu.online-ear2022.workers.dev` hostname. After sign-in, the
API redirects the browser back to `https://ekagajsetu.com/#/auth?...`.

`CORS_ORIGINS` includes `https://ekagajsetu.com` (and `www`) in both
`mini-services/api/wrangler.jsonc` and `wrangler.containers.jsonc`.
The API still derives origins from the request when these vars are not
set (local dev, tests, preview deployments).

The OAuth flow itself is unchanged and already hardened:

- Authorization Code + PKCE (S256), state stored hashed in D1 and
  single-use with a 10-minute expiry.
- Only verified Google emails can create/link accounts.
- The callback issues a 2-minute single-use exchange code; the frontend
  exchanges it same-origin for the HTTP-only `ks_session` cookie.
- The client secret lives only in Cloudflare as
  `GOOGLE_CLIENT_SECRET` (`wrangler secret put GOOGLE_CLIENT_SECRET`),
  never in git.

## Remaining manual step (Google Cloud Console)

The live API already emits the correct redirect URI, but Google rejects
the request with **`Error 400: redirect_uri_mismatch`** until that URI
is registered on the OAuth client. This is configured only in Google
Cloud Console and cannot be changed from the codebase, Cloudflare, or
this repo.

1. Open <https://console.cloud.google.com/apis/credentials> with the
   account that owns the OAuth client
   (`411608071617-g6jlj8ttbl3382mkf67fbv4lhi9b4qkd.apps.googleusercontent.com`).
2. Under **OAuth 2.0 Client IDs**, open the *Web application* client
   used by eKagajSetu.
3. **Authorized redirect URIs** → add:
   - `https://ekagajsetu.com/api/v1/auth/oauth/google/callback` ← required
   - `http://localhost:3001/api/v1/auth/oauth/google/callback` ← local dev
   - (optional) `https://kagaj-setu.online-ear2022.workers.dev/api/v1/auth/oauth/google/callback`
4. **Authorized JavaScript origins** → add:
   - `https://ekagajsetu.com`
   - `http://localhost:3000`
   - (optional) `https://kagaj-setu.online-ear2022.workers.dev`
5. **Save**. Google can take a few minutes to propagate the change.
6. Retry Google sign-in from `https://ekagajsetu.com`.

## Verification (no browser needed)

The start endpoint must redirect to Google with the apex callback:

```bash
curl -s -o /dev/null -w "%{redirect_url}" \
  https://ekagajsetu.com/api/v1/auth/oauth/google/start
```

Expected `redirect_uri` parameter:
`https://ekagajsetu.com/api/v1/auth/oauth/google/callback`

To confirm Google accepts the URI (after step 5), follow the redirect.
A working configuration shows Google's account chooser; a missing
registration returns `redirect_uri_mismatch`:

```bash
LOC=$(curl -s -o /dev/null -w "%{redirect_url}" \
  https://ekagajsetu.com/api/v1/auth/oauth/google/start)
curl -sL "$LOC" | grep -o "redirect_uri_mismatch" || echo "redirect URI accepted"
```

The callback route itself is live (without a code it redirects back to
the login screen with an error notice):

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}" \
  https://ekagajsetu.com/api/v1/auth/oauth/google/callback
# 302 → https://ekagajsetu.com/#/auth?oauth_error=Missing%20OAuth%20response…
```

## Deployment note

`mini-services/api/wrangler.jsonc` was updated with the pinned
`GOOGLE_REDIRECT_URI` / `APP_BASE_URL`; pushing to `main` runs
`.github/workflows/deploy-api.yml` to deploy the API worker. The live
worker already derives the same apex callback from the request origin,
so Google sign-in will start working as soon as the redirect URI is
saved in Google Cloud Console.
