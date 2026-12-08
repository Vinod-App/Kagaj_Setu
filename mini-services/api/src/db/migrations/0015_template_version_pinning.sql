/* ── Phase: pin the template version used for each generation ───
   Every generated document must retain a reference to the EXACT
   document_template_versions row whose master file produced its
   DOCX/PDF bytes, so an admin template change can never silently
   retro-change what a visitor already generated.
   ─────────────────────────────────────────────────────────────── */

ALTER TABLE generated_documents ADD COLUMN template_version_no INTEGER;
