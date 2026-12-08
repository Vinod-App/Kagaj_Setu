# Phase 7 — Complete Admin Operations, Analytics & System Management

**Status: COMPLETE — 89/89 verification checks passed**

All remaining Admin Dashboard modules are implemented, database-driven and browser-verified. The existing `Admin.tsx` / `AdminOps.tsx` design is preserved — every module keeps the original amber-accent admin design system (Cards, Tables, Modals, Tabs, Badges, bilingual NE/EN copy, toasts).

---

## 1. Admin Dashboard (Overview)

`GET /admin/stats` was expanded from 7 basic counts to the complete metric set — **all computed live from the database**:

| Metric | Source |
|---|---|
| Total Users | `COUNT(users)` |
| Active Users | users with `last_login_at` within 30 days |
| Companies | `COUNT(companies)` |
| Generated Documents | `COUNT(generated_documents)` |
| Free / Paid Documents | split by settled per-document transactions |
| Revenue | `SUM(transactions.amount_npr) WHERE status='success'` |
| Transactions | `COUNT(transactions)` |
| Subscriptions (active) | `COUNT(subscriptions) WHERE status='active'` |
| Pending Processes | `government_processes` not completed/cancelled |
| Support Tickets | tickets `open`/`pending` |

Plus: top-5 services by documents generated, 6-month monthly series (users / documents / revenue — null-safe), and plan mix. The Overview screen now renders **zero prototype numbers** — KPI cards, revenue trend chart, plan-distribution donut, top services list, system health (live `/health` probe) and gateway meters (live billing stats) are all real data. Fixed during testing: the monthly-series query double-formatted `strftime` producing a NULL month that crashed the chart.

## 2. User Management

- Search (name/email), status tabs (all/active/suspended), **role filter**, pagination — live from `GET /users`.
- **Profile details modal (360°)**: `GET /admin/users/:id/profile` aggregates user + roles + staff profile + counts (documents, companies, subscriptions, transactions, tickets, lifetime value) + recent documents / companies / subscriptions / activity (audit trail).
- **Suspension with reason + notify**: `PATCH /users/:id` now accepts `reason` and `notify_user`; writes `user.suspended` / `user.restored` audit events with context, revokes all sessions, and delivers the bilingual `account.suspended` / `account.restored` in-app notification. Self-suspension and non-super-admin touching super admins are refused.
- **CSV export** streams from the reports module (real download, not a toast).

## 3. Staff Management — NEW MODULE

New `StaffPage` (`/admin/staff` nav item, permission `users.view`) over the existing `/admin/staff` API:
- Staff accounts list with role filter, status filter, search, pagination.
- Create staff (email, name, password ≥ 10 chars, roles, department, designation, must-change-password).
- Edit: roles, department/designation, status, **module restrictions** (deny-list chips).
- **Activity log** modal (audit trail per staff member) and **Reset access** (revoke sessions + optional temp password).

## 4. Service & Template Management

Existing Phase 3/4 modules confirmed complete and preserved: Government Office management, Service management, Category management (AdminCatalog), Template management with **versioning, review → publish workflow** (draft → reviewed → approved → archived with approver stamps) and **template pricing** (free / price / gov fee / requires payment per template) in AdminTemplates. No changes were needed — verified mounted and permission-gated.

## 5. Payment Operations

Completed with the missing **Invoices** section: PaymentsOps now shows all recent invoices (staff sees every user's), status badges and **PDF download** links, alongside the existing transactions (per-gateway filters + reconciliation), refund workflow (approve → process), webhook ledger, gateway health meters and monthly collection. Financial reports live in the new Reports module.

## 6. CMS

Confirmed complete from Phase 3 (13 content blocks, preview + publish flows). Verified: pages list, home sections resolve, `?preview=1` gated to admins.

## 7. Notifications — NEW SYSTEM

**Migration 0012** added `notification_templates` + delivery tracking columns on `notifications`.

- **Dispatcher** (`src/lib/notify.ts`): in-app rows always written; email/SMS follow provider settings (`notify.email_provider`, `notify.sms_provider`) — `log` mode records an honest dry-run ledger (`delivery_status='logged'`), unconfigured providers record explicit failures. **No fake delivery claims.**
- **15 bilingual (NE+EN) templates** seeded: payment success/failed/refunded, subscription activated/renewed/cancelled, process deadline/milestone, compliance due-soon/overdue, account suspended/restored/welcome, ticket replied/status-changed — with `{{token}}` variables.
- **Event-driven**: payment settlement, failure, refunds, subscription activation/renewal/cancellation, ticket replies/status changes and account suspension/restoration all dispatch automatically (best-effort — never blocks the business flow).
- **Admin UI** (Notifications module, 3 tabs): Broadcast composer (audiences all/paid/free/at-risk with **live counts**, channels in-app/email/sms, {{name}} tokens, preview), **"Send due reminders"** (idempotent per day compliance + process deadline scan), Template manager (edit NE/EN title/body, activate/deactivate), Outbox ledger with per-channel delivery stats.
- **User APIs**: `GET /notifications` (unread filter + counter), mark-read, mark-all-read — available for the user-facing inbox.

## 8. Support Tickets — NEW MODULE

**Migration 0012** added `ticket_replies` (thread + `attachments_json` → R2 + `is_system` trail).

- Create ticket (user or admin), ticket numbers `TKT-YYYYMMDD-XXXX`.
- Admin list: scope=all, status/priority filters, search, open + high-priority counts.
- **Ticket detail modal**: full thread (staff vs user styling), **file attachments** (multipart upload → R2, validated 10 MB / type-whitelist), reply box, **assign to staff**, status + priority selects.
- **Resolution history**: every status/priority/assignment change appends an `is_system` trail row *and* writes a `ticket.updated` audit event; the owner is notified in-app on staff replies and status changes.
- Data isolation: customers see only their own tickets (verified); closed tickets reject new replies.

## 9. Reports — NEW MODULE

`GET /admin/reports/:type?from&to&format=json|csv|xls|pdf` — 8 report types (users, companies, documents, revenue, payments, subscriptions, staff, service popularity), each with a **server-side per-type permission gate** (`users.export`, `documents.export`, `billing.export`, `payments.export`, `services.export`):

- **JSON** preview envelope (columns, labels, rows, summary) powering the on-screen table + summary chips.
- **CSV** export with quoted/escaped cells.
- **Excel** export — SpreadsheetML 2003 (opens in Excel / LibreOffice / Google Sheets, no dependencies).
- **PDF** export via the same WeasyPrint pipeline used for invoices (verified `%PDF` magic bytes).

New `ReportsPage` (`/admin/reports`): date-range picker, 8 report cards with per-format buttons, preview modal with the first 100 rows + summary + download buttons.

## 10. Audit Logs

- Live trail with **filters** (action search, entity type) + pagination + **CSV export** (`audit.export` permission).
- **Immutability guaranteed by construction**: no PUT/PATCH/DELETE route exists on `/admin/audit-logs` for anyone, including super admins (verified 404). Every Phase 7 mutation writes specific events (`user.suspended`, `user.restored`, `staff.*`, `role.created`, `role.permissions_updated`, `ticket.updated`, `notifications.broadcast`, `system.backup_downloaded`) on top of the automatic mutation trail and the Phase 2 auth events (login, failed login, password changes).

## 11. System Settings — REWRITTEN (real data)

11 groups in a block-nav layout (matching AdminCms's pattern), all read/write against `system_settings` with audit-logged patches:

General · Website · Language · Email (provider + SMTP fields) · SMS (provider + Sparrow SMS fields) · Payment (live gateway status summary; keys managed in Plans → Gateways) · Security (session TTL, max sessions, lockout, password policy) · Storage (live R2/media/document stats) · Backup (**super-admin-only full 48-table JSON dump**, download audit-logged) · Documents (default page/language/numbering scope) · Notifications (due-reminder window).

## 12. Testing

`mini-services/api/scripts/verify-phase7.ts` — **89/89 checks passed** across 12 sections (full output in `docs/phase7/verify-output.txt`):

```
§1  Admin dashboard (real DB metrics)      5/5
§2  User management                       13/13
§3  Staff management                       7/7
§4  Roles & permissions                    6/6
§5  Payment operations                     5/5
§6  CMS (mounted + preview)                3/3
§7  Notifications                         10/10
§8  Support tickets                       10/10
§9  Reports (CSV / Excel / PDF)           15/15
§10 Audit logs (immutable)                 5/5
§11 System settings & backup               6/6
§12 Permission restrictions                4/4
```

Highlights: suspension → blocked login (403) → notification delivered → audit event → restoration; staff CRUD + reset access; custom role with copied permissions; real file attachment through R2; PDF/Excel/CSV downloads verified byte-level; audit immutability (404 on mutation attempts); customer blocked from every admin endpoint; data isolation on tickets and invoices; CSRF enforced on mutations; anonymous requests rejected.

**Browser verification**: logged in as super admin, all **15 admin sections** render and navigate with **zero page errors**; real data confirmed in every module (users table, staff rows, ticket thread with system trail + attachment, 8 report cards, 15 templates, live settings values). Screenshots in `download/phase7-*.png`.

## Files Changed

**Backend** (`mini-services/api`): `migrations/0012_phase7_ops.sql` (new) · `src/lib/notify.ts` (new) · `src/routes/notifications.ts` (new) · `src/routes/support.ts` (new) · `src/routes/admin-reports.ts` (new) · `src/routes/admin.ts` (stats upgrade, roles CRUD + permission save, user profile aggregate, audit export, storage stats, backup) · `src/routes/users.ts` (reason/notify) · `src/routes/index.ts` (mounts) · `src/lib/billing.ts` + `admin-billing.ts` + `subscriptions.ts` (event notifications) · `src/db/seed-phase7.ts` (new) · `index.ts` (boot) · `scripts/verify-phase7.ts` (new)

**Frontend**: `src/lib/api/phase7-hooks.ts` (new) · `src/arena/screens/Admin.tsx` (real-data Overview, Staff + Reports nav) · `src/arena/screens/AdminOps.tsx` (UsersManager, RolesManager, TicketsPage, BroadcastPage, AuditPage, AdminSettings rebuilt live; PaymentsOps + invoices) · `src/arena/screens/AdminStaff.tsx` (new) · `src/arena/screens/AdminReports.tsx` (new)

## Known Scope Notes (honest limits)

- Email/SMS live sending requires provider credentials in Settings; without them the system records an explicit dry-run/failure status — it never claims a delivery that did not happen.
- The user-facing notification inbox UI (bell panel) is not part of the admin module scope; the user-side APIs (`GET /notifications`, mark-read) are live and ready for it.
- Report PDFs contain English column labels with raw data values (numbers/emails/dates); Nepali template titles are not translated inside PDF exports.
