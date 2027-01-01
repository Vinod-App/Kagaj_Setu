# Search Console & Bing Webmaster verification — eKagajSetu

Target production origin: **https://ekagajsetu.com**

## Current code-side SEO status (updated 2027-01-01)

- **Canonical policy:** every public page emits a self-referencing absolute
  HTTPS canonical (`https://ekagajsetu.com/...`). Service pages canonise to
  themselves, never to the homepage. The Nepali version (`?lang=ne`) is a
  distinct, server-rendered language variant with its own self-canonical and
  reciprocal `hreflang` (`en-NP`, `ne-NP`, `x-default`).
- **Server-rendered content:** `/`, `/service/<slug>` and `/page/<slug>` return
  real HTML (H1, descriptions, requirements, steps, FAQs, internal links,
  JSON-LD) before hydration; the existing app still hydrates over it so
  login/wizard/dashboard behaviour is unchanged. Unknown/inactive slugs return
  HTTP 404 with `noindex`.
- **Sitemap:** `https://ekagajsetu.com/sitemap.xml` lists one canonical URL per
  public page (homepage, all active services, published CMS pages). It does not
  list `?lang=ne` duplicates as separate `<loc>` entries; the Nepali URL is
  declared through `xhtml:link` hreflang alternates. `lastmod` comes from the
  content's real `updated_at` value and is omitted when unknown (never request
  time). Private app/auth/admin/API/search/preview URLs are excluded.
- **robots.txt:** allows public pages and static assets, disallows private areas
  (`/admin/`, `/dashboard/`, `/api/`, `/account/`, `/app/`, `/auth/`,
  `/mobile/`, `/search`, `/*?preview=1`) and points to the sitemap.
- **Origin canonicalisation:** the web Worker redirects plain HTTP and `www.`
  hosts to `https://ekagajsetu.com` (301) before serving content/API.
- **Structured data:** Organization + WebSite globally; home page
  WebPage/BreadcrumbList/SoftwareApplication/Service/FAQPage; service pages
  WebPage/BreadcrumbList/Service/FAQPage; CMS pages WebPage/AboutPage/
  ContactPage-style WebPage + BreadcrumbList (+ FAQPage where FAQ sections
  exist). Only facts present in product data are emitted — no ratings, reviews
  or invented business details.
- **Hash routes:** legacy public hash URLs (`#/service/...`, `#/page/...`) are
  redirected to their clean paths. Private screens stay hash-routed and switch
  to `noindex, nofollow`.

> **What this file cannot confirm:** whether Google has indexed any URL and
> whether the “Alternate page with proper canonical tag” report is clear.
> Those require access to the live Google Search Console property. Do not claim
> indexed/ranked status until verified there.

## 1. Verify the origin and redirects

Run after deployment:

```bash
curl -I http://ekagajsetu.com/            # expect 301 -> https://ekagajsetu.com/
curl -I https://www.ekagajsetu.com/       # expect 301 -> https://ekagajsetu.com/ (DNS must resolve first)
curl -I https://ekagajsetu.com/           # expect 200 + HSTS/CSP + canonical https://ekagajsetu.com
curl -s https://ekagajsetu.com/robots.txt
curl -s https://ekagajsetu.com/sitemap.xml
```

`www.ekagajsetu.com` must have a proxied DNS record attached to the `kagaj-setu`
Worker for the Worker-level `www` redirect to run. If only the apex is attached,
add the `www` custom domain/route in Cloudflare.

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

## 4. Submit sitemap and request validation

1. In Search Console → **Sitemaps** → enter `sitemap.xml` →
   `https://ekagajsetu.com/sitemap.xml` → **Submit**.
2. Expected sitemap contents (single canonical URL per page; `en-NP` / `ne-NP`
   / `x-default` hreflang alternates attached to each entry):
   - `https://ekagajsetu.com/` (home)
   - `https://ekagajsetu.com/service/<slug>` for every active service
     (e.g. `/service/company-registration`, `/service/share-transfer`)
   - `https://ekagajsetu.com/page/<slug>` for every published CMS page
     (`about`, `blog`, `careers`, `partners`, `press`, `terms`, `privacy`,
     `refund`, `data`, `support`, `citizen-charter`, `faq`)
3. For the existing **“Alternate page with proper canonical tag”** issue:
   open **Indexing → Pages → Why pages aren't indexed → Alternate page with
   proper canonical tag**, click **Validate fix**, then use **URL Inspection**
   on a representative service URL (e.g. `https://ekagajsetu.com/service/company-registration`)
   and the homepage. Request indexing only for canonical URLs.
4. Check that `/service/<slug>?lang=ne` reports “Alternate page with proper
   canonical tag” or is indexed as the Nepali alternate — it should never be
   reported as a duplicate of the English URL or canonicalised to the homepage.
5. Re-check **Pages** and **Sitemaps** after Google recrawls (days to weeks).

## 5. How to export Search Console evidence (when you have access)

If you need to attach GSC data to this project or send it for review:

1. **Performance report:** Search Console → **Performance** → set date range
   (e.g. last 3 months) → **Export** (top-right) → **Download CSV** /
   **Download Excel** / **Google Sheets**.
2. **Page indexing report:** **Indexing → Pages** → open the issue group
   (e.g. “Alternate page with proper canonical tag”) → **Export** table.
3. **URL Inspection:** inspect a URL → **Export** or take a screenshot of the
   “Page indexing” / “Canonical” / “Crawled as” details.
4. **Sitemaps:** **Indexing → Sitemaps** → screenshot or export the submitted
   sitemap status.
5. Save exports under `docs/` (or share them) with the export date. Do not
   paste private user data; Search Console query exports are aggregate only.

Useful Google references for validating fixes:
- Canonical URLs: <https://developers.google.com/search/docs/crawling-indexing/canonicalization>
- Sitemaps hreflang: <https://developers.google.com/search/docs/specialty/international/localized-versions#sitemap>
- FAQ / structured data: <https://developers.google.com/search/docs/appearance/structured-data>

## 6. What was NOT done (needs account/DNS/Search Console access)

- No Search Console property was accessed, inspected or exported during the
  code work; the issue status is **unverified** until the owner checks GSC.
- Search Console property verification, sitemap submission, “Validate fix” and
  indexing requests require the owner's Google account.
- Bing Webmaster verification requires the owner's account.
- DNS records / custom domain / TLS attachment for `ekagajsetu.com` and
  `www.ekagajsetu.com` are managed in Cloudflare by the account owner.

Do not claim that pages are indexed/ranked or that the GSC issue is resolved
without the corresponding Search Console confirmation.
