/* ═══════════════════════════════════════════════════════════════
   Initial Information & Share Distribution (कम्पनी स्थापनाको
   जानकारी तथा शुरु शेयर बाँडफाँड) — dedicated DOCX renderer.

   Builds the official CAMIS compliance pack exactly per the
   uploaded dynamic template (CAMIS_Compliance_Pack_Dynamic_
   Template.docx) — six documents, each on its own A4 page:

     Page 1 — कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड
                माइन्युट: letterhead, centered underlined heading
                + act sub-line, the chairperson-chaired opening
                paragraph, शुरु शेयर बाँडफाँड विवरण table (per-share
                par value caption), निर्णयहरु (१) (२) and the
                chairperson certification block.
     Page 2 — लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय:
                Companies Act 2063 दफा १११ sub-line, the auditor
                details table (name / ICAN licence / address /
                fiscal year / remuneration) and the decision.
     Page 3 — संचालक समितिको बैठकको निर्णय (माइन्युट): प्रस्ताव
                १/२ and निर्णय नं. १/२ (the CAMIS authority granted
                to the authorized person) + certification block.
     Page 4 — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने
                निवेदन पत्र: पत्र संख्या / चलानी नं. / मिति row,
                श्रीमान् रजिष्ट्रारज्यू block, centered विषय,
                Companies Act 2063 दफा ५१, ७८, ८० तथा १११ body,
                संलग्न कागजात १–५ and the authorized-person
                signature block.
     Page 5 — शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १ सँग
                सम्बन्धित): the 12-column register book table with
                the देखि / सम्म / जम्मा थान share-range sub-header,
                dynamic shareholder rows, one blank spare row and
                the जम्मा शेयर totals row + certification block.
     Page 6 — लगानीको श्रोत फारम: company name/address, the
                7-column investor table (name / address-phone /
                security type / amount / source of fund / remarks)
                with जम्मा लगानी रकम totals row, and the
                प्रमाणित गर्नेको दस्तखत + कम्पनीको छाप block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings; shaded bold table labels
   • Totals (कित्ता / चुक्ता / लगानी रकम) auto-summed from the
     visitor's dynamic rows (Nepali-digit aware), with Nepali
     numeral formatting — exactly like the template's जम्मा rows.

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
import { toNepaliDigits, formatIndianNumber, toEnglishDigits } from './nepali';

/* ── The format's own typography (lifted from the template) ──── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes lifted from the uploaded CAMIS template */
const SZ = {
  company: 31,     /* 15.5pt — centered company name */
  ministry: 19,    /* 9.5pt   — ministry / registrar line */
  office: 20,      /* 10pt    — registered office line */
  meta: 19,        /* 9.5pt   — reg no | PAN | contact line */
  letterNo: 19,    /* 9.5pt   — पत्र संख्या / चलानी / मिति row */
  heading: 26,     /* 13pt    — centered underlined document heading */
  headingSub: 19,  /* 9.5pt   — centered act / purpose sub-line */
  body: 21,        /* 10.5pt  — justified paragraphs */
  sectionLabel: 21,/* 10.5pt  — bold underlined table captions */
  table: 19,       /* 9.5pt   — label/value tables */
  register: 16,    /* 8pt     — the 12-column register book table */
  invest: 17,      /* 8.5pt   — the 7-column investment table */
  sign: 19         /* 9.5pt   — signature / certification blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface ShareholderRow {
  name_address: string;      /* शेयरधनीको नाम तथा ठेगाना */
  father_husband: string;    /* बाबु वा पतिको नाम */
  cit_district: string;      /* ना.प्र.प.नं. र जिल्ला */
  kitta_from: string;        /* शेयर कित्ता — देखि */
  kitta_to: string;          /* शेयर कित्ता — सम्म */
  total_kitta: string;       /* जम्मा थान */
  paid_amount: string;       /* भुक्तानी भएको रु */
  unpaid_amount: string;     /* भुक्तानी हुन बाँकी रु. */
  reg_date: string;          /* नाम दर्ता भएको मिति / किसिम */
  cancel_date: string;       /* नाम खारेज भएको मिति */
  nominee_remarks: string;   /* शेषपछिको हकदार / कैफियत */
}

export interface InvestorRow {
  name: string;              /* लगानीकर्ताको नाम */
  address_phone: string;     /* स्थायी बसोवास ठेगाना / फोन नं */
  security_type: string;     /* धितोपत्रको किसिम */
  invest_amount: string;     /* लगानी रकम */
  source_of_fund: string;    /* लगानीको श्रोत */
  remarks: string;           /* कैफियत */
}

export interface InitialInfoPayload {
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  dispatch_no: string;
  /* dates */
  incorporation_date: string;         /* दर्ता मिति */
  incorporation_meeting_date: string; /* स्थापना बैठक मिति */
  auditor_meeting_date: string;
  board_meeting_date: string;
  application_date: string;
  certifying_date: string;
  /* capital */
  par_value: string;                 /* प्रति शेयर अंकित मूल्य */
  /* chairperson (स्थापना / अडिटर / संचालक समिति बैठक अध्यक्ष) */
  chairperson_name: string;
  chairperson_role: string;
  /* authorized person (निर्णय नं. २ + निवेदन पत्र हस्ताक्षर) */
  authorized_name: string;
  authorized_role: string;
  authorized_cit_no: string;
  /* certifying authority (शेयर दर्ता किताब + लगानी श्रोत फारम) */
  certifying_name: string;
  certifying_role: string;
  /* auditor (लेखापरीक्षक विवरण) */
  auditor_name: string;
  auditor_license_no: string;
  auditor_address: string;
  auditor_phone: string;
  auditor_remuneration: string;
  /* dynamic rows */
  shareholders: ShareholderRow[];
  investors: InvestorRow[];
}

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

/** parse a Nepali- or English-digit amount ("रू. १२,३४५" → 12345) */
function num(v: string | undefined | null): number | null {
  const raw = toEnglishDigits(s(v)).replace(/[^\d.-]/g, '');
  if (raw === '' || raw === '-' || raw === '.') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Nepali-numeral grouping ("1,234,567" → "१२,३४,५६७") */
const fmtNpr = (n: number): string => formatIndianNumber(n, true);

const run = (text: string, size: number, bold = false, underline = false): TextRun =>
  new TextRun({ text, font: KALIMATI, size, bold, ...(underline ? { underline: {} } : {}) });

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

/* ── table plumbing ───────────────────────────────────────────── */
const thin = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_THIN = { top: thin, bottom: thin, left: thin, right: thin };
const ALL_NONE = { top: none, bottom: none, left: none, right: none };

const CELL_MARGINS = { top: 36, bottom: 36, left: 56, right: 56 };

const cell = (
  children: Paragraph[],
  opts: { width?: number; vAlign?: TableVerticalAlign; span?: number; rowSpan?: number; shade?: boolean } = {}
): TableCell =>
  new TableCell({
    children,
    margins: CELL_MARGINS,
    verticalAlign: opts.vAlign ?? VerticalAlignTable.CENTER,
    columnSpan: opts.span,
    rowSpan: opts.rowSpan,
    ...(opts.shade ? { shading: { fill: SHADE } } : {}),
    ...(opts.width !== undefined ? { width: { size: opts.width, type: WidthType.PERCENTAGE } } : {})
  });

const cellText = (
  text: string,
  size: number,
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; rowSpan?: number; shade?: boolean } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: 0, line: 260 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span, rowSpan: opts.rowSpan, shade: opts.shade }
  );

/* ── the letterhead every letter page carries (double rule) ──── */
function letterhead(p: InitialInfoPayload, pageBreakBefore = false): Paragraph[] {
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
      [run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)} | सम्पर्कः ${orDots(p.contact_no)}`, SZ.meta)],
      { align: AlignmentType.CENTER, after: 30, line: 280 }
    )
  );
  /* the letterhead double rule */
  out.push(
    new Paragraph({
      spacing: { after: 120, line: 240 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── centered document heading (bold + underlined + sub-line) ── */
function centeredHeading(main: string, sub?: string): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(para([run(main, SZ.heading, true, true)], { align: AlignmentType.CENTER, before: 40, after: 20, line: 320 }));
  if (sub) out.push(para([run(sub, SZ.headingSub, true)], { align: AlignmentType.CENTER, after: 140, line: 280 }));
  return out;
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 120): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 340 });

/* ── the chairperson / certifying / applicant certification
       blocks (two borderless columns with the छाप placeholder) ── */
function certBlock(rightLines: string[]): Table {
  const dotted = (): Paragraph =>
    para([run('..............................................', SZ.sign, true)], { after: 20, line: 300 });
  const signLine = (text: string): Paragraph =>
    para([run(text, SZ.sign, true)], { after: 20, line: 300 });
  const left = [
    para([run('/  /', SZ.sign, true)], { after: 0, line: 300 }),
    para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })
  ];
  const right = [
    signLine(rightLines[0]),
    para([run('/  /', SZ.sign, true)], { after: 30, line: 300 }),
    dotted(),
    ...rightLines.slice(1).map(signLine)
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_NONE,
    rows: [
      new TableRow({
        children: [
          cell(left, { width: 42, vAlign: VerticalAlignTable.BOTTOM }),
          cell(right, { width: 58, vAlign: VerticalAlignTable.BOTTOM })
        ]
      })
    ]
  });
}

/* ═══════════════════════════════════════════════════════════════
   Page 1 — कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युट
   ═══════════════════════════════════════════════════════════════ */
function incorporationChildren(p: InitialInfoPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युट',
      '(कम्पनी ऐन, २०६३ बमोजिम कम्पनी स्थापना, कारोबार सुरुवात एवं शुरु शेयर बाँडफाँड सम्बन्धी निर्णय)'
    )
  );

  /* the opening paragraph */
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.incorporation_meeting_date)} गते का दिन यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, दर्ता मितिः ${orDots(p.incorporation_date)}, रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}) का ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा बसेको बैठकमा कम्पनी स्थापना भएको जानकारी अभिलेख गर्ने, कारोबार सञ्चालन सुरुवात गर्ने तथा प्रबन्धपत्र/नियमावली बमोजिम शुरु शेयर बाँडफाँड (Initial Share Allotment) र शेयर लगत कायम गर्ने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय पारित गरियोः`,
      140
    )
  );

  /* शुरु शेयर बाँडफाँड विवरण — derived from the shareholder rows */
  const shRows = p.shareholders.filter((r) => s(r.name_address) || s(r.total_kitta) || s(r.paid_amount));
  const totalShares = shRows.reduce((acc, r) => acc + (num(r.total_kitta) ?? 0), 0);
  const paidUp = shRows.reduce((acc, r) => acc + (num(r.paid_amount) ?? 0), 0);
  const anyShare = shRows.some((r) => num(r.total_kitta) !== null);
  const anyPaid = shRows.some((r) => num(r.paid_amount) !== null);

  arr.push(
    para([run(`शुरु शेयर बाँडफाँड विवरण (प्रति शेयर अंकित मूल्य रू. ${orDots(p.par_value)}।–):`, SZ.sectionLabel, true, true)],
      { after: 80, line: 320 })
  );
  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            cellText('सि.नं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 8, shade: true }),
            cellText('शेयरधनीको पूरा नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 34, shade: true }),
            cellText('ठेगाना / ना.प्र.नं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 26, shade: true }),
            cellText('शेयर कित्ता', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 14, shade: true }),
            cellText('चुक्ता रकम (रू.)', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 18, shade: true })
          ]
        }),
        ...(shRows.length > 0
          ? shRows.map(
              (r, i) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    cellText(toNepaliDigits(String(i + 1)), SZ.table, { align: AlignmentType.CENTER, width: 8 }),
                    cellText(orDots(r.name_address), SZ.table, { width: 34 }),
                    cellText(orDots(r.cit_district), SZ.table, { width: 26 }),
                    cellText(orDots(r.total_kitta), SZ.table, { align: AlignmentType.CENTER, width: 14 }),
                    cellText(orDots(r.paid_amount), SZ.table, { align: AlignmentType.RIGHT, width: 18 })
                  ]
                })
            )
          : [
              new TableRow({
                cantSplit: true,
                children: [
                  cellText(toNepaliDigits('1'), SZ.table, { align: AlignmentType.CENTER, width: 8 }),
                  cellText('………', SZ.table, { width: 34 }),
                  cellText('………', SZ.table, { width: 26 }),
                  cellText('………', SZ.table, { align: AlignmentType.CENTER, width: 14 }),
                  cellText('………', SZ.table, { align: AlignmentType.RIGHT, width: 18 })
                ]
              })
            ]),
        new TableRow({
          children: [
            cellText('', SZ.table, { width: 8 }),
            cellText('जम्मा (Total)', SZ.table, { bold: true, align: AlignmentType.RIGHT, width: 60, span: 2, shade: true }),
            cellText(anyShare ? fmtNpr(totalShares) : '………', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 14, shade: true }),
            cellText(anyPaid ? fmtNpr(paidUp) : '………', SZ.table, { bold: true, align: AlignmentType.RIGHT, width: 18, shade: true })
          ]
        })
      ]
    })
  );
  arr.push(emptyLine(120));

  /* निर्णयहरु (१) (२) */
  arr.push(
    bodyPara(
      `निर्णयहरुः (१) यस ${orDots(p.company_name)} कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा मिति ${orDots(p.incorporation_date)} मा दर्ता भई स्थापना भएको व्यहोरा जानकारीमा लिई CAMIS प्रणालीमा अभिलेख अद्यावधिक गर्ने । (२) प्रबन्धपत्र र नियमावली बमोजिम माथि तालिकामा उल्लेखित शेयरधनीहरुको नाममा कुल ${anyShare ? fmtNpr(totalShares) : '………'} कित्ता शेयर (जम्मा चुक्ता पूँजी रू. ${anyPaid ? fmtNpr(paidUp) : '………'}।–) शुरु शेयर बाँडफाँड गरी शेयर लगत किताबमा जनाउने र आवश्यकता अनुसार शेयर प्रमाणपत्र जारी गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`,
      240
    )
  );

  /* chairperson certification block */
  arr.push(
    certBlock([
      'निर्णय प्रमाणित गर्ने,',
      `नामः ${orDots(p.chairperson_name)}`,
      `पदः ${orDots(p.chairperson_role)}`,
      orDots(p.company_name)
    ])
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 2 — लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय
   ═══════════════════════════════════════════════════════════════ */
function auditorChildren(p: InitialInfoPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'लेखापरीक्षक (अडिटर) नियुक्तिको जानकारी तथा निर्णय',
      `(कम्पनी ऐन, २०६३ को दफा १११ बमोजिम आ.व. ${orDots(p.fiscal_year)} को लेखापरीक्षक नियुक्ति सम्बन्धी)`
    )
  );

  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.auditor_meeting_date)} गते का दिन यस ${orDots(p.company_name)} को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा बसेको बैठकले आर्थिक वर्ष ${orDots(p.fiscal_year)} को लेखापरीक्षण कार्य सम्पन्न गर्न कम्पनी ऐन, २०६३ को दफा १११ बमोजिम लेखापरीक्षक (Auditor) नियुक्ति गर्ने तथा सोको जानकारी कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्ने सम्बन्धमा देहाय बमोजिमको निर्णय गरियोः`,
      140
    )
  );

  /* the auditor details table */
  const auditorTable = new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      { label: 'नियुक्त लेखापरीक्षक / फर्मको नाम', value: orDots(p.auditor_name), bold: true },
      { label: 'ICAN / दर्ता प्रमाणपत्र नं.', value: orDots(p.auditor_license_no) },
      {
        label: 'लेखापरीक्षकको ठेगाना तथा सम्पर्क',
        value: `${orDots(p.auditor_address)}  |  सम्पर्कः ${orDots(p.auditor_phone)}`
      },
      { label: 'नियुक्ति लागू हुने आर्थिक वर्ष', value: `आ.व. ${orDots(p.fiscal_year)}` },
      { label: 'पारिश्रमिक / अन्य शर्त', value: orDots(p.auditor_remuneration) }
    ].map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(r.label, SZ.table, { bold: true, width: 38, shade: true }),
            cellText(r.value, SZ.table, { bold: r.bold ?? false, width: 62 })
          ]
        })
    )
  });
  arr.push(auditorTable);
  arr.push(emptyLine(120));

  arr.push(
    bodyPara(
      `निर्णयः माथि उल्लिखित लेखापरीक्षक ${orDots(p.auditor_name)} (लाइसेन्स/दर्ता नं. ${orDots(p.auditor_license_no)}) लाई आ.व. ${orDots(p.fiscal_year)} को लेखापरीक्षक पदमा नियुक्त गर्ने, सहमति पत्र लिने तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS प्रणालीमा समयमै जानकारी पेश गर्ने निर्णय पारित गरियो ।`,
      240
    )
  );

  arr.push(
    certBlock([
      'निर्णय प्रमाणित गर्ने,',
      `नामः ${orDots(p.chairperson_name)}`,
      `पदः ${orDots(p.chairperson_role)}`,
      orDots(p.company_name)
    ])
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 3 — संचालक समितिको बैठकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function boardMinuteChildren(p: InitialInfoPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'संचालक समितिको बैठकको निर्णय (माइन्युट)',
      '(कम्पनी ऐन, २०६३ बमोजिम संचालक समितिको बैठक तथा CAMIS अभिलेख अद्यावधिक सम्बन्धी)'
    )
  );

  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.board_meeting_date)} गते का दिन यस ${orDots(p.company_name)} को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा संचालक समितिको बैठक बसी कम्पनीको वार्षिक विवरण, शेयर लगत, लेखापरीक्षक विवरण तथा CAMIS अनलाइन प्रणालीमा पेश गर्नुपर्ने विवरणहरु स्वीकृत गर्ने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियोः`,
      140
    )
  );

  arr.push(para([run('प्रस्तावहरुः', SZ.body, true)], { after: 60 }));
  arr.push(
    para([run(`१. आ.व. ${orDots(p.fiscal_year)} को वार्षिक विवरण, शेयर लगत तथा लेखापरीक्षक नियुक्ति विवरण स्वीकृत गर्ने सम्बन्धमा ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 340 })
  );
  arr.push(
    para([run('२. कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS प्रणालीमा आवश्यक विवरण/कागजात पेश गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 100, line: 340 })
  );

  arr.push(para([run('निर्णयहरुः', SZ.body, true)], { after: 60 }));
  arr.push(
    para(
      [run(`निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा यस ${orDots(p.company_name)} को आ.व. ${orDots(p.fiscal_year)} को वार्षिक विवरण, अद्यावधिक शेयर लगत तथा नियुक्त लेखापरीक्षक ${orDots(p.auditor_name)} को विवरण स्वीकृत गर्ने निर्णय गरियो ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 340 }
    )
  );
  arr.push(
    para(
      [run(`निर्णय नं. २ः प्रस्ताव नं. २ माथि छलफल गर्दा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS प्रणालीमा आवश्यक विवरण अपलोड/पेश गर्ने, सच्याउने वा प्रमाणिकरण गर्ने कार्यको लागि यस कम्पनीका ${orDots(p.authorized_role)} श्री ${orDots(p.authorized_name)} (ना.प्र.नं. ${orDots(p.authorized_cit_no)}) लाई अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा गरियो ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }
    )
  );

  arr.push(
    certBlock([
      'निर्णय प्रमाणित गर्ने,',
      `नामः ${orDots(p.chairperson_name)}`,
      `पदः ${orDots(p.chairperson_role)}`,
      orDots(p.company_name)
    ])
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 4 — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: InitialInfoPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(emptyLine(40));

  /* पत्र संख्या / चलानी नं. / मिति row (bordered 2-col, like the template) */
  arr.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            cellText(`पत्र संख्याः ${orDots(p.fiscal_year)} / चलानी नं.ः ${orDots(p.dispatch_no)}`, SZ.letterNo, { bold: true, width: 62 }),
            cellText(`मितिः ${orDots(p.application_date)}`, SZ.letterNo, { bold: true, align: AlignmentType.RIGHT, width: 38 })
          ]
        })
      ]
    })
  );
  arr.push(emptyLine(120));

  /* श्रीमान् रजिष्ट्रारज्यू block */
  arr.push(para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.body, true)], { after: 30 }));
  arr.push(para([run('कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),', SZ.body)], { after: 30 }));
  arr.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.body)], { after: 120 }));

  /* centered underlined विषय */
  arr.push(
    para(
      [run(`विषयः आ.व. ${orDots(p.fiscal_year)} को कम्पनी स्थापना/शेयर बाँडफाँड, अडिटर नियुक्ति तथा शेयर लगत विवरण CAMIS मा पेश गरिएको बारे ।`, SZ.body, true, true)],
      { align: AlignmentType.CENTER, before: 20, after: 120, line: 340 }
    )
  );
  arr.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी ऐन, २०६३ को दफा ५१, ७८, ८० तथा १११ बमोजिम यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, दर्ता मितिः ${orDots(p.incorporation_date)}, रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}) को आ.व. ${orDots(p.fiscal_year)} सम्बन्धी कम्पनी स्थापना/शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्तिको जानकारी, संचालक समितिको निर्णय तथा अद्यावधिक शेयर लगत विवरण कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मार्फत पेश गरिएको व्यहोरा अनुरोध छ ।`,
      100
    )
  );

  /* संलग्न विवरण तथा कागजातहरु */
  arr.push(para([run('संलग्न विवरण तथा कागजातहरुः', SZ.body, true)], { after: 50 }));
  const enclosures = [
    '१. कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड माइन्युटको प्रतिलिपि – १ थान ।',
    '२. लेखापरीक्षक (अडिटर) नियुक्तिको निर्णय तथा लेखापरीक्षकको सहमति पत्रको प्रतिलिपि – १/१ थान ।',
    '३. संचालक समितिको बैठकको निर्णय (माइन्युट) तथा अख्तियारी विवरण – १ थान ।',
    '४. अद्यावधिक शेयर लगत किताब / विवरण – १ थान ।',
    '५. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।'
  ];
  for (const e of enclosures) {
    arr.push(para([run(e, SZ.body)], { after: 30, line: 320 }));
  }

  arr.push(
    bodyPara(
      'तसर्थ, CAMIS प्रणालीमा पेश गरिएका विवरणहरु अभिलेखमा जनाई नियमानुसार स्वीकृत/प्रमाणित गरिदिनुहुन सादर अनुरोध गर्दछु ।',
      240
    )
  );

  /* applicant / authorized-person signature block */
  arr.push(
    certBlock([
      'निवेदक / अख्तियारप्राप्त,',
      `नामः ${orDots(p.authorized_name)}`,
      `पदः ${orDots(p.authorized_role)}`,
      orDots(p.company_name)
    ])
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 5 — शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)
   ═══════════════════════════════════════════════════════════════ */
function shareRegisterChildren(p: InitialInfoPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];

  /* the दफा ४६ reference line — right-aligned, per the template */
  arr.push(
    new Paragraph({
      pageBreakBefore,
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: 120, line: 300 },
      children: [run('दफा ४६ को उपदफा १ सँग सम्बन्धित', SZ.body, true)]
    })
  );
  arr.push(para([run(orDots(p.company_name), SZ.company, true)], { align: AlignmentType.CENTER, after: 30, line: 300 }));
  arr.push(para([run(`(${orDots(p.reg_number)})`, SZ.office, true)], { align: AlignmentType.CENTER, after: 20, line: 280 }));
  arr.push(para([run(orDots(p.registered_address), SZ.office, true)], { align: AlignmentType.CENTER, after: 40, line: 280 }));
  arr.push(para([run('शेयरवालाको दर्ता किताब', SZ.heading, true, true)], { align: AlignmentType.CENTER, after: 140, line: 320 }));

  /* ── the 12-column register table ──
     1 सि.नं. | 2 नाम तथा ठेगाना | 3 बाबु वा पतिको नाम |
     4 ना.प्र.प.नं. र जिल्ला | 5-7 शेयर संख्या कि.नं. (देखि / सम्म /
     जम्मा थान) | 8 भुक्तानी भएको रु | 9 भुक्तानी हुन बाँकी रु. |
     10 दर्ता मिति | 11 खारेज मिति | 12 हकदार / कैफियत */
  const W = [4.5, 15, 11, 10, 6, 6, 6.5, 9.5, 9.5, 7.5, 7.5, 7]; /* = 100 */
  const head = (text: string, width: number, extra: { span?: number; rowSpan?: number } = {}): TableCell =>
    cellText(text, SZ.register, { bold: true, align: AlignmentType.CENTER, width, shade: true, ...extra });

  const headerRow0 = new TableRow({
    tableHeader: true,
    children: [
      head('सि.नं.', W[0], { rowSpan: 2 }),
      head('शेयरधनीको / डिविन्चरवालाको नाम तथा ठेगाना', W[1], { rowSpan: 2 }),
      head('बाबु वा पतिको नाम', W[2], { rowSpan: 2 }),
      head('ना.प्र.प.नं. र जिल्ला', W[3], { rowSpan: 2 }),
      head('शेयर संख्या कि. नं.', W[4] + W[5] + W[6], { span: 3 }),
      head('भुक्तानी भएको रु', W[7], { rowSpan: 2 }),
      head('भुक्तानी हुन बाँकी रु.', W[8], { rowSpan: 2 }),
      head('शेयरधनीको रुपमा नाम दर्ता भएको मिति', W[9], { rowSpan: 2 }),
      head('शेयरधनीको नाम खारेज भएको मिति', W[10], { rowSpan: 2 }),
      head('शेयरधनीको शेषपछिको हकदार / कैफियत', W[11], { rowSpan: 2 })
    ]
  });
  const headerRow1 = new TableRow({
    tableHeader: true,
    children: [head('देखि', W[4]), head('सम्म', W[5]), head('जम्मा थान', W[6])]
  });

  /* raw text — empty register cells stay blank (official style) */
  const shCell = (text: string, width: number, align: Align = AlignmentType.LEFT): TableCell =>
    cellText(s(text), SZ.register, { align, width });

  const shRows = p.shareholders.filter(
    (r) => s(r.name_address) || s(r.total_kitta) || s(r.paid_amount) || s(r.cit_district)
  );

  const dataRows: TableRow[] = shRows.map(
    (r, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          shCell(toNepaliDigits(String(i + 1)), W[0], AlignmentType.CENTER),
          shCell(r.name_address, W[1]),
          shCell(r.father_husband, W[2]),
          shCell(r.cit_district, W[3]),
          shCell(r.kitta_from, W[4], AlignmentType.CENTER),
          shCell(r.kitta_to, W[5], AlignmentType.CENTER),
          shCell(r.total_kitta, W[6], AlignmentType.CENTER),
          shCell(r.paid_amount, W[7], AlignmentType.RIGHT),
          shCell(r.unpaid_amount, W[8], AlignmentType.RIGHT),
          shCell(r.reg_date, W[9], AlignmentType.CENTER),
          shCell(r.cancel_date, W[10], AlignmentType.CENTER),
          shCell(r.nominee_remarks, W[11])
        ]
      })
  );

  /* one blank spare row (official register-book style) */
  const blankRow = new TableRow({
    cantSplit: true,
    children: W.map((w) => shCell('', w, AlignmentType.CENTER))
  });

  /* totals — auto-summed from the dynamic rows */
  const totalKitta = shRows.reduce((acc, r) => acc + (num(r.total_kitta) ?? 0), 0);
  const totalPaid = shRows.reduce((acc, r) => acc + (num(r.paid_amount) ?? 0), 0);
  const totalUnpaid = shRows.reduce((acc, r) => acc + (num(r.unpaid_amount) ?? 0), 0);
  const anyKitta = shRows.some((r) => num(r.total_kitta) !== null);
  const anyPaid = shRows.some((r) => num(r.paid_amount) !== null);
  const anyUnpaid = shRows.some((r) => num(r.unpaid_amount) !== null);

  const totalRow = new TableRow({
    children: [
      cellText('जम्मा शेयर', SZ.register, { bold: true, align: AlignmentType.CENTER, span: 6, shade: true }),
      cellText(anyKitta ? fmtNpr(totalKitta) : '………', SZ.register, { bold: true, align: AlignmentType.CENTER, width: W[6], shade: true }),
      cellText(anyPaid ? fmtNpr(totalPaid) : '………', SZ.register, { bold: true, align: AlignmentType.RIGHT, width: W[7], shade: true }),
      cellText(anyUnpaid ? fmtNpr(totalUnpaid) : '………', SZ.register, { bold: true, align: AlignmentType.RIGHT, width: W[8], shade: true }),
      cellText('', SZ.register, { span: 3, shade: true })
    ]
  });

  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [headerRow0, headerRow1, ...dataRows, blankRow, totalRow]
    })
  );
  arr.push(emptyLine(200));

  /* प्रमाणित गर्ने block */
  arr.push(
    certBlock([
      'प्रमाणित गर्ने,',
      `नामः ${orDots(p.certifying_name)}`,
      `दर्जाः ${orDots(p.certifying_role)}`,
      `मितिः ${orDots(p.certifying_date)}`
    ])
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 6 — लगानीको श्रोत फारम
   ═══════════════════════════════════════════════════════════════ */
function investmentSourceChildren(p: InitialInfoPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];

  arr.push(
    new Paragraph({
      pageBreakBefore,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 60, line: 320 },
      children: [run('लगानीको श्रोत फारम', SZ.heading, true, true)]
    })
  );
  arr.push(para([run(`कम्पनीको नामः ${orDots(p.company_name)}`, SZ.body, true)], { after: 30, line: 320 }));
  arr.push(para([run(`ठेगानाः ${orDots(p.registered_address)}`, SZ.body, true)], { after: 140, line: 320 }));

  /* 7-column investor table */
  const W = [6, 18, 20, 13, 13, 18, 12]; /* = 100 */
  const head = (text: string, width: number): TableCell =>
    cellText(text, SZ.invest, { bold: true, align: AlignmentType.CENTER, width, shade: true });

  /* raw text — empty investor cells stay blank (official style) */
  const invCell = (text: string, width: number, align: Align = AlignmentType.LEFT): TableCell =>
    cellText(s(text), SZ.invest, { align, width });

  const invRows = p.investors.filter(
    (r) => s(r.name) || s(r.invest_amount) || s(r.source_of_fund)
  );

  const totalInvest = invRows.reduce((acc, r) => acc + (num(r.invest_amount) ?? 0), 0);
  const anyInvest = invRows.some((r) => num(r.invest_amount) !== null);

  const dataRows: TableRow[] = invRows.map(
    (r, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          invCell(toNepaliDigits(String(i + 1)), W[0], AlignmentType.CENTER),
          invCell(r.name, W[1]),
          invCell(r.address_phone, W[2]),
          invCell(r.security_type, W[3]),
          invCell(r.invest_amount, W[4], AlignmentType.RIGHT),
          invCell(r.source_of_fund, W[5]),
          invCell(r.remarks, W[6])
        ]
      })
  );

  const totalRow = new TableRow({
    children: [
      invCell('', W[0], AlignmentType.CENTER),
      cellText('जम्मा लगानी रकम', SZ.invest, { bold: true, align: AlignmentType.RIGHT, span: 3, shade: true }),
      cellText(anyInvest ? fmtNpr(totalInvest) : '………', SZ.invest, { bold: true, align: AlignmentType.RIGHT, width: W[4], shade: true }),
      cellText('', SZ.invest, { width: W[5], shade: true }),
      cellText('', SZ.invest, { width: W[6], shade: true })
    ]
  });

  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            head('क्र स', W[0]),
            head('लगानीकर्ताको नाम', W[1]),
            head('स्थायी बसोवास ठेगाना / फोन नं', W[2]),
            head('धितोपत्रको किसिम', W[3]),
            head('लगानी रकम', W[4]),
            head('लगानीको श्रोत', W[5]),
            head('कैफियत', W[6])
          ]
        }),
        ...(dataRows.length > 0
          ? dataRows
          : [
              new TableRow({
                cantSplit: true,
                children: [
                  invCell(toNepaliDigits('1'), W[0], AlignmentType.CENTER),
                  invCell('', W[1]),
                  invCell('', W[2]),
                  invCell('', W[3]),
                  invCell('', W[4], AlignmentType.RIGHT),
                  invCell('', W[5]),
                  invCell('', W[6])
                ]
              })
            ]),
        totalRow
      ]
    })
  );
  arr.push(emptyLine(240));

  /* प्रमाणित गर्नेको दस्तखत block + कम्पनीको छाप */
  const signLine = (text: string): Paragraph =>
    para([run(text, SZ.sign, true)], { after: 30, line: 320 });
  arr.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_NONE,
      rows: [
        new TableRow({
          children: [
            cell(
              [
                signLine('प्रमाणित गर्नेको दस्तखतः'),
                para([run('..............................................', SZ.sign, true)], { after: 40, line: 300 }),
                signLine(`नामः ${orDots(p.certifying_name)}`),
                signLine(`दर्जाः ${orDots(p.certifying_role)}`),
                signLine(`मितिः ${orDots(p.certifying_date)}`),
                signLine('कम्पनीको छापः ..............................')
              ],
              { width: 100, vAlign: VerticalAlignTable.BOTTOM }
            )
          ]
        })
      ]
    })
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function initialInfoFileName(p: InitialInfoPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  return `Initial_Info_Share_Distribution_Pack_${company}.docx`;
}

/* ── payload → .docx bytes (six pages, template order) ────────── */
export async function buildInitialInfoDocx(payload: InitialInfoPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];
  children.push(...incorporationChildren(payload, false));
  children.push(...auditorChildren(payload, true));
  children.push(...boardMinuteChildren(payload, true));
  children.push(...camisApplicationChildren(payload, true));
  children.push(...shareRegisterChildren(payload, true));
  children.push(...investmentSourceChildren(payload, true));

  const docTitle = `कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड प्याक — ${s(payload.company_name) || 'कम्पनी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description: 'eKagajSetu — Initial Information & Share Distribution (CAMIS compliance pack) auto-generated document pack',
    sections: [
      {
        properties: {
          page: {
            /* A4 portrait with the template's margins */
            size: { width: 11909, height: 16834 },
            margin: { top: 1151, right: 1223, bottom: 1151, left: 1368, header: 720, footer: 720, gutter: 0 }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
