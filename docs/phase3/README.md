# eKagajSetu — Phase 3 Documentation

> Phase 3 made the public portal fully database-driven and added complete CMS
> management, the government office registry and full service-catalogue
> management — with the approved Arena AI design preserved 1:1. No visual
> redesign was performed; bundled static content remains only as the
> first-paint placeholder, silently replaced by live API data.

## Overview

Phase 3 turns every public-facing surface of the platform into data served
from the API: hero, how-it-works steps, the service catalogue, the office
marquee, the new "Popular documents" ranking, testimonials, announcements,
header/footer navigation, footer settings, FAQ/contact and generic CMS pages.
Content operators get a complete CMS (pages with draft/publish flows,
sections, an R2-backed media library, testimonials, navigation, footer/legal
settings, SEO metadata and a contact inbox), and catalogue operators get full
service, office and category management — all bilingual (Nepali/English),
edited per field.

Design preservation is a hard constraint of this phase: the original Arena AI
components and CSS are untouched, every dynamic section keeps its original
markup, and all additions reuse the existing design primitives. Static content
in the bundle now acts as the first paint; live API data replaces it silently
once loaded.

## What's new in Phase 3

### Database — migration `0006_phase3_portal_cms.sql`

- `services` gained `purpose_json`, `eligibility_json`, `attachments_json`,
  `related_json`
- `cms_pages` gained `og_image`, `canonical_url`, `schema_type`
- New tables:
  - `cms_media` — R2-backed media library
  - `testimonials`
  - `contact_messages`
  - `newsletter_subscribers`
  - `cms_nav_items` — navigation items with locations `header`, `footer`,
    `footer-company`, `footer-legal`

### Seed v4 (`src/db/seed-phase3.ts`)

- Government office registry completed to **12 active offices**: OCR/CAMIS,
  IRD, DOI, DoCS, DAO (District Administration Office), District Court, High
  Court, Supreme Court, Ward Office, Municipality, Banks, Other Govt
- Catalogue grown **22 → 31 services** with 9 new: `shareholder-change`,
  `director-change`, `company-amendment`, `company-cancellation`,
  `agm-minutes`, `industry-registration`, `business-registration`,
  `business-agreements`, `other-legal-documents`
- Every service now carries purpose / eligibility / attachments / related
- Home CMS page seeded with hero + how sections
- Header + footer navigation seeded
- 6 testimonials
- Footer settings

### API additions (`mini-services/api/src/routes/`)

**`cms.ts` — full CMS**

- Pages CRUD with `draft` / `published` / `archived` status, publish and
  unpublish actions, draft preview (`?preview=1`, admin-only)
- Section CRUD (POST / PUT upsert / PATCH / DELETE)
- Media library: multipart upload to R2, public streaming
  `GET /cms/media/:id/raw`, alt/purpose editing, delete
- Testimonials CRUD
- Navigation CRUD (per location)
- Site settings (whitelisted keys only)
- Contact form (rate-limited 5/hour/IP) + admin inbox
- Newsletter subscribe

**`services.ts` — catalogue, search, detail, admin**

- Bilingual database search across title, description, office name and
  category label in Nepali and English
- Filters: category, office, free/paid
- Sorting: popularity, price, processing time, title, recently-added
- `?all=1` admin view including inactive services
- Full detail endpoint with resolved related services
- Admin create/update/delete — the update path includes the active toggle
  (publish/unpublish)

**`offices.ts` / `categories.ts`**

- Admin CRUD; delete falls back to deactivation when services still reference
  the record

All admin endpoints use the Phase-2 permission guards
(`cms.create/edit/delete`, `services.create/edit/delete`,
`support.view/edit`) with the super_admin bypass applying as before.

### Frontend (`src/arena/` + `src/lib/api/`)

**Hooks**

- `src/lib/api/hooks.ts`: `useServiceDetail`, `useTestimonials`,
  `useHomeCms` (hero/how/banner/SEO), `useCmsNav`, `useSiteSettings`,
  `usePortalSearch`, `useCmsPage`, `submitContactMessage`,
  `subscribeNewsletter`
- `src/lib/api/admin-hooks.ts`: admin hooks with automatic cache
  invalidation

**Portal (`src/arena/screens/Portal.tsx`, `src/arena/components/chrome.tsx`)**

- Hero + how-it-works steps are CMS-driven (fallback to the bundled
  dictionary)
- New "Popular documents" section ranked from the database
- Testimonials are DB-driven
- Contact form card in the FAQ section (`POST /api/v1/cms/contact`)
- Announcement banner (CMS section `banner`, dismissible)
- Header nav from CMS; footer with about/address/legal/contact from
  settings, offices + link columns from the database, and newsletter
  subscribe hitting the API

**Service detail (`src/arena/screens/ServiceDetail.tsx`)**

- Purpose, eligibility, required attachments, related services and
  per-service FAQs — all from `/api/v1/services/:slug`

**Auth gate**

- Unauthenticated "Generate Document" → modal → login/register with a
  `?next=` parameter preserving the selected service → returns to
  `/app/wizard?svc=<slug>` after login

**New screens**

- `#/search` (`src/arena/screens/Search.tsx`) — database-backed search with
  category/office/free filters and popularity/recently-added sorting
- `#/page/:slug` (`src/arena/screens/PageView.tsx`) — generic CMS page
  viewer; drafts visible only to admins via `?preview=1`

**Admin CMS rebuilt (`src/arena/screens/AdminCms.tsx`)** — 13 blocks: Hero
text, Banners & announcements, Pages, FAQs, Blog posts, Citizen charter,
How-it-works & tutorials, Testimonials, Media library (R2), Navigation,
Footer & legal, SEO metadata, Contact inbox. Nepali and English are edited
independently per field.

**Admin catalogue rebuilt (`src/arena/screens/AdminCatalog.tsx`)** —

- Services tab: full detail editor — slug, category, office, icon,
  titles/description/purpose/eligibility in both languages, free/paid +
  price, processing time, requirements/attachments/steps as bilingual line
  lists, related service slugs, FAQ builder, active toggle, delete
- Offices tab and Categories tab

## Running / verification

```bash
# API must be running on :3001 with a bootstrapped super admin
cd mini-services/api && bun scripts/verify-phase3.ts    # 76 checks
```

In this environment the bootstrapped super admin is
`superadmin@ekagajsetu.np` / `Phase3Admin!2025`.

Type-safety and lint gates:

```bash
cd mini-services/api && bun run typecheck   # API (tsc)
bun run lint                                # Next.js frontend
```

## Development accounts

| Account | Password | Role |
|---|---|---|
| `superadmin@ekagajsetu.np` | `Phase3Admin!2025` (this environment) | super_admin |
| `demo@ekagajsetu.np` | `Demo@12345` | customer |

The super admin was created via the env-protected bootstrap
(`POST /api/v1/auth/bootstrap` with `BOOTSTRAP_TOKEN`). The bootstrap
endpoint is permanently closed once one super admin exists, so no default
admin password exists anywhere in the codebase or seed.

## File map

| File | Change |
|---|---|
| `mini-services/api/src/db/migrations/0006_phase3_portal_cms.sql` | New — Phase 3 tables and columns |
| `mini-services/api/src/db/seed-phase3.ts` | New — seed v4 (offices, catalogue growth, CMS content) |
| `mini-services/api/src/db/seed.ts` | Changed — runs seed v4 (marker-guarded) |
| `mini-services/api/src/routes/cms.ts` | New — full CMS route module |
| `mini-services/api/src/routes/services.ts` | Changed — bilingual search, filters, sorting, detail, admin CRUD |
| `mini-services/api/src/routes/offices.ts` | Changed — admin CRUD with delete→deactivate fallback |
| `mini-services/api/src/routes/categories.ts` | Changed — admin CRUD with delete→deactivate fallback |
| `mini-services/api/src/routes/index.ts` | Changed — mounts `/api/v1/cms` |
| `mini-services/api/scripts/verify-phase3.ts` | New — 76-check verification suite |
| `src/lib/api/hooks.ts` | Changed — portal/CMS public hooks |
| `src/lib/api/admin-hooks.ts` | New — admin hooks with cache invalidation |
| `src/arena/App.tsx` | Changed — routes for `#/search` and `#/page/:slug` |
| `src/arena/screens/Portal.tsx` | Changed — CMS-driven portal sections |
| `src/arena/screens/ServiceDetail.tsx` | Changed — full detail rendering from the API |
| `src/arena/screens/Search.tsx` | New — database-backed search screen |
| `src/arena/screens/PageView.tsx` | New — generic CMS page viewer |
| `src/arena/screens/AdminCms.tsx` | New — rebuilt admin CMS (13 blocks) |
| `src/arena/screens/AdminCatalog.tsx` | New — rebuilt admin catalogue (services/offices/categories) |
| `src/arena/components/chrome.tsx` | Changed — data wiring only (Navbar/Footer) |

## Design preservation note

Zero CSS changes were made in Phase 3. The Arena AI component library
(`src/arena/components/ui.tsx`, `src/arena/components/chrome.tsx`) is
untouched except for data wiring in the Navbar and Footer, and every new
screen or admin block reuses the existing design primitives. Static content
remains in the bundle as the first-paint placeholder, with live API data
replacing it silently — the approved design renders 1:1.
