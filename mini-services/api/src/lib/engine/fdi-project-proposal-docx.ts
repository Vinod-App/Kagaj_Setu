/* ═══════════════════════════════════════════════════════════════
   FDI Project Proposal Nepal — Times New Roman .docx generator.

   Strictly matches FDI_Project_Proposal_Nepal_Template.docx /
   FDI_Project_Proposal_Nepal.docx:
     • English, Times New Roman, A4 page layout
     • Navy (#1E3A8A) title banner & table headers
     • Alternating zebra rows (#F8FAFC) & soft-blue totals (#EFF6FF)
     • Sections 1–11 submitted under FITTA, Government of Nepal

   Uses Packer.toBlob() so it runs cleanly on both Bun and
   Cloudflare Workers with zero node:* imports.
   ═══════════════════════════════════════════════════════════════ */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';

const FONT = 'Times New Roman';
const NAVY = '1E3A8A';
const SOFT_BLUE = 'EFF6FF';
const ZEBRA = 'F8FAFC';
const BORDER_HEX = 'CBD5E1';

export interface FdiMachineryRow {
  desc: string;
  src: string;
  qty: string;
  cost: string;
}

export interface FdiPnlYear {
  rev: string;
  cogs: string;
  gp: string;
  opex: string;
  dep: string;
  pbt: string;
  tax: string;
  npat: string;
}

export interface FdiProjectProposalPayload {
  // Step 1 — Particulars & Executive Summary
  company_name: string;
  registered_address: string;
  project_site: string;
  industry_sector: string;
  industry_scale: string;
  submission_date: string;
  exec_overview: string;
  exec_objectives: string;
  exec_cost_summary: string;
  exec_fdi_amount: string;
  exec_employment: string;
  exec_benefits: string;

  // Step 2 — Investor Profile
  fi_name: string;
  fi_country: string;
  fi_reg_no: string;
  fi_address: string;
  fi_contact: string;
  fi_activities: string;
  fi_share_pct: string;
  lp_name: string;
  lp_reg_no: string;
  lp_address: string;
  lp_share_pct: string;
  investor_capability: string;
  investor_track_record: string;

  // Step 3 — Description, Market & Technical
  desc_products: string;
  desc_capacity: string;
  desc_technology: string;
  desc_location: string;
  mkt_target: string;
  mkt_demand: string;
  mkt_plan: string;
  mkt_advantage: string;
  tech_process: string;
  tech_land_building: string;
  tech_raw_materials: string;
  tech_utilities: string;
  machinery: FdiMachineryRow[];
  m_total_cost: string;

  // Step 4 — Organization & HR
  org_structure: string;
  hr_training: string;
  hr_mgr_np: string;
  hr_mgr_fn: string;
  hr_mgr_tot: string;
  hr_tech_np: string;
  hr_tech_fn: string;
  hr_tech_tot: string;
  hr_adm_np: string;
  hr_adm_fn: string;
  hr_adm_tot: string;
  hr_uns_np: string;
  hr_uns_fn: string;
  hr_uns_tot: string;
  hr_tot_np: string;
  hr_tot_fn: string;
  hr_tot_all: string;

  // Step 5 — Project Cost & Means of Financing
  c_land_npr: string;
  c_land_usd: string;
  c_land_pct: string;
  c_bldg_npr: string;
  c_bldg_usd: string;
  c_bldg_pct: string;
  c_mach_npr: string;
  c_mach_usd: string;
  c_mach_pct: string;
  c_furn_npr: string;
  c_furn_usd: string;
  c_furn_pct: string;
  c_pre_npr: string;
  c_pre_usd: string;
  c_pre_pct: string;
  c_fix_npr: string;
  c_fix_usd: string;
  c_fix_pct: string;
  c_wc_npr: string;
  c_wc_usd: string;
  c_wc_pct: string;
  c_tot_npr: string;
  c_tot_usd: string;

  fin_fe_npr: string;
  fin_fe_usd: string;
  fin_fe_pct: string;
  fin_le_npr: string;
  fin_le_usd: string;
  fin_le_pct: string;
  fin_ln_npr: string;
  fin_ln_usd: string;
  fin_ln_pct: string;
  fin_tot_npr: string;
  fin_tot_usd: string;
  remit_phase1: string;
  remit_phase2: string;

  // Step 6 — 5-Year Projections & KPIs
  y1: FdiPnlYear;
  y2: FdiPnlYear;
  y3: FdiPnlYear;
  y4: FdiPnlYear;
  y5: FdiPnlYear;
  kpi_bep: string;
  kpi_payback: string;
  kpi_irr: string;
  kpi_roi: string;
  kpi_npv: string;
  kpi_de: string;

  // Step 7 — Environment, Schedule & Declaration
  env_waste: string;
  env_compliance: string;
  env_csr: string;
  imp_1: string;
  imp_2: string;
  imp_3: string;
  imp_4: string;
  imp_5: string;
  imp_6: string;
  imp_labels?: string[];
  declaration_text?: string;
  currency_note?: string;
  sig_name: string;
  sig_designation: string;
  sig_date: string;
}

export const DEFAULT_FDI_DECLARATION =
  'We hereby declare that all information presented in this Project Proposal is true and accurate to the best of our knowledge. We commit to complying with all applicable laws and regulations of Nepal, including the Foreign Investment and Technology Transfer Act (FITTA), Companies Act, Industrial Enterprises Act, Labor Act, prevailing tax laws, and Nepal Rastra Bank (NRB) foreign exchange directives.';

export const DEFAULT_FDI_IMP_LABELS = [
  'FDI Approval & Company Registration',
  'Capital Injection (via Nepal Rastra Bank)',
  'Site Acquisition / Lease & Setup',
  'Procurement & Installation of Machinery',
  'Recruitment & Staff Training',
  'Trial Run & Commercial Operation'
];

export const DEFAULT_FDI_CURRENCY_NOTE = 'USD equivalents are indicative and subject to prevailing NRB exchange rates.';

function v(val: string | undefined | null, fallback = '—'): string {
  const s = (val ?? '').trim();
  return s.length > 0 ? s : fallback;
}

function run(text: string, opts: { bold?: boolean; italic?: boolean; size?: number; color?: string } = {}): TextRun {
  return new TextRun({
    text,
    bold: opts.bold ?? false,
    italics: opts.italic ?? false,
    size: opts.size ?? 20, // 10pt
    color: opts.color ?? '111827',
    font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }
  });
}

function para(
  children: TextRun[] | string,
  opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; bottomBorder?: boolean } = {}
): Paragraph {
  const runs = typeof children === 'string' ? [run(children)] : children;
  return new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 80, line: 260 },
    border: opts.bottomBorder
      ? { bottom: { style: BorderStyle.SINGLE, size: 12, color: NAVY, space: 4 } }
      : undefined,
    children: runs
  });
}

function sectionHeading(text: string): Paragraph {
  return para([run(text, { bold: true, size: 24, color: NAVY })], {
    before: 200,
    after: 90,
    bottomBorder: true
  });
}

function subHeading(text: string): Paragraph {
  return para([run(text, { bold: true, size: 21, color: '0F172A' })], {
    before: 120,
    after: 60
  });
}

function bullet(label: string | null, text: string): Paragraph {
  const runs = label
    ? [run('•  ', { bold: true, color: NAVY }), run(`${label}: `, { bold: true }), run(v(text))]
    : [run('•  ', { bold: true, color: NAVY }), run(v(text))];
  return new Paragraph({
    spacing: { after: 55, line: 250 },
    indent: { left: 260, hanging: 160 },
    children: runs
  });
}

const CELL_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: BORDER_HEX
};

const ALL_BORDERS = {
  top: CELL_BORDER,
  bottom: CELL_BORDER,
  left: CELL_BORDER,
  right: CELL_BORDER
};

function tCell(
  text: string,
  opts: {
    pct?: number;
    shade?: string;
    bold?: boolean;
    color?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    size?: number;
  } = {}
): TableCell {
  return new TableCell({
    width: opts.pct ? { size: opts.pct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.shade ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shade } : undefined,
    borders: ALL_BORDERS,
    margins: { top: 75, bottom: 75, left: 110, right: 110 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0, line: 240 },
        children: [run(text, { bold: opts.bold, color: opts.color ?? '111827', size: opts.size ?? 19 })]
      })
    ]
  });
}

function kvTable(headerLeft: string, headerRight: string, rows: Array<[string, string]>): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell(headerLeft, { pct: 42, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell(headerRight, { pct: 58, shade: NAVY, bold: true, color: 'FFFFFF' })
        ]
      }),
      ...rows.map(([k, val], idx) =>
        new TableRow({
          cantSplit: true,
          children: [
            tCell(k, { pct: 42, shade: idx % 2 === 1 ? ZEBRA : undefined }),
            tCell(v(val), { pct: 58, shade: idx % 2 === 1 ? ZEBRA : undefined })
          ]
        })
      )
    ]
  });
}

export function fdiProjectProposalFileName(companyName?: string): string {
  const slug = (companyName || 'fdi-project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42) || 'fdi-project';
  return `${slug}-fdi-project-proposal-nepal.docx`;
}

export async function buildFdiProjectProposalDocx(d: FdiProjectProposalPayload): Promise<Uint8Array> {
  const machRows: FdiMachineryRow[] = d.machinery.length > 0 ? d.machinery : [
    { desc: '', src: '', qty: '', cost: '' }
  ];
  const impLabels = (d.imp_labels && d.imp_labels.length === 6) ? d.imp_labels : DEFAULT_FDI_IMP_LABELS;
  const impVals = [d.imp_1, d.imp_2, d.imp_3, d.imp_4, d.imp_5, d.imp_6];
  const years = [d.y1, d.y2, d.y3, d.y4, d.y5];

  const bannerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY },
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: NAVY },
              bottom: { style: BorderStyle.NONE, size: 0, color: NAVY },
              left: { style: BorderStyle.NONE, size: 0, color: NAVY },
              right: { style: BorderStyle.NONE, size: 0, color: NAVY }
            },
            margins: { top: 240, bottom: 240, left: 260, right: 260 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 80 },
                children: [run('PROJECT PROPOSAL', { bold: true, size: 42, color: 'FFFFFF' })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 0 },
                children: [run('For Foreign Direct Investment (FDI) Approval in Nepal', { size: 24, color: 'E2E8F0' })]
              })
            ]
          })
        ]
      })
    ]
  });

  const machineryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell('S.N.', { pct: 8, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER }),
          tCell('Description of Machinery / Equipment', { pct: 38, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell('Source', { pct: 20, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER }),
          tCell('Qty', { pct: 12, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER }),
          tCell('Est. Cost (NPR)', { pct: 22, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.RIGHT })
        ]
      }),
      ...machRows.map((m, i) =>
        new TableRow({
          cantSplit: true,
          children: [
            tCell(String(i + 1), { pct: 8, shade: i % 2 === 1 ? ZEBRA : undefined, align: AlignmentType.CENTER }),
            tCell(v(m.desc), { pct: 38, shade: i % 2 === 1 ? ZEBRA : undefined }),
            tCell(v(m.src), { pct: 20, shade: i % 2 === 1 ? ZEBRA : undefined, align: AlignmentType.CENTER }),
            tCell(v(m.qty), { pct: 12, shade: i % 2 === 1 ? ZEBRA : undefined, align: AlignmentType.CENTER }),
            tCell(v(m.cost), { pct: 22, shade: i % 2 === 1 ? ZEBRA : undefined, align: AlignmentType.RIGHT })
          ]
        })
      ),
      new TableRow({
        cantSplit: true,
        children: [
          tCell('', { pct: 8, shade: SOFT_BLUE }),
          tCell('Total Estimated Cost', { pct: 38, shade: SOFT_BLUE, bold: true }),
          tCell('', { pct: 20, shade: SOFT_BLUE }),
          tCell('', { pct: 12, shade: SOFT_BLUE }),
          tCell(v(d.m_total_cost), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT })
        ]
      })
    ]
  });

  const hrTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell('Category', { pct: 40, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell('Nepali Nationals', { pct: 20, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER }),
          tCell('Foreign Nationals', { pct: 20, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER }),
          tCell('Total', { pct: 20, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER })
        ]
      }),
      new TableRow({ children: [tCell('Managerial / Executive', { pct: 40 }), tCell(v(d.hr_mgr_np, '0'), { pct: 20, align: AlignmentType.CENTER }), tCell(v(d.hr_mgr_fn, '0'), { pct: 20, align: AlignmentType.CENTER }), tCell(v(d.hr_mgr_tot, '0'), { pct: 20, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Technical / Skilled', { pct: 40, shade: ZEBRA }), tCell(v(d.hr_tech_np, '0'), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER }), tCell(v(d.hr_tech_fn, '0'), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER }), tCell(v(d.hr_tech_tot, '0'), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Administrative / Support', { pct: 40 }), tCell(v(d.hr_adm_np, '0'), { pct: 20, align: AlignmentType.CENTER }), tCell(v(d.hr_adm_fn, '0'), { pct: 20, align: AlignmentType.CENTER }), tCell(v(d.hr_adm_tot, '0'), { pct: 20, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Unskilled / General', { pct: 40, shade: ZEBRA }), tCell(v(d.hr_uns_np, '0'), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER }), tCell(v(d.hr_uns_fn, '0'), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER }), tCell(v(d.hr_uns_tot, '0'), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Total Employment', { pct: 40, shade: SOFT_BLUE, bold: true }), tCell(v(d.hr_tot_np, '0'), { pct: 20, shade: SOFT_BLUE, bold: true, align: AlignmentType.CENTER }), tCell(v(d.hr_tot_fn, '0'), { pct: 20, shade: SOFT_BLUE, bold: true, align: AlignmentType.CENTER }), tCell(v(d.hr_tot_all, '0'), { pct: 20, shade: SOFT_BLUE, bold: true, align: AlignmentType.CENTER })] })
    ]
  });

  const costTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell('Capital Head', { pct: 40, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell('Amount (NPR)', { pct: 22, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.RIGHT }),
          tCell('Amount (USD Eq.)', { pct: 22, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.RIGHT }),
          tCell('% of Total', { pct: 16, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER })
        ]
      }),
      new TableRow({ children: [tCell('Land & Land Development / Lease Deposit', { pct: 40 }), tCell(v(d.c_land_npr), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_land_usd), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_land_pct), { pct: 16, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Building & Civil Construction / Renovation', { pct: 40, shade: ZEBRA }), tCell(v(d.c_bldg_npr), { pct: 22, shade: ZEBRA, align: AlignmentType.RIGHT }), tCell(v(d.c_bldg_usd), { pct: 22, shade: ZEBRA, align: AlignmentType.RIGHT }), tCell(v(d.c_bldg_pct), { pct: 16, shade: ZEBRA, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Machinery, Plant & Equipment', { pct: 40 }), tCell(v(d.c_mach_npr), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_mach_usd), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_mach_pct), { pct: 16, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Office Furniture, Fixtures & Vehicles', { pct: 40, shade: ZEBRA }), tCell(v(d.c_furn_npr), { pct: 22, shade: ZEBRA, align: AlignmentType.RIGHT }), tCell(v(d.c_furn_usd), { pct: 22, shade: ZEBRA, align: AlignmentType.RIGHT }), tCell(v(d.c_furn_pct), { pct: 16, shade: ZEBRA, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Pre-operating & Registration Expenses', { pct: 40 }), tCell(v(d.c_pre_npr), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_pre_usd), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_pre_pct), { pct: 16, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Subtotal Fixed Capital (A)', { pct: 40, shade: SOFT_BLUE, bold: true }), tCell(v(d.c_fix_npr), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT }), tCell(v(d.c_fix_usd), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT }), tCell(v(d.c_fix_pct), { pct: 16, shade: SOFT_BLUE, bold: true, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Working Capital Reserve (3 months) (B)', { pct: 40 }), tCell(v(d.c_wc_npr), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_wc_usd), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.c_wc_pct), { pct: 16, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Total Project Cost (A + B)', { pct: 40, shade: SOFT_BLUE, bold: true }), tCell(v(d.c_tot_npr), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT }), tCell(v(d.c_tot_usd), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT }), tCell('100%', { pct: 16, shade: SOFT_BLUE, bold: true, align: AlignmentType.CENTER })] })
    ]
  });

  const financingTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell('Source of Finance', { pct: 40, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell('Amount (NPR)', { pct: 22, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.RIGHT }),
          tCell('Amount (USD Eq.)', { pct: 22, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.RIGHT }),
          tCell('% Share', { pct: 16, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER })
        ]
      }),
      new TableRow({ children: [tCell('Foreign Investor Equity', { pct: 40 }), tCell(v(d.fin_fe_npr), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.fin_fe_usd), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.fin_fe_pct), { pct: 16, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Local Investor Equity (if JV)', { pct: 40, shade: ZEBRA }), tCell(v(d.fin_le_npr), { pct: 22, shade: ZEBRA, align: AlignmentType.RIGHT }), tCell(v(d.fin_le_usd), { pct: 22, shade: ZEBRA, align: AlignmentType.RIGHT }), tCell(v(d.fin_le_pct), { pct: 16, shade: ZEBRA, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Term Loan / Working Capital Loan', { pct: 40 }), tCell(v(d.fin_ln_npr), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.fin_ln_usd), { pct: 22, align: AlignmentType.RIGHT }), tCell(v(d.fin_ln_pct), { pct: 16, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Total Financing', { pct: 40, shade: SOFT_BLUE, bold: true }), tCell(v(d.fin_tot_npr), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT }), tCell(v(d.fin_tot_usd), { pct: 22, shade: SOFT_BLUE, bold: true, align: AlignmentType.RIGHT }), tCell('100%', { pct: 16, shade: SOFT_BLUE, bold: true, align: AlignmentType.CENTER })] })
    ]
  });

  const pnlDefs: Array<{ label: string; key: keyof FdiPnlYear; highlight?: boolean }> = [
    { label: 'Total Revenue / Sales', key: 'rev', highlight: true },
    { label: 'Cost of Goods Sold / Direct Cost', key: 'cogs' },
    { label: 'Gross Profit', key: 'gp' },
    { label: 'Operating & Admin Expenses', key: 'opex' },
    { label: 'Depreciation & Interest', key: 'dep' },
    { label: 'Profit Before Tax (PBT)', key: 'pbt' },
    { label: 'Corporate Income Tax', key: 'tax' },
    { label: 'Net Profit After Tax (NPAT)', key: 'npat', highlight: true }
  ];

  const pnlTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell('Particulars', { pct: 30, shade: NAVY, bold: true, color: 'FFFFFF' }),
          ...['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5'].map((y) =>
            tCell(y, { pct: 14, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.RIGHT })
          )
        ]
      }),
      ...pnlDefs.map((row, idx) => {
        const shade = row.highlight ? SOFT_BLUE : idx % 2 === 1 ? ZEBRA : undefined;
        return new TableRow({
          cantSplit: true,
          children: [
            tCell(row.label, { pct: 30, shade, bold: row.highlight, size: 18 }),
            ...years.map((yr) =>
              tCell(v(yr[row.key]), { pct: 14, shade, bold: row.highlight, align: AlignmentType.RIGHT, size: 18 })
            )
          ]
        });
      })
    ]
  });

  const kpiTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tCell('Indicator', { pct: 30, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell('Value', { pct: 20, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER }),
          tCell('Indicator', { pct: 30, shade: NAVY, bold: true, color: 'FFFFFF' }),
          tCell('Value', { pct: 20, shade: NAVY, bold: true, color: 'FFFFFF', align: AlignmentType.CENTER })
        ]
      }),
      new TableRow({ children: [tCell('Break-Even Point (BEP)', { pct: 30 }), tCell(v(d.kpi_bep), { pct: 20, align: AlignmentType.CENTER }), tCell('Payback Period', { pct: 30 }), tCell(v(d.kpi_payback), { pct: 20, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Internal Rate of Return (IRR)', { pct: 30, shade: ZEBRA }), tCell(v(d.kpi_irr), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER }), tCell('Return on Investment (ROI)', { pct: 30, shade: ZEBRA }), tCell(v(d.kpi_roi), { pct: 20, shade: ZEBRA, align: AlignmentType.CENTER })] }),
      new TableRow({ children: [tCell('Net Present Value (NPV)', { pct: 30 }), tCell(v(d.kpi_npv), { pct: 20, align: AlignmentType.CENTER }), tCell('Debt-Equity Ratio', { pct: 30 }), tCell(v(d.kpi_de), { pct: 20, align: AlignmentType.CENTER })] })
    ]
  });

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 60, type: WidthType.PERCENTAGE },
            borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
            children: [
              para(`Authorized Signatory Name: ${v(d.sig_name)}`, { after: 30 }),
              para(`Designation: ${v(d.sig_designation)}`, { after: 30 }),
              para(`Date: ${v(d.sig_date)}`, { after: 0 })
            ]
          }),
          new TableCell({
            width: { size: 40, type: WidthType.PERCENTAGE },
            borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
            children: [
              para('', { after: 120 }),
              para('______________________________', { align: AlignmentType.CENTER, after: 20 }),
              para('Signature & Company Stamp', { align: AlignmentType.CENTER, after: 0 })
            ]
          })
        ]
      })
    ]
  });

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: 20, color: '111827' }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 820, bottom: 820, left: 960, right: 960 }
          }
        },
        children: [
          bannerTable,
          para([run('Submitted under the Foreign Investment and Technology Transfer Act (FITTA), Government of Nepal', { italic: true, size: 19, color: '475569' })], {
            align: AlignmentType.CENTER,
            before: 100,
            after: 160
          }),
          kvTable('Project Particulars', 'Details', [
            ['Proposed Name of the Company / Industry', d.company_name],
            ['Proposed Registered Office Address', d.registered_address],
            ['Proposed Project / Factory Site', d.project_site],
            ['Sector / Category of Industry', d.industry_sector],
            ['Scale of Industry', d.industry_scale],
            ['Date of Submission', d.submission_date]
          ]),

          sectionHeading('1. Executive Summary'),
          bullet('Overview', d.exec_overview),
          bullet('Objectives & Scope', d.exec_objectives),
          bullet('Project Cost & Financing', d.exec_cost_summary),
          bullet('Foreign Investment', d.exec_fdi_amount),
          bullet('Employment Generation', d.exec_employment),
          bullet('Economic & Social Benefits', d.exec_benefits),

          sectionHeading('2. Background & Investor Profile'),
          subHeading('2.1 Details of the Foreign Investor(s)'),
          kvTable('Particulars', 'Details', [
            ['Full Name / Corporate Name', d.fi_name],
            ['Nationality / Country of Incorporation', d.fi_country],
            ['Registration / Passport No.', d.fi_reg_no],
            ['Registered Address', d.fi_address],
            ['Contact Email & Phone', d.fi_contact],
            ['Major Business Activities', d.fi_activities],
            ['Proposed Shareholding (%)', d.fi_share_pct]
          ]),
          subHeading('2.2 Details of Local Partner(s) (If Joint Venture)'),
          kvTable('Particulars', 'Details', [
            ['Full Name / Corporate Name', d.lp_name],
            ['Citizenship / Registration No.', d.lp_reg_no],
            ['Address', d.lp_address],
            ['Proposed Shareholding (%)', d.lp_share_pct]
          ]),
          subHeading('2.3 Experience & Track Record'),
          bullet(null, d.investor_capability),
          bullet(null, d.investor_track_record),

          sectionHeading('3. Project Description & Scope'),
          bullet('Nature of Products / Services', d.desc_products),
          bullet('Project Capacity', d.desc_capacity),
          bullet('Technology & Innovation', d.desc_technology),
          bullet('Location & Infrastructure', d.desc_location),

          sectionHeading('4. Market Analysis & Strategy'),
          bullet('Target Market', d.mkt_target),
          bullet('Demand & Supply Analysis', d.mkt_demand),
          bullet('Marketing & Distribution Plan', d.mkt_plan),
          bullet('Competitive Advantage', d.mkt_advantage),

          sectionHeading('5. Technical Plan & Operations'),
          subHeading('5.1 Production / Service Delivery Process'),
          para(v(d.tech_process), { after: 80 }),
          subHeading('5.2 Land, Building & Civil Works'),
          para(v(d.tech_land_building), { after: 80 }),
          subHeading('5.3 Machinery, Equipment & Tools'),
          machineryTable,
          subHeading('5.4 Raw Materials & Utilities'),
          bullet('Raw Materials', d.tech_raw_materials),
          bullet('Utilities', d.tech_utilities),

          sectionHeading('6. Organization, Management & Human Resource Plan'),
          para([run('Management Structure: ', { bold: true }), run(v(d.org_structure))], { after: 80 }),
          hrTable,
          para([run('Skill & Knowledge Transfer: ', { bold: true }), run(v(d.hr_training))], { before: 80, after: 80 }),

          sectionHeading('7. Project Cost & Financing Plan'),
          subHeading('7.1 Total Project Cost Breakdown'),
          costTable,
          subHeading('7.2 Means of Financing'),
          financingTable,
          subHeading('7.3 Fund Injection / Equity Remittance Schedule'),
          bullet('Phase 1', d.remit_phase1),
          bullet('Phase 2 / Subsequent', d.remit_phase2),
          para([run(`Note: ${d.currency_note || DEFAULT_FDI_CURRENCY_NOTE}`, { italic: true, size: 17, color: '64748B' })], { before: 40, after: 60 }),

          sectionHeading('8. Financial Projections (5 Years)'),
          subHeading('8.1 Projected Profit & Loss Summary (in NPR)'),
          pnlTable,
          subHeading('8.2 Key Financial Indicators'),
          kpiTable,

          sectionHeading('9. Environmental & Social Impact'),
          bullet(null, d.env_waste),
          bullet(null, d.env_compliance),
          bullet(null, d.env_csr),

          sectionHeading('10. Implementation Schedule'),
          kvTable(
            'Phase / Activity',
            'Estimated Timeline',
            impLabels.map((lbl, idx) => [lbl, impVals[idx] ?? ''])
          ),

          sectionHeading('11. Conclusion & Declaration'),
          para(d.declaration_text || DEFAULT_FDI_DECLARATION, { after: 200 }),
          sigTable
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}
