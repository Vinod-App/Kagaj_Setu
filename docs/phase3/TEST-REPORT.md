# Phase 3 Feature Test Report — Dynamic Public Portal, Government Services and CMS

## 1. Test environment

| Component | Detail |
|---|---|
| Frontend | Next.js 16 dev server on `:3000` (`bun run dev`) |
| API | eKagajSetu API (Hono, `bun --hot`) on `:3001` |
| Database | SQLite (D1-compatible local adapter) at `mini-services/api/data/kagazsetu.db` |
| Object storage | R2 local filesystem adapter at `mini-services/api/data/r2` |
| Gateway | Sandbox gateway on `:81` (XTransformPort routing) |
| Migrations | 0001–0006 applied (6 total) |
| Seed | v4 (`seed-phase3.ts`): 12 offices, 31 services, CMS home + navigation, 6 testimonials, footer settings |
| Test accounts | super admin `superadmin@ekagajsetu.np` (bootstrap-created); customer `demo@ekagajsetu.np` |

## 2. API feature matrix — automated suite

Suite: `bun scripts/verify-phase3.ts` (run from `mini-services/api` against
the dev API on `:3001`).

**RESULT: 76 / 76 passed** (final clean run).

Note on an intermediate run: one earlier execution showed a 429 on the
contact-validation check because the per-IP rate limit (5/hour) had been
exhausted by repeated suite runs plus browser tests — the limiter working as
designed. A fresh API process passes 76/76.

| # | Check group | Checks | Coverage |
|---|---|---|---|
| 0–1 | Session + health | 2 | Super admin login with session + CSRF cookies; 6 migrations applied |
| 2 | Government office registry | 6 | 12 active offices incl. all 12 required by spec; admin add/edit/delete; anonymous rejected 401 |
| 3 | Service catalogue | 9 | 31 services; detail carries purpose/eligibility/attachments; related services resolved (3); admin create with full detail; deactivate hides from public; `?all=1` admin view includes inactive; delete |
| 4 | Search | 6 | Nepali query "कम्पनी" 15 hits; English "court" 5 hits; office-name search "Inland" 2 hits; category + free filter; popularity sort descending; recently-added sort surfaces the 9 new services |
| 5 | CMS pages | 10 | Draft create; draft 404 for public; admin preview via `?preview=1`; preview denied for anonymous; section upsert; publish with SEO; published page public; section delete; page delete; home deletion forbidden 403 |
| 6 | Hero / banner | 7 | Hero + how sections seeded; hero edit; edit publicly visible; restore; banner set; banner publicly visible; banner removed |
| 7 | FAQ / blog sections | 7 | Seeded FAQ sections ≥ 5; add entry; deactivate hides from public; delete; blog post section create; delete |
| 8 | Testimonials | 5 | 6 public; create; deactivate hides; delete |
| 9 | Media / R2 | 6 | PNG upload to R2 (byte-exact size); public streaming with correct content-type + byte-exact body; library listing; metadata update; delete removes from R2 + registry; deleted object returns 404 |
| 10 | Navigation | 5 | Header nav 7 items; add; deactivate hides; delete |
| 11 | Settings | 3 | Public footer keys; admin update; restore |
| 12 | Contact + newsletter | 6 | Public submit; validation rejects junk 422; admin inbox lists; mark resolved; subscribe; duplicate idempotent |
| 13 | RBAC | 4 | Customer login; customer 403 on CMS pages; 403 on offices; 403 on service edits |
| | **Total** | **76** | **76 / 76 passed** |

## 3. Browser E2E verification

Tooling: agent-browser + sandbox gateway on `:81`.

| Scenario | Result |
|---|---|
| Portal renders database content: 31 service cards, 24 office marquee cards (12 offices doubled), 6 popular-document cards ranked by generated count, DB testimonials, CMS hero headline | PASS |
| Service detail (`shareholder-change`): purpose, eligibility, 4 required attachments, per-service FAQ, 3 related services rendered from `/api/v1/services/:slug` | PASS |
| Auth gate: logged-out visitor clicks Generate → login modal states the visitor returns to this service → "Create a free account" navigates to `/auth?mode=register&next=%2Fapp%2Fwizard%3Fsvc%3Dshareholder-change` → after registration lands exactly on `#/app/wizard?svc=shareholder-change` | PASS |
| Admin CMS → public propagation: edited hero headline via Admin → CMS → saved → public portal `h1` showed the new text immediately → original text restored afterwards (verified in API too) | PASS |
| Media upload → R2 render: uploaded a PNG through the admin media library → stored at `data/r2/cms/<id>-p3-banner.png` (123 bytes, byte-exact) → `<img>` rendered publicly via `/api/v1/cms/media/:id/raw` with `naturalWidth > 0` → delete removed both registry row and R2 object | PASS |
| Search screen (`#/search?q=कम्पनी`): 15 results; office filter (IRD → 0 results, matching the API — correct combination behaviour); filter cleared → 15 again; Free-only toggle → 4 results all badged FREE | PASS |
| Contact form: submitted from the portal UI → success toast → message appeared in the admin inbox with status "new" → marked resolved | PASS |
| Newsletter: footer subscribe → API stored the subscriber → toast shown; duplicate idempotent | PASS |
| Mobile responsiveness (390×844): no horizontal overflow; hamburger menu opens with CMS-driven nav links + register CTA | PASS |
| Dark/light theme toggle works (`data-theme` attribute flips) | PASS |
| Console/dev-log: zero runtime errors, zero hydration errors across all visited screens | PASS |
| Visual verification (VLM screenshot review): hero, popular documents row, service detail two-column layout all render cleanly with no breakage; the only noted overlays (floating SCREENS prototype dock, intentionally stacked hero cards, number badges) are original Arena design elements, unchanged | PASS |

## 4. Lint / typecheck

| Gate | Result |
|---|---|
| Next.js `bun run lint` | 0 errors (2 pre-existing warnings unrelated to Phase 3: `pages/_document` font warning, one stale `eslint-disable` in `ui.tsx`) |
| `tsc --noEmit` on `src/` | Clean |
| API `bun run typecheck` | Clean |

## 5. Known notes / deviations

- The CMS contact endpoint is rate-limited 5/hour/IP (spec: account
  security), so repeated automated submissions eventually 429 — by design.
- On short pages the area below the footer shows the ambient background
  layer; this is the original approved Arena layout (the wrapper's ambient
  grid extends to `min-h-screen`) and was intentionally not altered to
  preserve the design.
- The prototype "SCREENS" dock remains visible on desktop (original design
  element).
- Blog "All posts" and demo-video buttons remain prototype toasts (out of
  Phase 3 scope).
- Bilingual copy for portal chrome uses the `arena` `p()` helper exactly as
  the original code does (a few headings render Nepali-first by original
  design).

## 6. Conclusion

All Phase 3 requirements are implemented and verified: dynamic portal
sections, the government office registry (12 offices + admin management), the
31-service catalogue with the full detail field set, complete CMS (pages,
sections, media/R2, navigation, footer, SEO, publish flows, bilingual
editing, preview), database-backed bilingual search with filters and sorting,
and the authentication gate with service preservation. The design is
preserved 1:1.
