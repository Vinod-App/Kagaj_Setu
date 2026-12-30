/* ═══════════════════════════════════════════════════════════════
   eKagajSetu API — local Bun entry point (port 3001).

   Runtime plan:
     1. Construct local D1 (bun:sqlite) + R2 (filesystem) adapters.
     2. Apply pending migrations (idempotent, tracked in
        d1_migrations).
     3. Seed dev data when ENVIRONMENT !== 'production' and the
        seed_version marker is stale (INSERT OR IGNORE — never
        duplicates).
     4. Serve the SAME Hono app used on Cloudflare Workers, with the
        adapters injected as bindings:
          Bun.serve({ fetch: (req) => app.fetch(req, env) })

   CLI:
     bun run dev                      -> hot-reload dev server :3001
     bun index.ts --migrate-only      -> apply migrations, exit
     bun index.ts --seed-only         -> migrate + seed, exit
   ═══════════════════════════════════════════════════════════════ */

import { createApp } from './src/app';
import { D1Local } from './src/adapters/d1-local';
import { R2Local } from './src/adapters/r2-local';
import { runMigrations } from './src/db/migrate';
import { registerPdfRenderer } from './src/lib/engine/pdf-registry';
import { htmlToPdfBytes } from './src/lib/engine/pdf';
import { registerDocxPdfRenderer } from './src/lib/engine/docxpdf-registry';
import { sofficeDocxToPdf } from './src/lib/engine/soffice';
import { runSeed } from './src/db/seed';
import { runPhase4Seed } from './src/db/seed-phase4';
import { runPhase5Seed } from './src/db/seed-phase5';
import { runPhase6Seed } from './src/db/seed-phase6';
import { runPhase7Seed } from './src/db/seed-phase7';
import { runThreePlansSeed } from './src/db/seed-three-plans';
import { runMasterTemplateSeed } from './src/db/seed-master';
import { runMoaAoaSeed } from './src/db/seed-moa-aoa';
import { runMoaAoaCardSeed } from './src/db/seed-moa-aoa-card';
import { runSingleMoaAoaSeed } from './src/db/seed-moa-aoa-single';
import { runApplicationSeed } from './src/db/seed-application';
import { runAddressChangeSeed } from './src/db/seed-address-change';
import { runNameChangeSeed } from './src/db/seed-name-change';
import { runCapitalChangeSeed } from './src/db/seed-capital-change';
import { runShareTransferSeed } from './src/db/seed-share-transfer';
import { runPratiLipiSeed } from './src/db/seed-prati-lipi';
import { runDeclarationSeed } from './src/db/seed-declaration';
import { runAgmMinuteSeed } from './src/db/seed-agm-minute';
import { runDafa51Seed } from './src/db/seed-dafa51';
import { runDafa92Seed } from './src/db/seed-dafa92';
import { runAuditorChangeSeed } from './src/db/seed-auditor-change';
import { runGeneralMinuteSeed } from './src/db/seed-general-minute';
import { runInitialInfoCardSeed } from './src/db/seed-initial-info';
import { runEmpowermentCardSeed } from './src/db/seed-empowerment-contract';
import { runPublicToPrivateCardSeed } from './src/db/seed-public-to-private';
import { runPrivateToPublicCardSeed } from './src/db/seed-private-to-public';
import { runForeignCompanyBranchLiaisonSeed } from './src/db/seed-foreign-company-branch-liaison';
import { runCompanyMergerCardSeed } from './src/db/seed-company-merger';
import { runFooterPagesSeed } from './src/db/seed-footer-pages';
import { logLine, logError } from './src/lib/logger';
import type { Env } from './src/types';

const CLI_ARGS = new Set(process.argv.slice(2));

const PORT = Number(process.env.PORT ?? 3001);
const DB_LOCAL_PATH = process.env.DB_LOCAL_PATH ?? './data/kagazsetu.db';
const R2_LOCAL_DIR = process.env.R2_LOCAL_DIR ?? './data/r2';

const env: Env = {
  DB: undefined as unknown as Env['DB'], // replaced below before serving
  BUCKET: undefined as unknown as Env['BUCKET'],
  ENVIRONMENT: process.env.ENVIRONMENT ?? 'development',
  API_VERSION: process.env.API_VERSION ?? 'v1',
  CORS_ORIGINS: process.env.CORS_ORIGINS ?? '*',
  SESSION_TTL_HOURS: process.env.SESSION_TTL_HOURS ?? '168',
  PBKDF2_ITERATIONS: process.env.PBKDF2_ITERATIONS ?? '100000',
  LOG_LEVEL: process.env.LOG_LEVEL ?? 'info',
  /* Phase 2 — authentication & security (all optional, safe defaults) */
  BOOTSTRAP_TOKEN: process.env.BOOTSTRAP_TOKEN,
  OTP_TTL_SECONDS: process.env.OTP_TTL_SECONDS,
  OTP_MAX_ATTEMPTS: process.env.OTP_MAX_ATTEMPTS,
  LOGIN_MAX_FAILURES: process.env.LOGIN_MAX_FAILURES,
  LOGIN_LOCKOUT_MINUTES: process.env.LOGIN_LOCKOUT_MINUTES,
  PASSWORD_RESET_TTL_MINUTES: process.env.PASSWORD_RESET_TTL_MINUTES,
  MAX_SESSIONS_PER_USER: process.env.MAX_SESSIONS_PER_USER,
  COOKIE_SECURE: process.env.COOKIE_SECURE,
  COOKIE_SAMESITE: process.env.COOKIE_SAMESITE,
  /* Phase 8 — optional HTTPS PDF bridge (unused locally: the
     in-process WeasyPrint renderer is registered below). */
  PDF_BRIDGE_URL: process.env.PDF_BRIDGE_URL,
  PDF_BRIDGE_TOKEN: process.env.PDF_BRIDGE_TOKEN
};

async function main(): Promise<void> {
  const db = new D1Local(DB_LOCAL_PATH);
  const bucket = new R2Local(R2_LOCAL_DIR);
  env.DB = db;
  env.BUCKET = bucket;

  /* Phase 8 — the local runtime owns an in-process WeasyPrint
     renderer; the Workers entry instead uses the HTTPS bridge via
     PDF_BRIDGE_URL (see src/lib/engine/pdf-registry.ts). */
  registerPdfRenderer(htmlToPdfBytes);

  /* Master-DOCX templates: DOCX→PDF via LibreOffice headless so the
     PDF is a faithful print of the official Word layout (Baloo and
     Noto Devanagari resolved through fontconfig). */
  registerDocxPdfRenderer(sofficeDocxToPdf);

  const logLevel = env.LOG_LEVEL;

  /* 1 ── Migrations (idempotent) ─────────────────────────────── */
  const migration = await runMigrations(db);
  logLine('info', { message: 'migrations', applied: migration.applied, skipped: migration.skipped }, logLevel);

  if (CLI_ARGS.has('--migrate-only')) {
    db.close();
    return;
  }

  /* 2 ── Dev seed (marker-guarded, INSERT OR IGNORE) ────────── */
  const seedReport = await runSeed(db, env);
  if (seedReport.seeded) {
    logLine('info', { message: 'seed applied', counts: seedReport.counts }, logLevel);
  } else {
    logLine('debug', { message: 'seed skipped', reason: seedReport.reason }, logLevel);
  }

  /* 2b ── Phase 4 document templates (idempotent, per-code) ── */
  await runPhase4Seed(db);

  /* 2c ── Phase 5 compliance rules + demo data (idempotent) ── */
  const phase5Report = await runPhase5Seed(db);
  if (phase5Report.rules > 0 || phase5Report.tasks > 0 || phase5Report.processes > 0 || phase5Report.archivedDuplicates > 0) {
    logLine('info', { message: 'phase5 seed applied', ...phase5Report }, logLevel);
  }

  /* 2d ── Phase 6 billing catalogue (idempotent, marker-guarded) ── */
  const phase6Report = await runPhase6Seed(db);
  if (phase6Report.skipped) {
    logLine('debug', { message: 'phase6 seed skipped', reason: phase6Report.skipped }, logLevel);
  } else {
    logLine('info', { message: 'phase6 seed applied', ...phase6Report }, logLevel);
  }

  /* 2e ── Phase 7 notification templates + settings (idempotent) ── */
  const phase7Report = await runPhase7Seed(db);
  if (phase7Report.templates > 0 || phase7Report.settings > 0) {
    logLine('info', { message: 'phase7 seed applied', ...phase7Report }, logLevel);
  }

  /* 2e-2 ── Three-plan subscription model (Free / Daily / Monthly,
     marker-guarded; legacy plans deactivated for new purchases) ── */
  const threePlansReport = await runThreePlansSeed(db);
  if (threePlansReport.skipped) {
    logLine('debug', { message: 'three-plans seed skipped', reason: threePlansReport.skipped }, logLevel);
  } else {
    logLine('info', { message: 'three-plans seed applied', ...threePlansReport }, logLevel);
  }

  /* 2f ── Official master-DOCX template publication (idempotent,
     self-healing bucket copies; runs AFTER the DOCX→PDF renderer is
     registered so the reference PDF can be produced) ── */
  try {
    const masterReport = await runMasterTemplateSeed(db, bucket);
    logLine(masterReport.published ? 'info' : 'debug', { message: 'master template seed', ...masterReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'master template seed failed', error: String(error) }, logLevel);
  }

  /* 2g ── प्रवन्धपत्र + नियमावली master (A and S Market original) —
     the full 13-page MOA+AOA for the Private Limited Company
     Registration service, plus the Company Objectives Library ── */
  try {
    const moaReport = await runMoaAoaSeed(db, bucket);
    logLine(moaReport.published ? 'info' : 'debug', { message: 'moa-aoa master seed', ...moaReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'moa-aoa master seed failed', error: String(error) }, logLevel);
  }

  /* 2h ── प्रा.लि. कम्पनी दर्ता निवेदन master (application.docx
     original) — its own service card "Application for New Company
     Registration" + template for the official registration
     application ── */
  try {
    const appReport = await runApplicationSeed(db, bucket);
    logLine(appReport.published ? 'info' : 'debug', { message: 'application master seed', ...appReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'application master seed failed', error: String(error) }, logLevel);
  }

  /* 2i ── MOA & AOA service card — the paid प्रवन्धपत्र / नियमावली
     card (रू 1,500) now renders from the SAME original A and S
     Market master: publishes the moa-aoa template + retires the
     generic Phase-4 moa/aoa block templates ── */
  try {
    const cardReport = await runMoaAoaCardSeed(db, bucket);
    logLine(cardReport.published ? 'info' : 'debug', { message: 'moa-aoa card seed', ...cardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'moa-aoa card seed failed', error: String(error) }, logLevel);
  }

  /* 2j ── SINGLE-COMPANY प्रवन्धपत्र + नियमावली + दर्ता निवेदन
     master (Anshu Mart_Single.docx original, एकल शेयरधनी) — its
     own template attached to the SAME free registration service;
     the wizard selects it when the Company-setup dashboard choice
     is "एकल कम्पनी" (entity_mode = single) ── */
  try {
    const singleReport = await runSingleMoaAoaSeed(db, bucket);
    logLine(singleReport.published ? 'info' : 'debug', { message: 'single-company moa-aoa master seed', ...singleReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'single-company moa-aoa master seed failed', error: String(error) }, logLevel);
  }

  /* 2k ── दर्ता ठेगाना परिवर्तन master (Neha_Tech_Address_Change
     original) — the official five-part registered-office
     address-change pack published on the EXISTING address-change
     service card (generic Phase-4 version archived) ── */
  try {
    const addrReport = await runAddressChangeSeed(db, bucket);
    logLine(addrReport.published ? 'info' : 'debug', { message: 'address-change master seed', ...addrReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'address-change master seed failed', error: String(error) }, logLevel);
  }

  /* 2l ── कम्पनीको नाम परिवर्तन master
     (Company_Name_Change_Dynamic_Template original) — the official
     seven-page company name-change pack (application, single
     shareholder decision, three-column details, amended MOA दफा १
     and AOA नियम १) published on the EXISTING name-change service
     card; all thirteen {{placeholders}} of the dynamic master are
     replaced run-aware on the original Word layout ── */
  try {
    const nameReport = await runNameChangeSeed(db, bucket);
    logLine(nameReport.published ? 'info' : 'debug', { message: 'name-change master seed', ...nameReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'name-change master seed failed', error: String(error) }, logLevel);
  }

  /* 2m ── कम्पनीको पूँजी वृद्धि master
     (Company_Capital_Change_Dynamic_Template original) — the
     official four-document capital-increase pack (application,
     single shareholder decision, three-column details, amended MOA
     दफा ६) published on the EXISTING Share Capital Increase service
     card (generic Phase-4 version archived); every one of the
     sixteen {{placeholders}} is replaced run-aware with
     context-specific authorized/issued/paid-up capital mappings on
     the original Word layout ── */
  try {
    const capReport = await runCapitalChangeSeed(db, bucket);
    logLine(capReport.published ? 'info' : 'debug', { message: 'capital-change master seed', ...capReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'capital-change master seed failed', error: String(error) }, logLevel);
  }

  /* 2m-2 ── शेयर हस्तान्तरण (Share Transfer Deed) master — attach
     the CAMIS Share Purchase & Sale dynamic Word template to the
     existing share-transfer template so the Admin Console master-file
     tab (download / reference / test-generate / bindings / upload)
     is available. Bindings are derived from the file's placeholders;
     an existing (or admin-uploaded) master is never overwritten. */
  try {
    const shareTransferReport = await runShareTransferSeed(db, bucket);
    logLine(shareTransferReport.published ? 'info' : 'debug', { message: 'share-transfer master seed', ...shareTransferReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'share-transfer master seed failed', error: String(error) }, logLevel);
  }

  /* 2n ── प्रमाणित प्रतिलिपि (Certified Copy) master
     (Certified_Copy_Request_Dynamic_Template original) — the
     official two-document certified-copy pack (application letter
     + single shareholder / director decision) published on the
     EXISTING Certified Copy card (new template row); the visitor's
     document-type selection (शेयर लगत / दर्ता प्रमाणपत्र /
     प्रबन्धपत्र / नियमावली — one or several) drives the subject,
     the details table and निर्णय १'s क) ख) ग) list through the
     joinRows / switch / listBlock engine ops ── */
  try {
    const cerReport = await runPratiLipiSeed(db, bucket);
    logLine(cerReport.published ? 'info' : 'debug', { message: 'prati-lipi master seed', ...cerReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'prati-lipi master seed failed', error: String(error) }, logLevel);
  }

  /* 2o ── घोषणापत्र (Self-Declaration) masters
     (Neha_Tech_Local_Gov_Self_Declaration_Ready original) — the
     official declaration pack published on the EXISTING Declaration
     card as TWO templates switched by the visitor's declaration-type
     choice: declaration-institutional (संस्थागत — letterhead,
     पत्र/चलानी strip, clauses, thumbprint/stamp, signature) and
     declaration-individual (व्यक्तिगत — titled one-pager); recipient
     category/designation/office/district fully editable, company
     vault prefill, explicit truth + no-dispute confirmations ── */
  try {
    const declReport = await runDeclarationSeed(db, bucket);
    logLine(declReport.published ? 'info' : 'debug', { message: 'declaration master seed', ...declReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'declaration master seed failed', error: String(error) }, logLevel);
  }

  /* 2p ── वार्षिक साधारण सभा (AGM) निवेदन + माइन्युट master
     (AGM_Minute_And_Application_Dynamic_Template original) —
     published on the EXISTING Board Meeting Minute card, linked to
     the वार्षिक साधारण सभा choice of the wizard's five-option
     minute-type picker (दफा ५१ / दफा ९२ / auditor-change / general
     meeting await their own official masters — never the AGM file);
     attendance table rebuilt per attendee from the vault roster,
     auditor fee + editable amount-in-words, balance-sheet date
     phrase kept in sync with the audit fiscal year ── */
  try {
    const agmReport = await runAgmMinuteSeed(db, bucket);
    logLine(agmReport.published ? 'info' : 'debug', { message: 'agm-minute master seed', ...agmReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'agm-minute master seed failed', error: String(error) }, logLevel);
  }

  /* 2q ── दफा ५१ (Section 51) master — DUAL publish on the two
     existing cards: dafa51-logat on Board Meeting Minute (the
     दफा ५१ choice of the five-option minute-type picker) and
     dafa51-capital on Share Capital Increase (the दफा ५१ को लगत
     option of the new two-option format picker — the existing
     capital-increase pack stays as the second option). Both
     masters render from the original दफा ५१ Word layout in
     Unicode Kalimati: clauses (क)–(ञ) + (१), centered headings,
     साविक vs वृद्धि paid-up capital on the capital variant ── */
  try {
    const dafa51Report = await runDafa51Seed(db, bucket);
    logLine(dafa51Report.published ? 'info' : 'debug', { message: 'dafa51 master seed', ...dafa51Report }, logLevel);
  } catch (error) {
    logLine('error', { message: 'dafa51 master seed failed', error: String(error) }, logLevel);
  }

  /* 2r ── दफा ९२ (Section 92) master — published on the EXISTING Board
     Meeting Minute card, linked to the दफा ९२ choice of the
     five-option minute-type picker (AGM and दफा ५१ carry their own
     masters; auditor-change / general meeting await theirs). The
     master renders from the original दफा ९२ Word layout in Unicode
     Kalimati: centered headings, editable addressee + subject with
     the registrar defaults, clauses (क)–(घ) on the source wording,
     and the निवेदकहरु table (सि.नं. | नाम | पद | ठेगाना | हस्ताक्षर)
     rebuilt per signatory from the roster ── */
  try {
    const dafa92Report = await runDafa92Seed(db, bucket);
    logLine(dafa92Report.published ? 'info' : 'debug', { message: 'dafa92 master seed', ...dafa92Report }, logLevel);
  } catch (error) {
    logLine('error', { message: 'dafa92 master seed failed', error: String(error) }, logLevel);
  }

  /* 2s ── लेखापरीक्षक परिवर्तन एवं नियुक्ति (Auditor Change &
     Appointment) master — published on the EXISTING Board Meeting
     Minute card, linked to the अडिटर परिवर्तनको माइन्युट choice of
     the five-option minute-type picker (AGM, दफा ५१ and दफा ९२
     carry their own masters; only सामान्य साधारण सभा awaits
     its own). The master renders from the original three-document
     auditor-change Word pack in Unicode Kalimati: the विशेष साधारण
     सभा / एकल शेयरधनीको निर्णय (माइन्युट) with the उपस्थिति
     attendance table, प्रस्तावहरु and the दफा १११/११२/११३
     unanimous resolutions; the दफा १११(३) OCR intimation letter;
     and the auditor appointment letter ── */
  try {
    const auditorChangeReport = await runAuditorChangeSeed(db, bucket);
    logLine(auditorChangeReport.published ? 'info' : 'debug', { message: 'auditor-change master seed', ...auditorChangeReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'auditor-change master seed failed', error: String(error) }, logLevel);
  }

  /* 2t ── सामान्य साधारण सभा (General Meeting) — the UNIVERSAL
     बैठकको निर्णय (माइन्युट) master, published on the EXISTING
     Board Meeting Minute card and linked to the LAST choice of the
     five-option minute-type picker (AGM, दफा ५१, दफा ९२ and
     अडिटर परिवर्तन already carry their own masters — with this
     seed ALL FIVE are active). The master renders from the
     original universal meeting-minute Word layout in Unicode
     Kalimati — suitable for every government, non-government,
     corporate, committee and general organization: centered entity
     header, meeting-reference table (बैठक/निर्णय नं. · आ.व./सत्र ·
     मिति · समय), centered title, opening sentence, the उपस्थिति
     attendance table (सि.नं. rebuilt per attendee), १. २. ३.
     numbered छलफलका विषय/प्रस्तावहरु, निर्णय नं. १ः २ः ३ः
     numbered निर्णयहरु (both lists reprint in the ORIGINAL
     numbering style via the opt-in listLineTemplate) and the
     तयार गर्ने/सदस्य सचिव + प्रमाणित गर्ने certification block ── */
  try {
    const generalMinuteReport = await runGeneralMinuteSeed(db, bucket);
    logLine(generalMinuteReport.published ? 'info' : 'debug', { message: 'general-minute master seed', ...generalMinuteReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'general-minute master seed failed', error: String(error) }, logLevel);
  }

  /* 2u ── Initial Information & Share Distribution — the NEW
     CAMIS compliance-pack card (कम्पनी स्थापनाको जानकारी तथा
     शुरु शेयर बाँडफाँड): registers ONLY this new service row in
     the public catalogue (Public Portal → All Services + Visitor
     Dashboard → Generate Document picker). Its dedicated
     generator (POST /api/v1/initial-info-share/generate) is fully
     self-contained — no template rows, no other card touched. */
  try {
    const initialInfoCardReport = await runInitialInfoCardSeed(db);
    logLine(initialInfoCardReport.created ? 'info' : 'debug', { message: 'initial-info card seed', ...initialInfoCardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'initial-info card seed failed', error: String(error) }, logLevel);
  }

  /* 2v ── Empowerment Contract — the NEW सशक्तिकरण करारनामा card
     (capacity building / skill transfer / economic-social
     empowerment program suite): registers ONLY this new service
     row in the public catalogue (Public Portal → All Services +
     Visitor Dashboard → Generate Document picker). Its dedicated
     generator (POST /api/v1/empowerment-contract/generate) is
     fully self-contained — no template rows, no other card
     touched. */
  try {
    const empowermentCardReport = await runEmpowermentCardSeed(db);
    logLine(empowermentCardReport.created ? 'info' : 'debug', { message: 'empowerment card seed', ...empowermentCardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'empowerment card seed failed', error: String(error) }, logLevel);
  }

  /* 2v2 ── Public to Private Conversion card (Companies Act 2063 §14 & §21) */
  try {
    const p2pCardReport = await runPublicToPrivateCardSeed(db);
    logLine(p2pCardReport.created ? 'info' : 'debug', { message: 'public-to-private card seed', ...p2pCardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'public-to-private card seed failed', error: String(error) }, logLevel);
  }

  /* 2v3 ── Private to Public Conversion card (Companies Act 2063 §13 & §21) */
  try {
    const prv2pubCardReport = await runPrivateToPublicCardSeed(db);
    logLine(prv2pubCardReport.created ? 'info' : 'debug', { message: 'private-to-public card seed', ...prv2pubCardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'private-to-public card seed failed', error: String(error) }, logLevel);
  }

  /* 2v4 ── Foreign Company Branch Liaison card (Companies Act 2063 §154 & Ch. 16) */
  try {
    const fcblCardReport = await runForeignCompanyBranchLiaisonSeed(db);
    logLine(fcblCardReport.created ? 'info' : 'debug', { message: 'foreign-company-branch-liaison card seed', ...fcblCardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'foreign-company-branch-liaison card seed failed', error: String(error) }, logLevel);
  }

  /* 2v5 ── Company Merger card (Companies Act 2063 & §51(1)) */
  try {
    const mergerCardReport = await runCompanyMergerCardSeed(db);
    logLine(mergerCardReport.created ? 'info' : 'debug', { message: 'company-merger card seed', ...mergerCardReport }, logLevel);
  } catch (error) {
    logLine('error', { message: 'company-merger card seed failed', error: String(error) }, logLevel);
  }

  /* 2w ── Footer topic pages ("Company" + "Legal & Support"):
     bilingual CMS pages at /page/about … /page/support, plus legacy
     footer anchors re-pointed to the dedicated pages (idempotent,
     admin edits preserved). */
  try {
    const footerPagesReport = await runFooterPagesSeed(db);
    logLine(
      footerPagesReport.pages > 0 || footerPagesReport.sections > 0 || footerPagesReport.navUpdated > 0 ? 'info' : 'debug',
      { message: 'footer topic pages seed', ...footerPagesReport },
      logLevel
    );
  } catch (error) {
    logLine('error', { message: 'footer topic pages seed failed', error: String(error) }, logLevel);
  }

  if (CLI_ARGS.has('--seed-only')) {
    db.close();
    return;
  }

  /* 3 ── Serve the shared Hono app ──────────────────────────── */
  const app = createApp();
  Bun.serve({
    port: PORT,
    fetch: (request) => app.fetch(request, env)
  });

  /* 3b ── Keep the tracked SQLite file self-contained ─────────
     The sandbox persists this repository (including the database
     file) through git snapshots taken while the server is live.
     A periodic WAL checkpoint folds the write-ahead log into the
     main .db so every snapshot is complete and restorable. */
  setInterval(() => db.checkpointWal(), 30_000);
  db.checkpointWal();

  logLine(
    'info',
    {
      message: 'ekagajsetu-api listening',
      port: PORT,
      environment: env.ENVIRONMENT ?? 'development',
      version: env.API_VERSION ?? 'v1',
      db: DB_LOCAL_PATH,
      storage: R2_LOCAL_DIR
    },
    logLevel
  );
}

main().catch((error: unknown) => {
  logError({ message: 'fatal_startup_error', error });
  process.exit(1);
});
