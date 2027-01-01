/* ═══════════════════════════════════════════════════════════════
   Footer topic pages seed (idempotent, self-healing)

   Publishes the bilingual "Company" and "Legal & Support" pages
   listed in the portal footer as real CMS pages at /page/<slug>:
     about · careers · partners · press ·
     terms · privacy · refund · data · support

   • cms_pages is keyed by its UNIQUE slug → INSERT OR IGNORE, so
     existing pages and admin edits are never overwritten.
   • cms_sections is keyed by UNIQUE(page_id, section_key) →
     INSERT OR IGNORE, so only missing sections are added.
   • Contact details that changed after launch (old address, email
     and phone) are migrated in-place wherever they still appear,
     without touching the rest of an admin-edited row.
   • Footer nav items whose href is still the legacy home-page
     anchor (#blog / #faq) are re-pointed at the new pages.

   Safe to run on every boot and on production via
   scripts/seed-remote.ts --only=footer-pages.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database } from '../types';
import { uuid } from '../lib/ids';
import { FOOTER_TOPIC_PAGES } from './footer-pages';
export interface FooterPagesSeedReport {
  pages: number;
  sections: number;
  navUpdated: number;
  contactsUpdated: number;
}

/* Contact details corrected after the contact page went live.
   Applied as text replacements so surrounding admin edits survive. */
const CONTACT_FIXES: Array<[string, string]> = [
  ['B. and L. Corporate House Pvt. Ltd.', 'Shree Laxmi Prem Associates Pvt. Ltd.'],
  ['बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि.', 'श्री लक्ष्मी प्रेम एसोसिएट्स प्रा.लि.'],
  ['Putalisadak, Kathmandu', 'Chabahil-07, Kathmandu'],
  ['पुतलीसडक, काठमाडौँ', 'चाबहिल-०७, काठमाडौँ'],
  ['support@kagajsetu.np', 'support@ekagajsetu.com'],
  ['support@kagazsetu.np', 'support@ekagajsetu.com'],
  ['support@ekagajsetu.np', 'support@ekagajsetu.com'],
  ['support@ekagazsetu.com', 'support@ekagajsetu.com'],
  ['Budhanagar, Ward 10, Kathmandu, Nepal (Opp. Alpha Beta Mall)', 'Chabahil-07, Kathmandu'],
  ['बुद्धनगर-१०, काठमाडौँ, नेपाल (Opp. Alpha Beta Mall)', 'चाबहिल-०७, काठमाडौँ'],
  ['Budhanagar Ward no-10, Kathmandu, Nepal', 'Chabahil-07, Kathmandu'],
  ['बुढानगर वडा नं. १०, काठमाडौँ, नेपाल', 'चाबहिल-०७, काठमाडौँ'],
  ['Budhanagar Ward no-10, Kathmandu', 'Chabahil-07, Kathmandu'],
  ['बुढानगर वडा नं. १०, काठमाडौँ', 'चाबहिल-०७, काठमाडौँ'],
  ['+977-1-5912044', '+977-9863194761'],
  ['+९७७-१-५९१२०४४', '+९७७-९८६३१९४७६१']
];

/* Canonical footer address, stored in the same (en, ne) key order the
   UI and admin form expect. */
const FOOTER_ADDRESS = { en: 'Chabahil-07, Kathmandu', ne: 'चाबहिल-०७, काठमाडौँ' };

function fixContactText(value: string | null): string | null {
  if (value === null) return null;
  let next = value;
  for (const [from, to] of CONTACT_FIXES) {
    if (next.includes(from)) next = next.split(from).join(to);
  }
  return next === value ? null : next;
}

export async function runFooterPagesSeed(db: D1Database, now = new Date().toISOString()): Promise<FooterPagesSeedReport> {
  const report: FooterPagesSeedReport = { pages: 0, sections: 0, navUpdated: 0, contactsUpdated: 0 };

  for (const p of FOOTER_TOPIC_PAGES) {
    /* 1 ── page row (unique slug) */
    const inserted = await db
      .prepare(
        `INSERT OR IGNORE INTO cms_pages
           (id, slug, title_json, status, seo_title, seo_description, og_image, canonical_url, schema_type, published_at, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        uuid(),
        p.slug,
        JSON.stringify(p.title),
        'published',
        p.seoTitle,
        p.seoDescription,
        null,
        null,
        p.schemaType,
        now,
        now
      )
      .run();
    if ((inserted.meta?.changes ?? 0) > 0) report.pages += 1;

    const page = await db.prepare('SELECT id FROM cms_pages WHERE slug = ?').bind(p.slug).first<{ id: string }>();
    if (!page) continue;

    /* 2 ── section rows (unique page_id + section_key) */
    for (let i = 0; i < p.sections.length; i++) {
      const s = p.sections[i];
      const res = await db
        .prepare(
          `INSERT OR IGNORE INTO cms_sections
             (id, page_id, section_key, title_json, body_json, data_json, sort_order, is_active, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(
          uuid(),
          page.id,
          s.key,
          JSON.stringify(s.title),
          JSON.stringify(s.body),
          null,
          i,
          1,
          now,
          now
        )
        .run();
      if ((res.meta?.changes ?? 0) > 0) report.sections += 1;
    }
  }

  /* 3 ── migrate legacy contact details in existing CMS text */
  const sectionRows = (
    await db.prepare('SELECT id, title_json, body_json FROM cms_sections').all<{
      id: string;
      title_json: string | null;
      body_json: string | null;
    }>()
  ).results;
  for (const row of sectionRows) {
    const title = fixContactText(row.title_json);
    const body = fixContactText(row.body_json);
    if (title === null && body === null) continue;
    await db
      .prepare('UPDATE cms_sections SET title_json = ?, body_json = ?, updated_at = ? WHERE id = ?')
      .bind(title ?? row.title_json, body ?? row.body_json, now, row.id)
      .run();
    report.contactsUpdated += 1;
  }

  const pageRows = (
    await db.prepare('SELECT id, title_json, seo_title, seo_description FROM cms_pages').all<{
      id: string;
      title_json: string | null;
      seo_title: string | null;
      seo_description: string | null;
    }>()
  ).results;
  for (const row of pageRows) {
    const title = fixContactText(row.title_json);
    const seoTitle = fixContactText(row.seo_title);
    const seoDescription = fixContactText(row.seo_description);
    if (title === null && seoTitle === null && seoDescription === null) continue;
    await db
      .prepare('UPDATE cms_pages SET title_json = ?, seo_title = ?, seo_description = ?, updated_at = ? WHERE id = ?')
      .bind(
        title ?? row.title_json,
        seoTitle ?? row.seo_title,
        seoDescription ?? row.seo_description,
        now,
        row.id
      )
      .run();
    report.contactsUpdated += 1;
  }

  const settingKeys = ['support_email', 'support_phone', 'footer_address'];
  for (const key of settingKeys) {
    const row = await db
      .prepare('SELECT value_json FROM system_settings WHERE key = ?')
      .bind(key)
      .first<{ value_json: string }>();
    const original = row?.value_json ?? null;
    let next = fixContactText(original);
    if (key === 'footer_address') {
      /* Normalise the address to the bilingual canonical value (and
         repair language keys that older seeds stored swapped). Only
         touches rows that mention the current or legacy address. */
      const candidate = next ?? original;
      if (candidate && /Budhanagar|बुढानगर|बुद्धनगर|Chabahil|चाबहिल/.test(candidate)) {
        let en = FOOTER_ADDRESS.en;
        let ne = FOOTER_ADDRESS.ne;
        try {
          const parsed = JSON.parse(candidate) as { en?: string; ne?: string };
          if (typeof parsed.en === 'string' && typeof parsed.ne === 'string') {
            en = parsed.en;
            ne = parsed.ne;
          }
        } catch {
          /* keep canonical defaults */
        }
        if (/[\u0900-\u097F]/.test(en) && !/[\u0900-\u097F]/.test(ne)) [en, ne] = [ne, en];
        en = en.replace(/,\s*Nepal$/i, '').trim();
        ne = ne.replace(/,\s*नेपाल$/, '').trim();
        const canonical = JSON.stringify({ en, ne });
        if (canonical !== original) next = canonical;
      }
    }
    if (next === null) continue;
    await db
      .prepare('UPDATE system_settings SET value_json = ?, updated_at = ? WHERE key = ?')
      .bind(next, now, key)
      .run();
    report.contactsUpdated += 1;
  }

  /* 4 ── point legacy footer anchors at the dedicated pages */
  const blogNav = await db
    .prepare(`UPDATE cms_nav_items SET href = '/page/blog', updated_at = ? WHERE location = 'footer-company' AND href = '#blog'`)
    .bind(now)
    .run();
  report.navUpdated += blogNav.meta?.changes ?? 0;

  const supportNav = await db
    .prepare(`UPDATE cms_nav_items SET href = '/page/support', updated_at = ? WHERE location = 'footer-legal' AND href = '#faq'`)
    .bind(now)
    .run();
  report.navUpdated += supportNav.meta?.changes ?? 0;

  return report;
}
