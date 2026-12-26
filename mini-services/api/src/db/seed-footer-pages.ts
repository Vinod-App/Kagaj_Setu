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
}

export async function runFooterPagesSeed(db: D1Database, now = new Date().toISOString()): Promise<FooterPagesSeedReport> {
  const report: FooterPagesSeedReport = { pages: 0, sections: 0, navUpdated: 0 };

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

  /* 3 ── point legacy footer anchors at the dedicated pages */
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
