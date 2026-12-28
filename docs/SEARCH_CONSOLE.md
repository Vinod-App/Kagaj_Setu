# Search Console & Bing Webmaster verification — eKagajSetu

Target production origin: **https://ekagajsetu.com**
Code-side SEO is already deployed (metadata, canonical, hreflang, Open Graph,
Twitter card, JSON-LD `@graph`, `robots.txt`, `sitemap.xml`, OG image).

> **Current DNS status (verified 2026-12-22):** `ekagajsetu.com` and
> `www.ekagajsetu.com` return NXDOMAIN — the domain is not registered/delegated
> yet, and the Cloudflare account (`Online.ear2022@gmail.com's Account`) only
> holds the zone `blcorporatehouse.com.np`. The live deployment is reachable at
> `https://kagaj-setu.online-ear2022.workers.dev` (web) and
> `https://kagazsetu-api.online-ear2022.workers.dev` (API). Google Search
> Console property verification for `ekagajsetu.com` cannot complete until the
> domain exists and resolves to the web Worker.

## 1. Make `ekagajsetu.com` resolve (required first)

1. Register/transfer `ekagajsetu.com` and add it as a zone in the Cloudflare
   account that owns Workers `kagaj-setu` and `kagazsetu-api`.
2. Attach the custom domain `ekagajsetu.com` (and `www.ekagajsetu.com`) to the
   **web Worker** `kagaj-setu` (Workers & Pages → kagaj-setu → Settings →
   Domains & Routes → Add Custom Domain). The web Worker proxies `/api/*` to the
   API Worker `kagazsetu-api` through the `API` service binding, so no separate
   API DNS record is needed.
3. Verify TLS is active and `https://ekagajsetu.com/` returns 200 with the
   `Strict-Transport-Security`, `Content-Security-Policy` and canonical
   `https://ekagajsetu.com/` tags.
4. Canonicalisation: `https://ekagajsetu.com` is canonical in metadata,
   `sitemap.xml`, `robots.txt` and JSON-LD. Ensure `www` redirects to the apex
   (Cloudflare Redirect Rule or Worker) and HTTP redirects to HTTPS (Always Use
   HTTPS / HSTS is already sent).

## 2. Google Search Console — Domain property (DNS TXT, recommended)

1. Go to <https://search.google.com/search-console> → **Add property** →
   **Domain** → enter `ekagajsetu.com`.
2. Google shows a TXT value `google-site-verification=<token>`.
3. In Cloudflare DNS for `ekagajsetu.com`, add:
   - Type: `TXT`
   - Name: `@`
   - Content: `google-site-verification=<token>`
   - TTL: Auto
4. Wait for DNS propagation, then click **Verify** in Search Console.
5. Property covers `https://ekagajsetu.com`, `https://www.ekagajsetu.com`,
   HTTP/HTTPS and subdomains.

## 3. HTML meta-tag verification (alternative, no code change needed)

The root layout renders `<meta name="google-site-verification">` from a build
environment variable:

1. In Search Console choose **URL prefix** property `https://ekagajsetu.com/`
   → **HTML tag** → copy the `content="..."` token.
2. In GitHub → repository **Settings → Secrets and variables → Actions →
   Variables**, add `GOOGLE_SITE_VERIFICATION` = the token (this is public, not
   a secret). Optional: `BING_SITE_VERIFICATION` for Bing Webmaster Tools.
3. Re-run **Actions → Deploy Web (Cloudflare Workers via OpenNext)** (or push any
   change under `src/`, `public/` or `next.config.ts`). The build maps the
   variable to `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` and Next emits the meta
   tag on `/`.
4. Return to Search Console and click **Verify**.

Manual alternative: put the downloaded `google<hash>.html` file in `public/`
and redeploy (served at `https://ekagajsetu.com/google<hash>.html`).

## 4. Submit sitemap and request indexing

1. In Search Console → **Sitemaps** → enter `sitemap.xml` →
   `https://ekagajsetu.com/sitemap.xml` → **Submit**.
2. Expected sitemap entries (each also listed with `?lang=ne` and
   `hreflang` alternates for `en-NP` / `ne-NP`):
   - `https://ekagajsetu.com/` (home)
   - `https://ekagajsetu.com/service/<slug>` for every active service
     (e.g. `/service/company-registration`, `/service/share-transfer`)
   - `https://ekagajsetu.com/page/<slug>` for every published CMS page
     (`about`, `blog`, `careers`, `partners`, `press`, `terms`, `privacy`,
     `refund`, `data`, `support`, `citizen-charter`, `faq`)
3. Use **URL Inspection** → `https://ekagajsetu.com/` → **Request indexing**.
4. Check **Pages** report after a few days; confirm the public service and
   topic pages are indexed. Private areas (`/admin/`, `/app/`, `/auth/`,
   `/account/`, `/mobile/`) are excluded from the sitemap and set
   `noindex, nofollow`; `robots.txt` also disallows `/admin/`,
   `/dashboard/`, `/api/`, `/account/`, `/app/`, `/auth/`.
5. Optional: add the same domain in **Bing Webmaster Tools** (import from
   Google Search Console is supported) and submit the sitemap.

## 5. Brand / indexing notes (web search results, 2026-12-22)

Searches for `"ekagajsetu"`, `"eKagajSetu"`, `"ekagajsetu.com"` and
`site:ekagajsetu.com` returned **no pages from ekagajsetu.com** (site not
indexed; domain has no DNS record). Results are dominated by:

- **ekagaj.com** — unrelated Nepali news portal ("ekagaj" = "one paper").
  This is the main brand-confusion source; always use the full "eKagajSetu /
  कागज सेतु / ekagajsetu.com" name in titles, copy and backlinks.
- **ekagajpatra.com** — a related legal-tech brand in Nepal (also strong
  confusion risk; distinct spelling).
- **kagajsetu.com** ("Launching soon") and **kagazsetu.com** (Indian Android
  app) — similar names with different `.com` domains.
- Indonesian gambling results for "ekajitu" appear on some queries — unrelated.

Recommended after go-live: publish the site, submit the sitemap, build
authoritative profiles linking to `https://ekagajsetu.com` (LinkedIn/Facebook
page, GitHub org, Crunchbase/local directories) with consistent
Organization name "eKagajSetu" + alternateName "कागज सेतु", and monitor Search
Console brand queries.

## 6. What was NOT done (needs account/DNS access)

- Domain registration / DNS zone creation / Workers custom domain attachment.
- Search Console property creation, DNS TXT or HTML-tag verification, sitemap
  submission, URL indexing request.
- Bing Webmaster verification.

These require the owner's Cloudflare DNS zone and Google account and must not
be claimed as complete until the domain resolves and Search Console shows
"Ownership verified".
