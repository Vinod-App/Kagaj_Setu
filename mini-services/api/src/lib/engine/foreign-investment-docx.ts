/* ═══════════════════════════════════════════════════════════════
   Foreign Investment (विदेशी लगानी) — dedicated DOCX renderer

   Builds the official DOI Foreign Investment Approval pack
   (विदेशी लगानी स्वीकृति — FITTA, 2075) exactly per the uploaded
   dynamic template (DOI_Foreign_Investment_Approval_Template):

   Document 1 — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना:
   letterhead (double rule), पत्र संख्या line, centered heading,
   salutation, the FITTA 2075 convocation body, बैठक बस्ने विवरण
   bullets, छलफलका विषयहरु agenda १–४ and the chairperson
   signature block.

   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट):
   letterhead, centered heading + sub, opening paragraph, the
   संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
   संचालकको पद (dynamic rows), प्रस्ताव नं. १ / २ / ३ and the
   certification block.

   Document 3 — विदेशी लगानीको विस्तृत विवरण (Foreign Investment
   Detail Sheet): letterhead, centered heading + sub, the 12-row
   label/value detail table and the certification block.

   Document 4 — विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र:
   letterhead, centered heading + sub, opening paragraph,
   undertaking points १–४ and the DUAL signature blocks (the
   foreign investor + the company side).

   Document 5 — उद्योग विभाग, त्रिपुरेश्वरमा विदेशी लगानी स्वीकृतिको
   निवेदन पत्र: letterhead, पत्र संख्या line, श्रीमान्
   महानिर्देशकज्यू recipient block, centered विषय, महोदय
   salutation, two justified paragraphs, संलग्न कागजातहरु १–५ and
   the applicant signature block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold headings on all five documents
   • Letterheads carry the double horizontal rule (per template)
   • A4 with clean legal margins, each document on its own page
   • Devanagari auto-numbering (agenda / annexes / table rows)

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
  small: 20,       /* 10pt   — closing / notes */
  sign: 21         /* 10.5pt — signature blocks */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface ForeignInvestmentDirector {
  name: string;
  role: string;
}

export interface ForeignInvestmentPayload {
  /* step १ — company, meeting & DOI application metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  notice_dispatch_no: string;
  notice_date: string;
  board_meeting_date: string;
  board_meeting_time: string;
  doi_dispatch_no: string;
  doi_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  /* step २ — संचालकहरुको उपस्थिति (dynamic directors list) */
  directors: ForeignInvestmentDirector[];
  /* step ३ — foreign investor & investment details */
  foreign_investor_name: string;
  foreign_investor_country: string;
  foreign_investor_address: string;
  foreign_investor_id_no: string;
  fdi_amount_npr: string;
  fdi_amount_foreign_curr: string;
  fdi_amount_words: string;
  fdi_share_percent: string;
  fdi_mode: string;
  source_of_funds: string;
  /* step ४ — industry / project, capital & employment details */
  industry_name: string;
  industry_classification: string;
  industry_location: string;
  fixed_capital: string;
  working_capital: string;
  total_capital: string;
  estimated_employment: string;
}

/* the official five annexes of the DOI application letter */
export const FOREIGN_INVESTMENT_DEFAULT_ENCLOSURES: string[] = [
  'विदेशी लगानी स्वीकार गर्ने निर्णय भएको संचालक समितिको बैठक आह्वान तथा माइन्युट – १/१ थान ।',
  'विदेशी लगानीको विस्तृत विवरण (Foreign Investment Detail Sheet) – १ थान ।',
  'विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र – १ थान ।',
  'संयुक्त लगानी सम्झौता (JVA) को प्रतिलिपि तथा विदेशी लगानीकर्ताको पासपोर्ट / कम्पनी दर्ता प्रमाणपत्र – १/१ थान ।',
  'कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली, PAN प्रमाणपत्र तथा पूँजीको स्रोत खुल्ने कागजात – १/१ थान ।'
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

/** Devanagari digit conversion (agenda / annex / row numbering). */
const devDigit = (n: number): string => '०१२३४५६७८९'[n] ?? String(n);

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

/* ── the letterhead every company document carries ─────────────
   Per the uploaded template: centered company name, ministry line,
   ठेगानाः line, the कम्पनी दर्ता नं. | PAN | सम्पर्क line and the
   DOUBLE horizontal rule below (w:val="double" in the template). */
function letterhead(p: ForeignInvestmentPayload, pageBreakBefore = false): Paragraph[] {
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
  out.push(para([run(`ठेगानाः ${orDots(p.registered_address)}`, SZ.office, true)], { align: AlignmentType.CENTER, after: 16, line: 280 }));
  const pan = s(p.pan_number) ? ` | स्थायी लेखा नं. (PAN): ${s(p.pan_number)}` : '';
  const contact = s(p.contact_no) ? ` | सम्पर्कः ${s(p.contact_no)}` : '';
  out.push(para([run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)}${pan}${contact}`, SZ.meta)], { align: AlignmentType.CENTER, after: 30, line: 280 }));
  /* the letterhead rule — DOUBLE line per the official template */
  out.push(
    new Paragraph({
      spacing: { after: 140, line: 240 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 1 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── पत्र संख्या / चलानी नं. / मिति single line (per template) ── */
function dispatchLine(fiscalYear: string, dispatchNo: string, date: string): Paragraph {
  return para(
    [run(`पत्र संख्याः ${orDots(fiscalYear)}  |  चलानी नं.ः ${orDots(dispatchNo)}  |  मितिः ${orDots(date)}`, SZ.body, true)],
    { after: 140, line: 320 }
  );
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
   Document 1 — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
   ═══════════════════════════════════════════════════════════════ */
function noticeChildren(p: ForeignInvestmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(dispatchLine(p.fiscal_year, p.notice_dispatch_no, p.notice_date));
  out.push(...centeredHeading([{ text: 'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना', size: SZ.heading }]));

  out.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.body, true)], { after: 40 }));
  out.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.body)], { after: 100 }));

  out.push(
    bodyPara(
      `विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ (FITTA, 2075) तथा विदेशी लगानी तथा प्रविधि हस्तान्तरण नियमावली, २०७७ बमोजिम विदेशी लगानीकर्ता ${orDots(p.foreign_investor_name)} (${orDots(p.foreign_investor_country)}) बाट यस ${orDots(p.company_name)} / प्रस्तावित उद्योग '${orDots(p.industry_name)}' मा रू. ${orDots(p.fdi_amount_npr)}/– (अक्षरेपी ${orDots(p.fdi_amount_words)}) बराबरको विदेशी लगानी भित्र्याउन उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा स्वीकृतिको लागि निवेदन पेश गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
    )
  );

  out.push(para([run('बैठक बस्ने विवरणः', SZ.body, true)], { before: 80, after: 40 }));
  out.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• स्थानः कम्पनीको रजिस्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body)], { after: 100, line: 320 }));

  out.push(para([run('छलफलका विषयहरु (Agenda):', SZ.body, true)], { before: 60, after: 40 }));
  out.push(
    para(
      [run(`१. विदेशी लगानीकर्ता ${orDots(p.foreign_investor_name)} (${orDots(p.foreign_investor_country)}) बाट रू. ${orDots(p.fdi_amount_npr)}/– (${orDots(p.fdi_share_percent)}) विदेशी लगानी स्वीकार गर्ने सम्बन्धमा ।`, SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
    )
  );
  out.push(
    para(
      [run('२. संयुक्त लगानी सम्झौता (Joint Venture Agreement - JVA) तथा विदेशी लगानीको विस्तृत विवरण स्वीकृत गर्ने सम्बन्धमा ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
    )
  );
  out.push(
    para(
      [run('३. उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा विदेशी लगानी स्वीकृतिको आवेदन पेश गर्ने र कागजात पेश गर्ने अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
      { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
    )
  );
  out.push(para([run('४. विविध ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }));

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function minuteChildren(p: ForeignInvestmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'संचालक समितिको बैठकको निर्णय (माइन्युट)', size: SZ.heading },
      { text: '(विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ बमोजिम विदेशी लगानी स्वीकृतिको निर्णय सम्बन्धी)', size: SZ.headingSub }
    ])
  );

  out.push(
    bodyPara(
      `आज मिति ${orDots(p.board_meeting_date)} गते समय ${orDots(p.board_meeting_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिस्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`
    )
  );
  return out;
}

/* संचालकहरुको उपस्थिति table — ONLY संचालकको नाम + संचालकको पद */
function attendanceTable(p: ForeignInvestmentPayload): Table {
  const widths = [50, 50];
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('संचालकको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0] }),
      cellText('संचालकको पद', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1] })
    ]
  });

  const rows = (p.directors ?? []).map(
    (d) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(s(d.name), SZ.table, { width: widths[0] }),
          cellText(s(d.role), SZ.table, { width: widths[1] })
        ]
      })
  );

  /* always keep at least one blank row */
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

/* प्रस्ताव / निर्णय of the minute */
function minuteResolutions(p: ForeignInvestmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 140, after: 60 }));
  out.push(
    bodyPara(
      `प्रस्ताव नं. १ (विदेशी लगानी स्वीकार गर्ने निर्णय): विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ बमोजिम विदेशी लगानीकर्ता ${orDots(p.foreign_investor_name)} (${orDots(p.foreign_investor_country)}, ठेगानाः ${orDots(p.foreign_investor_address)}) बाट रू. ${orDots(p.fdi_amount_npr)}/– (अक्षरेपी ${orDots(p.fdi_amount_words)}, कुल लगानीको ${orDots(p.fdi_share_percent)}) बराबरको विदेशी लगानी '${orDots(p.industry_name)}' / यस कम्पनीमा शेयर लगानी (${orDots(p.fdi_mode)}) मार्फत भित्र्याउने सर्वसम्मत निर्णय पारित गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `प्रस्ताव नं. २ (संयुक्त लगानी सम्झौता तथा पूँजी विवरण स्वीकृति): विदेशी लगानीकर्तासँग गरिने संयुक्त लगानी सम्झौता (JVA) को मस्यौदा तथा कुल पूँजी रू. ${orDots(p.total_capital)}/– (स्थिर पूँजी रू. ${orDots(p.fixed_capital)}/– र चालु पूँजी रू. ${orDots(p.working_capital)}/–) को विवरण स्वीकृत गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `प्रस्ताव नं. ३ (उद्योग विभाग अनलाइन प्रणाली अख्तियारी): उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणाली मार्फत विदेशी लगानी स्वीकृतिको निवेदन दर्ता गर्न, आवश्यक कागजात तथा पूँजीको स्रोत खुल्ने विवरण पेश गर्न र स्वीकृति पत्र बुझिलिन ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
      200
    )
  );
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 3 — विदेशी लगानीको विस्तृत विवरण (Detail Sheet)
   ═══════════════════════════════════════════════════════════════ */
function detailTable(p: ForeignInvestmentPayload): Table {
  const rows: [string, string][] = [
    ['१. विदेशी लगानीकर्ताको नाम', orDots(p.foreign_investor_name)],
    ['२. लगानीकर्ताको देश तथा ठेगाना', `${orDots(p.foreign_investor_country)} | ${orDots(p.foreign_investor_address)}`],
    ['३. पासपोर्ट / दर्ता प्रमाणपत्र नं.', orDots(p.foreign_investor_id_no)],
    ['४. विदेशी लगानीको रकम (ने.रू. / विदेशी मुद्रा)', `रू. ${orDots(p.fdi_amount_npr)}/– (${orDots(p.fdi_amount_foreign_curr)})`],
    ['५. विदेशी लगानीको हिस्सा (प्रतिशत)', orDots(p.fdi_share_percent)],
    ['६. विदेशी लगानी भित्र्याउने तरिका (Mode)', orDots(p.fdi_mode)],
    ['७. उद्योग / परियोजनाको नाम', orDots(p.industry_name)],
    ['८. उद्योगको वर्ग तथा क्षेत्र', orDots(p.industry_classification)],
    ['९. उद्योग रहने स्थान', orDots(p.industry_location)],
    ['१०. स्थिर पूँजी / चालु पूँजी / कुल पूँजी', `स्थिरः रू. ${orDots(p.fixed_capital)}/– | चालुः रू. ${orDots(p.working_capital)}/– | कुलः रू. ${orDots(p.total_capital)}/–`],
    ['११. अनुमानित रोजगारी (नेपाली / विदेशी)', orDots(p.estimated_employment)],
    ['१२. पूँजीको स्रोत (Source of Funds)', orDots(p.source_of_funds)]
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      ([label, value]) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(label, SZ.table, { bold: true, width: 38 }),
            cellText(value, SZ.table, { width: 62 })
          ]
        })
    )
  });
}

function detailSheetChildren(p: ForeignInvestmentPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'विदेशी लगानीको विस्तृत विवरण (Foreign Investment Detail Sheet)', size: SZ.heading },
      { text: '(उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा प्रविष्ट गर्ने विवरण)', size: SZ.headingSub }
    ])
  );
  out.push(detailTable(p));
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 4 — विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र
   ═══════════════════════════════════════════════════════════════ */
function declarationChildren(p: ForeignInvestmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'विदेशी लगानीकर्ताको स्वघोषणा तथा प्रतिबद्धता पत्र', size: SZ.heading },
      { text: '(विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ तथा नियमावली, २०७७ बमोजिम)', size: SZ.headingSub }
    ])
  );

  out.push(
    bodyPara(
      `म / हामी विदेशी लगानीकर्ता ${orDots(p.foreign_investor_name)} (${orDots(p.foreign_investor_country)}, ठेगानाः ${orDots(p.foreign_investor_address)}) तथा ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) नेपालमा '${orDots(p.industry_name)}' मा रू. ${orDots(p.fdi_amount_npr)}/– (${orDots(p.fdi_amount_foreign_curr)}) विदेशी लगानी स्वीकृतिको लागि उद्योग विभाग, त्रिपुरेश्वरमा निवेदन पेश गर्दा देहाय बमोजिमको स्वघोषणा तथा प्रतिबद्धता गर्दछौंः`
    )
  );

  out.push(
    bodyPara(
      '१. नेपालमा भित्र्याइने विदेशी लगानी रकम वैध स्रोतबाट आर्जित रहेको र सम्पत्ति शुद्धीकरण (मनी लउन्ड्रिङ) निवारण ऐन तथा प्रचलित कानून विपरीत कुनै गैरकानूनी स्रोतको नरहेको स्वघोषणा गर्दछौं ।',
      60
    )
  );
  out.push(
    bodyPara(
      '२. विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५, विदेशी लगानी तथा प्रविधि हस्तान्तरण नियमावली, २०७७, औद्योगिक व्यवसाय ऐन, २०७६, श्रम ऐन, २०७४ तथा प्रचलित नेपाली कानूनका सम्पूर्ण व्यवस्थाहरु पूर्ण रुपमा पालना गर्नेछौं ।',
      60
    )
  );
  out.push(
    bodyPara(
      '३. नेपाल राष्ट्र बैंकको प्रचलित विदेशी विनिमय सम्बन्धी कानून र कार्यविधि बमोजिम बैंकिङ च्यानल मार्फत मात्र विदेशी लगानी भित्र्याउने र लाभांश / लगानी फिर्ता (Repatriation) प्रक्रिया कानून बमोजिम गर्नेछौं ।',
      60
    )
  );
  out.push(
    bodyPara(
      '४. पेश गरिएका सम्पूर्ण विवरण तथा कागजातहरु साँचो र सही छन्; कुनै व्यहोरा झुठा वा गलत ठहरिएमा प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गर्दछौं ।',
      200
    )
  );
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 5 — उद्योग विभाग, त्रिपुरेश्वरमा विदेशी लगानी
               स्वीकृतिको निवेदन पत्र
   ═══════════════════════════════════════════════════════════════ */
function applicationChildren(p: ForeignInvestmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.doi_dispatch_no, p.doi_app_date));
  out.push(emptyLine(40));

  /* श्रीमान् महानिर्देशकज्यू recipient block */
  out.push(para([run('श्रीमान् महानिर्देशकज्यू,', SZ.body, true)], { after: 20 }));
  out.push(para([run('उद्योग विभाग (विदेशी लगानी शाखा / अनलाइन प्रणाली),', SZ.body)], { after: 20 }));
  out.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.body)], { after: 100 }));

  /* centered subject */
  out.push(
    para([run('विषयः विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ बमोजिम विदेशी लगानी स्वीकृति (Foreign Investment Approval) गरिपाउँ भन्ने बारे ।', SZ.body, true)],
      { align: AlignmentType.CENTER, before: 40, after: 120, line: 340 })
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraphs */
  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} (ठेगानाः ${orDots(p.registered_address)}) मा विदेशी लगानीकर्ता ${orDots(p.foreign_investor_name)} (${orDots(p.foreign_investor_country)}, ठेगानाः ${orDots(p.foreign_investor_address)}) बाट '${orDots(p.industry_name)}' (${orDots(p.industry_classification)}) परियोजना/उद्योगमा रू. ${orDots(p.fdi_amount_npr)}/– (${orDots(p.fdi_amount_foreign_curr)}, ${orDots(p.fdi_share_percent)}) बराबरको विदेशी लगानी भित्र्याउन मिति ${orDots(p.board_meeting_date)} को संचालक समितिको बैठकबाट निर्णय भएको छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      'विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन, २०७५ तथा नियमावली, २०७७ बमोजिम उद्योग विभागको अनलाइन प्रणाली मार्फत आवश्यक सम्पूर्ण विवरण र कागजातहरु संलग्न गरी यो निवेदन पेश गरेका छौं । नियमानुसार लाग्ने शुल्क/दस्तुर बुझाउन तयार रहेकोले विदेशी लगानी स्वीकृति प्रदान गरिदिनुहुन सादर अनुरोध गर्दछु ।',
      120
    )
  );

  /* संलग्न कागजातहरु */
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 40, after: 40 }));
  FOREIGN_INVESTMENT_DEFAULT_ENCLOSURES.forEach((item, i) => {
    out.push(para([run(`${devDigit(i + 1)}. ${item}`, SZ.annex)], { after: 30, line: 320 }));
  });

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

/* doc १ — बैठक आह्वान block */
function noticeSign(p: ForeignInvestmentPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('बैठक आह्वान गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`)
    ]
  );
}

/* doc २ — निर्णय प्रमाणित गर्ने block */
function minuteSign(p: ForeignInvestmentPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निर्णय प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(`मितिः ${orDots(p.board_meeting_date)}`)
    ]
  );
}

/* doc ३ — प्रमाणित गर्ने block */
function detailSign(p: ForeignInvestmentPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(`मितिः ${orDots(p.board_meeting_date)}`)
    ]
  );
}

/* doc ४ — DUAL signature block: the foreign investor + the company
   side (per the template's विदेशी लगानीकर्ता / कम्पनीको तर्फबाट pair) */
function declarationSign(p: ForeignInvestmentPayload): Table {
  return signBlock(
    [
      signLine('विदेशी लगानीकर्ता,', AlignmentType.LEFT),
      dotted(),
      signLine(`नामः ${orDots(p.foreign_investor_name)}`, AlignmentType.LEFT),
      signLine(`देशः ${orDots(p.foreign_investor_country)}`, AlignmentType.LEFT)
    ],
    [
      signLine('कम्पनीको तर्फबाट,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(`मितिः ${orDots(p.doi_app_date)}`)
    ]
  );
}

/* doc ५ — निवेदक / अधिकृत हस्ताक्षरकर्ता block */
function applicationSign(p: ForeignInvestmentPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निवेदक / अधिकृत हस्ताक्षरकर्ता,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………'),
      signLine(`सम्पर्क नं.ः ${orDots(p.contact_no)}`)
    ]
  );
}

/* ── suggested download filename ─────────────────────────────── */
export function foreignInvestmentFileName(p: ForeignInvestmentPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const date = ascii(p.doi_app_date).replace(/_/g, '-').slice(0, 12);
  return `DOI_Foreign_Investment_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildForeignInvestmentDocx(payload: ForeignInvestmentPayload): Promise<Uint8Array> {
  /* document १ — बैठक आह्वान सूचना (opens the pack) */
  const children: (Paragraph | Table)[] = [
    ...noticeChildren(payload),
    emptyLine(120),
    noticeSign(payload)
  ];

  /* document २ — माइन्युट with the संचालकहरुको उपस्थिति table */
  children.push(...minuteChildren(payload));
  children.push(para([run('संचालकहरुको उपस्थितिः', SZ.body, true)], { before: 60, after: 60 }));
  children.push(attendanceTable(payload));
  children.push(...minuteResolutions(payload));
  children.push(emptyLine(120));
  children.push(minuteSign(payload));

  /* document ३ — विदेशी लगानीको विस्तृत विवरण (new page) */
  children.push(...detailSheetChildren(payload));
  children.push(emptyLine(140));
  children.push(detailSign(payload));

  /* document ४ — स्वघोषणा तथा प्रतिबद्धता पत्र (new page) */
  children.push(...declarationChildren(payload));
  children.push(emptyLine(140));
  children.push(declarationSign(payload));

  /* document ५ — उद्योग विभाग निवेदन पत्र (new page) */
  children.push(...applicationChildren(payload));
  children.push(emptyLine(120));
  children.push(applicationSign(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `विदेशी लगानी स्वीकृति — ${s(payload.company_name) || 'कम्पनी'}`,
    description: 'eKagajSetu — DOI Foreign Investment Approval (विदेशी लगानी स्वीकृति — FITTA, 2075) auto-generated document pack',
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
