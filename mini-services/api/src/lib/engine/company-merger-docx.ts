/* ═══════════════════════════════════════════════════════════════
   Company Merger (कम्पनी गाभ्ने / मर्ज गर्ने) — dedicated DOCX
   renderer.

   Strictly matches Company_Merger_Template-v2.docx /
   Company_Merger_Pack-v2.docx (Nepali Unicode, Kalimati font,
   Companies Act 2063 merger & Section 51(1) particulars, CAMIS
   portal) across 5 pages:

     Page 1: Letterhead, Merger Application (कम्पनी गाभ्ने (मर्ज
             गर्ने) सम्बन्धमा), attorney authorization clause,
             6-item enclosures list, stamp & signature block.
     Page 2: Joint Board Meeting (संचालक समितिको संयुक्त बैठक),
             attendance table (acquirer + all target companies), Resolutions 1–2,
             certification & signature block.
     Page 3: Board Meeting (संचालक समितिको बैठक) convening
             AGM/EGM with 6 proposals, certification & signature.
     Page 4: AGM/EGM Minute (वार्षिक / विशेष साधारण सभाको निर्णय)
             with Resolutions 1–5 (swap ratio, employee transfer,
             merger authority), certification & signature block.
     Page 5: Section 51(1) Particulars (दफा ५१(१) बमोजिमको लगत),
             capital/share clauses क–ञ, signature block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Self-contained: touches no other service, template or DB table.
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

const KALIMATI = {
  ascii: 'Kalimati',
  hAnsi: 'Kalimati',
  cs: 'Kalimati',
  eastAsia: 'Kalimati'
};

const SZ = {
  letterheadName: 30, /* 15pt */
  ministry: 18,       /* 9pt */
  letterheadAddr: 20, /* 10pt */
  letterheadReg: 18,  /* 9pt */
  refLine: 20,        /* 10pt */
  addressee: 21,      /* 10.5pt */
  subject: 22,        /* 11pt */
  heading: 23,        /* 11.5pt */
  body: 21,           /* 10.5pt */
  body10: 20,         /* 10pt */
  sectionLabel: 20,   /* 10pt */
  table: 18,          /* 9pt */
  sign: 19            /* 9.5pt */
} as const;

const SHADE = 'F1F5F9';

export interface CompanyMergerTarget {
  name: string;
  address: string;
  reg_no: string;
  rep_name: string;
  rep_role: string;
}

export interface CompanyMergerPayload {
  /* Step 1 — Acquirer & Target Companies Metadata */
  acquirer_name: string;
  acquirer_address: string;
  acquirer_reg_no: string;
  acquirer_pan: string;
  acquirer_contact: string;
  /* Any number of target companies (minimum 1). */
  targets?: CompanyMergerTarget[];
  /* Legacy fixed 2-target fields kept for backward API compatibility. */
  target_1_name?: string;
  target_1_address?: string;
  target_1_reg_no?: string;
  target_2_name?: string;
  target_2_address?: string;
  target_2_reg_no?: string;
  ocr_address: string;
  fiscal_year: string;
  dispatch_no: string;
  app_date: string;
  audit_fy: string;
  next_fy: string;
  /* Step 2 — Joint Board Meeting & Attorney Details */
  attorney_name: string;
  chairperson_name: string;
  chairperson_role: string;
  t1_rep_name?: string;
  t1_rep_role?: string;
  t2_rep_name?: string;
  t2_rep_role?: string;
  joint_venue: string;
  joint_date: string;
  joint_time: string;
  /* Step 3 — Board Meeting, AGM/EGM & Merger Special Resolution */
  board_date: string;
  board_time: string;
  agm_date: string;
  agm_time: string;
  agm_venue: string;
  auditor_name: string;
  merger_agreement_date: string;
  swap_ratio: string;
  /* Step 4 — Section 51(1) Particulars (आ.व. विवरण) */
  auth_capital: string;
  auth_shares: string;
  issued_capital: string;
  paid_capital: string;
  per_share_val: string;
  collected_amount: string;
  pending_amount: string;
  loan_investment_note: string;
}

const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

const orDots = (v: string | undefined | null): string => s(v) || '………';

type TargetInput = Partial<CompanyMergerTarget> | undefined | null;

const normalizeTarget = (t: TargetInput): CompanyMergerTarget => ({
  name: s(t?.name),
  address: s(t?.address),
  reg_no: s(t?.reg_no),
  rep_name: s(t?.rep_name),
  rep_role: s(t?.rep_role)
});

const hasTargetValue = (t: CompanyMergerTarget): boolean =>
  Boolean(t.name || t.address || t.reg_no || t.rep_name || t.rep_role);

/* Resolves the company list from either the new `targets[]` payload or the
   legacy target_1_* / target_2_* fields. Keeps the first two slots for
   backward compatibility and drops blank extra target rows. */
export function mergerTargets(p: CompanyMergerPayload): CompanyMergerTarget[] {
  let list: CompanyMergerTarget[];
  if (Array.isArray(p.targets) && p.targets.length > 0) {
    list = p.targets.map(normalizeTarget);
  } else {
    const legacy: CompanyMergerTarget[] = [
      normalizeTarget({
        name: p.target_1_name,
        address: p.target_1_address,
        reg_no: p.target_1_reg_no,
        rep_name: p.t1_rep_name,
        rep_role: p.t1_rep_role
      }),
      normalizeTarget({
        name: p.target_2_name,
        address: p.target_2_address,
        reg_no: p.target_2_reg_no,
        rep_name: p.t2_rep_name,
        rep_role: p.t2_rep_role
      })
    ];
    const hasLegacy2 =
      p.target_2_name !== undefined ||
      p.target_2_address !== undefined ||
      p.target_2_reg_no !== undefined ||
      p.t2_rep_name !== undefined ||
      p.t2_rep_role !== undefined;
    list = hasLegacy2 ? legacy : [legacy[0]];
  }
  const kept = list.filter((t, i) => i < 2 || hasTargetValue(t));
  return kept.length > 0 ? kept : [normalizeTarget({})];
}

function joinNe(items: string[]): string {
  if (items.length === 0) return '………';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} र ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} र ${items[items.length - 1]}`;
}

const run = (text: string, size: number, bold = false, underline = false): TextRun =>
  new TextRun({
    text,
    font: KALIMATI,
    size,
    bold,
    ...(underline ? { underline: {} } : {})
  });

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

const para = (
  children: TextRun[],
  opts: {
    align?: Align;
    before?: number;
    after?: number;
    line?: number;
    pageBreakBefore?: boolean;
    indentLeft?: number;
    bottomBorder?: { size: number; color: string; style?: (typeof BorderStyle)[keyof typeof BorderStyle] };
  } = {}
): Paragraph =>
  new Paragraph({
    children,
    alignment: opts.align ?? AlignmentType.LEFT,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    ...(opts.indentLeft ? { indent: { left: opts.indentLeft } } : {}),
    ...(opts.bottomBorder
      ? {
          border: {
            bottom: {
              style: opts.bottomBorder.style ?? BorderStyle.SINGLE,
              size: opts.bottomBorder.size,
              color: opts.bottomBorder.color,
              space: 4
            }
          }
        }
      : {}),
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 60,
      ...(opts.line ? { line: opts.line } : {})
    }
  });

const BORDER_THIN = { style: BorderStyle.SINGLE, size: 6, color: '000000' } as const;
const BORDERS_ALL = {
  top: BORDER_THIN,
  bottom: BORDER_THIN,
  left: BORDER_THIN,
  right: BORDER_THIN,
  insideHorizontal: BORDER_THIN,
  insideVertical: BORDER_THIN
};
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
const BORDERS_NONE = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER
};
const CELL_MARGIN = { top: 80, bottom: 80, left: 100, right: 100 } as const;

function tableCell(
  text: string,
  opts: { widthPct: number; bold?: boolean; shade?: boolean; align?: Align }
): TableCell {
  return new TableCell({
    width: { size: opts.widthPct, type: WidthType.PERCENTAGE },
    margins: CELL_MARGIN,
    ...(opts.shade
      ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: SHADE } }
      : {}),
    children: [
      para([run(text, SZ.table, opts.bold ?? false)], {
        align: opts.align ?? AlignmentType.LEFT,
        after: 0,
        line: 250
      })
    ]
  });
}

function letterheadFull(p: CompanyMergerPayload): Paragraph[] {
  return [
    para([run(orDots(p.acquirer_name), SZ.letterheadName, true)], {
      align: AlignmentType.CENTER,
      after: 25
    }),
    para(
      [run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry)],
      { align: AlignmentType.CENTER, after: 25 }
    ),
    para(
      [run(`ठेगानाः ${orDots(p.acquirer_address)} | दर्ता नं. ${orDots(p.acquirer_reg_no)} | PAN: ${orDots(p.acquirer_pan)} | सम्पर्कः ${orDots(p.acquirer_contact)}`, SZ.letterheadReg)],
      {
        align: AlignmentType.CENTER,
        after: 140,
        bottomBorder: { style: BorderStyle.DOUBLE, size: 6, color: '000000' }
      }
    )
  ];
}

function letterheadCompact(p: CompanyMergerPayload, pageBreakBefore = true): Paragraph[] {
  return [
    para([run(orDots(p.acquirer_name), SZ.letterheadName, true)], {
      align: AlignmentType.CENTER,
      after: 25,
      pageBreakBefore
    }),
    para(
      [run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry)],
      { align: AlignmentType.CENTER, after: 25 }
    ),
    para(
      [run(`ठेगानाः ${orDots(p.acquirer_address)} | दर्ता नं. ${orDots(p.acquirer_reg_no)}`, SZ.letterheadAddr)],
      {
        align: AlignmentType.CENTER,
        after: 140,
        bottomBorder: { style: BorderStyle.DOUBLE, size: 6, color: '000000' }
      }
    )
  ];
}

function signatureBlock(
  heading: string,
  dateText: string | null,
  p: CompanyMergerPayload,
  extraLine?: string
): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 200, bottom: 40, left: 0, right: 120 },
            children: [
              para([run('', SZ.sign)], { after: 340 }),
              para([run('..........................................', SZ.sign)], { after: 35 }),
              para([run('(कम्पनीहरूको छाप)', SZ.sign, true)], { after: 0 })
            ]
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 200, bottom: 40, left: 160, right: 0 },
            children: [
              para([run(heading, SZ.sign, true)], { after: 260 }),
              para([run('..........................................', SZ.sign)], { after: 35 }),
              para([run(`नामः ${orDots(p.chairperson_name)}`, SZ.sign, true)], { after: 25 }),
              para([run(`पदः ${orDots(p.chairperson_role || 'संचालक अध्यक्ष')}`, SZ.sign)], { after: dateText || extraLine ? 25 : 0 }),
              ...(dateText ? [para([run(`मितिः ${orDots(dateText)}`, SZ.sign)], { after: extraLine ? 25 : 0 })] : []),
              ...(extraLine ? [para([run(extraLine, SZ.sign, true)], { after: 0 })] : [])
            ]
          })
        ]
      })
    ]
  });
}

function buildPage1(p: CompanyMergerPayload): Array<Paragraph | Table> {
  const acq = orDots(p.acquirer_name);
  const acqAddr = orDots(p.acquirer_address);
  const acqReg = orDots(p.acquirer_reg_no);
  const targets = mergerTargets(p);
  const targetClauses = targets.map(
    (t) =>
      `${orDots(t.address)} स्थित रजिष्टर्ड कार्यालय रहेको ${orDots(t.name)} (दर्ता नं. ${orDots(t.reg_no)})`
  );
  const targetClauseText =
    targetClauses.length <= 1
      ? targetClauses[0]
      : `${targetClauses.slice(0, -1).join(', ')} तथा ${targetClauses[targetClauses.length - 1]}`;
  const ocr = orDots(p.ocr_address || 'त्रिपुरेश्वर, काठमाडौं');
  const fy = orDots(p.fiscal_year || '२०८३/८४');
  const auditFy = orDots(p.audit_fy || '०८२/०८३');
  const agmDate = orDots(p.agm_date);
  const appDate = orDots(p.app_date);
  const attorney = orDots(p.attorney_name);

  const enclosures = [
    '1. वार्षिक/विशेष साधारण सभाको निर्णयको प्रमाणित प्रतिलिपि (गाभ्ने तथा गाभिने सम्पूर्ण कम्पनीको) - 1/1 थान ।',
    '2. गाभ्ने कम्पनी तथा गाभिने कम्पनी बीच भएको मर्जर/गाभ्ने सम्झौता पत्र - 1 थान ।',
    `3. आ.व. ${auditFy} को वार्षिक साधारण सभाको प्रतिलिपि (सम्पूर्ण कम्पनीको) - 1/1 थान ।`,
    `4. आ.व. ${auditFy} को लेखापरीक्षण प्रतिवेदन (सम्पूर्ण कम्पनीको) - 1/1 थान ।`,
    '5. कम्पनी ऐन, 2063 को दफा 51 बमोजिमको विवरण (सम्पूर्ण कम्पनीको) - 1/1 थान ।',
    '6. संचालक समितिको संयुक्त बैठकको निर्णय तथा अख्तियारनामा - 1/1 थान ।'
  ];

  return [
    ...letterheadFull(p),
    para(
      [run(`पत्र संख्याः ${fy}  |  चलानी नं.ः ${orDots(p.dispatch_no)}  |  मितिः ${appDate}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, before: 30, after: 160 }
    ),
    para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.addressee, true)], { after: 25 }),
    para([run('कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),', SZ.addressee, true)], { after: 25 }),
    para([run(`${ocr} ।`, SZ.addressee, true)], { after: 160 }),
    para([run('विषयः कम्पनी गाभ्ने (मर्ज गर्ने) सम्बन्धमा ।', SZ.subject, true, true)], {
      align: AlignmentType.CENTER,
      after: 160
    }),
    para([run('महोदय,', SZ.body)], { after: 70 }),
    para(
      [
        run(
          `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, ${ocr} मा दर्ता नं. ${acqReg} मा दर्ता भई सञ्चालनमा रहेको ${acq} (ठेगानाः ${acqAddr}) को मिति ${agmDate} मा सम्पन्न वार्षिक/विशेष साधारण सभाको विशेष निर्णयले ${targetClauseText} लाई यस ${acq} (दर्ता नं. ${acqReg}) मा गाभ्ने र मिति ${agmDate} कै साधारण सभाको विशेष निर्णयले ती गाभिने कम्पनीहरु यस कम्पनीमा गाभिने निर्णय भएकोले कम्पनी ऐन, 2063 बमोजिम आवश्यक कागजातहरु सहित यो निवेदन पेश गरेको छु । निवेदन माग बमोजिम गरि पाऊँ । साथै उक्त कार्य गर्नको लागि यस कम्पनीहरु/गाभिने कम्पनीहरुको तर्फबाट हामी आफैं उपस्थित भई गाभ्ने र गाभिने कार्य गर्नु पर्नेमा कार्य व्यस्तताका कारण उपस्थित हुन असमर्थ भएकोले पेश गरेको कागजात बमोजिमको कार्य गर्न ${attorney} लाई अख्तियारी दिई पठाएका छौं । निजले पेश गरेको कागजात बमोजिम कम्पनी गाभ्ने कार्य गरेमा हाम्रो मन्जुर छ, पछि उजुर बाजुर गर्ने छैनौं भनी राजी खुशीका साथ सही गरी पेश गरेको छु ।`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 160, line: 300 }
    ),
    para([run('संलग्न कागजातहरुः', SZ.sectionLabel, true, true)], { after: 70 }),
    ...enclosures.map((line) =>
      para([run(line, SZ.body10)], { indentLeft: 300, after: 48, line: 270 })
    ),
    signatureBlock('भवदीय,', null, p, `${acq} / गाभिने कम्पनीहरु`)
  ];
}

function buildPage2(p: CompanyMergerPayload): Array<Paragraph | Table> {
  const acq = orDots(p.acquirer_name);
  const targets = mergerTargets(p);
  const targetNames = targets.map((t) => orDots(t.name));
  const allNames = joinNe([acq, ...targetNames]);
  const targetNamesText = joinNe(targetNames.length > 0 ? targetNames : ['………']);
  const registeredCompanies = joinNe([
    `दर्ता नं. ${orDots(p.acquirer_reg_no)} मा दर्ता भएको ${acq}`,
    ...targets.map((t) => `दर्ता नं. ${orDots(t.reg_no)} मा दर्ता भएको ${orDots(t.name)}`)
  ]);
  const chairName = orDots(p.chairperson_name);
  const chairRole = orDots(p.chairperson_role || 'संचालक अध्यक्ष');

  const attendanceRows: Array<{ name: string; rep: string }> = [
    { name: acq, rep: `${chairName} (${chairRole})` },
    ...targets.map((t) => ({
      name: orDots(t.name),
      rep: `${orDots(t.rep_name)} (${orDots(t.rep_role)})`
    }))
  ];

  const attendanceTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_ALL,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tableCell('क्र.सं.', { widthPct: 10, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('कम्पनीको नाम', { widthPct: 35, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('उपस्थित पदाधिकारीको नाम, पद', { widthPct: 33, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('दस्तखत', { widthPct: 22, bold: true, shade: true, align: AlignmentType.CENTER })
        ]
      }),
      ...attendanceRows.map(
        (row, idx) =>
          new TableRow({
            children: [
              tableCell(`${idx + 1}.`, { widthPct: 10, align: AlignmentType.CENTER }),
              tableCell(row.name, { widthPct: 35 }),
              tableCell(row.rep, { widthPct: 33 }),
              tableCell('...............', { widthPct: 22, align: AlignmentType.CENTER })
            ]
          })
      )
    ]
  });

  return [
    para([run(`${allNames} को`, SZ.heading, true)], {
      align: AlignmentType.CENTER,
      after: 25,
      pageBreakBefore: true
    }),
    para([run('संचालक समितिको संयुक्त बैठक', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      after: 140
    }),
    para([run(`यस ${acq} को ${chairRole} श्री ${chairName} ज्यूको अध्यक्षतामा देहायको स्थान, मिति र समयमा संयुक्त बैठक बस्यो ।`, SZ.body10)], {
      after: 80,
      line: 280
    }),
    para([run(`स्थानः ${orDots(p.joint_venue)}  |  मितिः ${orDots(p.joint_date)}  |  समयः ${orDots(p.joint_time)}`, SZ.body10, true)], {
      after: 100
    }),
    para([run('उपस्थितिः', SZ.sectionLabel, true, true)], { after: 60 }),
    attendanceTable,
    para([run('छलफलका विषयहरुः', SZ.sectionLabel, true, true)], { before: 140, after: 50 }),
    para([run(`1. ${acq} मा ${targetNamesText} लाई गाभ्ने (मर्ज गर्ने) सम्बन्धमा ।`, SZ.body10)], { indentLeft: 260, after: 35 }),
    para([run('2. विविध ।', SZ.body10)], { indentLeft: 260, after: 110 }),
    para([run('पारित निर्णयहरुः', SZ.sectionLabel, true, true)], { after: 50 }),
    para(
      [
        run(
          `निर्णय नं. 1 — प्रस्ताव नं. 1 माथि छलफल गर्दा कम्पनी रजिष्ट्रारको कार्यालयमा ${registeredCompanies} गरी सबै कम्पनीको उद्देश्य एकै प्रकृतिको भएको हुँदा संयुक्त बैठक बसी ${acq} मा गाभ्ने सहमति भयो । सो प्रयोजनका लागि आ-आफ्नो कम्पनीको वार्षिक/विशेष साधारण सभा बोलाई प्रस्ताव अनुमोदन गर्ने सर्वसम्मतिबाट निर्णय गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 90, line: 285 }
    ),
    para([run('निर्णय नं. 2 — छलफलका लागि अन्य विषय नभएको हुँदा बैठक समाप्त गरियो ।', SZ.body10)], {
      after: 180
    }),
    signatureBlock('प्रमाणित गर्ने,', orDots(p.joint_date), p)
  ];
}

function buildPage3(p: CompanyMergerPayload): Array<Paragraph | Table> {
  const acq = orDots(p.acquirer_name);
  const targets = mergerTargets(p);
  const targetNames = joinNe(targets.map((t) => orDots(t.name)));
  const chairName = orDots(p.chairperson_name);
  const chairRole = orDots(p.chairperson_role || 'संचालक अध्यक्ष');
  const auditFy = orDots(p.audit_fy || '०८२/०८३');
  const nextFy = orDots(p.next_fy || '२०८३/०८४');

  const proposals = [
    '1. अध्यक्ष ज्यूबाट प्रस्तुत प्रतिवेदन माथि छलफल तथा पारित गर्ने ।',
    `2. आ.व. ${auditFy} को लेखापरीक्षण प्रतिवेदन सहितको वासलात छलफल तथा पारित गर्ने ।`,
    `3. आ.व. ${nextFy} को लागि लेखापरीक्षकको नियुक्ति तथा पारिश्रमिक तोक्ने बारे ।`,
    `4. यस कम्पनीमा ${targetNames} लाई गाभ्ने (मर्ज गर्ने) सम्बन्धी विशेष प्रस्ताव ।`,
    '5. कम्पनी गाभ्ने सम्बन्धी कार्य गर्न अख्तियारी दिने बारे ।',
    '6. विविध ।'
  ];

  return [
    ...letterheadCompact(p, true),
    para([run('संचालक समितिको बैठक', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      after: 140
    }),
    para(
      [
        run(
          `यस ${acq} को ${chairRole} श्री ${chairName} ज्यूको अध्यक्षतामा रजिष्टर्ड कार्यालय ${orDots(p.acquirer_address)} मा मिति ${orDots(p.board_date)} समय ${orDots(p.board_time)} बजे बैठक बस्यो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 80, line: 285 }
    ),
    para([run(`उपस्थितिः श्री ${chairName} – ${chairRole}`, SZ.body10, true)], { after: 70 }),
    para([run('छलफलका विषयहरुः 1. वार्षिक/विशेष साधारण सभा बोलाउने बारे । 2. विविध ।', SZ.body10)], { after: 80 }),
    para(
      [
        run(
          `निर्णय नं. 1 — यस कम्पनीको साधारण सभा मिति ${orDots(p.agm_date)} समय ${orDots(p.agm_time)} बजे स्थान ${orDots(p.agm_venue)} मा गर्ने गरी सम्पूर्ण शेयरधनीहरुलाई सूचना दिने निर्णय गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 110, line: 285 }
    ),
    para([run('प्रस्तावहरुः', SZ.sectionLabel, true, true)], { after: 60 }),
    ...proposals.map((line) =>
      para([run(line, SZ.body10)], { indentLeft: 260, after: 48, line: 270 })
    ),
    para([run('', SZ.body10)], { after: 80 }),
    signatureBlock('प्रमाणित गर्ने,', orDots(p.board_date), p)
  ];
}

function buildPage4(p: CompanyMergerPayload): Array<Paragraph | Table> {
  const acq = orDots(p.acquirer_name);
  const targets = mergerTargets(p);
  const targetNamesList = targets.map((t) => orDots(t.name));
  const targetNames = joinNe(targetNamesList);
  const allNames = joinNe([acq, ...targetNamesList]);
  const chairName = orDots(p.chairperson_name);
  const chairRole = orDots(p.chairperson_role || 'संचालक अध्यक्ष');
  const auditFy = orDots(p.audit_fy || '०८२/०८३');
  const nextFy = orDots(p.next_fy || '२०८३/०८४');
  const swapRatio = orDots(p.swap_ratio || '१:१ (एक बराबर एक)');

  return [
    ...letterheadCompact(p, true),
    para([run('वार्षिक / विशेष साधारण सभाको निर्णय', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      after: 140
    }),
    para(
      [
        run(
          `यस ${acq} को ${chairRole} श्री ${chairName} ज्यूको अध्यक्षतामा मिति ${orDots(p.agm_date)} समय ${orDots(p.agm_time)} बजे स्थान ${orDots(p.agm_venue)} मा साधारण सभा सम्पन्न भयो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 70, line: 280 }
    ),
    para(
      [run('सभाको वैधानिकताः प्रबन्धपत्र तथा नियमावली अनुसार सूचना जारी भई गणपूरक संख्या पुगेकोले सभा वैधानिक घोषित गरियो ।', SZ.body10)],
      { align: AlignmentType.JUSTIFIED, after: 110, line: 280 }
    ),
    para([run('निर्णय नं. 1 — वार्षिक प्रतिवेदन पारित ।', SZ.body10, true)], { after: 55 }),
    para([run(`निर्णय नं. 2 — आ.व. ${auditFy} को लेखापरीक्षण प्रतिवेदन तथा वासलात पारित ।`, SZ.body10, true)], { after: 55 }),
    para([run(`निर्णय नं. 3 — आ.व. ${nextFy} को लेखापरीक्षक नियुक्ति (लेखापरीक्षकः ${orDots(p.auditor_name)}) ।`, SZ.body10, true)], { after: 70 }),
    para([run('निर्णय नं. 4 — कम्पनी गाभ्ने (मर्ज गर्ने) सम्बन्धी विशेष प्रस्तावः', SZ.body10, true)], { after: 45 }),
    para(
      [
        run(
          `यस ${allNames} को उद्देश्य एकै प्रकृतिको रहेको र प्रशासनिक तथा अन्य खर्च बचत हुने हुँदा ${acq} मा ${targetNames} लाई गाभ्ने (मर्ज गर्ने) निर्णय गरियो । गाभिने कम्पनीका कर्मचारीलाई पूर्ववत सेवा सुविधा सहित स्थानान्तरण गर्ने, मिति ${orDots(p.merger_agreement_date)} को सम्झौता अनुसार ${swapRatio} शेयर आदानप्रदान अनुपात कायम गर्ने र सम्पूर्ण दायित्व ${acq} मा गाभ्ने विशेष प्रस्ताव पारित गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 80, line: 285 }
    ),
    para([run('निर्णय नं. 5 — अख्तियारी प्रदान गर्ने बारेः', SZ.body10, true)], { after: 45 }),
    para(
      [
        run(
          `कम्पनी गाभ्ने सम्बन्धी सम्पूर्ण कार्य गर्न ${chairRole} श्री ${chairName} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो । अन्य विषय नभएकोले सभा विसर्जन गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 180, line: 285 }
    ),
    signatureBlock('प्रमाणित गर्ने,', orDots(p.agm_date), p)
  ];
}

function buildPage5(p: CompanyMergerPayload): Array<Paragraph | Table> {
  const auditFy = orDots(p.audit_fy || '०८२/०८३');
  const ocr = orDots(p.ocr_address || 'त्रिपुरेश्वर, काठमाडौं');
  const items = [
    `क) अधिकृत पूँजी र शेयर संख्याः ${orDots(p.auth_capital)} (${orDots(p.auth_shares)} कित्ता)`,
    `ख) जारी शेयर पूँजीः ${orDots(p.issued_capital)}`,
    `ग) चुक्ता पूँजीः ${orDots(p.paid_capital)}`,
    `घ) प्रति शेयर माग भएको रकमः ${orDots(p.per_share_val || 'रू. १००/–')}`,
    `ङ) किस्ता असुल भएको रकमः ${orDots(p.collected_amount)}`,
    `च) असुल हुन बाँकी रकमः ${orDots(p.pending_amount || 'छैन')}`,
    `छ/ज/झ) ऋण, जमानत तथा लगानीः ${orDots(p.loan_investment_note || 'लेखापरीक्षण प्रतिवेदनमा उल्लेख भए बमोजिम')}`,
    `ञ) बहालवाला संचालकः श्री ${orDots(p.chairperson_name)} (${orDots(p.chairperson_role || 'संचालक अध्यक्ष')})`
  ];

  return [
    ...letterheadCompact(p, true),
    para([run(`श्रीमान् रजिष्ट्रारज्यू, कम्पनी रजिष्ट्रारको कार्यालय, ${ocr} ।`, SZ.addressee, true)], {
      after: 100
    }),
    para([run(`विषयः कम्पनी ऐन, 2063 को दफा 51(1) बमोजिमको लगत (आ.व. ${auditFy}) ।`, SZ.subject, true, true)], {
      align: AlignmentType.CENTER,
      after: 160
    }),
    ...items.map((line) =>
      para([run(line, SZ.body)], { indentLeft: 240, after: 80, line: 290 })
    ),
    para([run('', SZ.body)], { after: 100 }),
    signatureBlock('भवदीय,', orDots(p.app_date), p)
  ];
}

export async function buildCompanyMergerDocx(payload: CompanyMergerPayload): Promise<Uint8Array> {
  const doc = new Document({
    creator: 'eKagajSetu',
    title: 'Company Merger Pack (Companies Act 2063 & Section 51(1))',
    styles: {
      default: {
        document: {
          run: {
            font: KALIMATI,
            size: SZ.body10
          }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, /* A4 in twips */
            margin: { top: 850, right: 850, bottom: 850, left: 850 }
          }
        },
        children: [
          ...buildPage1(payload),
          ...buildPage2(payload),
          ...buildPage3(payload),
          ...buildPage4(payload),
          ...buildPage5(payload)
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

export function companyMergerFileName(payload: CompanyMergerPayload): string {
  const clean = s(payload.acquirer_reg_no || 'merger')
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
    .slice(0, 40);
  return `Company_Merger_Pack_${clean || 'doc'}.docx`;
}
