/* ═══════════════════════════════════════════════════════════════
   /api/v1/cms — Phase 3 content management
   ───────────────────────────────────────────────────────────────
   Public
     GET  /pages                        published pages (+ section counts)
     GET  /pages/:slug                  page + active sections (data.ts shapes)
     GET  /pages/:slug?preview=1        admin-only draft preview
     GET  /nav?location=…               managed navigation (header/footer)
     GET  /testimonials                 active testimonials
     GET  /settings                     whitelisted site settings
     GET  /media/:id/raw                stream an R2 image (public)
     POST /contact                      contact form (rate-limited)
     POST /newsletter                   footer subscribe

   Admin (session + admin role; CSRF double-submit enforced globally)
     POST   /pages                      create page
     PATCH  /pages/:slug                title / status / SEO (publish flow)
     DELETE /pages/:slug                delete page (cascades sections)
     POST   /pages/:slug/sections       create section
     PUT    /pages/:slug/sections/:key  upsert section (data / order / active)
     PATCH  /pages/:slug/sections/:key  partial update (toggle, reorder)
     DELETE /pages/:slug/sections/:key  delete section
     GET    /media                      media library list
     POST   /media                      multipart upload → R2
     PATCH  /media/:id                  alt text / purpose
     DELETE /media/:id                  R2 + row delete
     POST   /testimonials               create
     PATCH  /testimonials/:id           update / activate / deactivate
     DELETE /testimonials/:id
     POST   /nav                        create nav item
     PATCH  /nav/:id                    update / toggle
     DELETE /nav/:id
     GET    /contact-messages           paginated inbox
     PATCH  /contact-messages/:id       mark read / resolved
     PATCH  /settings                   upsert whitelisted settings
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import { z } from 'zod';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv, AuthUser, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { biSchema, parseBi, parseJson, parseJsonBody, EMAIL_PATTERN } from '../lib/validation';
import { requireAuth, requirePermission, loadUserByToken, hasPermission } from '../lib/auth';
import { rateLimitPerIp, clientIp } from '../lib/ratelimit';
import { uuid } from '../lib/ids';
import { safeFileName, verifyUploadContent } from '../lib/storage';
import { FOOTER_TOPIC_PAGES, getFooterTopicPage, type TopicPage } from '../db/footer-pages';

const cms = new Hono<AppEnv>();

/* ── helpers ─────────────────────────────────────────────────── */

/** Whitelisted public/admin-editable site settings. */
const SETTING_KEYS = [
  'site_name',
  'support_email',
  'support_phone',
  'footer_about',
  'footer_address',
  'footer_legal_note',
  'contact_intro'
] as const;

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif'
  /* SVG is intentionally NOT accepted: user-supplied SVG can embed
     scripts and would be served inline from our own origin. */
};
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

interface PageRow {
  id: string;
  slug: string;
  title_json: string;
  status: string;
  seo_title: string | null;
  seo_description: string | null;
  og_image: string | null;
  canonical_url: string | null;
  schema_type: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string | null;
}

function mapPage(row: PageRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: parseBi(row.title_json),
    status: row.status,
    seo_title: row.seo_title,
    seo_description: row.seo_description,
    og_image: row.og_image,
    canonical_url: row.canonical_url,
    schema_type: row.schema_type,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

/** Optional session user (null for anonymous) — never throws. */
async function optionalUser(c: Context<AppEnv>): Promise<AuthUser | null> {
  try {
    const bearer = c.req.header('authorization');
    const token = bearer?.startsWith('Bearer ')
      ? bearer.slice(7).trim()
      : getCookie(c, 'ks_session') ?? '';
    if (!token) return null;
    return await loadUserByToken(c.env.DB, token, c.env);
  } catch {
    return null;
  }
}

async function isAdmin(c: Context<AppEnv>): Promise<boolean> {
  const user = await optionalUser(c);
  return user !== null && user.status === 'active' && hasPermission(user, 'cms.view');
}

/* ── Built-in footer topic pages (fallback) ──────────────────────
   Even before/without the footer-pages seed, the Company and
   Legal & Support pages linked from the footer resolve from the
   canonical content module. Once seeded into cms_pages/cms_sections,
   the DB rows take precedence (and stay admin-editable). */
function builtinPagePayload(p: TopicPage) {
  return {
    page: {
      id: `builtin:${p.slug}`,
      slug: p.slug,
      title: p.title,
      status: 'published',
      seo_title: p.seoTitle,
      seo_description: p.seoDescription,
      og_image: null,
      canonical_url: null,
      schema_type: p.schemaType,
      published_at: null,
      created_at: null,
      updated_at: null
    },
    sections: p.sections.map((s, i) => ({
      id: `builtin:${p.slug}:${s.key}`,
      section_key: s.key,
      title: s.title,
      body: s.body,
      data: null,
      sort_order: i,
      is_active: true
    }))
  };
}

function builtinPageSummary(p: TopicPage) {
  return {
    id: `builtin:${p.slug}`,
    slug: p.slug,
    title: p.title,
    status: 'published',
    seo_title: p.seoTitle,
    seo_description: p.seoDescription,
    og_image: null,
    canonical_url: null,
    schema_type: p.schemaType,
    published_at: null,
    created_at: new Date(0).toISOString(),
    updated_at: null,
    section_count: p.sections.length
  };
}

async function loadPage(db: D1Database, slug: string): Promise<PageRow> {
  const page = await db.prepare('SELECT * FROM cms_pages WHERE slug = ?').bind(slug).first<PageRow>();
  if (!page) throw new AppError('NOT_FOUND', `CMS page '${slug}' not found`);
  return page;
}

/* ═══════════════════ PAGES ═══════════════════ */

/* GET /pages — published for the public, everything for admins */
cms.get('/pages', async (c) => {
  const admin = await isAdmin(c);
  const allRows = (
    await c.env.DB
      .prepare(
        `SELECT p.*, (SELECT COUNT(*) FROM cms_sections s WHERE s.page_id = p.id AND s.is_active = 1) AS section_count
           FROM cms_pages p
          ORDER BY p.created_at ASC, p.slug ASC`
      )
      .all<PageRow & { section_count: number }>()
  ).results;
  const existingSlugs = new Set(allRows.map((r) => r.slug));
  const visibleRows = admin ? allRows : allRows.filter((r) => r.status === 'published');
  const list: Array<ReturnType<typeof mapPage> & { section_count: number }> = visibleRows.map((row) => ({
    ...mapPage(row),
    section_count: row.section_count
  }));
  if (!admin) {
    for (const p of FOOTER_TOPIC_PAGES) {
      if (!existingSlugs.has(p.slug)) list.push(builtinPageSummary(p));
    }
  }
  return ok(c, list);
});

/* GET /pages/:slug — page + sections. Draft/archived pages require
   ?preview=1 AND an admin session (CMS "Preview changes" flow). */
cms.get('/pages/:slug', async (c) => {
  const slug = c.req.param('slug');
  let page: PageRow | null = null;
  try {
    page = await loadPage(c.env.DB, slug);
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== 'NOT_FOUND') throw error;
  }

  if (!page) {
    const topic = getFooterTopicPage(slug);
    if (topic) return ok(c, builtinPagePayload(topic));
    throw new AppError('NOT_FOUND', `CMS page '${slug}' not found`);
  }

  if (page.status !== 'published') {
    const previewing = c.req.query('preview') === '1';
    if (!previewing || !(await isAdmin(c))) {
      throw new AppError('NOT_FOUND', `CMS page '${slug}' not found`);
    }
  }

  const sections = (
    await c.env.DB
      .prepare(
        `SELECT id, section_key, title_json, body_json, data_json, sort_order, is_active
           FROM cms_sections
          WHERE page_id = ? AND is_active = 1
          ORDER BY sort_order ASC, section_key ASC`
      )
      .bind(page.id)
      .all<{
        id: string;
        section_key: string;
        title_json: string | null;
        body_json: string | null;
        data_json: string | null;
        sort_order: number;
        is_active: number;
      }>()
  ).results;

  return ok(c, {
    page: mapPage(page),
    sections: sections.map((s) => ({
      id: s.id,
      section_key: s.section_key,
      title: s.title_json ? parseBi(s.title_json) : null,
      body: s.body_json ? parseBi(s.body_json) : null,
      data: s.data_json ? parseJson<unknown>(s.data_json, null) : null,
      sort_order: s.sort_order,
      is_active: s.is_active === 1
    }))
  });
});

/* POST /pages — admin create */
const createPageSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be lowercase kebab-case'),
  title: biSchema,
  status: z.enum(['draft', 'published', 'archived']).optional(),
  seo_title: z.string().max(300).optional(),
  seo_description: z.string().max(500).optional(),
  og_image: z.string().max(500).optional(),
  canonical_url: z.string().max(500).optional(),
  schema_type: z.string().max(100).optional()
});

cms.post('/pages', requireAuth, requirePermission('cms.create'), async (c) => {
  const body = await parseJsonBody(c, createPageSchema);
  const db = c.env.DB;

  const exists = await db.prepare('SELECT id FROM cms_pages WHERE slug = ?').bind(body.slug).first();
  if (exists) throw new AppError('CONFLICT', `CMS page '${body.slug}' already exists`);

  const id = uuid();
  const now = new Date().toISOString();
  const status = body.status ?? 'published';
  await db
    .prepare(
      `INSERT INTO cms_pages
         (id, slug, title_json, status, seo_title, seo_description, og_image, canonical_url, schema_type, published_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      body.slug,
      JSON.stringify(body.title),
      status,
      body.seo_title ?? null,
      body.seo_description ?? null,
      body.og_image ?? null,
      body.canonical_url ?? null,
      body.schema_type ?? null,
      status === 'published' ? now : null,
      now,
      now
    )
    .run();

  const row = await db.prepare('SELECT * FROM cms_pages WHERE id = ?').bind(id).first<PageRow>();
  return ok(c, row ? mapPage(row) : null, null, 201);
});

/* PATCH /pages/:slug — admin update (title, status, SEO; publish/unpublish) */
const updatePageSchema = z.object({
  title: biSchema.optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  seo_title: z.string().max(300).nullable().optional(),
  seo_description: z.string().max(500).nullable().optional(),
  og_image: z.string().max(500).nullable().optional(),
  canonical_url: z.string().max(500).nullable().optional(),
  schema_type: z.string().max(100).nullable().optional()
});

cms.patch('/pages/:slug', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, updatePageSchema);
  const db = c.env.DB;
  const page = await loadPage(db, c.req.param('slug'));
  const now = new Date().toISOString();

  const status = body.status ?? page.status;
  await db
    .prepare(
      `UPDATE cms_pages SET
         title_json = ?, status = ?, seo_title = ?, seo_description = ?, og_image = ?,
         canonical_url = ?, schema_type = ?, published_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      JSON.stringify(body.title ?? parseBi(page.title_json)),
      status,
      body.seo_title !== undefined ? body.seo_title : page.seo_title,
      body.seo_description !== undefined ? body.seo_description : page.seo_description,
      body.og_image !== undefined ? body.og_image : page.og_image,
      body.canonical_url !== undefined ? body.canonical_url : page.canonical_url,
      body.schema_type !== undefined ? body.schema_type : page.schema_type,
      status === 'published' && !page.published_at ? now : page.published_at,
      now,
      page.id
    )
    .run();

  const row = await db.prepare('SELECT * FROM cms_pages WHERE id = ?').bind(page.id).first<PageRow>();
  return ok(c, row ? mapPage(row) : null);
});

/* DELETE /pages/:slug — admin delete (sections cascade) */
cms.delete('/pages/:slug', requireAuth, requirePermission('cms.delete'), async (c) => {
  const db = c.env.DB;
  const page = await loadPage(db, c.req.param('slug'));
  if (page.slug === 'home') {
    throw new AppError('FORBIDDEN', "The 'home' page drives the public portal and cannot be deleted");
  }
  await db.prepare('DELETE FROM cms_pages WHERE id = ?').bind(page.id).run();
  return ok(c, { deleted: true, slug: page.slug });
});

interface SectionMapped {
  id: string;
  section_key: string;
  title_json: string | null;
  body_json: string | null;
  data_json: string | null;
  sort_order: number;
  is_active: number;
}

function mapSectionRow(row: SectionMapped) {
  return {
    id: row.id,
    section_key: row.section_key,
    title: row.title_json ? parseBi(row.title_json) : null,
    body: row.body_json ? parseBi(row.body_json) : null,
    data: row.data_json ? parseJson<unknown>(row.data_json, null) : null,
    sort_order: row.sort_order,
    is_active: row.is_active === 1
  };
}

/* ═══════════════════ SECTIONS ═══════════════════ */

const sectionDataSchema = z.record(z.string(), z.unknown());

/* POST /pages/:slug/sections — create */
const createSectionSchema = z.object({
  section_key: z.string().regex(/^[a-z0-9-]+$/, 'section_key must be lowercase kebab-case'),
  title: biSchema.nullable().optional(),
  body: biSchema.nullable().optional(),
  data: sectionDataSchema.optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

cms.post('/pages/:slug/sections', requireAuth, requirePermission('cms.create'), async (c) => {
  const body = await parseJsonBody(c, createSectionSchema);
  const db = c.env.DB;
  const page = await loadPage(db, c.req.param('slug'));

  const exists = await db
    .prepare('SELECT id FROM cms_sections WHERE page_id = ? AND section_key = ?')
    .bind(page.id, body.section_key)
    .first();
  if (exists) throw new AppError('CONFLICT', `Section '${body.section_key}' already exists on page '${page.slug}'`);

  const maxOrder =
    (
      await db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM cms_sections WHERE page_id = ?')
        .bind(page.id)
        .first<{ m: number }>()
    )?.m ?? -1;

  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO cms_sections
         (id, page_id, section_key, title_json, body_json, data_json, sort_order, is_active, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      page.id,
      body.section_key,
      body.title ? JSON.stringify(body.title) : null,
      body.body ? JSON.stringify(body.body) : null,
      body.data !== undefined ? JSON.stringify(body.data) : null,
      body.sort_order ?? maxOrder + 1,
      body.is_active === false ? 0 : 1,
      now,
      now
    )
    .run();

  const row = await db.prepare('SELECT * FROM cms_sections WHERE id = ?').bind(id).first<SectionMapped>();
  return ok(c, row ? mapSectionRow(row) : null, null, 201);
});

/* PUT /pages/:slug/sections/:key — upsert (replace data, keep key) */
const upsertSectionSchema = z.object({
  title: biSchema.nullable().optional(),
  body: biSchema.nullable().optional(),
  data: sectionDataSchema.optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

cms.put('/pages/:slug/sections/:key', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, upsertSectionSchema);
  const db = c.env.DB;
  const page = await loadPage(db, c.req.param('slug'));
  const key = c.req.param('key');
  const now = new Date().toISOString();

  const existing = await db
    .prepare('SELECT * FROM cms_sections WHERE page_id = ? AND section_key = ?')
    .bind(page.id, key)
    .first<{ id: string; title_json: string | null; body_json: string | null; data_json: string | null; sort_order: number; is_active: number }>();

  if (existing) {
    await db
      .prepare(
        `UPDATE cms_sections SET title_json = ?, body_json = ?, data_json = ?, sort_order = ?, is_active = ?, updated_at = ?
          WHERE id = ?`
      )
      .bind(
        body.title !== undefined ? (body.title ? JSON.stringify(body.title) : null) : existing.title_json,
        body.body !== undefined ? (body.body ? JSON.stringify(body.body) : null) : existing.body_json,
        body.data !== undefined ? JSON.stringify(body.data) : existing.data_json,
        body.sort_order ?? existing.sort_order,
        body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active,
        now,
        existing.id
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO cms_sections
           (id, page_id, section_key, title_json, body_json, data_json, sort_order, is_active, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        uuid(),
        page.id,
        key,
        body.title ? JSON.stringify(body.title) : null,
        body.body ? JSON.stringify(body.body) : null,
        body.data !== undefined ? JSON.stringify(body.data) : null,
        body.sort_order ?? 0,
        body.is_active === false ? 0 : 1,
        now,
        now
      )
      .run();
  }

  const row = await db
    .prepare('SELECT * FROM cms_sections WHERE page_id = ? AND section_key = ?')
    .bind(page.id, key)
    .first<SectionMapped>();
  return ok(c, row ? mapSectionRow(row) : null);
});

/* PATCH /pages/:slug/sections/:key — partial (toggle / reorder) */
const patchSectionSchema = z.object({
  title: biSchema.nullable().optional(),
  body: biSchema.nullable().optional(),
  data: sectionDataSchema.optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

cms.patch('/pages/:slug/sections/:key', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, patchSectionSchema);
  const db = c.env.DB;
  const page = await loadPage(db, c.req.param('slug'));
  const key = c.req.param('key');

  const existing = await db
    .prepare('SELECT * FROM cms_sections WHERE page_id = ? AND section_key = ?')
    .bind(page.id, key)
    .first<{ id: string }>();
  if (!existing) throw new AppError('NOT_FOUND', `Section '${key}' not found on page '${page.slug}'`);

  await db
    .prepare(
      `UPDATE cms_sections SET
         title_json = COALESCE(?, title_json),
         body_json = COALESCE(?, body_json),
         data_json = COALESCE(?, data_json),
         sort_order = COALESCE(?, sort_order),
         is_active = COALESCE(?, is_active),
         updated_at = ?
       WHERE id = ?`
    )
    .bind(
      body.title ? JSON.stringify(body.title) : null,
      body.body ? JSON.stringify(body.body) : null,
      body.data !== undefined ? JSON.stringify(body.data) : null,
      body.sort_order ?? null,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : null,
      new Date().toISOString(),
      existing.id
    )
    .run();

  const row = await db.prepare('SELECT * FROM cms_sections WHERE id = ?').bind(existing.id).first<SectionMapped>();
  return ok(c, row ? mapSectionRow(row) : null);
});

/* DELETE /pages/:slug/sections/:key */
cms.delete('/pages/:slug/sections/:key', requireAuth, requirePermission('cms.delete'), async (c) => {
  const db = c.env.DB;
  const page = await loadPage(db, c.req.param('slug'));
  const key = c.req.param('key');
  const result = await db
    .prepare('DELETE FROM cms_sections WHERE page_id = ? AND section_key = ?')
    .bind(page.id, key)
    .run();
  const deleted = (result as unknown as { meta?: { changes?: number } }).meta?.changes ?? 1;
  if (deleted === 0) throw new AppError('NOT_FOUND', `Section '${key}' not found on page '${page.slug}'`);
  return ok(c, { deleted: true, page: page.slug, section_key: key });
});

/* ═══════════════════ MEDIA (R2-backed) ═══════════════════ */

interface MediaRow {
  id: string;
  r2_key: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  alt_text: string | null;
  purpose: string;
  uploaded_by: string | null;
  created_at: string;
}

function mediaUrl(id: string): string {
  return `/api/v1/cms/media/${id}/raw`;
}

function mapMedia(row: MediaRow) {
  return {
    id: row.id,
    file_name: row.file_name,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    alt_text: row.alt_text,
    purpose: row.purpose,
    r2_key: row.r2_key,
    url: mediaUrl(row.id),
    uploaded_by: row.uploaded_by,
    created_at: row.created_at
  };
}

/* GET /media — admin library list */
cms.get('/media', requireAuth, requirePermission('cms.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM cms_media ORDER BY created_at DESC LIMIT 200')
      .all<MediaRow>()
  ).results;
  return ok(c, rows.map(mapMedia));
});

/* POST /media — multipart upload (file, alt?, purpose?) → R2 */
cms.post('/media', requireAuth, requirePermission('cms.create'), async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  if (!user) throw new AppError('UNAUTHORIZED', 'Authentication required');

  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File)) {
    throw new AppError('VALIDATION_ERROR', "Multipart field 'file' is required");
  }

  const extMatch = /\.([a-z0-9]+)$/i.exec(file.name.trim());
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  const mime = ALLOWED_IMAGE_MIME[ext] ?? (file.type && Object.values(ALLOWED_IMAGE_MIME).includes(file.type) ? file.type : null);
  if (!mime) {
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', `Images only (${Object.keys(ALLOWED_IMAGE_MIME).join('/')})`);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', `Image is too large (${(file.size / 1024 / 1024).toFixed(1)} MB) — the limit is 5 MB`);
  }
  const verifiedExt = ALLOWED_IMAGE_MIME[ext]
    ? ext
    : (Object.entries(ALLOWED_IMAGE_MIME).find(([, m]) => m === mime)?.[0] ?? ext);
  await verifyUploadContent(file, verifiedExt);

  const alt = typeof body['alt'] === 'string' && body['alt'].trim() !== '' ? body['alt'].trim().slice(0, 300) : null;
  const purposeRaw = typeof body['purpose'] === 'string' ? body['purpose'].trim().toLowerCase() : 'general';
  const purpose = ['general', 'banner', 'hero', 'og', 'blog'].includes(purposeRaw) ? purposeRaw : 'general';

  const id = uuid();
  const safe = safeFileName(file.name);
  const key = `cms/${id}-${safe}`;
  await c.env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: mime } });

  await db
    .prepare(
      `INSERT INTO cms_media (id, r2_key, file_name, mime_type, size_bytes, alt_text, purpose, uploaded_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    .bind(id, key, safe, mime, file.size, alt, purpose, user.id, new Date().toISOString())
    .run();

  const row = await db.prepare('SELECT * FROM cms_media WHERE id = ?').bind(id).first<MediaRow>();
  return ok(c, row ? mapMedia(row) : null, null, 201);
});

/* GET /media/:id/raw — public stream from R2 (banners/OG render everywhere) */
cms.get('/media/:id/raw', async (c) => {
  const row = await c.env.DB.prepare('SELECT * FROM cms_media WHERE id = ?').bind(c.req.param('id')).first<MediaRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Media not found');

  const object = await c.env.BUCKET.get(row.r2_key);
  if (!object) throw new AppError('NOT_FOUND', 'Media object missing from storage');

  const isSvg = /svg/i.test(row.mime_type ?? '');
  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': isSvg ? 'application/octet-stream' : row.mime_type,
      'Content-Length': String(row.size_bytes),
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      /* Defence in depth: even a legacy SVG row can never run script. */
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      ...(isSvg ? { 'Content-Disposition': 'attachment' } : {})
    }
  });
});

/* PATCH /media/:id — alt text / purpose */
const patchMediaSchema = z.object({
  alt_text: z.string().max(300).nullable().optional(),
  purpose: z.enum(['general', 'banner', 'hero', 'og', 'blog']).optional()
});

cms.patch('/media/:id', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, patchMediaSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM cms_media WHERE id = ?').bind(c.req.param('id')).first<MediaRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Media not found');

  await db
    .prepare('UPDATE cms_media SET alt_text = ?, purpose = ? WHERE id = ?')
    .bind(
      body.alt_text !== undefined ? body.alt_text : row.alt_text,
      body.purpose ?? row.purpose,
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM cms_media WHERE id = ?').bind(row.id).first<MediaRow>();
  return ok(c, updated ? mapMedia(updated) : null);
});

/* DELETE /media/:id — R2 object + row */
cms.delete('/media/:id', requireAuth, requirePermission('cms.delete'), async (c) => {
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM cms_media WHERE id = ?').bind(c.req.param('id')).first<MediaRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Media not found');

  await c.env.BUCKET.delete(row.r2_key);
  await db.prepare('DELETE FROM cms_media WHERE id = ?').bind(row.id).run();
  return ok(c, { deleted: true, id: row.id });
});

/* ═══════════════════ NAVIGATION ═══════════════════ */

interface NavRow {
  id: string;
  location: string;
  label_json: string;
  href: string;
  sort_order: number;
  is_active: number;
}

function mapNav(row: NavRow) {
  return {
    id: row.id,
    location: row.location,
    label: parseBi(row.label_json),
    href: row.href,
    sort_order: row.sort_order,
    is_active: row.is_active === 1
  };
}

/* GET /nav?location=header|footer-company|footer-legal — active items.
   ?all=1 (admin) returns the full registry including inactive items. */
cms.get('/nav', async (c) => {
  const location = c.req.query('location');
  const allowed = ['header', 'footer', 'footer-company', 'footer-legal'];
  const wantAll = c.req.query('all') === '1' && (await isAdmin(c));
  if (wantAll) {
    const rows = (
      await c.env.DB.prepare('SELECT * FROM cms_nav_items ORDER BY location ASC, sort_order ASC, id ASC').all<NavRow>()
    ).results;
    return ok(c, rows.map(mapNav));
  }
  const where = location && allowed.includes(location) ? 'WHERE location = ? AND is_active = 1' : 'WHERE is_active = 1';
  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM cms_nav_items ${where} ORDER BY sort_order ASC, id ASC`)
      .bind(...(location && allowed.includes(location) ? [location] : []))
      .all<NavRow>()
  ).results;
  return ok(c, rows.map(mapNav));
});

const navSchema = z.object({
  location: z.enum(['header', 'footer', 'footer-company', 'footer-legal']),
  label: biSchema,
  href: z.string().min(1).max(300),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

/* POST /nav — admin create */
cms.post('/nav', requireAuth, requirePermission('cms.create'), async (c) => {
  const body = await parseJsonBody(c, navSchema);
  const db = c.env.DB;
  const id = uuid();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO cms_nav_items (id, location, label_json, href, sort_order, is_active, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .bind(id, body.location, JSON.stringify(body.label), body.href, body.sort_order ?? 99, body.is_active === false ? 0 : 1, now, now)
    .run();
  const row = await db.prepare('SELECT * FROM cms_nav_items WHERE id = ?').bind(id).first<NavRow>();
  return ok(c, row ? mapNav(row) : null, null, 201);
});

/* PATCH /nav/:id — admin update */
const navPatchSchema = z.object({
  label: biSchema.optional(),
  href: z.string().min(1).max(300).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

cms.patch('/nav/:id', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, navPatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM cms_nav_items WHERE id = ?').bind(c.req.param('id')).first<NavRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Navigation item not found');

  await db
    .prepare(
      `UPDATE cms_nav_items SET label_json = ?, href = ?, sort_order = ?, is_active = ?, updated_at = ? WHERE id = ?`
    )
    .bind(
      body.label ? JSON.stringify(body.label) : row.label_json,
      body.href ?? row.href,
      body.sort_order ?? row.sort_order,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      new Date().toISOString(),
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM cms_nav_items WHERE id = ?').bind(row.id).first<NavRow>();
  return ok(c, updated ? mapNav(updated) : null);
});

/* DELETE /nav/:id */
cms.delete('/nav/:id', requireAuth, requirePermission('cms.delete'), async (c) => {
  const db = c.env.DB;
  const result = await db.prepare('DELETE FROM cms_nav_items WHERE id = ?').bind(c.req.param('id')).run();
  const deleted = (result as unknown as { meta?: { changes?: number } }).meta?.changes ?? 1;
  if (deleted === 0) throw new AppError('NOT_FOUND', 'Navigation item not found');
  return ok(c, { deleted: true });
});

/* ═══════════════════ TESTIMONIALS ═══════════════════ */

interface TestimonialRow {
  id: string;
  quote_json: string;
  author_name: string;
  role_json: string | null;
  initials: string | null;
  rating: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string | null;
}

function mapTestimonial(row: TestimonialRow) {
  return {
    id: row.id,
    quote: parseBi(row.quote_json),
    name: row.author_name,
    role: row.role_json ? parseBi(row.role_json) : null,
    initials: row.initials,
    rating: row.rating,
    is_active: row.is_active === 1,
    sort_order: row.sort_order,
    created_at: row.created_at
  };
}

/* GET /testimonials — active only, ordered */
cms.get('/testimonials', async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM testimonials WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC')
      .all<TestimonialRow>()
  ).results;
  return ok(c, rows.map(mapTestimonial));
});

/* GET /testimonials/all — admin (includes inactive) */
cms.get('/testimonials/all', requireAuth, requirePermission('cms.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT * FROM testimonials ORDER BY sort_order ASC, created_at ASC')
      .all<TestimonialRow>()
  ).results;
  return ok(c, rows.map(mapTestimonial));
});

const testimonialSchema = z.object({
  quote: biSchema,
  name: z.string().min(1).max(200),
  role: biSchema.nullable().optional(),
  initials: z.string().max(4).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

/* POST /testimonials — admin create */
cms.post('/testimonials', requireAuth, requirePermission('cms.create'), async (c) => {
  const body = await parseJsonBody(c, testimonialSchema);
  const db = c.env.DB;
  const id = uuid();
  const now = new Date().toISOString();
  const initials = body.initials ?? body.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  await db
    .prepare(
      `INSERT INTO testimonials (id, quote_json, author_name, role_json, initials, rating, is_active, sort_order, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      JSON.stringify(body.quote),
      body.name,
      body.role ? JSON.stringify(body.role) : null,
      initials,
      body.rating ?? 5,
      body.is_active === false ? 0 : 1,
      body.sort_order ?? 99,
      now,
      now
    )
    .run();
  const row = await db.prepare('SELECT * FROM testimonials WHERE id = ?').bind(id).first<TestimonialRow>();
  return ok(c, row ? mapTestimonial(row) : null, null, 201);
});

const testimonialPatchSchema = z.object({
  quote: biSchema.optional(),
  name: z.string().min(1).max(200).optional(),
  role: biSchema.nullable().optional(),
  initials: z.string().max(4).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional()
});

/* PATCH /testimonials/:id — admin update / toggle */
cms.patch('/testimonials/:id', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, testimonialPatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT * FROM testimonials WHERE id = ?').bind(c.req.param('id')).first<TestimonialRow>();
  if (!row) throw new AppError('NOT_FOUND', 'Testimonial not found');

  await db
    .prepare(
      `UPDATE testimonials SET quote_json = ?, author_name = ?, role_json = ?, initials = ?, rating = ?,
         is_active = ?, sort_order = ?, updated_at = ? WHERE id = ?`
    )
    .bind(
      body.quote ? JSON.stringify(body.quote) : row.quote_json,
      body.name ?? row.author_name,
      body.role !== undefined ? (body.role ? JSON.stringify(body.role) : null) : row.role_json,
      body.initials ?? row.initials,
      body.rating ?? row.rating,
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : row.is_active,
      body.sort_order ?? row.sort_order,
      new Date().toISOString(),
      row.id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM testimonials WHERE id = ?').bind(row.id).first<TestimonialRow>();
  return ok(c, updated ? mapTestimonial(updated) : null);
});

/* DELETE /testimonials/:id */
cms.delete('/testimonials/:id', requireAuth, requirePermission('cms.delete'), async (c) => {
  const db = c.env.DB;
  const result = await db.prepare('DELETE FROM testimonials WHERE id = ?').bind(c.req.param('id')).run();
  const deleted = (result as unknown as { meta?: { changes?: number } }).meta?.changes ?? 1;
  if (deleted === 0) throw new AppError('NOT_FOUND', 'Testimonial not found');
  return ok(c, { deleted: true });
});

/* ═══════════════════ SETTINGS ═══════════════════ */

/* GET /settings — whitelisted public site settings */
cms.get('/settings', async (c) => {
  const rows = (
    await c.env.DB
      .prepare(
        `SELECT key, value_json FROM system_settings WHERE key IN (${SETTING_KEYS.map(() => '?').join(',')})`
      )
      .bind(...SETTING_KEYS)
      .all<{ key: string; value_json: string }>()
  ).results;

  const settings: Record<string, unknown> = {};
  for (const row of rows) {
    settings[row.key] = parseJson<unknown>(row.value_json, null);
  }
  return ok(c, settings);
});

/* PATCH /settings — admin upsert (whitelisted keys only) */
const settingsSchema = z.object({
  site_name: z.string().min(1).max(120).optional(),
  support_email: z.string().max(200).optional(),
  support_phone: z.string().max(60).optional(),
  footer_about: biSchema.optional(),
  footer_address: biSchema.optional(),
  footer_legal_note: biSchema.optional(),
  contact_intro: biSchema.optional()
});

cms.patch('/settings', requireAuth, requirePermission('cms.edit'), async (c) => {
  const body = await parseJsonBody(c, settingsSchema);
  const db = c.env.DB;
  const user = c.get('user');
  const now = new Date().toISOString();

  const entries = Object.entries(body as Record<string, unknown>);
  if (entries.length === 0) throw new AppError('VALIDATION_ERROR', 'No settings to update');

  await db.batch(
    entries.map(([key, value]) =>
      db
        .prepare(
          `INSERT INTO system_settings (key, value_json, type, description, updated_by, updated_at)
           VALUES (?,?,?,?,?,?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
        )
        .bind(key, JSON.stringify(value), typeof value === 'object' ? 'json' : 'string', 'Portal content', user?.id ?? null, now)
    )
  );

  const rows = (
    await db
      .prepare(
        `SELECT key, value_json FROM system_settings WHERE key IN (${SETTING_KEYS.map(() => '?').join(',')})`
      )
      .bind(...SETTING_KEYS)
      .all<{ key: string; value_json: string }>()
  ).results;

  const settings: Record<string, unknown> = {};
  for (const row of rows) {
    settings[row.key] = parseJson<unknown>(row.value_json, null);
  }
  return ok(c, settings);
});

/* ═══════════════════ CONTACT ═══════════════════ */

interface ContactRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: string;
  ip_address: string | null;
  created_at: string;
}

/* POST /contact — public contact form (rate-limited 5/hour/IP) */
const contactSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().regex(EMAIL_PATTERN, 'A valid email is required').max(200),
  phone: z.string().max(30).optional(),
  subject: z.string().min(3).max(200),
  message: z.string().min(10).max(4000),
  locale: z.enum(['en', 'ne']).optional()
});

cms.post('/contact', rateLimitPerIp(5, 60 * 60 * 1000, 'cms-contact'), async (c) => {
  const body = await parseJsonBody(c, contactSchema);
  const db = c.env.DB;
  const id = uuid();
  await db
    .prepare(
      `INSERT INTO contact_messages (id, name, email, phone, subject, message, status, ip_address, user_agent, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      id,
      body.name.trim(),
      body.email.trim().toLowerCase(),
      body.phone?.trim() || null,
      body.subject.trim(),
      body.message.trim(),
      'new',
      clientIp(c),
      c.req.header('user-agent')?.slice(0, 300) ?? null,
      new Date().toISOString()
    )
    .run();

  return ok(c, { received: true, id }, null, 201);
});

/* GET /contact-messages — admin inbox (paginated) */
cms.get('/contact-messages', requireAuth, requirePermission('support.view'), async (c) => {
  const page = Math.max(1, Number(c.req.query('page') ?? '1') || 1);
  const perPage = Math.min(50, Math.max(5, Number(c.req.query('per_page') ?? '20') || 20));
  const statusFilter = c.req.query('status');
  const where = statusFilter && ['new', 'read', 'resolved'].includes(statusFilter) ? 'WHERE status = ?' : '';

  const total =
    (
      await c.env.DB
        .prepare(`SELECT COUNT(*) AS n FROM contact_messages ${where}`)
        .bind(...(where ? [statusFilter] : []))
        .first<{ n: number }>()
    )?.n ?? 0;

  const rows = (
    await c.env.DB
      .prepare(`SELECT * FROM contact_messages ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .bind(...(where ? [statusFilter] : []), perPage, (page - 1) * perPage)
      .all<ContactRow>()
  ).results;

  return ok(c, rows, { page, per_page: perPage, total, total_pages: Math.ceil(total / perPage) });
});

/* PATCH /contact-messages/:id — mark read / resolved */
const contactPatchSchema = z.object({
  status: z.enum(['new', 'read', 'resolved'])
});

cms.patch('/contact-messages/:id', requireAuth, requirePermission('support.edit'), async (c) => {
  const body = await parseJsonBody(c, contactPatchSchema);
  const db = c.env.DB;
  const row = await db.prepare('SELECT id FROM contact_messages WHERE id = ?').bind(c.req.param('id')).first();
  if (!row) throw new AppError('NOT_FOUND', 'Contact message not found');

  await db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').bind(body.status, row.id).run();
  const updated = await db.prepare('SELECT * FROM contact_messages WHERE id = ?').bind(row.id).first<ContactRow>();
  return ok(c, updated);
});

/* ═══════════════════ NEWSLETTER ═══════════════════ */

const newsletterSchema = z.object({
  email: z.string().regex(EMAIL_PATTERN, 'A valid email is required').max(200),
  locale: z.enum(['en', 'ne']).optional()
});

/* POST /newsletter — public subscribe (rate-limited 10/hour/IP) */
cms.post('/newsletter', rateLimitPerIp(10, 60 * 60 * 1000, 'cms-newsletter'), async (c) => {
  const body = await parseJsonBody(c, newsletterSchema);
  const db = c.env.DB;
  const email = body.email.trim().toLowerCase();

  const existing = await db.prepare('SELECT id FROM newsletter_subscribers WHERE email = ?').bind(email).first();
  if (existing) {
    return ok(c, { subscribed: true, already: true });
  }

  const id = uuid();
  await db
    .prepare('INSERT INTO newsletter_subscribers (id, email, locale, created_at) VALUES (?,?,?,?)')
    .bind(id, email, body.locale ?? 'en', new Date().toISOString())
    .run();

  return ok(c, { subscribed: true, already: false }, null, 201);
});

/* GET /newsletter/subscribers — admin count + list */
cms.get('/newsletter/subscribers', requireAuth, requirePermission('support.view'), async (c) => {
  const rows = (
    await c.env.DB
      .prepare('SELECT id, email, locale, created_at FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 200')
      .all<{ id: string; email: string; locale: string; created_at: string }>()
  ).results;
  return ok(c, rows);
});

export default cms;
