-- 0022 — Rename the board-minute service card to Annual General Meeting (Sections 51, 111, 92)
-- Data-only rename: updates only the pre-existing bundle title, preserving
-- every other service field and any admin-customized title.

UPDATE services
   SET title_json = '{"en":"Annual General Meeting (Sections 51, 111, 92)","ne":"वार्षिक साधारण सभा (दफा ५१, १११, ९२)"}',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE slug = 'board-minute'
   AND title_json LIKE '%Board Meeting Minute%';
