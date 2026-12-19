/* ═══════════════════════════════════════════════════════════════
   /api/v1/admin/reports — report builder + exports (Phase 7 §9)

     GET /admin/reports                    catalogue (types + permissions)
     GET /admin/reports/:type?from=&to=&format=json|csv|xls|pdf

   Types & permission gates (server-enforced per type):
     users          users.export
     companies      users.export
     documents      documents.export
     revenue        billing.export
     payments       payments.export
     subscriptions  billing.export
     staff          users.export
     services       services.export

   Formats: json (preview envelope) · csv · xls (SpreadsheetML 2003,
   opens in Excel/LibreOffice/Sheets) · pdf (WeasyPrint table — the
   same renderer used for invoices, Devanagari-capable).
   ═══════════════════════════════════════════════════════════════ */

import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv, D1Database } from '../types';
import { ok } from '../lib/response';
import { AppError } from '../lib/errors';
import { hasPermission, requireAuth } from '../lib/auth';
import { renderPdf } from '../lib/engine/pdf-registry';

const reports = new Hono<AppEnv>();

reports.use('*', requireAuth);

const MAX_ROWS = 5000;

type ReportType =
  | 'users' | 'companies' | 'documents' | 'revenue'
  | 'payments' | 'subscriptions' | 'staff' | 'services';

interface ReportDef {
  type: ReportType;
  permission: string;
  titleEn: string;
  titleNe: string;
  descriptionEn: string;
  descriptionNe: string;
  dateField: string;
  formats: Array<'json' | 'csv' | 'xls' | 'pdf'>;
}

const REPORTS: ReportDef[] = [
  {
    type: 'users', permission: 'users.export',
    titleEn: 'User report', titleNe: 'प्रयोगकर्ता रिपोर्ट',
    descriptionEn: 'Every account with roles, status and login activity',
    descriptionNe: 'भूमिका, स्थिति र लगइन गतिविधिसहित सबै खाता',
    dateField: 'u.created_at', formats: ['json', 'csv', 'xls']
  },
  {
    type: 'companies', permission: 'users.export',
    titleEn: 'Company report', titleNe: 'कम्पनी रिपोर्ट',
    descriptionEn: 'Registered companies with owner and compliance status',
    descriptionNe: 'स्वामी र स्थितिसहित दर्ता भएका कम्पनीहरू',
    dateField: 'c.created_at', formats: ['json', 'csv', 'xls']
  },
  {
    type: 'documents', permission: 'documents.export',
    titleEn: 'Document report', titleNe: 'कागजात रिपोर्ट',
    descriptionEn: 'Generated documents by status, user and type',
    descriptionNe: 'स्थिति, प्रयोगकर्ता र प्रकार अनुसार उत्पादित कागजात',
    dateField: 'd.created_at', formats: ['json', 'csv', 'xls']
  },
  {
    type: 'revenue', permission: 'billing.export',
    titleEn: 'Revenue report', titleNe: 'आम्दानी रिपोर्ट',
    descriptionEn: 'Monthly collected revenue, invoices and refunds',
    descriptionNe: 'मासिक संकलन, बिल र फिर्ता',
    dateField: "strftime('%Y-%m', t.created_at)", formats: ['json', 'csv', 'xls', 'pdf']
  },
  {
    type: 'payments', permission: 'payments.export',
    titleEn: 'Payment report', titleNe: 'भुक्तानी रिपोर्ट',
    descriptionEn: 'Every transaction with gateway, status and verification',
    descriptionNe: 'गेटवे, स्थिति र प्रमाणीकरणसहित सबै लेनदेन',
    dateField: 't.created_at', formats: ['json', 'csv', 'xls', 'pdf']
  },
  {
    type: 'subscriptions', permission: 'billing.export',
    titleEn: 'Subscription report', titleNe: 'सदस्यता रिपोर्ट',
    descriptionEn: 'Plan subscriptions with period and lifecycle status',
    descriptionNe: 'अवधि र स्थितिसहित योजना सदस्यता',
    dateField: 's.created_at', formats: ['json', 'csv', 'xls']
  },
  {
    type: 'staff', permission: 'users.export',
    titleEn: 'Staff report', titleNe: 'कर्मचारी रिपोर्ट',
    descriptionEn: 'Staff accounts, roles, departments and activity',
    descriptionNe: 'कर्मचारी खाता, भूमिका, विभाग र गतिविधि',
    dateField: 'u.created_at', formats: ['json', 'csv', 'xls']
  },
  {
    type: 'services', permission: 'services.export',
    titleEn: 'Service popularity', titleNe: 'सेवा लोकप्रियता',
    descriptionEn: 'Documents generated and revenue per service',
    descriptionNe: 'प्रति सेवा उत्पादित कागजात र आम्दानी',
    dateField: 's.created_at', formats: ['json', 'csv', 'xls', 'pdf']
  }
];

/* ── GET /admin/reports — catalogue ─────────────────────────── */

reports.get('/', async (c) => {
  return ok(c, REPORTS.map((r) => ({
    type: r.type,
    title: { en: r.titleEn, ne: r.titleNe },
    description: { en: r.descriptionEn, ne: r.descriptionNe },
    permission: r.permission,
    formats: r.formats
  })));
});

/* ── SQL per report ─────────────────────────────────────────── */

interface ReportQuery {
  columns: string[];                 // column keys
  labels: string[];                  // English labels for csv/xls/pdf
  sql: (db: D1Database, from: string, to: string) => Promise<Record<string, unknown>[]>;
  summary?: (rows: Record<string, unknown>[]) => Record<string, unknown>;
}

async function qUsers(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.locale, u.account_type,
              u.created_at, u.last_login_at,
              (SELECT GROUP_CONCAT(r.slug) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) AS roles
         FROM users u
        WHERE date(u.created_at) BETWEEN ? AND ?
        ORDER BY u.created_at DESC LIMIT ?`
    ).bind(from, to, MAX_ROWS).all()
  ).results;
}

async function qCompanies(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT c.id, c.name_en, c.name_ne, c.registration_no, c.pan_vat_no, c.company_type,
              c.status, c.created_at, u.email AS owner_email
         FROM companies c LEFT JOIN users u ON u.id = c.owner_user_id
        WHERE date(c.created_at) BETWEEN ? AND ?
        ORDER BY c.created_at DESC LIMIT ?`
    ).bind(from, to, MAX_ROWS).all()
  ).results;
}

async function qDocuments(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT d.id, d.title, d.doc_number, d.status, d.created_at, u.email AS user_email,
              (SELECT COUNT(*) FROM document_files f WHERE f.document_id = d.id) AS files
         FROM generated_documents d LEFT JOIN users u ON u.id = d.user_id
        WHERE date(d.created_at) BETWEEN ? AND ?
        ORDER BY d.created_at DESC LIMIT ?`
    ).bind(from, to, MAX_ROWS).all()
  ).results;
}

async function qRevenue(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT strftime('%Y-%m', t.created_at) AS month,
              COUNT(*) AS transactions,
              SUM(CASE WHEN t.status = 'success' THEN 1 ELSE 0 END) AS successful,
              SUM(CASE WHEN t.status = 'success' THEN t.amount_npr ELSE 0 END) AS collected_npr,
              SUM(CASE WHEN t.status = 'failed' THEN 1 ELSE 0 END) AS failed,
              SUM(CASE WHEN t.status = 'pending' THEN 1 ELSE 0 END) AS pending,
              SUM(t.refunded_npr) AS refunded_npr
         FROM transactions t
        WHERE date(t.created_at) BETWEEN ? AND ?
        GROUP BY month ORDER BY month DESC`
    ).bind(from, to).all()
  ).results;
}

async function qPayments(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT t.id, t.gateway, t.amount_npr, t.status, t.gateway_txn_ref, t.verification_method,
              t.verified_at, t.refunded_npr, t.created_at, u.email AS user_email
         FROM transactions t LEFT JOIN users u ON u.id = t.user_id
        WHERE date(t.created_at) BETWEEN ? AND ?
        ORDER BY t.created_at DESC LIMIT ?`
    ).bind(from, to, MAX_ROWS).all()
  ).results;
}

async function qSubscriptions(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT s.id, u.email AS user_email, p.slug AS plan, s.billing_period, s.status,
              s.starts_at, s.ends_at, s.auto_renew, s.created_at
         FROM subscriptions s
         JOIN subscription_plans p ON p.id = s.plan_id
         LEFT JOIN users u ON u.id = s.user_id
        WHERE date(s.created_at) BETWEEN ? AND ?
        ORDER BY s.created_at DESC LIMIT ?`
    ).bind(from, to, MAX_ROWS).all()
  ).results;
}

async function qStaff(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT u.id, u.full_name, u.email, u.status, u.last_login_at, u.created_at,
              (SELECT GROUP_CONCAT(r.slug) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id) AS roles,
              sp.department, sp.designation, sp.employee_code
         FROM users u
         LEFT JOIN staff_profiles sp ON sp.user_id = u.id
        WHERE EXISTS (SELECT 1 FROM user_roles ur2 JOIN roles r2 ON r2.id = ur2.role_id WHERE ur2.user_id = u.id AND r2.slug != 'customer')
          AND date(u.created_at) BETWEEN ? AND ?
        ORDER BY u.created_at DESC LIMIT ?`
    ).bind(from, to, MAX_ROWS).all()
  ).results;
}

async function qServices(db: D1Database, from: string, to: string) {
  return (
    await db.prepare(
      `SELECT sv.slug,
              json_extract(sv.title_json, '$.en') AS title_en,
              json_extract(sv.title_json, '$.ne') AS title_ne,
              sv.is_free, sv.price_npr, sv.pricing_type, sv.popularity,
              (SELECT COUNT(*) FROM generated_documents d JOIN document_templates dt ON dt.id = d.template_id
                WHERE dt.service_id = sv.id AND date(d.created_at) BETWEEN ? AND ?) AS documents_generated
         FROM services sv
        ORDER BY documents_generated DESC, sv.popularity DESC`
    ).bind(from, to).all()
  ).results;
}

const QUERIES: Record<ReportType, ReportQuery> = {
  users: {
    columns: ['id', 'full_name', 'email', 'phone', 'roles', 'status', 'locale', 'account_type', 'created_at', 'last_login_at'],
    labels: ['ID', 'Name', 'Email', 'Phone', 'Roles', 'Status', 'Locale', 'Account type', 'Created', 'Last login'],
    sql: qUsers
  },
  companies: {
    columns: ['id', 'name_en', 'name_ne', 'registration_no', 'pan_vat_no', 'company_type', 'status', 'owner_email', 'created_at'],
    labels: ['ID', 'Name (EN)', 'Name (NE)', 'Registration no', 'PAN/VAT', 'Type', 'Status', 'Owner', 'Created'],
    sql: qCompanies
  },
  documents: {
    columns: ['id', 'title', 'doc_number', 'status', 'user_email', 'files', 'created_at'],
    labels: ['ID', 'Title', 'Doc number', 'Status', 'User', 'Files', 'Created'],
    sql: qDocuments
  },
  revenue: {
    columns: ['month', 'transactions', 'successful', 'failed', 'pending', 'collected_npr', 'refunded_npr'],
    labels: ['Month', 'Transactions', 'Successful', 'Failed', 'Pending', 'Collected (NPR)', 'Refunded (NPR)'],
    sql: qRevenue,
    summary: (rows) => ({
      total_collected_npr: rows.reduce((s, r) => s + Number(r.collected_npr ?? 0), 0),
      total_transactions: rows.reduce((s, r) => s + Number(r.transactions ?? 0), 0),
      total_refunded_npr: rows.reduce((s, r) => s + Number(r.refunded_npr ?? 0), 0)
    })
  },
  payments: {
    columns: ['id', 'user_email', 'gateway', 'amount_npr', 'status', 'gateway_txn_ref', 'verification_method', 'verified_at', 'refunded_npr', 'created_at'],
    labels: ['Transaction ID', 'User', 'Gateway', 'Amount (NPR)', 'Status', 'Gateway ref', 'Verified by', 'Verified at', 'Refunded (NPR)', 'Created'],
    sql: qPayments,
    summary: (rows) => ({
      rows: rows.length,
      success: rows.filter((r) => r.status === 'success').length,
      collected_npr: rows.filter((r) => r.status === 'success').reduce((s, r) => s + Number(r.amount_npr ?? 0), 0)
    })
  },
  subscriptions: {
    columns: ['id', 'user_email', 'plan', 'billing_period', 'status', 'starts_at', 'ends_at', 'auto_renew', 'created_at'],
    labels: ['ID', 'User', 'Plan', 'Period', 'Status', 'Starts', 'Ends', 'Auto renew', 'Created'],
    sql: qSubscriptions,
    summary: (rows) => ({ rows: rows.length, active: rows.filter((r) => r.status === 'active').length })
  },
  staff: {
    columns: ['id', 'full_name', 'email', 'roles', 'department', 'designation', 'employee_code', 'status', 'last_login_at', 'created_at'],
    labels: ['ID', 'Name', 'Email', 'Roles', 'Department', 'Designation', 'Employee code', 'Status', 'Last login', 'Created'],
    sql: qStaff
  },
  services: {
    columns: ['slug', 'title_en', 'title_ne', 'pricing_type', 'is_free', 'price_npr', 'popularity', 'documents_generated'],
    labels: ['Slug', 'Title (EN)', 'Title (NE)', 'Pricing', 'Free', 'Price (NPR)', 'Popularity', 'Documents generated'],
    sql: qServices,
    summary: (rows) => ({ services: rows.length, documents: rows.reduce((s, r) => s + Number(r.documents_generated ?? 0), 0) })
  }
};

/* ── format helpers ─────────────────────────────────────────── */

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(labels: string[], rows: Record<string, unknown>[], columns: string[]): string {
  const lines = [labels.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => csvCell(row[c])).join(','));
  }
  return lines.join('\r\n');
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** SpreadsheetML 2003 — real Excel-openable .xls without external deps. */
function toXls(title: string, labels: string[], rows: Record<string, unknown>[], columns: string[]): string {
  const header = labels.map((l) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${xmlEscape(l)}</Data></Cell>`).join('');
  const body = rows
    .map((row) => {
      const cells = columns
        .map((c) => {
          const v = row[c];
          if (typeof v === 'number') return `<Cell><Data ss:Type="Number">${v}</Data></Cell>`;
          return `<Cell><Data ss:Type="String">${xmlEscape(v === null || v === undefined ? '' : String(v))}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles><Style ss:ID="hdr"><Font ss:Bold="1"/></Style></Styles>
 <Worksheet ss:Name="${xmlEscape(title.slice(0, 28))}">
  <Table><Row>${header}</Row>${body}</Table>
 </Worksheet>
</Workbook>`;
}

async function toPdf(c: Context<AppEnv>, title: string, labels: string[], rows: Record<string, unknown>[], columns: string[]): Promise<Response> {
  const head = labels.map((l) => `<th>${xmlEscape(l)}</th>`).join('');
  const body = rows
    .slice(0, 500)
    .map((row) => `<tr>${columns.map((c) => `<td>${xmlEscape(row[c] === null || row[c] === undefined ? '' : String(row[c]))}</td>`).join('')}</tr>`)
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { font-family: "Noto Sans Devanagari", sans-serif; font-size: 9pt; }
    h1 { font-size: 14pt; margin: 0 0 2pt; }
    p.meta { color: #555; font-size: 8pt; margin: 0 0 12pt; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1f3f9; text-align: left; font-size: 7.5pt; padding: 4pt 5pt; border-bottom: 1pt solid #99a; }
    td { font-size: 7.5pt; padding: 3.5pt 5pt; border-bottom: 0.5pt solid #ccd; word-break: break-word; }
    tr:nth-child(even) td { background: #fafbfe; }
  </style></head><body>
    <h1>eKagajSetu — ${xmlEscape(title)}</h1>
    <p class="meta">Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · ${rows.length} rows</p>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
  </body></html>`;
  const bytes = await renderPdf(html, c.env);
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="ekagajsetu-${title.toLowerCase().replace(/\W+/g, '-')}.pdf"`
    }
  });
}

/* ── GET /admin/reports/:type ───────────────────────────────── */

reports.get('/:type', async (c) => {
  const type = c.req.param('type') as ReportType;
  const def = REPORTS.find((r) => r.type === type);
  if (!def) throw new AppError('NOT_FOUND', `Unknown report type '${type}'`);

  /* per-type permission gate — checked before any data leaves the DB */
  const caller = c.get('user');
  if (!caller) throw new AppError('UNAUTHORIZED', 'Authentication required');
  if (!hasPermission(caller, def.permission)) {
    throw new AppError('FORBIDDEN', `Missing permission: ${def.permission}`);
  }

  const format = (c.req.query('format') ?? 'json') as 'json' | 'csv' | 'xls' | 'pdf';
  if (!def.formats.includes(format)) {
    throw new AppError('VALIDATION_ERROR', `Report '${type}' does not support format '${format}' (use: ${def.formats.join(', ')})`);
  }

  const to = c.req.query('to') ?? new Date().toISOString().slice(0, 10);
  const from = c.req.query('from') ?? new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    throw new AppError('VALIDATION_ERROR', 'from/to must be YYYY-MM-DD');
  }

  const query = QUERIES[type];
  const rows = await query.sql(c.env.DB, from, to);

  if (format === 'json') {
    return ok(c, {
      type,
      title: { en: def.titleEn, ne: def.titleNe },
      from, to,
      columns: query.columns,
      labels: query.labels,
      rows,
      summary: query.summary ? query.summary(rows) : { rows: rows.length },
      generated_at: new Date().toISOString()
    });
  }

  const fileBase = `ekagajsetu-${type}-${from}-to-${to}`;
  if (format === 'csv') {
    return new Response(toCsv(query.labels, rows, query.columns), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileBase}.csv"`
      }
    });
  }
  if (format === 'xls') {
    return new Response(toXls(def.titleEn, query.labels, rows, query.columns), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.ms-excel',
        'Content-Disposition': `attachment; filename="${fileBase}.xls"`
      }
    });
  }
  return toPdf(c, def.titleEn, query.labels, rows, query.columns);
});

export default reports;
