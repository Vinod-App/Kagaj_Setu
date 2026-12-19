/* ═══════════════════════════════════════════════════════════════
   Annual Tax Return Pack (वार्षिक कर रिटर्न प्याक) — dedicated
   DOCX renderer

   Builds the official Annual Tax Return Pack exactly per the
   uploaded dynamic template (Annual_Tax_Return_Pack_Dynamic_
   Template.docx):

   Document 1 — संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय
                (माइन्युट): letterhead, centered heading with the
                fiscal-year sub-line, opening paragraph, उपस्थिति
                attendance table, प्रस्तावहरु १–३, निर्णय नं. १–२
                (with the audited turnover / profit / taxable income
                / tax amounts) and the chairperson certification
                block.

   Document 2 — Inland Revenue Office निवेदन (letter to the tax
                office): letterhead, पत्र संख्या / चलानी नं. / मिति
                box, श्रीमान् recipient block, centered विषय, महोदय
                salutation, the filing paragraph, the financial &
                tax summary table (turnover / net profit / taxable
                income / total tax paid with voucher no.), the
                Tax Clearance Certificate request, संलग्न कागजातहरु
                and the applicant signature block.

   Document 3 — वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा अख्तियारनामा
                पत्र: letterhead, centered heading, the authority
                paragraph, स्व–घोषणा (Self-Declaration) points १–३
                and the dual signature block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold headings on all three documents
   • A4 with clean legal margins, each document on its own page
   • Devanagari auto-numbering (सि.नं. / annexes / declarations)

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

/* ── The format's own typography ──────────────────────────────── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes lifted from the official template */
const SZ = {
  company: 28,     /* 14pt   — centered company name */
  ministry: 20,    /* 10pt   — ministry / registrar line */
  office: 22,      /* 11pt   — registered office line */
  meta: 20,        /* 10pt   — reg no | PAN | contact line */
  heading: 26,     /* 13pt   — centered document heading */
  headingSub: 22,  /* 11pt   — centered heading subtitle line */
  body: 23,        /* 11.5pt — justified paragraphs */
  table: 21,       /* 10.5pt — table text */
  annex: 21,       /* 10.5pt — संलग्न कागजात items */
  sign: 21        /* 10.5pt — signature blocks */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface TaxReturnDirector {
  name: string;
  role: string;
  shares: string;
}

export interface TaxReturnPayload {
  /* return form type label, e.g. D-01 / D-03 */
  return_form_type: string;
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  /* fiscal years, dispatch & dates */
  fiscal_year: string;          /* audited fiscal year, e.g. २०८१/८२ */
  current_fiscal_year: string;  /* पत्र संख्या fiscal year, e.g. २०८२/८३ */
  dispatch_no: string;
  meeting_date: string;
  application_date: string;
  /* tax office & auditor details */
  tax_officer_designation: string;
  tax_office_name: string;
  tax_office_address: string;
  auditor_firm: string;
  auditor_ican: string;
  /* tax return & financial summary */
  tax_submission_no: string;
  annual_turnover: string;
  net_profit_loss: string;
  taxable_income: string;
  income_tax_amount: string;
  tax_voucher_no: string;
  /* attendance (उपस्थिति) */
  directors: TaxReturnDirector[];
  /* chairperson & authorized person */
  chairperson_name: string;
  chairperson_role: string;
  authorized_person_name: string;
  authorized_person_role: string;
  authorized_person_cit_no: string;
  /* संलग्न कागजात — newline separated, official defaults when empty */
  enclosure_list: string;
}

/* the official five annexes of the Annual Tax Return Pack — the
   {{…}} tokens are substituted from the payload at render time */
export const TAX_RETURN_DEFAULT_ENCLOSURES: string[] = [
  '१. अनलाइन आय विवरण ({{return_form_type}}) को प्रमाणित प्रति – १ थान ।',
  '२. लेखापरीक्षक {{auditor_firm}} द्वारा प्रमाणित आ.व. {{fiscal_year}} को लेखापरीक्षण प्रतिवेदन (Audited Report) – १ थान ।',
  '३. आयकर दाखिला गरेको बैंक भौचर तथा अग्रिम कर / E-TDS मिलान विवरण – १/१ थान ।',
  '४. वार्षिक आय विवरण स्वीकृत गर्ने संचालक समितिको निर्णय (माइन्युट) तथा अख्तियारनामा – १/१ थान ।',
  '५. अघिल्लो आर्थिक वर्षको कर चुक्ता प्रमाणपत्र तथा मूल्य अभिवृद्धि कर (VAT) विवरण रुजु पाना ।'
];

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

/** रू. x।– amount formatter used across the summary table & minute */
const npr = (v: string | undefined | null): string => `रू. ${orDots(v)}।–`;

const run = (text: string, size: number, bold = false): TextRun =>
  new TextRun({ text, font: KALIMATI, size, bold });

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

const para = (
  children: TextRun[],
  opts: { align?: Align; before?: number; after?: number; line?: number } = {}
): Paragraph =>
  new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 100, line: opts.line ?? 340 },
    children
  });

const emptyLine = (after = 60): Paragraph =>
  new Paragraph({ spacing: { after }, children: [run('', SZ.body)] });

/** Devanagari digit conversion (सि.नं. + annex numbering). */
const devDigit = (n: number): string => '०१२३४५६७८९'[n] ?? String(n);

/** ending-comma normalizer for designation lines */
const withComma = (v: string): string => {
  const t = s(v).replace(/[,\s]+$/, '');
  return t ? `${t},` : '';
};

/** meeting date for the minute's opening — the template itself adds
 *  the trailing “गते”, so strip a visitor's duplicate. */
const meetingDateForMinute = (v: string | undefined | null): string =>
  s(v).replace(/\s*गते\s*$/, '') || '………';

/** substitute {{token}} placeholders inside the enclosure lines */
export function applyTaxReturnTokens(text: string, p: TaxReturnPayload): string {
  const map: Record<string, string> = {
    company_name: s(p.company_name),
    registered_address: s(p.registered_address),
    reg_number: s(p.reg_number),
    pan_number: s(p.pan_number),
    contact_no: s(p.contact_no),
    fiscal_year: s(p.fiscal_year),
    current_fiscal_year: s(p.current_fiscal_year),
    dispatch_no: s(p.dispatch_no),
    meeting_date: s(p.meeting_date),
    application_date: s(p.application_date),
    tax_officer_designation: s(p.tax_officer_designation),
    tax_office_name: s(p.tax_office_name),
    tax_office_address: s(p.tax_office_address),
    auditor_firm: s(p.auditor_firm),
    auditor_ican: s(p.auditor_ican),
    return_form_type: s(p.return_form_type),
    tax_submission_no: s(p.tax_submission_no),
    annual_turnover: s(p.annual_turnover),
    net_profit_loss: s(p.net_profit_loss),
    taxable_income: s(p.taxable_income),
    income_tax_amount: s(p.income_tax_amount),
    tax_voucher_no: s(p.tax_voucher_no),
    chairperson_name: s(p.chairperson_name),
    chairperson_role: s(p.chairperson_role),
    authorized_person_name: s(p.authorized_person_name),
    authorized_person_role: s(p.authorized_person_role),
    authorized_person_cit_no: s(p.authorized_person_cit_no)
  };
  return text.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (whole, key: string) =>
    key in map && map[key] ? map[key] : whole
  );
}

/* ── table plumbing ───────────────────────────────────────────── */
const thin = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_THIN = { top: thin, bottom: thin, left: thin, right: thin };
const ALL_NONE = { top: none, bottom: none, left: none, right: none };

const CELL_MARGINS = { top: 60, bottom: 60, left: 100, right: 100 };

const cell = (
  children: Paragraph[],
  opts: { width?: number; vAlign?: TableVerticalAlign; span?: number } = {}
): TableCell =>
  new TableCell({
    children,
    margins: CELL_MARGINS,
    verticalAlign: opts.vAlign ?? VerticalAlignTable.CENTER,
    columnSpan: opts.span,
    ...(opts.width !== undefined ? { width: { size: opts.width, type: WidthType.PERCENTAGE } } : {})
  });

const cellText = (
  text: string,
  size: number,
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; after?: number } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: opts.after ?? 0, line: 300 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span }
  );

/* ── the letterhead every document carries ───────────────────── */
function letterhead(p: TaxReturnPayload, pageBreakBefore = false): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(
    pageBreakBefore
      ? new Paragraph({
          pageBreakBefore: true,
          alignment: AlignmentType.CENTER,
          spacing: { after: 30, line: 300 },
          children: [run(orDots(p.company_name), SZ.company, true)]
        })
      : para([run(orDots(p.company_name), SZ.company, true)], { align: AlignmentType.CENTER, after: 30, line: 300 })
  );
  out.push(
    para([run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry)],
      { align: AlignmentType.CENTER, after: 20, line: 280 })
  );
  out.push(para([run(`रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}`, SZ.office, true)], { align: AlignmentType.CENTER, after: 16, line: 280 }));
  out.push(
    para(
      [run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)} | स्थायी लेखा नं. (PAN/VAT): ${orDots(p.pan_number)} | सम्पर्कः ${orDots(p.contact_no)}`, SZ.meta)],
      { align: AlignmentType.CENTER, after: 30, line: 280 }
    )
  );
  /* the letterhead rule */
  out.push(
    new Paragraph({
      spacing: { after: 140, line: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000', space: 2 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── centered document heading ────────────────────────────────── */
function centeredHeading(lines: { text: string; size: number }[]): Paragraph[] {
  return lines.map((l, i) =>
    para([run(l.text, l.size, true)], {
      align: AlignmentType.CENTER,
      before: i === 0 ? 40 : 0,
      after: i === lines.length - 1 ? 160 : 30,
      line: 320
    })
  );
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 120): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 360 });

/* ═══════════════════════════════════════════════════════════════
   Document 1 — संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय
                (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function minuteChildren(p: TaxReturnPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(
    ...centeredHeading([
      { text: 'संचालक समितिको बैठक / वार्षिक साधारण सभाको निर्णय (माइन्युट)', size: SZ.heading },
      {
        text: `(आर्थिक वर्ष ${orDots(p.fiscal_year)} को लेखापरीक्षण प्रतिवेदन, वार्षिक आय विवरण - Income Tax Return तथा कर चुक्ता प्रमाणपत्र सम्बन्धी)`,
        size: SZ.headingSub
      }
    ])
  );

  /* opening paragraph */
  out.push(
    bodyPara(
      `आज मिति ${meetingDateForMinute(p.meeting_date)} गते का दिन यस ${orDots(p.company_name)} का ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा कम्पनीको रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा बैठक / सभा बसी आर्थिक वर्ष ${orDots(p.fiscal_year)} को लेखापरीक्षण गरिएको वित्तीय विवरण (Audited Financial Statements) स्वीकृत गरी आयकर ऐन, २०५८ को दफा ९६ बमोजिम ${orDots(p.tax_office_name)} मा वार्षिक आय विवरण (Income Tax Return - D01/D03) दाखिला गर्ने तथा कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) लिने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियो ।`
    )
  );

  return out;
}

/* उपस्थिति table (सि.नं. | नाम | पद/हैसियत | शेयर/विवरण | दस्तखत) */
function attendanceTable(p: TaxReturnPayload): Table {
  const widths = [8, 34, 24, 22, 12];
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('सि.नं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0] }),
      cellText('संचालक / शेयरधनीको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1] }),
      cellText('पद / हैसियत', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[2] }),
      cellText('शेयर संख्या / विवरण', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[3] }),
      cellText('दस्तखत', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[4] })
    ]
  });

  const rows = (p.directors ?? []).map(
    (d, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(devDigit(i + 1), SZ.table, { align: AlignmentType.CENTER, width: widths[0] }),
          cellText(s(d.name), SZ.table, { width: widths[1] }),
          cellText(s(d.role), SZ.table, { width: widths[2] }),
          cellText(s(d.shares), SZ.table, { width: widths[3] }),
          cellText('', SZ.table, { width: widths[4] })
        ]
      })
  );

  /* always keep at least one blank signature row */
  const bodyRows = rows.length > 0 ? rows : [
    new TableRow({
      children: widths.map((w) => cellText('', SZ.table, { width: w }))
    })
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [headerRow, ...bodyRows]
  });
}

/* प्रस्ताव / निर्णय / समापन of the minute */
function minuteResolutions(p: TaxReturnPayload): Paragraph[] {
  const out: Paragraph[] = [];
  const fy = orDots(p.fiscal_year);
  const taxOffice = orDots(p.tax_office_name);
  const formType = orDots(p.return_form_type);

  out.push(para([run('प्रस्तावहरुः', SZ.body, true)], { before: 140, after: 60 }));
  out.push(
    para(
      [run(`१. लेखापरीक्षक ${orDots(p.auditor_firm)} (सदस्यता नं. ${orDots(p.auditor_ican)}) बाट लेखापरीक्षण गरिएको आर्थिक वर्ष ${fy} को वासलात, नाफा नोक्सान हिसाब, नगद प्रवाह विवरण तथा लेखा टिप्पणीहरु (Audited Financial Statements) अनुमोदन एवं स्वीकृत गर्ने सम्बन्धमा ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  out.push(
    para(
      [run(`२. आयकर ऐन, २०५८ को दफा ९६ बमोजिम आर्थिक वर्ष ${fy} को वार्षिक आय विवरण (Income Tax Return) आन्तरिक राजस्व विभागको प्रणालीमा दाखिला गर्ने, निर्धारण भएको आयकर / अग्रिम कर मिलान गर्ने र ${taxOffice} बाट कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) लिने सम्बन्धमा ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  out.push(
    para(
      [run('३. आय विवरण प्रमाणित गर्ने, कर कार्यालयमा निवेदन तथा कागजातहरु पेश गर्ने र कर चुक्ता प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 100, line: 360 }
    )
  );

  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 40, after: 60 }));
  out.push(
    bodyPara(
      `निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा लेखापरीक्षक ${orDots(p.auditor_firm)} ले तयार पारेको आर्थिक वर्ष ${fy} को लेखापरीक्षण प्रतिवेदन (कुल कारोबार / बिक्री ${npr(p.annual_turnover)} तथा खुद नाफा / नोक्सान ${npr(p.net_profit_loss)}) तथा सोही बमोजिमको कर योग्य आय ${npr(p.taxable_income)} र लाग्ने आयकर ${npr(p.income_tax_amount)} सहितको वित्तीय विवरण सर्वसम्मत रुपमा स्वीकृत एवं अनुमोदन गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `निर्णय नं. २ः प्रस्ताव नं. २ र ३ माथि छलफल गर्दा आयकर ऐन, २०५८ को दफा ९६ बमोजिम आर्थिक वर्ष ${fy} को वार्षिक आय विवरण (Return Type: ${formType}, Submission No.: ${orDots(p.tax_submission_no)}) ${taxOffice} मा दाखिला गर्ने, ई–टिडिएस (E-TDS) तथा अग्रिम कर मिलान गर्ने, आवश्यक निवेदन, लेखापरीक्षण प्रतिवेदन तथा स्व–घोषणा पत्रमा सहीछाप गरी पेश गर्ने र कर चुक्ता प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(p.authorized_person_role)} श्री ${orDots(p.authorized_person_name)} (नागरिकता नं. ${orDots(p.authorized_person_cit_no)}) लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`,
      100
    )
  );
  out.push(
    para([run('अन्य छलफलको विषय नभएकोले बैठक / सभा समापन गरियो ।', SZ.body)], {
      align: AlignmentType.JUSTIFIED,
      after: 200,
      line: 360
    })
  );
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — Inland Revenue Office निवेदन (application letter)
   ═══════════════════════════════════════════════════════════════ */

/* पत्र संख्या / चलानी नं. / मिति box — पत्र संख्या and चलानी नं. share
   the left cell (two lines), मिति sits on the right */
function letterBox(p: TaxReturnPayload): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cell(
            [
              para([run(`पत्र संख्याः ${s(p.current_fiscal_year) || '………'}`, SZ.table)], { after: 20, line: 300 }),
              para([run(`चलानी नं.ः ${s(p.dispatch_no) || '………'}`, SZ.table)], { after: 0, line: 300 })
            ],
            { width: 55, vAlign: VerticalAlignTable.CENTER }
          ),
          cellText(`मितिः ${s(p.application_date) || '………'}`, SZ.table, { width: 45, vAlign: VerticalAlignTable.CENTER })
        ]
      })
    ]
  });
}

/* the financial & tax summary table of the application letter */
function summaryTable(p: TaxReturnPayload): Table {
  const widths = [58, 42];
  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        cellText(`विवरण (आर्थिक वर्ष ${orDots(p.fiscal_year)})`, SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0] }),
        cellText('रकम (रू.) / विवरण', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1] })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        cellText('कुल वार्षिक कारोबार / बिक्री आय (Annual Turnover)', SZ.table, { width: widths[0] }),
        cellText(npr(p.annual_turnover), SZ.table, { width: widths[1] })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        cellText('खुद नाफा / (नोक्सान) (Net Profit / Loss)', SZ.table, { width: widths[0] }),
        cellText(npr(p.net_profit_loss), SZ.table, { width: widths[1] })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        cellText('कर योग्य आय (Taxable Income)', SZ.table, { width: widths[0] }),
        cellText(npr(p.taxable_income), SZ.table, { width: widths[1] })
      ]
    }),
    new TableRow({
      cantSplit: true,
      children: [
        cellText('दाखिला / मिलान गरिएको कुल आयकर (Total Tax Paid / Adjusted)', SZ.table, { width: widths[0] }),
        cellText(`${npr(p.income_tax_amount)} (भौचर नं.: ${orDots(p.tax_voucher_no)})`, SZ.table, { width: widths[1] })
      ]
    })
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows
  });
}

/* the संलग्न कागजात of the application letter — visitor-editable,
   official tokenized defaults, {{…}} substituted from the payload */
function enclosureParas(p: TaxReturnPayload): Paragraph[] {
  const raw = s(p.enclosure_list);
  const items = raw
    ? raw
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
    : TAX_RETURN_DEFAULT_ENCLOSURES;
  const out: Paragraph[] = [];
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 60, after: 40 }));
  items.forEach((item, i) => {
    /* the official defaults already carry their देवनागरी numbering —
       only auto-number lines that don't start with one */
    const numbered = /^[०-९0-9]+\s*[.)],?\s*/.test(item);
    const shown = numbered ? item : `${devDigit(i + 1)}. ${item}`;
    out.push(para([run(applyTaxReturnTokens(shown, p), SZ.annex)], { after: 30, line: 320 }));
  });
  return out;
}

function letterChildren(p: TaxReturnPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const fy = orDots(p.fiscal_year);
  const formType = orDots(p.return_form_type);

  out.push(...letterhead(p, true));
  out.push(letterBox(p));
  out.push(emptyLine(80));

  /* श्रीमान् recipient block */
  const desig = withComma(p.tax_officer_designation);
  if (desig) out.push(para([run(`श्रीमान् ${desig}`, SZ.body)], { after: 20 }));
  if (s(p.tax_office_name)) out.push(para([run(`${withComma(p.tax_office_name)}`, SZ.body)], { after: 20 }));
  if (s(p.tax_office_address)) out.push(para([run(`${s(p.tax_office_address)} ।`, SZ.body)], { after: 80 }));

  /* centered subject */
  out.push(
    para([run(`विषयः आ.व. ${fy} को वार्षिक आय विवरण दाखिला तथा कर चुक्ता प्रमाणपत्र उपलब्ध गराई पाउँ भन्ने बारे ।`, SZ.body, true)],
      { align: AlignmentType.CENTER, before: 40, after: 120, line: 340 })
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraph */
  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा स्थायी लेखा नं. ${orDots(p.pan_number)} प्राप्त यस ${orDots(p.company_name)} को आर्थिक वर्ष ${fy} को लेखापरीक्षण कार्य सम्पन्न भई आयकर ऐन, २०५८ को दफा ९६ बमोजिम आन्तरिक राजस्व विभागको अनलाइन प्रणाली मार्फत वार्षिक आय विवरण (${formType}, Submission No.: ${orDots(p.tax_submission_no)}) दाखिला गरिसकिएको व्यहोरा अनुरोध छ ।`,
      100
    )
  );

  /* the financial & tax summary table */
  out.push(summaryTable(p));
  out.push(emptyLine(80));

  /* the Tax Clearance Certificate request */
  out.push(
    bodyPara(
      `तसर्थ, आय विवरण साथ संलग्न कागजातहरु जाँचबुझ गरी यस कम्पनीलाई आर्थिक वर्ष ${fy} को कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।`,
      100
    )
  );

  out.push(...enclosureParas(p));
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 3 — वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा
                अख्तियारनामा पत्र
   ═══════════════════════════════════════════════════════════════ */
function authorityChildren(p: TaxReturnPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const fy = orDots(p.fiscal_year);
  const formType = orDots(p.return_form_type);

  out.push(...letterhead(p, true));
  out.push(...centeredHeading([{ text: 'वार्षिक आय विवरण सम्बन्धी स्व–घोषणा तथा अख्तियारनामा पत्र', size: SZ.heading }]));

  out.push(
    bodyPara(
      `यस ${orDots(p.company_name)} (स्थायी लेखा नं. ${orDots(p.pan_number)}, कम्पनी दर्ता नं. ${orDots(p.reg_number)}) को तर्फबाट मिति ${orDots(p.meeting_date)} को बैठकको निर्णयानुसार ${orDots(p.tax_office_name)} मा आर्थिक वर्ष ${fy} को वार्षिक आय विवरण (${formType}, Submission No.: ${orDots(p.tax_submission_no)}) दाखिला गर्न, आवश्यक कागजातमा सहीछाप गर्न, लेखापरीक्षण प्रतिवेदन पेश गर्न तथा कर चुक्ता प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(p.authorized_person_role)} श्री ${orDots(p.authorized_person_name)} (नागरिकता नं. ${orDots(p.authorized_person_cit_no)}, सम्पर्क नं. ${orDots(p.contact_no)}) लाई अख्तियारी प्रदान गरिएको छ ।`,
      140
    )
  );

  /* स्व–घोषणा (Self-Declaration) points */
  out.push(para([run('स्व–घोषणा (Self-Declaration):', SZ.body, true)], { before: 40, after: 60 }));
  out.push(
    para(
      [run(`१. यस कम्पनीको आर्थिक वर्ष ${fy} को आय–व्यय, खरिद–बिक्री, मौज्दात तथा वासलात वास्तविक लेखा स्रेस्ता र लेखापरीक्षण प्रतिवेदन बमोजिम दुरुस्त रहेको छ ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  out.push(
    para(
      [run('२. आयकर ऐन, २०५८ तथा प्रचलित आर्थिक ऐन बमोजिम कट्टी गर्नुपर्ने सम्पूर्ण अग्रिम कर (TDS) दाखिला एवं E-TDS रुजु भइसकेको छ तथा मूल्य अभिवृद्धि कर (VAT) विवरण नियमित रुपमा पेश गरिएको छ ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  out.push(
    para(
      [run('३. अनलाइन आय विवरण (Self-Assessment Return) मा उल्लेखित सम्पूर्ण अंक, कर गणना तथा संलग्न प्रमाण कागजातहरु ठीक साँचो छन्; कुनै व्यहोरा झुट्टा वा फरक पर्न गएमा प्रचलित कर कानून बमोजिम सहुँला बुझाउँला भनी स्व–घोषणा गर्दछु ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 160, line: 360 }
    )
  );
  return out;
}

/* ── signature blocks (two-column, borderless) ─────────────────── */
function signBlock(leftParas: Paragraph[], rightParas: Paragraph[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_NONE,
    rows: [
      new TableRow({
        children: [
          cell(leftParas, { width: 46, vAlign: VerticalAlignTable.BOTTOM }),
          cell(rightParas, { width: 54, vAlign: VerticalAlignTable.BOTTOM })
        ]
      })
    ]
  });
}

const dotted = (): Paragraph =>
  para([run('..............................................', SZ.sign, true)], { after: 30, line: 300 });

const signLine = (text: string, align: Align = AlignmentType.RIGHT): Paragraph =>
  para([run(text, SZ.sign, true)], { align, after: 20, line: 300 });

/* माइन्युट — निर्णय प्रमाणित गर्ने block */
function minuteSign(p: TaxReturnPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निर्णय प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………')
    ]
  );
}

/* निवेदन — निवेदक / अख्तियारप्राप्त block */
function letterSign(p: TaxReturnPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निवेदक / अख्तियारप्राप्त,'),
      dotted(),
      signLine(`नामः ${orDots(p.authorized_person_name)}`),
      signLine(`पदः ${orDots(p.authorized_person_role)}`),
      signLine(s(p.company_name) || '………')
    ]
  );
}

/* स्व–घोषणा / अख्तियारनामा — dual signature block */
function authoritySign(p: TaxReturnPayload): Table {
  return signBlock(
    [
      signLine('अख्तियार पाउनेको दस्तखतः', AlignmentType.LEFT),
      dotted(),
      signLine(`नामः ${orDots(p.authorized_person_name)}`, AlignmentType.LEFT),
      signLine(`ना.प्र.नं.ः ${orDots(p.authorized_person_cit_no)}`, AlignmentType.LEFT),
      signLine(`मितिः ${orDots(p.application_date)}`, AlignmentType.LEFT)
    ],
    [
      signLine('स्व–घोषणा एवं प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………'),
      signLine('(कम्पनीको छाप)')
    ]
  );
}

/* ── suggested download filename ─────────────────────────────── */
export function taxReturnFileName(p: TaxReturnPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const date = ascii(p.application_date).replace(/_/g, '-').slice(0, 12);
  return `Annual_Tax_Return_Pack_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildTaxReturnDocx(payload: TaxReturnPayload): Promise<Uint8Array> {
  /* document 1 — माइन्युट (opens the pack) */
  const children: (Paragraph | Table)[] = [
    ...minuteChildren(payload),
    para([run('उपस्थितिः', SZ.body, true)], { before: 60, after: 60 }),
    attendanceTable(payload),
    ...minuteResolutions(payload),
    minuteSign(payload)
  ];

  /* document 2 — IRD निवेदन (new page; letterhead carries the break) */
  children.push(...letterChildren(payload));
  children.push(emptyLine(120));
  children.push(letterSign(payload));

  /* document 3 — स्व–घोषणा तथा अख्तियारनामा पत्र (new page) */
  children.push(...authorityChildren(payload));
  children.push(emptyLine(160));
  children.push(authoritySign(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `वार्षिक कर रिटर्न प्याक — ${s(payload.company_name) || 'कम्पनी'}`,
    description: 'eKagajSetu — Annual Tax Return Pack (वार्षिक कर रिटर्न प्याक) auto-generated document pack',
    sections: [
      {
        properties: {
          page: {
            /* A4 with clean official margins */
            size: { width: 11909, height: 16834 },
            margin: { top: 1134, right: 1224, bottom: 1134, left: 1440, header: 720, footer: 720, gutter: 0 }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
