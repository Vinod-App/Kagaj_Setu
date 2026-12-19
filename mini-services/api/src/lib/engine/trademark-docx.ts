/* ═══════════════════════════════════════════════════════════════
   Trademark Registration (ट्रेडमार्क दर्ता प्याक) — dedicated
   DOCX renderer

   Builds the official Trademark Registration pack exactly per the
   uploaded dynamic template (Trade_Mark_Registration_Dynamic_
   Template.docx):

   Document 1 — संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)
                (पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ बमोजिम ट्रेडमार्क
                दर्ता एवं अख्तियारी प्रदान गर्ने सम्बन्धी): letterhead,
                centered underlined heading + act sub-line, the
                opening paragraph, उपस्थिति attendance table (shaded
                header), प्रस्ताव १–२, निर्णय नं. १–२ and the
                chairperson certification block.

   Document 2 — उद्योग विभाग (ट्रेडमार्क शाखा) application letter:
                letterhead, पत्र संख्या / चलानी नं. / मिति box, the
                श्रीमान् महानिर्देशकज्यू recipient block, centered
                underlined विषय, महोदय salutation, the filing
                paragraph, the trademark specification table (name /
                type / class / goods & services / applicant /
                authorized person), the certificate request,
                संलग्न कागजातहरु and the applicant signature block.

   Document 3 — ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा स्व–घोषणा
                पत्र: letterhead, centered underlined heading, the
                shaded specimen box (mark specimen + paste/print
                placeholder + name / colour & style details), the
                स्व–घोषणा तथा अख्तियारनामा paragraph and the dual
                signature block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings on all three documents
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

/* ── The format's own typography (lifted from the template) ──── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes lifted from the official template */
const SZ = {
  company: 32,     /* 16pt   — centered company name */
  ministry: 20,    /* 10pt   — ministry / registrar line */
  office: 21,      /* 10.5pt — registered office line */
  meta: 20,        /* 10pt   — reg no | PAN | contact line */
  heading: 27,     /* 13.5pt — centered underlined document heading */
  headingSub: 21,  /* 10.5pt — centered act sub-line */
  subject: 24,     /* 12pt   — centered underlined विषय */
  body: 22,        /* 11pt   — justified paragraphs */
  table: 21,       /* 10.5pt — table text */
  annex: 21,       /* 10.5pt — संलग्न कागजात items */
  sign: 21        /* 10.5pt — signature blocks */
} as const;

/* the template's light header / specimen shading */
const SHADE = 'E2E8F0';

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface TrademarkDirector {
  name: string;
  role: string;
  shares: string;
}

export interface TrademarkPayload {
  /* company & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  /* fiscal year (पत्र संख्या), dispatch & dates */
  fiscal_year: string;
  dispatch_no: string;
  meeting_date: string;
  application_date: string;
  /* trademark & classification details */
  trademark_name: string;
  trademark_type: string;
  trademark_class: string;
  goods_services_class: string;
  mark_color_style: string;
  /* attendance (उपस्थिति) — dynamic directors / shareholders list */
  directors: TrademarkDirector[];
  /* chairperson & authorized person */
  chairperson_name: string;
  chairperson_role: string;
  authorized_person_name: string;
  authorized_person_role: string;
  authorized_person_cit_no: string;
  /* संलग्न कागजात — newline separated, official defaults when empty */
  enclosure_list: string;
}

/* the official six annexes of the Trademark Registration pack — the
   {{…}} tokens (if a visitor adds any) are substituted at render time */
export const TRADEMARK_DEFAULT_ENCLOSURES: string[] = [
  '१. ट्रेडमार्कको नमुना चित्र / लोगो (Specimen / Mark Label) – ४ प्रति ।',
  '२. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।',
  '३. ट्रेडमार्क दर्ता गर्ने सम्बन्धी संचालक समितिको निर्णय (माइन्युट) तथा अख्तियारनामा – १/१ थान ।',
  '४. अख्तियारप्राप्त व्यक्तिको नेपाली नागरिकताको प्रमाणपत्रको प्रतिलिपि – १ थान ।',
  '५. निर्धारित दर्ता दस्तुर / राजस्व भौचर तथा तोकिएको आवेदन फाराम ।',
  '६. विदेशी / अन्तर्राष्ट्रिय ट्रेडमार्क भएमा मूल देशको दर्ता प्रमाणपत्र वा प्राथमिकता (Priority) कागजात (लागू हुने अवस्थामा) ।'
];

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

/** the mark name as printed by the template — «…» guillemets */
const markName = (v: string | undefined | null): string => {
  const t = s(v);
  return t ? `«${t}»` : '«………»';
};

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

/** Devanagari digit conversion (सि.नं. + annex numbering). */
const devDigit = (n: number): string => '०१२३४५६७८९'[n] ?? String(n);

/** meeting date for the minute's opening — the template itself adds
 *  the trailing “गते”, so strip a visitor's duplicate. */
const meetingDateForMinute = (v: string | undefined | null): string =>
  s(v).replace(/\s*गते\s*$/, '') || '………';

/** substitute {{token}} placeholders inside enclosure lines */
export function applyTrademarkTokens(text: string, p: TrademarkPayload): string {
  const map: Record<string, string> = {
    company_name: s(p.company_name),
    registered_address: s(p.registered_address),
    reg_number: s(p.reg_number),
    pan_number: s(p.pan_number),
    contact_no: s(p.contact_no),
    fiscal_year: s(p.fiscal_year),
    dispatch_no: s(p.dispatch_no),
    meeting_date: s(p.meeting_date),
    application_date: s(p.application_date),
    trademark_name: s(p.trademark_name),
    trademark_type: s(p.trademark_type),
    trademark_class: s(p.trademark_class),
    goods_services_class: s(p.goods_services_class),
    mark_color_style: s(p.mark_color_style),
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
  opts: { width?: number; vAlign?: TableVerticalAlign; span?: number; shade?: boolean } = {}
): TableCell =>
  new TableCell({
    children,
    margins: CELL_MARGINS,
    verticalAlign: opts.vAlign ?? VerticalAlignTable.CENTER,
    columnSpan: opts.span,
    ...(opts.shade ? { shading: { fill: SHADE } } : {}),
    ...(opts.width !== undefined ? { width: { size: opts.width, type: WidthType.PERCENTAGE } } : {})
  });

const cellText = (
  text: string,
  size: number,
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; shade?: boolean; after?: number } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: opts.after ?? 0, line: 300 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span, shade: opts.shade }
  );

/* ── the letterhead every document carries (double rule, like the
     template) ─────────────────────────────────────────────────── */
function letterhead(p: TrademarkPayload, pageBreakBefore = false): Paragraph[] {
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
      spacing: { after: 140, line: 240 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── centered document heading (bold + underlined, like the template) */
function centeredHeading(lines: { text: string; size: number; underline?: boolean }[]): Paragraph[] {
  return lines.map((l, i) =>
    para([run(l.text, l.size, true, l.underline ?? false)], {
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
function minuteChildren(p: TrademarkPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(
    ...centeredHeading([
      { text: 'संचालक समितिको बैठक / एकल संचालकको निर्णय (माइन्युट)', size: SZ.heading, underline: true },
      {
        text: '(पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ बमोजिम ट्रेडमार्क दर्ता एवं अख्तियारी प्रदान गर्ने सम्बन्धी)',
        size: SZ.headingSub
      }
    ])
  );

  /* opening paragraph */
  out.push(
    bodyPara(
      `आज मिति ${meetingDateForMinute(p.meeting_date)} गते का दिन यस ${orDots(p.company_name)} का ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा कम्पनीको रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा बैठक बसी कम्पनीको वस्तु तथा सेवाको पहिचान र व्यावसायिक संरक्षणका लागि उद्योग विभाग अन्तर्गत ट्रेडमार्क शाखा, त्रिपुरेश्वर, काठमाडौंमा ट्रेडमार्क (Trade Mark) दर्ता गर्ने सम्बन्धमा छलफल गरी देहाय बमोजिमको निर्णय सर्वसम्मत रुपमा पारित गरियो ।`
    )
  );

  return out;
}

/* उपस्थिति table (सि.नं. | नाम | पद/हैसियत | शेयर/विवरण | दस्तखत) —
   header row carries the template's light shading */
function attendanceTable(p: TrademarkPayload): Table {
  const widths = [8, 32, 24, 24, 12];
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('सि.नं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0], shade: true }),
      cellText('संचालक / शेयरधनीको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1], shade: true }),
      cellText('पद / हैसियत', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[2], shade: true }),
      cellText('शेयर संख्या / विवरण', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[3], shade: true }),
      cellText('दस्तखत', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[4], shade: true })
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
function minuteResolutions(p: TrademarkPayload): Paragraph[] {
  const out: Paragraph[] = [];

  out.push(para([run('प्रस्तावहरुः', SZ.body, true)], { before: 140, after: 60 }));
  out.push(
    para(
      [run(`१. यस कम्पनीको नाममा ट्रेडमार्क नाम ${markName(p.trademark_name)} (Class / वर्ग नं. ${orDots(p.trademark_class)}) उद्योग विभाग, ट्रेडमार्क शाखामा दर्ता गरी प्रमाणपत्र लिने सम्बन्धमा ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  out.push(
    para(
      [run('२. ट्रेडमार्क दर्ता प्रयोजनको लागि आवश्यक आवेदन फाराम, नमुना चित्र (Specimen/Logo), वर्गीकरण (Class) विवरण तथा कागजातहरुमा सहीछाप गरी पेश गर्ने, राजस्व बुझाउने र प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 100, line: 360 }
    )
  );

  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 40, after: 60 }));
  out.push(
    bodyPara(
      `निर्णय नं. १ः प्रस्ताव नं. १ माथि छलफल गर्दा पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ बमोजिम यस ${orDots(p.company_name)} को नाममा ट्रेडमार्क नाम ${markName(p.trademark_name)} (ट्रेडमार्क प्रकारः ${orDots(p.trademark_type)}, वर्ग / Class नं. ${orDots(p.trademark_class)}, समेटिने वस्तु तथा सेवाः ${orDots(p.goods_services_class)}) उद्योग विभाग, ट्रेडमार्क शाखामा दर्ता गर्न प्रक्रिया अघि बढाउने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `निर्णय नं. २ः प्रस्ताव नं. २ माथि छलफल गर्दा ट्रेडमार्क दर्ताको लागि उद्योग विभागमा निवेदन पेश गर्ने, आवश्यक रकम / राजस्व दाखिला गर्ने, कागजातहरु सच्याउने वा थपघट गर्ने, सनाखत गर्ने तथा ट्रेडमार्क दर्ता प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(p.authorized_person_role)} श्री ${orDots(p.authorized_person_name)} (नागरिकता नं. ${orDots(p.authorized_person_cit_no)}) लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो ।`,
      100
    )
  );
  out.push(
    para([run('अन्य छलफलको विषय नभएकोले बैठक समापन गरियो ।', SZ.body)], {
      align: AlignmentType.JUSTIFIED,
      after: 200,
      line: 360
    })
  );
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — उद्योग विभाग (ट्रेडमार्क शाखा) application letter
   ═══════════════════════════════════════════════════════════════ */

/* पत्र संख्या / चलानी नं. / मिति box — पत्र संख्या and चलानी नं. share
   the left cell (two lines), मिति sits on the right */
function letterBox(p: TrademarkPayload): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cell(
            [
              para([run(`पत्र संख्याः ${s(p.fiscal_year) || '………'}`, SZ.table)], { after: 20, line: 300 }),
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

/* the trademark specification table of the application letter */
function specTable(p: TrademarkPayload): Table {
  const widths = [40, 60];
  const row = (label: string, value: string): TableRow =>
    new TableRow({
      cantSplit: true,
      children: [
        cellText(label, SZ.table, { bold: true, width: widths[0] }),
        cellText(value, SZ.table, { width: widths[1] })
      ]
    });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      row('ट्रेडमार्कको नाम / शब्द (Trade Mark Name)', markName(p.trademark_name)),
      row('ट्रेडमार्कको प्रकार (Mark Type)', orDots(p.trademark_type)),
      row('अन्तर्राष्ट्रिय वर्गीकरण (Class / वर्ग नं.)', `Class ${orDots(p.trademark_class)}`),
      row('प्रयोग हुने वस्तु तथा सेवाको विवरण', orDots(p.goods_services_class)),
      row('निवेदक / स्वामित्व दाबीकर्ता संस्था', `${orDots(p.company_name)} (${orDots(p.registered_address)})`),
      row('अख्तियारप्राप्त व्यक्ति / प्रतिनिधि', `${orDots(p.authorized_person_name)} (${orDots(p.authorized_person_role)})`)
    ]
  });
}

/* the संलग्न कागजात of the application letter — visitor-editable,
   official tokenized defaults, {{…}} substituted from the payload */
function enclosureParas(p: TrademarkPayload): Paragraph[] {
  const raw = s(p.enclosure_list);
  const items = raw
    ? raw
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
    : TRADEMARK_DEFAULT_ENCLOSURES;
  const out: Paragraph[] = [];
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 60, after: 40 }));
  items.forEach((item, i) => {
    /* the official defaults already carry their देवनागरी numbering —
       only auto-number lines that don't start with one */
    const numbered = /^[०-९0-9]+\s*[.)],?\s*/.test(item);
    const shown = numbered ? item : `${devDigit(i + 1)}. ${item}`;
    out.push(para([run(applyTrademarkTokens(shown, p), SZ.annex)], { after: 30, line: 320 }));
  });
  return out;
}

function letterChildren(p: TrademarkPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(...letterhead(p, true));
  out.push(letterBox(p));
  out.push(emptyLine(80));

  /* श्रीमान् recipient block — the Department of Industry's Trade
     Mark Branch, exactly as the official template prints it */
  out.push(para([run('श्रीमान् महानिर्देशकज्यू,', SZ.body)], { after: 20 }));
  out.push(para([run('उद्योग विभाग (ट्रेडमार्क शाखा),', SZ.body)], { after: 20 }));
  out.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.body)], { after: 80 }));

  /* centered underlined subject */
  out.push(
    para([run(`विषयः ट्रेडमार्क ${markName(p.trademark_name)} (Class ${orDots(p.trademark_class)}) दर्ता गरी पाउँ भन्ने बारे ।`, SZ.subject, true, true)],
      { align: AlignmentType.CENTER, before: 40, after: 120, line: 340 })
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraph */
  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा पेटेन्ट, डिजाइन र ट्रेडमार्क ऐन, २०२२ को दफा १६ तथा १८ बमोजिम यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}) को तर्फबाट हाम्रो कम्पनीले उत्पादन/प्रयोग/सञ्चालन गर्ने वस्तु तथा सेवामा छुट्टै पहिचान कायम गर्न ${markName(p.trademark_name)} नामक ट्रेडमार्क दर्ता गराउन यो निवेदन पेश गरेका छौं ।`,
      100
    )
  );

  /* the trademark specification table */
  out.push(specTable(p));
  out.push(emptyLine(80));

  /* the certificate request */
  out.push(
    bodyPara(
      'तसर्थ, प्रस्तावित ट्रेडमार्क अन्य कसैको दर्ता भएको वा मिल्दोजुल्दो नभएको व्यहोरा जाँचबुझ गरी नियमानुसार ट्रेडमार्क दर्ता प्रमाणपत्र उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।',
      100
    )
  );

  out.push(...enclosureParas(p));
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 3 — ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा
                स्व–घोषणा पत्र
   ═══════════════════════════════════════════════════════════════ */

/* the shaded specimen box — mark specimen title, the paste/print
   placeholder and the mark name / colour & style details */
function specimenBox(p: TrademarkPayload): Table {
  const inner: Paragraph[] = [
    para(
      [run(`प्रस्तावित ट्रेडमार्कको नमुना (Mark Specimen) — नामः ${markName(p.trademark_name)} | Class: ${orDots(p.trademark_class)}`, SZ.table, true)],
      { align: AlignmentType.CENTER, before: 60, after: 140, line: 320 }
    ),
    para([run('[ यहाँ ट्रेडमार्कको स्पष्ट लोगो / चिन्ह / नमुना टाँस्नुहोस् वा प्रिन्ट गर्नुहोस् ]', SZ.body, true)],
      { align: AlignmentType.CENTER, after: 140, line: 320 }),
    para([run(`ट्रेडमार्कः ${markName(p.trademark_name)}`, SZ.body, true)], { after: 40, line: 320 }),
    para([run(`रङ / शैली विवरणः ${orDots(p.mark_color_style)}`, SZ.body, true)], { after: 80, line: 320 })
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [cell(inner, { vAlign: VerticalAlignTable.CENTER, shade: true })]
      })
    ]
  });
}

function specimenChildren(p: TrademarkPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'ट्रेडमार्क नमुना (Specimen), अख्तियारनामा तथा स्व–घोषणा पत्र', size: SZ.heading, underline: true }
    ])
  );

  /* the shaded specimen box */
  out.push(specimenBox(p));
  out.push(emptyLine(120));

  /* स्व–घोषणा तथा अख्तियारनामा */
  out.push(para([run('स्व–घोषणा तथा अख्तियारनामा (Self-Declaration & Power of Authority):', SZ.body, true, true)], { before: 40, after: 60 }));
  out.push(
    bodyPara(
      `यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, ठेगानाः ${orDots(p.registered_address)}) को मिति ${orDots(p.meeting_date)} को बैठकको निर्णयानुसार ट्रेडमार्क ${markName(p.trademark_name)} (Class ${orDots(p.trademark_class)}) उद्योग विभागमा दर्ता गर्न, आवश्यक कागजातमा सहीछाप गर्न तथा प्रमाणपत्र बुझिलिनको लागि यस कम्पनीका ${orDots(p.authorized_person_role)} श्री ${orDots(p.authorized_person_name)} (नागरिकता नं. ${orDots(p.authorized_person_cit_no)}) लाई अख्तियारी प्रदान गरिएको छ । साथै यो ट्रेडमार्क हाम्रो कम्पनीको मौलिक सिर्जना/प्रयोगमा रहेको र यसबाट कुनै तेस्रो पक्षको प्रचलित कानून वा बौद्धिक सम्पत्ति अधिकार हनन भएमा वा दाबी विरोध पर्न आएमा प्रचलित कानून बमोजिम जवाफदेही रहने व्यहोरा स्व–घोषणा गर्दछु ।`,
      160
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
function minuteSign(p: TrademarkPayload): Table {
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
function letterSign(p: TrademarkPayload): Table {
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

/* स्व–घोषणा / अख्तियारनामा — dual signature block */
function specimenSign(p: TrademarkPayload): Table {
  return signBlock(
    [
      signLine('अख्तियार पाउनेको दस्तखतः', AlignmentType.LEFT),
      dotted(),
      signLine(`नामः ${orDots(p.authorized_person_name)}`, AlignmentType.LEFT),
      signLine(`ना.प्र.नं.ः ${orDots(p.authorized_person_cit_no)}`, AlignmentType.LEFT)
    ],
    [
      signLine('अख्तियारी दिने / स्व–घोषणा गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………'),
      signLine('(कम्पनीको छाप)')
    ]
  );
}

/* ── suggested download filename ─────────────────────────────── */
export function trademarkFileName(p: TrademarkPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const mark = ascii(p.trademark_name).slice(0, 24);
  return `Trademark_Registration_Pack_${company}${mark ? `_${mark}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildTrademarkDocx(payload: TrademarkPayload): Promise<Uint8Array> {
  /* document 1 — माइन्युट (opens the pack) */
  const children: (Paragraph | Table)[] = [
    ...minuteChildren(payload),
    para([run('उपस्थितिः', SZ.body, true)], { before: 60, after: 60 }),
    attendanceTable(payload),
    ...minuteResolutions(payload),
    minuteSign(payload)
  ];

  /* document 2 — उद्योग विभाग निवेदन (new page; letterhead carries the break) */
  children.push(...letterChildren(payload));
  children.push(emptyLine(120));
  children.push(letterSign(payload));

  /* document 3 — ट्रेडमार्क नमुना, अख्तियारनामा तथा स्व–घोषणा पत्र (new page) */
  children.push(...specimenChildren(payload));
  children.push(emptyLine(160));
  children.push(specimenSign(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `ट्रेडमार्क दर्ता प्याक — ${s(payload.company_name) || 'कम्पनी'}`,
    description: 'eKagajSetu — Trademark Registration (ट्रेडमार्क दर्ता) auto-generated document pack',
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
