# Phase 4 — Feature Test Report

Sandbox: 2026-11-18 (BS २०८३ मंसिर २) · API `:3001` (Hono/Bun) · Web `:3000` (Next.js 16) ·
Gateway `:81` · DB SQLite (D1-compatible) · Storage R2-adapter filesystem.

> **Verification standard applied:** files were not just produced — every PDF
> was text-extracted (pypdf), every DOCX was unzipped AND opened through
> LibreOffice headless (round-trip to PDF), and key pages were rendered to
> PNG and inspected by a vision model for glyph quality.

## A. All 11 required documents — generated & verified

| # | Template | Doc number (live) | PDF | DOCX | Pages | pypdf Nepali | LibreOffice open |
|---|----------|------------------|-----|------|-------|--------------|------------------|
| 1 | Company Registration | OCR/2083-84/REG/0006 | 44 KB | 13 KB | 2 | ✔ | ✔ |
| 2 | Memorandum of Association | OCR/2083-84/MOA/0001 | 46 KB | 12 KB | 2 | ✔ | ✔ |
| 3 | Articles of Association | OCR/2083-84/AOA/0001 | 41 KB | 12 KB | 2 | ✔ | ✔ |
| 4 | Address Change | OCR/2083-84/ADDR/0002 | 40 KB | 12 KB | 1 | ✔ | ✔ |
| 5 | Share Transfer Deed | OCR/2083-84/TRF/0006 | 46 KB | 12 KB | 1 | ✔ | ✔ |
| 6 | Capital Increase | OCR/2083-84/CAP/0004 | 41 KB | 12 KB | 2 | ✔ | ✔ |
| 7 | Liquidation | OCR/2083-84/LIQ/0004 | 45 KB | 12 KB | 2 | ✔ | ✔ |
| 8 | General Application | KS/2083-84/GEN/0002 | 36 KB | 12 KB | 1 | ✔ | ✔ |
| 9 | AGM Minutes | AGM/2083-84/0001 | 38 KB | 12 KB | 1 | ✔ | ✔ |
| 10 | House Rent Agreement | KS/2083-84/RENT/0002 | 48 KB | 12 KB | 1 | ✔ | ✔ |
| 11 | Court Application | CRT/2083-84/0003 | 39 KB | 12 KB | 2 | ✔ | ✔ |

**Nepali rendering (vision-verified)** — across company registration (2 pp),
MOA (2 pp), house rent, court application, address change:
- Conjuncts/matras (क्ष, त्र, स्व, र्त, ों…) shaped correctly; **no tofu, no
  question marks, no broken glyphs**.
- Bordered tables render with shaded जम्मा total rows (शेयरधनी table totals
  ६००+४०० → १००₀ verified numerically).
- Dotted signature lines, witness blocks, declaration boxes, dashed red
  disclaimers all present.
- **Nepali page numbers** in the PDF footer: पृष्ठ १ / २.
- 6 of 11 documents exercise multi-page layout (`pageBreak` + WeasyPrint
  pagination).

**DOCX (Word compatibility)** — every file unzips with Devanagari Unicode in
`document.xml`, bordered tables, dotted signature borders, footer `PAGE`
fields; **all 11 round-trip through LibreOffice** (headless convert) with
Nepali intact — proving they open in real office software and remain editable.

## B. Nepali engine correctness (unit-verified)

- BS↔AD anchors: 2082-01-01 BS = 2025-04-14 AD, 2083-01-01 = 2026-04-14,
  2082-08-18 = 2025-12-04 (cross-checked against reference calendar data).
- Live date in the wizard: २०८३/०८/०२ ⇄ 18 November 2026 AD displayed together.
- रकम in words: 4,15,075 → चार लाख पन्ध्र हजार पचहत्तर; lakh/crore grouping
  (10,00,000 → १०,००,००० in Nepali digits).
- Invalid dates rejected (e.g. 2082-09-31).

## C. API E2E (18/18 assertions passed)

login → create company (+shareholders/directors) → create document with
auto-attached template → autosave → generate both formats → download PDF/DOCX
(bytes valid) → **regenerate keeps the same doc number** → preview HTML →
paid template returns **402** with amount → initiate → verify → generate
succeeds → **draft template blocked (409 TEMPLATE_LOCKED)** → invalid data
returns **422 with 14 field issues** → template list filtered (11 approved).

Numbering scopes proven live: service (REG), user (TRF/GEN/RENT/CRT),
company (MOA/AOA/ADDR/AGM), global (LIQ) — with fiscal year 2083-84 in every
number and per-scope atomic allocation (two fixes applied during testing:
unique key now includes the template prefix; doc numbers are unique per
scope, matching real-world company-wise numbering).

## D. Browser E2E (agent-browser, through the gateway)

1. **Portal** renders (hero, search, stats, offices, services) — no console
   errors.
2. **Auth gate**: /app redirects to login; demo login via the UI succeeds.
3. **Wizard** (General Application): template auto-attached (10 fields,
   9 blocks shown); dynamic form incl. composite address + BS date picker;
   live A4 preview mirrors input; review step (checklist, attachments,
   buttons); **Generate produced real PDF 38 KB + DOCX 12 KB** in the UI;
   download request 200.
4. **Draft resume**: `?doc=<id>` restores form data and shows the doc number
   (bug found & fixed: query object vs data).
5. **Editor**: toolbar complete (undo/redo, B/I/U, size, font, alignment,
   spacing, margins); typed into a paragraph, applied **bold**, blur →
   **AUTOSAVED**; version bumped; **export from the editor → 201** with the
   edited content.
6. **My Documents**: real rows with doc numbers, per-doc file downloads,
   editor/wizard links.
7. **Admin → Templates** (admin role): table with statuses + filters; editor
   modal (Fields/Layout/Page/Versions + JSON mode); **lifecycle exercised in
   the UI: DRAFT → Submit for review → REVIEWED → Approve → APPROVED**.
8. **Paid flow in the UI**: Share Transfer → payment modal (रु 900,
   eSewa/Khalti/ConnectIPS) → eSewa → auto-generate → files panel (PDF 45 KB,
   DOCX 12 KB).

No page errors, no console errors, no failed requests during the sessions.

## E. Issues found & fixed during testing

| Issue | Fix |
|---|---|
| "[object Object]" for address tokens in PDFs (court application) | Backend interpolator now joins object values (migration of logic, no data change) |
| Address-change showed the company **id** as the current address | Template block now uses a proper `current_address` field (seed + DB updated) |
| Second template in the same scope could never allocate a number | Migration 0008: sequence UNIQUE includes the template **prefix** |
| Company-scoped numbers wrongly collided globally | Migration 0009: per-scope uniqueness (sequences table is the guard) |
| Wizard resume didn't populate data | `useDocument()` result destructured correctly |
| Stale session cookie + cross-origin login blocked with "Cross-origin request rejected" | Phase 4 pre-task: pre-auth endpoints exempted from the CSRF origin check, CORS `credentials: true`, dev proxy tolerance (CSRF double-submit still enforced on authenticated mutations — verified) |

## F. Sample files

`download/phase4-samples/` — 22 files (11 × PDF + 11 × DOCX), ~648 KB total.

## G. Not covered / notes

- Payment settlement is the Phase 1 sandbox (instant success); real gateway
  integration is a later phase by design.
- Template editor's Layout tab edits common block properties; exotic block
  configs (meta rows, totalRow cells) are editable via the JSON mode, which
  is validated server-side on save.
- Printing was verified via the PDF path (browser PDF viewer print) — the
  generated PDFs carry proper @page/margin CSS.
