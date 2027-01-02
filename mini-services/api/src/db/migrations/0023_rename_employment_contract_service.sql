-- 0023 — Rename the employment-contract service card to Employment Service Contract
-- Data-only rename: updates only the pre-existing bundle title, preserving
-- every other service field, the Nepali title, and any admin-customized title.

UPDATE services
   SET title_json = '{"en":"Employment Service Contract","ne":"रोजगार सम्झौता"}',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE slug = 'employment-contract'
   AND title_json = '{"en":"Employment Contract","ne":"रोजगार सम्झौता"}';
