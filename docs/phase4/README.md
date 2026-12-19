# eKagajSetu — Phase 4: Complete Document Automation Engine

Production-grade dynamic government & legal document generation. The preserved
Arena AI frontend designs (Wizard, preview, dashboards) are now fully connected
to a database-driven template engine that renders **real, downloadable,
Nepali-perfect PDF and DOCX files**.

---

## 1. Architecture — one spec, four surfaces

A versioned **TemplateSpec JSON** (stored in D1/SQLite, edited by admins at
runtime) drives everything:

```
document_template_versions.body_template_json  (TemplateSpec)
        │
        ├── Dynamic form       (Wizard.tsx — all 15 field types, conditionals)
        ├── Live A4 preview    (DocPreview.tsx — client mirror of the resolver)
        ├── PDF                (WeasyPrint: HTML → Pango/HarfBuzz → vector PDF)
        └── DOCX               (docx package — Unicode runs, tables, margins)
```

Because the same block model feeds the form, the preview and both file
formats, they can never drift apart.

**Engine modules** (`mini-services/api/src/lib/engine/`):

| Module | Purpose |
|---|---|
| `nepali.ts` | BS↔AD calendar (2070–2090, anchor-verified), Nepali digits, lakh/crore grouping, रकम-in-words, fiscal years |
| `types.ts` | TemplateSpec zod schemas: fields, blocks, page/header/footer, pricing, numbering, BlockStyle |
| `validate.ts` | Form validation (mirrored client-side) — required, types, patterns, conditionals, table rows |
| `render.ts` | Resolver: spec + form data + context (company profile, user, dates, doc number) → RenderedDocument with `{{token}}` interpolation |
| `html.ts` | RenderedDocument → A4 HTML with @page rules, Devanagari fonts, Nepali page numbers (`counter(page, devanagari)`) |
| `pdf.ts` + `scripts/pdfgen.py` | WeasyPrint bridge (layout engine render, **not** a browser screenshot) |
| `docx.ts` | Editable Word output: Nirmala UI/Noto cs fonts, bordered tables, dotted signature lines, footers with page fields |
| `numbering.ts` | Atomic scoped sequences: user/company/service/global × prefix × fiscal year |
| `service.ts` | Generation pipeline: load → validate → payment check → number → resolve → render → R2 storage |

**Client mirror** (`src/lib/engine/` + `src/lib/doc-engine.ts`): identical
resolver so the live preview shows exactly what the server prints.

## 2. Database (migrations 0007–0009)

- `document_template_versions` rebuilt with lifecycle
  `draft → reviewed → approved → archived` (+ reviewer/approver stamps)
- `document_templates` gains `doc_type`, `current_version_no`
- `generated_documents` gains `doc_number`, `content_json` (editor output),
  `fiscal_year`, `last_generated_at`
- New `document_files` (one row per PDF/DOCX artifact, R2 keys)
- New `document_number_sequences` — `UNIQUE(scope_type, scope_id, fiscal_year, prefix)`
- `transactions.document_id` links sandbox payments to documents

## 3. API (all under `/api/v1`)

**Templates** — `GET /templates` (status/service filters, slug accepted),
`GET /templates/:key` (full spec), `GET /templates/:key/versions`,
`POST /templates` (create, admin), `PUT /templates/:key/spec` (new draft
version, zod-validated), `POST /templates/:key/status` (guarded transitions:
submit-for-review, **approve = admin/super_admin only**, archive, revive).

**Documents** — existing CRUD/versions/attachments plus:
`PUT /:id/data` (autosave, never forks versions), `POST /:id/generate`
(`format: pdf|docx|both`; validates → checks payment → allocates number →
renders → stores → returns download URLs), `GET /:id/files`,
`GET /files/:fileId/download`, `GET /:id/content` (editor),
`PUT /:id/content` (editor save → new version), `POST /:id/preview`
(print-fidelity HTML), `POST /:id/versions/:no/restore`.

**Payments** — `POST /payments/initiate` accepts `document_id`;
generation returns **402 PAYMENT_REQUIRED** until a settled transaction (or
an active subscription) covers the price.

## 4. Frontend (design preserved)

- **Wizard** (`/app/wizard`): service grid → dynamic form (text, textarea,
  number, currency, BS-date picker with live AD conversion, dropdown, radio,
  checkbox, composite address, company vault select, shareholder/director
  rosters, repeating tables with add/remove rows) → conditional fields →
  live validation → **debounced autosave** with status chip → real version
  history with restore → attachments upload → review → payment modal
  (eSewa/Khalti/ConnectIPS, sandbox) → **real PDF/DOCX generation** with
  download chips. Resume drafts via `?doc=<id>`.
- **Document editor** (`/app/editor/:id`): block-level contentEditable canvas,
  toolbar (undo/redo, bold/italic/underline, font size 9–18pt, font family,
  4 alignments, paragraph spacing, page margins), autosave, version history,
  live A4 preview, one-click PDF/DOCX export of the **edited** content.
- **My Documents**: real records with doc numbers, status chips, file
  downloads, editor/wizard links.
- **Admin → Document Templates**: filterable table, template builder
  (Fields tab: all 15 types, options/table-column editors, conditionals,
  validation; Layout tab: 16 block types with move/edit/delete; Page &
  Pricing tab: margins, fonts, pricing, numbering patterns, disclaimers;
  JSON mode for power users), version history and lifecycle buttons.

## 5. Legal template safety

- Every seeded template is a **eKagajSetu assistance format** carrying a
  visible dashed disclaimer on the document itself (NE+EN) instructing
  verification against the authority's prescribed format.
- Only `approved` templates can generate (`TEMPLATE_LOCKED` 409 otherwise).
- Publication gate: approval requires admin/super_admin; every transition is
  stamped with reviewer/approver + timestamp; full version history retained.
- Court template carries an extended "consult a licensed advocate" disclaimer.

## 6. Files

- Sample outputs: `download/phase4-samples/` (11 templates × PDF + DOCX).
- Fonts: Noto Sans/Serif Devanagari (OFL) at `~/.local/share/fonts`, embedded
  via `@font-face` for PDFs; DOCX uses Unicode text with Nirmala UI/Noto
  complex-script fonts.
