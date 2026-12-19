/* ═══════════════════════════════════════════════════════════════
   Joint Venture Agreement — dedicated DOCX renderer (English)

   Builds the official Joint Venture Agreement for filing with the
   Department of Industry, Tripureswor, Kathmandu, Nepal under the
   Foreign Investment and Technology Transfer Act, 2075 (2019)
   (FITTA) and the FITTA Rules, 2077 (2021), exactly per the
   uploaded dynamic template (Joint_Venture_Agreement_DOI_FDI):

   • Centered title banner (JOINT VENTURE AGREEMENT) + italic
     submission subtitle line
   • Intro execution line + the two party blocks (1. FOREIGN
     INVESTOR — PARTY OF THE FIRST PART, 2. DOMESTIC / NEPALESE
     PARTY OR JOINT VENTURE COMPANY — PARTY OF THE SECOND PART)
     + the "Party / Parties" italic line
   • RECITALS with the three WHEREAS paragraphs
   • ARTICLE 1 through ARTICLE 7 with their x.x clauses
   • ARTICLE 2 carries the Capital Structure & Shareholding
     comparison table (Particulars | Foreign Investor |
     Nepalese Party | Total / Remarks) with the dark-blue header
     band and zebra body rows
   • IN WITNESS WHEREOF + the dual party signature blocks and
     the two numbered witness lines

   Typography mirrors the template exactly: Georgia on every run
   (ascii/hAnsi/cs/eastAsia), 17pt centered title, 11.5pt blue
     article headings with the single blue rule, 10pt justified
   body, A4 with the template's official margins.

   Self-contained on purpose: this module never touches the shared
   template engine, the database or any other document format — it
   only reads the visitor's form payload.
   ═══════════════════════════════════════════════════════════════ */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlignTable,
  WidthType,
  type TableVerticalAlign
} from 'docx';

/* ── The format's own typography (per the uploaded template) ── */
const GEORGIA = { ascii: 'Georgia', hAnsi: 'Georgia', cs: 'Georgia', eastAsia: 'Georgia' };

/* half-point sizes lifted from the official template */
const SZ = {
  title: 34,      /* 17pt   — centered JOINT VENTURE AGREEMENT banner */
  subtitle: 19,   /* 9.5pt  — italic submission line */
  intro: 21,      /* 10.5pt — execution / intro line */
  partyHead: 21,  /* 10.5pt — bold blue party headings */
  partiesLine: 20,/* 10pt   — italic Party / Parties line */
  articleHead: 23,/* 11.5pt — blue article headings */
  body: 20,       /* 10pt   — justified body clauses */
  table: 19,      /* 9.5pt  — comparison table text */
  sign: 19,       /* 9.5pt  — signature blocks */
  witness: 19     /* 9.5pt  — witness lines */
} as const;

/* the template's palette */
const INK = '0F172A';
const MUTED = '475569';
const BRAND = '1E3A8A';
const ZEBRA = 'F8FAFC';

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface JointVenturePayload {
  /* step 1 — execution, Nepalese party & foreign investor details */
  execution_date: string;
  execution_place: string;
  nepali_party_name: string;
  nepali_reg_no: string;
  nepali_pan_no: string;
  nepali_registered_address: string;
  nepali_rep_name: string;
  nepali_rep_designation: string;
  foreign_investor_name: string;
  foreign_investor_type: string;
  foreign_investor_country: string;
  foreign_investor_id_no: string;
  foreign_investor_address: string;
  foreign_investor_rep_name: string;
  foreign_investor_rep_designation: string;
  /* step 2 — industry / project scope, capital structure & shareholding */
  industry_name: string;
  industry_classification: string;
  industry_location: string;
  business_scope: string;
  fdi_amount_npr: string;
  fdi_amount_foreign_curr: string;
  fdi_amount_words: string;
  fdi_share_percent: string;
  nepali_share_percent: string;
  fdi_mode: string;
  nepali_amount_npr: string;
  fdi_source_of_funds: string;
  nepali_source_of_funds: string;
  fixed_capital: string;
  working_capital: string;
  total_capital: string;
  /* step 3 — governance, technology transfer, term, dispute & witnesses */
  board_size: string;
  board_representation_terms: string;
  tech_transfer_terms: string;
  agreement_term: string;
  amicable_days: string;
  dispute_forum: string;
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
}

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

interface RunOpts {
  bold?: boolean;
  italics?: boolean;
  color?: string;
}
const run = (text: string, size: number, opts: RunOpts = {}): TextRun =>
  new TextRun({
    text,
    font: GEORGIA,
    size,
    bold: opts.bold ?? false,
    italics: opts.italics ?? false,
    color: opts.color ?? INK
  });

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

interface ParaOpts {
  align?: Align;
  before?: number;
  after?: number;
  line?: number;
  indent?: number;
  border?: boolean;
}

const para = (children: TextRun[], opts: ParaOpts = {}): Paragraph =>
  new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 80,
      line: opts.line ?? 300
    },
    ...(opts.indent ? { indent: { left: opts.indent } } : {}),
    /* the single blue rule under RECITALS / ARTICLE headings */
    ...(opts.border
      ? { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: BRAND, space: 2 } } }
      : {}),
    children
  });

const emptyLine = (after = 60): Paragraph =>
  new Paragraph({ spacing: { after, line: 300 }, children: [run('', SZ.body)] });

/* ── the title banner (per template) ─────────────────────────── */
function titleChildren(): Paragraph[] {
  return [
    para([run('JOINT VENTURE AGREEMENT', SZ.title, { bold: true })], {
      align: AlignmentType.CENTER,
      after: 40,
      line: 300
    }),
    para(
      [
        run(
          '(Submitted to the Department of Industry, Tripureswor, Kathmandu, Nepal under the Foreign Investment and Technology Transfer Act, 2075 (2019))',
          SZ.subtitle,
          { italics: true, color: MUTED }
        )
      ],
      { align: AlignmentType.CENTER, after: 120, line: 300 }
    )
  ];
}

/* ── the parties block (per template) ─────────────────────────── */
function partiesChildren(p: JointVenturePayload): Paragraph[] {
  const out: Paragraph[] = [];

  out.push(
    para(
      [
        run(
          `This Joint Venture Agreement (hereinafter referred to as the "Agreement") is made and executed on this ${orDots(p.execution_date)} at ${orDots(p.execution_place)}, Nepal, by and between:`,
          SZ.intro
        )
      ],
      { after: 120, line: 300 }
    )
  );

  /* 1. FOREIGN INVESTOR (PARTY OF THE FIRST PART) */
  out.push(
    para([run('1. FOREIGN INVESTOR (PARTY OF THE FIRST PART):', SZ.partyHead, { bold: true, color: BRAND })], {
      after: 40,
      line: 300
    })
  );
  out.push(
    para(
      [
        run(
          `${orDots(p.foreign_investor_name)}, a ${orDots(p.foreign_investor_type)} established/incorporated under the laws of ${orDots(p.foreign_investor_country)}, holding Passport / Registration No. ${orDots(p.foreign_investor_id_no)}, having its registered/principal address at ${orDots(p.foreign_investor_address)}, represented herein by its duly authorized representative ${orDots(p.foreign_investor_rep_name)} (${orDots(p.foreign_investor_rep_designation)}) (hereinafter referred to as the "Foreign Investor");`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 100, indent: 216, line: 300 }
    )
  );

  /* 2. DOMESTIC / NEPALESE PARTY OR JOINT VENTURE COMPANY */
  out.push(
    para(
      [run('2. DOMESTIC / NEPALESE PARTY OR JOINT VENTURE COMPANY (PARTY OF THE SECOND PART):', SZ.partyHead, { bold: true, color: BRAND })],
      { after: 40, line: 300 }
    )
  );
  out.push(
    para(
      [
        run(
          `${orDots(p.nepali_party_name)}, registered with the Office of the Company Registrar, Tripureswor, Kathmandu, Nepal under Registration No. ${orDots(p.nepali_reg_no)} and holding Permanent Account Number (PAN) ${orDots(p.nepali_pan_no)}, having its registered office at ${orDots(p.nepali_registered_address)}, represented herein by its duly authorized signatory ${orDots(p.nepali_rep_name)} (${orDots(p.nepali_rep_designation)}) (hereinafter referred to as the "Nepalese Party" or "Joint Venture Enterprise", as applicable).`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 100, indent: 216, line: 300 }
    )
  );

  out.push(
    para(
      [
        run(
          'The Foreign Investor and the Nepalese Party are hereinafter individually referred to as a "Party" and collectively as the "Parties".',
          SZ.partiesLine,
          { italics: true }
        )
      ],
      { after: 80, line: 300 }
    )
  );

  return out;
}

/* ── RECITALS + the three WHEREAS paragraphs ─────────────────── */
function recitalsChildren(p: JointVenturePayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(para([run('RECITALS', SZ.articleHead, { bold: true, color: BRAND })], { before: 160, after: 80, line: 276, border: true }));

  out.push(
    para(
      [
        run(
          `WHEREAS, the Nepalese Party is lawfully established and operating in Nepal and desires to establish, expand, or operate an industry/enterprise named "${orDots(p.industry_name)}" classified as ${orDots(p.industry_classification)} located at ${orDots(p.industry_location)} (hereinafter referred to as the "Project" or "Enterprise");`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 80, indent: 216, line: 300 }
    )
  );
  out.push(
    para(
      [
        run(
          `WHEREAS, the Foreign Investor desires to make a foreign investment in Nepal in the Project/Enterprise in the amount of NPR ${orDots(p.fdi_amount_npr)} (${orDots(p.fdi_amount_foreign_curr)}, in words: ${orDots(p.fdi_amount_words)}), representing ${orDots(p.fdi_share_percent)} of the equity/investment through ${orDots(p.fdi_mode)}, in strict compliance with the Foreign Investment and Technology Transfer Act, 2075 (2019) ("FITTA"), the Foreign Investment and Technology Transfer Rules, 2077 (2021) ("FITTA Rules"), and the Industrial Enterprises Act, 2076 (2020);`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 80, indent: 216, line: 300 }
    )
  );
  out.push(
    para(
      [
        run(
          'WHEREAS, the Parties wish to record their mutual rights, obligations, capital structure, governance, profit distribution, dispute resolution, and regulatory compliance commitments in this Agreement for submission to the Department of Industry ("DOI"), Tripureswor, Kathmandu, Nepal.',
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 80, indent: 216, line: 300 }
    )
  );
  return out;
}

/* ── article heading (blue, ruled) ────────────────────────────── */
const articleHead = (text: string): Paragraph =>
  para([run(text, SZ.articleHead, { bold: true, color: BRAND })], { before: 160, after: 80, line: 276, border: true });

/* ── justified x.x clause ─────────────────────────────────────── */
const clause = (text: string, after = 80): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 300 });

/* ═══════════════════════════════════════════════════════════════
   ARTICLE 1 — PURPOSE AND SCOPE OF THE JOINT VENTURE
   ═══════════════════════════════════════════════════════════════ */
function article1Children(p: JointVenturePayload): Paragraph[] {
  return [
    articleHead('ARTICLE 1: PURPOSE AND SCOPE OF THE JOINT VENTURE'),
    clause(
      `1.1 The primary purpose of this Joint Venture is to establish, develop, and operate "${orDots(p.industry_name)}" at ${orDots(p.industry_location)} for carrying out ${orDots(p.business_scope)}, subject to approval from the Department of Industry, Tripureswor, and compliance with all applicable laws of Nepal.`
    ),
    clause(
      '1.2 Neither Party shall engage in any activity prohibited under the negative list of FITTA or contrary to the Memorandum of Association (MOA), Articles of Association (AOA), or approval conditions issued by the DOI.'
    )
  ];
}

/* ═══════════════════════════════════════════════════════════════
   ARTICLE 2 — the Capital Structure & Shareholding table
   ═══════════════════════════════════════════════════════════════ */

/* ── table plumbing (per template: TableGrid + fills) ────────── */
const thin = { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_THIN = { top: thin, bottom: thin, left: thin, right: thin };
const ALL_NONE = { top: none, bottom: none, left: none, right: none };

const CELL_MARGINS = { top: 60, bottom: 60, left: 100, right: 100 };

function cell(
  children: Paragraph[],
  opts: { width?: number; fill?: string; vAlign?: TableVerticalAlign } = {}
): TableCell {
  return new TableCell({
    children,
    margins: CELL_MARGINS,
    verticalAlign: opts.vAlign ?? VerticalAlignTable.CENTER,
    ...(opts.fill ? { shading: { fill: opts.fill } } : {}),
    ...(opts.width !== undefined ? { width: { size: opts.width, type: WidthType.DXA } } : {})
  });
}

function cellText(
  text: string,
  opts: { bold?: boolean; color?: string; align?: Align; width?: number; fill?: string } = {}
): TableCell {
  return cell(
    [
      para([run(text, SZ.table, { bold: opts.bold ?? false, color: opts.color ?? INK })], {
        align: opts.align ?? AlignmentType.LEFT,
        after: 0,
        line: 280
      })
    ],
    { width: opts.width, fill: opts.fill }
  );
}

/* the Particulars | Foreign Investor | Nepalese Party | Total/Remarks table */
function capitalTable(p: JointVenturePayload): Table {
  const W = [3096, 2232, 2232, 2232];

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('Particulars', { bold: true, color: 'FFFFFF', align: AlignmentType.CENTER, width: W[0], fill: BRAND }),
      cellText('Foreign Investor', { bold: true, color: 'FFFFFF', align: AlignmentType.CENTER, width: W[1], fill: BRAND }),
      cellText('Nepalese Party', { bold: true, color: 'FFFFFF', align: AlignmentType.CENTER, width: W[2], fill: BRAND }),
      cellText('Total / Remarks', { bold: true, color: 'FFFFFF', align: AlignmentType.CENTER, width: W[3], fill: BRAND })
    ]
  });

  const dataRows: [string, string, string, string][] = [
    [
      'Equity / Investment Share (%)',
      orDots(p.fdi_share_percent),
      orDots(p.nepali_share_percent),
      '100%'
    ],
    [
      'Investment Amount (NPR)',
      `NPR ${orDots(p.fdi_amount_npr)}`,
      `NPR ${orDots(p.nepali_amount_npr)}`,
      `NPR ${orDots(p.total_capital)}`
    ],
    [
      'Foreign Currency Equivalent',
      orDots(p.fdi_amount_foreign_curr),
      'N/A (Domestic)',
      orDots(p.fdi_mode)
    ],
    [
      'Source of Funds',
      orDots(p.fdi_source_of_funds),
      orDots(p.nepali_source_of_funds),
      'Verified / Lawful'
    ]
  ];

  /* zebra body rows — F8FAFC on the 1st & 3rd data rows (per template) */
  const rows = dataRows.map(
    (r, i) =>
      new TableRow({
        cantSplit: true,
        children: r.map((txt, ci) =>
          cellText(txt, {
            bold: ci === 0,
            width: W[ci],
            fill: i % 2 === 0 ? ZEBRA : 'FFFFFF'
          })
        )
      })
  );

  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: W[0] + W[1] + W[2] + W[3], type: WidthType.DXA },
    borders: ALL_THIN,
    rows: [headerRow, ...rows]
  });
}

function article2Children(p: JointVenturePayload): (Paragraph | Table)[] {
  return [
    articleHead('ARTICLE 2: CAPITAL STRUCTURE, FOREIGN INVESTMENT & SHAREHOLDING'),
    capitalTable(p),
    clause(
      `2.2 Project Capital Breakdown: Fixed Capital shall be NPR ${orDots(p.fixed_capital)}, Working Capital shall be NPR ${orDots(p.working_capital)}, making Total Capital NPR ${orDots(p.total_capital)}.`,
      80
    ),
    clause(
      '2.3 All foreign investment funds shall be remitted into Nepal through an authorized commercial bank in Nepal in accordance with FITTA, FITTA Rules, and directives of Nepal Rastra Bank (NRB), and shares shall be allotted only after actual inflow of funds and recording with the Office of the Company Registrar and NRB.',
      80
    )
  ];
}

/* ═══════════════════════════════════════════════════════════════
   ARTICLE 3–7 (per template)
   ═══════════════════════════════════════════════════════════════ */
function article3Children(p: JointVenturePayload): Paragraph[] {
  return [
    articleHead('ARTICLE 3: GOVERNANCE, BOARD OF DIRECTORS & MANAGEMENT'),
    clause(
      `3.1 The Board of Directors of the Enterprise shall consist of ${orDots(p.board_size)} directors, with representation proportional to shareholding/mutual agreement (${orDots(p.board_representation_terms)}), in compliance with the Companies Act, 2063 (2006) and FITTA.`
    ),
    clause(
      '3.2 Day-to-day operations shall be managed in accordance with the Articles of Association and resolutions of the Board of Directors and General Meetings.'
    )
  ];
}

function article4Children(p: JointVenturePayload): Paragraph[] {
  return [
    articleHead('ARTICLE 4: OBLIGATIONS OF THE PARTIES & TECHNOLOGY TRANSFER'),
    clause(
      `4.1 Foreign Investor Obligations: The Foreign Investor shall bring in the approved foreign investment in a timely manner, provide lawful capital from a legitimate source free from money laundering or illegal origins, and support ${orDots(p.tech_transfer_terms)}.`
    ),
    clause(
      '4.2 Nepalese Party Obligations: The Nepalese Party shall facilitate local approvals, land/site readiness, statutory filings, and corporate compliance in Nepal.'
    )
  ];
}

function article5Children(): Paragraph[] {
  return [
    articleHead('ARTICLE 5: DIVIDENDS, REPATRIATION & TAXATION'),
    clause(
      '5.1 Net profits after corporate income tax, statutory reserves, and liabilities shall be distributed as dividends in proportion to each Party\u2019s paid-up shareholding.'
    ),
    clause(
      '5.2 Repatriation of dividends, proceeds from sale of shares, or approved investment/royalty/technical fees by the Foreign Investor shall be governed by FITTA, FITTA Rules, Income Tax Act, 2058, and Nepal Rastra Bank foreign exchange regulations, subject to tax clearance and prior regulatory approval where required.'
    )
  ];
}

function article6Children(p: JointVenturePayload): Paragraph[] {
  return [
    articleHead('ARTICLE 6: TERM, TERMINATION, GOVERNING LAW & DISPUTE RESOLUTION'),
    clause(
      `6.1 Term & Termination: This Agreement shall come into force upon execution and approval by the Department of Industry and shall remain valid for ${orDots(p.agreement_term)}, unless terminated earlier by mutual written consent of the Parties and in accordance with applicable Nepalese law.`
    ),
    clause(
      `6.2 Governing Law & Dispute Resolution: This Agreement shall be governed by and construed in accordance with the laws of Nepal. Any dispute arising out of or in connection with this Agreement shall first be settled amicably through mutual consultation within ${orDots(p.amicable_days)} days, failing which it shall be resolved through ${orDots(p.dispute_forum)} in accordance with the Arbitration Act, 2055 (1999) of Nepal or competent courts of Nepal.`
    )
  ];
}

function article7Children(): Paragraph[] {
  return [
    articleHead('ARTICLE 7: MISCELLANEOUS & COUNTERPARTS'),
    clause(
      '7.1 Any amendment to this Agreement shall be in writing signed by both Parties and, where required under FITTA, approved by the Department of Industry.'
    ),
    clause(
      '7.2 This Agreement is executed in English (with Nepalese translation attached where required for official filing with the Department of Industry) in duplicate originals, each having equal legal effect.',
      160
    )
  ];
}

/* ── IN WITNESS WHEREOF (per template) ────────────────────────── */
function witnessWhereofChildren(p: JointVenturePayload): Paragraph[] {
  return [
    para(
      [
        run(
          `IN WITNESS WHEREOF, the Parties hereto have caused this Joint Venture Agreement to be executed by their duly authorized representatives on ${orDots(p.execution_date)} at ${orDots(p.execution_place)}, Nepal.`,
          SZ.body,
          { bold: true }
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 160, line: 300 }
    )
  ];
}

/* ── the dual party signature blocks (borderless 2-col table) ── */
function signatureTable(p: JointVenturePayload): Table {
  const signLines = (head: string, lines: string[]): Paragraph[] => [
    para([run(head, SZ.sign, { bold: true })], { after: 60, line: 300 }),
    para([run('_____________________________________', SZ.sign)], { after: 40, line: 300 }),
    ...lines.map((l) => para([run(l, SZ.sign)], { after: 20, line: 300 }))
  ];

  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 9389, type: WidthType.DXA },
    borders: ALL_NONE,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cell(
            signLines('FOR AND ON BEHALF OF THE FOREIGN INVESTOR:', [
              `Name: ${orDots(p.foreign_investor_rep_name)}`,
              `Designation: ${orDots(p.foreign_investor_rep_designation)}`,
              `Entity: ${orDots(p.foreign_investor_name)}`,
              `Date: ${orDots(p.execution_date)}`
            ]),
            { width: 4694, vAlign: VerticalAlignTable.TOP }
          ),
          cell(
            signLines('FOR AND ON BEHALF OF THE NEPALESE PARTY:', [
              `Name: ${orDots(p.nepali_rep_name)}`,
              `Designation: ${orDots(p.nepali_rep_designation)}`,
              `Entity: ${orDots(p.nepali_party_name)}`,
              `Date: ${orDots(p.execution_date)}`
            ]),
            { width: 4695, vAlign: VerticalAlignTable.TOP }
          )
        ]
      })
    ]
  });
}

/* ── the two numbered witness lines (per template) ────────────── */
function witnessesChildren(p: JointVenturePayload): Paragraph[] {
  return [
    para([run('WITNESSES:', SZ.sign, { bold: true })], { before: 120, after: 60, line: 300 }),
    para(
      [run(`1. Name: ${orDots(p.witness_1_name)}  |  Address: ${orDots(p.witness_1_address)}  |  Signature: ___________________`, SZ.witness)],
      { after: 60, line: 300 }
    ),
    para(
      [run(`2. Name: ${orDots(p.witness_2_name)}  |  Address: ${orDots(p.witness_2_address)}  |  Signature: ___________________`, SZ.witness)],
      { after: 80, line: 300 }
    )
  ];
}

/* ── suggested download filename ─────────────────────────────── */
export function jointVentureFileName(p: JointVenturePayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.nepali_party_name) || 'Company';
  const date = ascii(p.execution_date).replace(/_/g, '-').slice(0, 14);
  return `Joint_Venture_Agreement_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildJointVentureDocx(payload: JointVenturePayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [
    /* the title banner */
    ...titleChildren(),
    /* intro + parties */
    ...partiesChildren(payload),
    /* RECITALS + WHEREAS 1–3 */
    ...recitalsChildren(payload),
    /* ARTICLE 1 — purpose & scope */
    ...article1Children(payload),
    /* ARTICLE 2 — the capital structure & shareholding comparison table */
    ...article2Children(payload),
    /* ARTICLE 3 — governance, board & management */
    ...article3Children(payload),
    /* ARTICLE 4 — obligations & technology transfer */
    ...article4Children(payload),
    /* ARTICLE 5 — dividends, repatriation & taxation */
    ...article5Children(),
    /* ARTICLE 6 — term, termination, governing law & dispute resolution */
    ...article6Children(payload),
    /* ARTICLE 7 — miscellaneous & counterparts */
    ...article7Children(),
    /* IN WITNESS WHEREOF + dual signature blocks + witnesses */
    ...witnessWhereofChildren(payload),
    emptyLine(80),
    signatureTable(payload),
    ...witnessesChildren(payload)
  ];

  const document = new Document({
    creator: 'eKagajSetu',
    title: `Joint Venture Agreement — ${s(payload.nepali_party_name) || 'Company'}`,
    description:
      'eKagajSetu — Joint Venture Agreement for the Department of Industry, Tripureswor (FITTA, 2075 & FITTA Rules, 2077) auto-generated document',
    sections: [
      {
        properties: {
          page: {
            /* A4 with the template's official margins */
            size: { width: 11909, height: 16834 },
            margin: { top: 1152, right: 1224, bottom: 1152, left: 1296, header: 720, footer: 720, gutter: 0 }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
