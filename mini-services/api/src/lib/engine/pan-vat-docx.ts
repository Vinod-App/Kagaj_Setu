/* ═══════════════════════════════════════════════════════════════
   PAN/VAT Registration — dedicated DOCX renderer

   Builds the official PAN/VAT Registration pack exactly per the
   uploaded dynamic template (PAN_VAT_Registration_Dynamic_Template):

   Document 1 — संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट):
   letterhead, centered heading, opening paragraph, उपस्थिति
   attendance table, प्रस्तावहरु, निर्णय नं. १ / २ and the
   chairperson certification block.

   Document 2 — IRD निवेदन (letter to the tax office):
   letterhead, पत्र संख्या / चलानी नं. box, श्रीमान् recipient block,
   centered विषय, महोदय salutation, two justified paragraphs,
   संलग्न कागजातहरु (six annexes) and the applicant signature block.

   Document 3 — अख्तियारनामा तथा स्व–घोषणा पत्र:
   letterhead, centered heading, self-declaration paragraph, the
   bordered Location Map (लोकेसन नक्सा) block and the dual
   signature block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold headings on all three documents
   • A4 with clean legal margins, each document on its own page
   • Devanagari auto-numbering (सि.नं. / annexes)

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
  meta: 20,        /* 10pt   — reg no | contact line */
  heading: 26,     /* 13pt   — centered document heading */
  headingSub: 22,  /* 11pt   — centered heading subtitle line */
  body: 23,        /* 11.5pt — justified paragraphs */
  table: 21,       /* 10.5pt — table text */
  annex: 21,       /* 10.5pt — संलग्न कागजात items */
  small: 20,       /* 10pt   — map hints / closing */
  sign: 21        /* 10.5pt — signature blocks */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface PanVatDirector {
  name: string;
  role: string;
  shares: string;
}

export interface PanVatPayload {
  /* registration type label, e.g. स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) */
  registration_type: string;
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  company_reg_date: string;
  contact_no: string;
  /* fiscal year, dispatch & dates */
  fiscal_year: string;
  dispatch_no: string;
  meeting_date: string;
  application_date: string;
  /* PAN / VAT & tax office details */
  submission_no: string;
  business_nature: string;
  tax_officer_designation: string;
  tax_office_name: string;
  tax_office_address: string;
  /* attendance (उपस्थिति) */
  directors: PanVatDirector[];
  /* chairperson & authorized person */
  chairperson_name: string;
  chairperson_role: string;
  authorized_person_name: string;
  authorized_person_role: string;
  authorized_person_cit_no: string;
  /* location map (लोकेसन नक्सा) */
  district: string;
  municipality: string;
  ward_no: string;
  tole_street: string;
  landmark: string;
  /* संलग्न कागजात — newline separated, official defaults when empty */
  enclosure_list: string;
}

/* the official six annexes of the PAN/VAT pack */
export const PAN_VAT_DEFAULT_ENCLOSURES: string[] = [
  'अनलाइन आवेदन फाराम (Submission Form) को प्रिन्ट प्रति – १ थान ।',
  'कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र तथा नियमावलीको प्रमाणित प्रतिलिपि – १/१ थान ।',
  'PAN / VAT दर्ता गर्ने सम्बन्धी संचालक समितिको निर्णय (माइन्युट) को प्रतिलिपि – १ थान ।',
  'घरबहाल सम्झौता पत्र, घरधनीको नागरिकता तथा लालपुर्जा / कर तिरेको रसिदको प्रतिलिपि – १/१ थान ।',
  'अख्तियारप्राप्त व्यक्ति / संचालकको नेपाली नागरिकताको प्रमाणपत्र र पासपोर्ट साइजको फोटो – २ प्रति ।',
  'व्यवसाय सञ्चालन हुने स्थानको स्पष्ट लोकेसन नक्सा (Location Map) – १ थान ।'
];

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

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
function letterhead(p: PanVatPayload, pageBreakBefore = false): Paragraph[] {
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
  const contact = s(p.contact_no) ? ` | सम्पर्क नं.ः ${s(p.contact_no)}` : '';
  out.push(para([run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)}${contact}`, SZ.meta)], { align: AlignmentType.CENTER, after: 30, line: 280 }));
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
   Document 1 — संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function minuteChildren(p: PanVatPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(
    ...centeredHeading([
      { text: 'संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)', size: SZ.heading },
      { text: '(स्थायी लेखा नम्बर - PAN तथा मूल्य अभिवृद्धि कर - VAT दर्ता एवं अख्तियारी प्रदान गर्ने सम्बन्धी)', size: SZ.headingSub }
    ])
  );

  /* opening paragraph */
  out.push(
    bodyPara(
      `आज मिति ${meetingDateForMinute(p.meeting_date)} गते का दिन यस ${orDots(p.company_name)} का ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा कम्पनीको रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा बैठक बसी कम्पनीको व्यवसायिक कारोबार सञ्चालन गर्नको लागि आन्तरिक राजस्व विभाग अन्तर्गत ${orDots(p.tax_office_name)} बाट स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) प्रमाणपत्र लिने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियो ।`
    )
  );

  return out;
}

/* उपस्थिति table (सि.नं. | नाम | पद/हैसियत | शेयर/विवरण | दस्तखत) */
function attendanceTable(p: PanVatPayload): Table {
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
function minuteResolutions(p: PanVatPayload): Paragraph[] {
  const out: Paragraph[] = [];
  const regType = orDots(p.registration_type);
  const taxOffice = orDots(p.tax_office_name);

  out.push(para([run('प्रस्तावहरुः', SZ.body, true)], { before: 140, after: 60 }));
  out.push(para([run(`१. यस कम्पनीको नाममा ${taxOffice} बाट स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) दर्ता गरी प्रमाणपत्र लिने सम्बन्धमा ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }));
  out.push(para([run(`२. स्थायी लेखा नम्बर (PAN) तथा मूल्य अभिवृद्धि कर (VAT) दर्ता प्रयोजनको लागि अनलाइन आवेदन फाराम (Submission No.) भर्ने, आवश्यक निवेदन, घरबहाल सम्झौता, नक्सा तथा प्रमाण कागजात पेश गर्ने र प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गर्ने सम्बन्धमा ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, after: 100, line: 360 }));

  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 40, after: 60 }));
  out.push(
    bodyPara(
      `निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता नं. ${orDots(p.reg_number)} मा दर्ता भएको यस ${orDots(p.company_name)} को प्रबन्धपत्र तथा नियमावलीमा उल्लेखित उद्देश्य बमोजिम व्यवसाय सञ्चालन गर्न आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ बमोजिम ${taxOffice} मा ${regType} दर्ता गरी प्रमाणपत्र लिने निर्णय सर्वसम्मतले पारित गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `निर्णय नं. २ः प्रस्ताव नं. २ माथि छलफल गर्दा ${regType} दर्ताको लागि आन्तरिक राजस्व विभागको पोर्टलमा अनलाइन फाराम भर्ने, सम्बन्धित कर कार्यालयमा उपस्थित भई निवेदन, सनाखत, घरबहाल सम्झौता, कार्यालयको लोकेसन नक्सा लगायतका कागजातहरुमा सहीछाप गरी पेश गर्ने र प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(p.authorized_person_role)} श्री ${orDots(p.authorized_person_name)} (नागरिकता नं. ${orDots(p.authorized_person_cit_no)}) लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`,
      100
    )
  );
  out.push(para([run('अन्य छलफलको विषय नभएकोले बैठक समापन गरियो ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 360 }));
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — निवेदन (IRD application letter)
   ═══════════════════════════════════════════════════════════════ */

/* पत्र संख्या / मिति / चलानी नं. box */
function letterBox(p: PanVatPayload): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cellText(`पत्र संख्याः ${s(p.fiscal_year) || '………'}`, SZ.table, { width: 55 }),
          cellText(`मितिः ${s(p.application_date) || '………'}`, SZ.table, { width: 45 })
        ]
      }),
      new TableRow({
        cantSplit: true,
        children: [cellText(`चलानी नं.ः ${s(p.dispatch_no) || '………'}`, SZ.table, { width: 55 }), cellText('', SZ.table, { width: 45 })]
      })
    ]
  });
}

/* the six संलग्न कागजात of the application letter */
function enclosureParas(p: PanVatPayload): Paragraph[] {
  const raw = s(p.enclosure_list);
  const items = raw
    ? raw
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
    : PAN_VAT_DEFAULT_ENCLOSURES;
  const out: Paragraph[] = [];
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 60, after: 40 }));
  items.forEach((item, i) => {
    out.push(para([run(`${devDigit(i + 1)}. ${item}`, SZ.annex)], { after: 30, line: 320 }));
  });
  return out;
}

function letterChildren(p: PanVatPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const regType = orDots(p.registration_type);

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
    para([run(`विषयः ${regType} दर्ता गरी प्रमाणपत्र उपलब्ध गराई पाउँ भन्ने बारे ।`, SZ.body, true)],
      { align: AlignmentType.CENTER, before: 40, after: 120, line: 340 })
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraphs */
  const subLine = s(p.submission_no) ? ` (Submission No.: ${s(p.submission_no)})` : '';
  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा नेपाल सरकार, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता नं. ${orDots(p.reg_number)}${s(p.company_reg_date) ? ` (मिति ${s(p.company_reg_date)})` : ''} मा दर्ता भई ${orDots(p.registered_address)} मा कार्यालय स्थापना गरी ${orDots(p.business_nature)} सम्बन्धी व्यवसाय सञ्चालन गर्न गइरहेको यस ${orDots(p.company_name)} लाई आन्तरिक राजस्व विभागको अनलाइन प्रणाली मार्फत आवेदन${subLine} पेश गरिएको व्यहोरा अनुरोध छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      `तसर्थ, आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ को प्रचलित व्यवस्था बमोजिम आवश्यक सम्पूर्ण कागजातहरु यसै निवेदन साथ संलग्न राखी पेश गरेको हुँदा यस कम्पनीको नाममा ${regType} दर्ता गरी प्रमाणपत्र उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।`,
      100
    )
  );

  out.push(...enclosureParas(p));
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 3 — अख्तियारनामा तथा स्व–घोषणा पत्र
   ═══════════════════════════════════════════════════════════════ */

/* the bordered Location Map block */
function locationMapTable(p: PanVatPayload): Table {
  const sketchDots = '..........................................................................................................';
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cellText(`जिल्लाः ${orDots(p.district)}`, SZ.table, { width: 34 }),
          cellText(`नगरपालिका / गा.पा.ः ${orDots(p.municipality)}`, SZ.table, { width: 38 }),
          cellText(`वडा नं.ः ${orDots(p.ward_no)}`, SZ.table, { width: 28 })
        ]
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cellText(`टोल / मार्गः ${orDots(p.tole_street)}`, SZ.table, { width: 50 }),
          cellText(`नजिकको चिनिने स्थान (Landmark): ${orDots(p.landmark)}`, SZ.table, { width: 50 })
        ]
      }),
      new TableRow({
        children: [
          cell(
            [
              para([run('[ उत्तर ↑ ]', SZ.table, true)], { align: AlignmentType.CENTER, before: 60, after: 80, line: 300 }),
              para([run(sketchDots, SZ.small)], { after: 20, line: 280 }),
              para([run(`मुख्य सडक / चोक ---> ${orDots(p.landmark)} ---> ${orDots(p.company_name)} (${orDots(p.registered_address)})`, SZ.table, true)], { after: 20, line: 300 }),
              para([run(sketchDots, SZ.small)], { after: 80, line: 280 }),
              para([run('(यहाँ हातले वा नक्सा स्केच कोरी मुख्य बाटो र नजिकको चिनिने स्थान स्पष्ट देखाउनुहोस्)', SZ.small)], { align: AlignmentType.CENTER, after: 60, line: 300 })
            ],
            { span: 3, vAlign: VerticalAlignTable.CENTER }
          )
        ]
      })
    ]
  });
}

function authorityChildren(p: PanVatPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const regType = orDots(p.registration_type);
  const subLine = s(p.submission_no) ? ` (Submission No.: ${s(p.submission_no)})` : '';

  out.push(...letterhead(p, true));
  out.push(...centeredHeading([{ text: 'अख्तियारनामा तथा स्व–घोषणा पत्र', size: SZ.heading }]));

  out.push(
    bodyPara(
      `यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, ठेगानाः ${orDots(p.registered_address)}) को मिति ${orDots(p.meeting_date)} को बैठकको निर्णयानुसार ${orDots(p.tax_office_name)} मा ${regType} दर्ता प्रयोजनको लागि अनलाइन आवेदन${subLine} पेश गर्न, आवश्यक कागजातमा सहीछाप गर्न, सनाखत गर्न तथा प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(p.authorized_person_role)} श्री ${orDots(p.authorized_person_name)} (नागरिकता नं. ${orDots(p.authorized_person_cit_no)}${s(p.contact_no) ? `, सम्पर्क नं. ${s(p.contact_no)}` : ''}) लाई अख्तियारी दिइएको व्यहोरा प्रमाणित गर्दछु । साथै निवेदन साथ पेश गरिएका सम्पूर्ण विवरण तथा कागजातहरु ठीक साँचो रहेको व्यहोरा समेत स्व–घोषणा गर्दछु ।`,
      140
    )
  );

  out.push(para([run('कार्यालय / व्यवसाय स्थलको लोकेसन नक्सा (Location Map):', SZ.body, true)], { before: 40, after: 60 }));
  out.push(locationMapTable(p));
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
function minuteSign(p: PanVatPayload): Table {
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
function letterSign(p: PanVatPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निवेदक / अख्तियारप्राप्त,'),
      dotted(),
      signLine(`नामः ${orDots(p.authorized_person_name)}`),
      signLine(`पदः ${orDots(p.authorized_person_role)}`),
      signLine(s(p.company_name) || '………'),
      signLine(`सम्पर्क नं.ः ${orDots(p.contact_no)}`)
    ]
  );
}

/* अख्तियारनामा — dual signature block */
function authoritySign(p: PanVatPayload): Table {
  return signBlock(
    [
      signLine('अख्तियार पाउनेको दस्तखतः', AlignmentType.LEFT),
      dotted(),
      signLine(`नामः ${orDots(p.authorized_person_name)}`, AlignmentType.LEFT),
      signLine(`ना.प्र.नं.ः ${orDots(p.authorized_person_cit_no)}`, AlignmentType.LEFT)
    ],
    [
      signLine('अख्तियारी दिने / प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine('(कम्पनीको छाप)')
    ]
  );
}

/* ── suggested download filename ─────────────────────────────── */
export function panVatFileName(p: PanVatPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const date = ascii(p.application_date).replace(/_/g, '-').slice(0, 12);
  return `PAN_VAT_Registration_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildPanVatDocx(payload: PanVatPayload): Promise<Uint8Array> {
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

  /* document 3 — अख्तियारनामा तथा स्व–घोषणा पत्र (new page) */
  children.push(...authorityChildren(payload));
  children.push(emptyLine(160));
  children.push(authoritySign(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `PAN/VAT दर्ता — ${s(payload.company_name) || 'कम्पनी'}`,
    description: 'eKagajSetu — PAN/VAT Registration (स्थायी लेखा नम्बर / भ्याट दर्ता) auto-generated document pack',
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
