/* ═══════════════════════════════════════════════════════════════
   FDI Project Proposal Nepal — dedicated generator route.

   GET  /fdi-project-proposal           Format descriptor + defaults
   POST /fdi-project-proposal/generate  Validates payload & streams
                                        the Navy #1E3A8A FITTA .docx

   Fully self-contained: touches no other service, route, or DB table.
   ═══════════════════════════════════════════════════════════════ */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import {
  buildFdiProjectProposalDocx,
  DEFAULT_FDI_CURRENCY_NOTE,
  DEFAULT_FDI_DECLARATION,
  DEFAULT_FDI_IMP_LABELS,
  fdiProjectProposalFileName,
  type FdiProjectProposalPayload
} from '../lib/engine/fdi-project-proposal-docx';
import { requireAuth } from '../lib/auth';
import { openServiceGenerationGate } from '../lib/service-generation-gate';

const opt = (max = 3000) => z.string().max(max).optional().default('');

const pnlSchema = z.object({
  rev: opt(120),
  cogs: opt(120),
  gp: opt(120),
  opex: opt(120),
  dep: opt(120),
  pbt: opt(120),
  tax: opt(120),
  npat: opt(120)
});

const generateSchema = z.object({
  company_name: z.string().min(1, 'company_name is required').max(400),
  registered_address: opt(600),
  project_site: opt(600),
  industry_sector: opt(300),
  industry_scale: opt(200),
  submission_date: opt(120),
  exec_overview: opt(4000),
  exec_objectives: opt(4000),
  exec_cost_summary: opt(1500),
  exec_fdi_amount: opt(400),
  exec_employment: opt(400),
  exec_benefits: opt(4000),

  fi_name: opt(400),
  fi_country: opt(200),
  fi_reg_no: opt(200),
  fi_address: opt(600),
  fi_contact: opt(300),
  fi_activities: opt(2000),
  fi_share_pct: opt(60),
  lp_name: opt(400),
  lp_reg_no: opt(200),
  lp_address: opt(600),
  lp_share_pct: opt(60),
  investor_capability: opt(3000),
  investor_track_record: opt(3000),

  desc_products: opt(3000),
  desc_capacity: opt(1000),
  desc_technology: opt(3000),
  desc_location: opt(2000),
  mkt_target: opt(2000),
  mkt_demand: opt(3000),
  mkt_plan: opt(3000),
  mkt_advantage: opt(3000),
  tech_process: opt(4000),
  tech_land_building: opt(3000),
  tech_raw_materials: opt(3000),
  tech_utilities: opt(2000),
  machinery: z.array(z.object({
    desc: opt(500),
    src: opt(200),
    qty: opt(80),
    cost: opt(120)
  })).optional().default([]),
  m_total_cost: opt(120),

  org_structure: opt(2000),
  hr_training: opt(3000),
  hr_mgr_np: opt(40), hr_mgr_fn: opt(40), hr_mgr_tot: opt(40),
  hr_tech_np: opt(40), hr_tech_fn: opt(40), hr_tech_tot: opt(40),
  hr_adm_np: opt(40), hr_adm_fn: opt(40), hr_adm_tot: opt(40),
  hr_uns_np: opt(40), hr_uns_fn: opt(40), hr_uns_tot: opt(40),
  hr_tot_np: opt(40), hr_tot_fn: opt(40), hr_tot_all: opt(40),

  c_land_npr: opt(100), c_land_usd: opt(100), c_land_pct: opt(40),
  c_bldg_npr: opt(100), c_bldg_usd: opt(100), c_bldg_pct: opt(40),
  c_mach_npr: opt(100), c_mach_usd: opt(100), c_mach_pct: opt(40),
  c_furn_npr: opt(100), c_furn_usd: opt(100), c_furn_pct: opt(40),
  c_pre_npr: opt(100), c_pre_usd: opt(100), c_pre_pct: opt(40),
  c_fix_npr: opt(100), c_fix_usd: opt(100), c_fix_pct: opt(40),
  c_wc_npr: opt(100), c_wc_usd: opt(100), c_wc_pct: opt(40),
  c_tot_npr: opt(100), c_tot_usd: opt(100),

  fin_fe_npr: opt(100), fin_fe_usd: opt(100), fin_fe_pct: opt(40),
  fin_le_npr: opt(100), fin_le_usd: opt(100), fin_le_pct: opt(40),
  fin_ln_npr: opt(100), fin_ln_usd: opt(100), fin_ln_pct: opt(40),
  fin_tot_npr: opt(100), fin_tot_usd: opt(100),
  remit_phase1: opt(1000),
  remit_phase2: opt(1000),

  y1: pnlSchema,
  y2: pnlSchema,
  y3: pnlSchema,
  y4: pnlSchema,
  y5: pnlSchema,
  kpi_bep: opt(100),
  kpi_payback: opt(100),
  kpi_irr: opt(100),
  kpi_roi: opt(100),
  kpi_npv: opt(100),
  kpi_de: opt(100),

  env_waste: opt(2000),
  env_compliance: opt(2000),
  env_csr: opt(2000),
  imp_1: opt(200), imp_2: opt(200), imp_3: opt(200),
  imp_4: opt(200), imp_5: opt(200), imp_6: opt(200),
  imp_labels: z.array(z.string().max(300)).optional(),
  declaration_text: opt(3000),
  currency_note: opt(500),
  sig_name: opt(300),
  sig_designation: opt(300),
  sig_date: opt(120)
});

const fdiProjectProposalRoutes = new Hono<AppEnv>();

fdiProjectProposalRoutes.get('/', (c) =>
  ok(c, {
    format: 'FDI Project Proposal Nepal (FITTA, Government of Nepal)',
    font: 'Times New Roman',
    output: 'docx',
    defaults: {
      declaration_text: DEFAULT_FDI_DECLARATION,
      imp_labels: DEFAULT_FDI_IMP_LABELS,
      currency_note: DEFAULT_FDI_CURRENCY_NOTE
    }
  })
);

fdiProjectProposalRoutes.post('/generate', requireAuth, async (c) => {
  const json = await c.req.json().catch(() => null);
  if (!json) {
    return c.json(
      { success: false, error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON' } },
      400
    );
  }
  const parsed = generateSchema.safeParse(json);
  if (!parsed.success) {
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload',
          details: parsed.error.issues
        }
      },
      400
    );
  }

  const gate = await openServiceGenerationGate(c, 'fdi-project-proposal-nepal');
  let bytes: Uint8Array;
  try {
    bytes = await gate.markBytes(await buildFdiProjectProposalDocx(parsed.data as FdiProjectProposalPayload));
    await gate.finish();
  } catch (e) {
    await gate.fail();
    throw e;
  }

  const fileName = fdiProjectProposalFileName(parsed.data.company_name);
  return c.body(bytes.buffer as ArrayBuffer, 200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  });
});

export default fdiProjectProposalRoutes;
