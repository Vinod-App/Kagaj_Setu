/* ═══════════════════════════════════════════════════════════════
   Industry Registration Certificate (उद्योग दर्ता प्रमाणपत्र) —
   dedicated DOCX renderer

   Builds the official DOI Industry Registration pack exactly per the
   uploaded dynamic template (DOI_Industry_Registration_Dynamic_Template):

   Document 1 — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना:
   letterhead (double rule), पत्र संख्या line, centered heading,
   salutation, the औद्योगिक व्यवसाय ऐन, २०७६ convocation body,
   बैठक बस्ने विवरण bullets, छलफलका विषयहरु agenda १–४ and the
   chairperson signature block.

   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट):
   letterhead, centered heading + sub, opening paragraph, the
   संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
   संचालकको पद, प्रस्ताव नं. १ / २ / ३ and the certification block.

   Document 3 — उद्योग दर्ताको विस्तृत विवरण (Industry Registration
   Detail Sheet): letterhead, centered heading + sub, the 12-row
   label/value detail table and the certification block.

   Document 4 — वातावरणीय प्रभाव तथा प्रचलित कानून पालना गर्ने
   स्वघोषणा पत्र: letterhead, centered heading + sub, opening
   paragraph, declaration points १–४ and the signature block.

   Document 5 — उद्योग विभाग, त्रिपुरेश्वरमा उद्योग दर्ता प्रमाणपत्रको
   लागि निवेदन पत्र: letterhead, पत्र संख्या line, श्रीमान्
   महानिर्देशकज्यू recipient block, centered विषय, महोदय salutation,
   two justified paragraphs, संलग्न कागजातहरु १–५ and the applicant
   signature block.

   Document 6 — उद्योग दर्ता प्रमाणपत्र (ढाँचा): government header
   (नेपाल सरकार → उद्योग विभाग → त्रिपुरेश्वर), centered heading +
   sub, the 11-row certificate table, नोट line and the certifying
   officer block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold headings on all six documents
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
  sign: 21,        /* 10.5pt — signature blocks */
  gov: 26          /* 13pt   — government header lines (certificate) */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface IndustryDirector {
  name: string;
  role: string;
}

export interface IndustryRegistrationPayload {
  /* step १ — company & meeting / DOI application metadata */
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
  directors: IndustryDirector[];
  /* step ३ — industry classification, location, capital & capacity */
  industry_name: string;
  industry_classification: string;
  main_products_services: string;
  industry_location: string;
  land_building_status: string;
  fixed_capital: string;
  working_capital: string;
  total_capital: string;
  annual_capacity: string;
  estimated_employment: string;
  main_machinery: string;
  raw_material_source: string;
  /* step ४ — certificate format metadata */
  ind_reg_no: string;
  ind_reg_date: string;
}

/* the official five annexes of the DOI application letter */
export const INDUSTRY_REGISTRATION_DEFAULT_ENCLOSURES: string[] = [
  'उद्योग दर्ता गर्ने निर्णय भएको संचालक समितिको बैठक आह्वान तथा निर्णय (माइन्युट) को प्रतिलिपि – १/१ थान ।',
  'उद्योग दर्ताको विस्तृत विवरण (Industry Registration Detail Sheet) – १ थान ।',
  'वातावरणीय प्रभाव तथा प्रचलित कानून पालना गर्ने स्वघोषणा पत्र – १ थान ।',
  'कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा स्थायी लेखा नं. (PAN) प्रमाणपत्रको प्रतिलिपि – १/१ थान ।',
  'उद्योग रहने जग्गा/भवनको लालपुर्जा / भाडा सम्झौता तथा निवेदकको नागरिकता प्रतिलिपि – १/१ थान ।'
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
function letterhead(p: IndustryRegistrationPayload, pageBreakBefore = false): Paragraph[] {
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
function noticeChildren(p: IndustryRegistrationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(dispatchLine(p.fiscal_year, p.notice_dispatch_no, p.notice_date));
  out.push(...centeredHeading([{ text: 'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना', size: SZ.heading }]));

  out.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.body, true)], { after: 40 }));
  out.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.body)], { after: 100 }));

  out.push(
    bodyPara(
      `औद्योगिक व्यवसाय ऐन, २०७६ तथा औद्योगिक व्यवसाय नियमावली, २०७६ बमोजिम यस कम्पनीको तर्फबाट '${orDots(p.industry_name)}' नामक उद्योग दर्ता गरी उद्योग दर्ता प्रमाणपत्र (Industry Registration Certificate) प्राप्त गर्न उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा आवश्यक विवरण तथा कागजात पेश गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
    )
  );

  out.push(para([run('बैठक बस्ने विवरणः', SZ.body, true)], { before: 80, after: 40 }));
  out.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• स्थानः कम्पनीको रजिस्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body)], { after: 100, line: 320 }));

  out.push(para([run('छलफलका विषयहरु (Agenda):', SZ.body, true)], { before: 60, after: 40 }));
  out.push(para([run(`१. '${orDots(p.industry_name)}' (${orDots(p.industry_classification)}) उद्योग दर्ता गर्ने निर्णय गर्ने सम्बन्धमा ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }));
  out.push(para([run('२. उद्योगको स्थिर पूँजी, चालु पूँजी, कुल पूँजी, क्षमता, रोजगारी तथा वातावरणीय/संरक्षण प्रतिबद्धता स्वीकृत गर्ने सम्बन्धमा ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }));
  out.push(para([run('३. उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा आवेदन पेश गर्ने र उद्योग दर्ता प्रमाणपत्र बुझिलिने अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }));
  out.push(para([run('४. विविध ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }));

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function minuteChildren(p: IndustryRegistrationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'संचालक समितिको बैठकको निर्णय (माइन्युट)', size: SZ.heading },
      { text: '(औद्योगिक व्यवसाय ऐन, २०७६ बमोजिम उद्योग दर्ता गर्ने निर्णय सम्बन्धी)', size: SZ.headingSub }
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
function attendanceTable(p: IndustryRegistrationPayload): Table {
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
function minuteResolutions(p: IndustryRegistrationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 140, after: 60 }));
  out.push(
    bodyPara(
      `प्रस्ताव नं. १ (उद्योग दर्ता गर्ने निर्णय): यस ${orDots(p.company_name)} को उद्देश्य बमोजिम '${orDots(p.industry_name)}' (वर्ग/प्रकृतिः ${orDots(p.industry_classification)}, स्थानः ${orDots(p.industry_location)}) स्थापना तथा सञ्चालन गर्न औद्योगिक व्यवसाय ऐन, २०७६ बमोजिम उद्योग दर्ता गर्ने सर्वसम्मत निर्णय पारित गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `प्रस्ताव नं. २ (पूँजी, क्षमता तथा प्रतिबद्धता स्वीकृति): प्रस्तावित उद्योगको स्थिर पूँजी रू. ${orDots(p.fixed_capital)}/–, चालु पूँजी रू. ${orDots(p.working_capital)}/– गरी कुल पूँजी रू. ${orDots(p.total_capital)}/–, वार्षिक उत्पादन/सेवा क्षमता ${orDots(p.annual_capacity)} तथा अनुमानित रोजगारी ${orDots(p.estimated_employment)} रहने गरी आवश्यक वातावरणीय एवं प्रचलित कानून बमोजिमका शर्तहरु पालना गर्ने प्रतिबद्धता स्वीकृत गरियो ।`,
      80
    )
  );
  out.push(
    bodyPara(
      `प्रस्ताव नं. ३ (उद्योग विभाग अनलाइन प्रणाली अख्तियारी): उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणाली मार्फत उद्योग दर्ताको आवेदन दर्ता गर्न, आवश्यक कागजातहरु अपलोड गर्न, राजस्व दस्तुर बुझाउन र उद्योग दर्ता प्रमाणपत्र (Industry Registration Certificate) बुझिलिन ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
      200
    )
  );
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 3 — उद्योग दर्ताको विस्तृत विवरण (Detail Sheet)
   ═══════════════════════════════════════════════════════════════ */
function detailTable(p: IndustryRegistrationPayload): Table {
  const rows: [string, string][] = [
    ['१. उद्योगको नाम', orDots(p.industry_name)],
    ['२. उद्योगको वर्ग तथा प्रकृति', orDots(p.industry_classification)],
    ['३. मुख्य उत्पादन / सेवा विवरण', orDots(p.main_products_services)],
    ['४. उद्योग रहने स्थान (जिल्ला / पालिका / वडा)', orDots(p.industry_location)],
    ['५. जग्गा / भवनको स्वामित्व अवस्था', orDots(p.land_building_status)],
    ['६. स्थिर पूँजी (Fixed Capital)', `रू. ${orDots(p.fixed_capital)}/–`],
    ['७. चालु पूँजी (Working Capital)', `रू. ${orDots(p.working_capital)}/–`],
    ['८. कुल पूँजी (Total Capital)', `रू. ${orDots(p.total_capital)}/–`],
    ['९. वार्षिक उत्पादन / सेवा क्षमता', orDots(p.annual_capacity)],
    ['१०. अनुमानित रोजगारी (महिला / पुरुष / जम्मा)', orDots(p.estimated_employment)],
    ['११. आवश्यक मुख्य मेसिनरी तथा उपकरण', orDots(p.main_machinery)],
    ['१२. मुख्य कच्चा पदार्थको स्रोत', orDots(p.raw_material_source)]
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

function detailSheetChildren(p: IndustryRegistrationPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'उद्योग दर्ताको विस्तृत विवरण (Industry Registration Detail Sheet)', size: SZ.heading },
      { text: '(उद्योग विभाग, त्रिपुरेश्वरको अनलाइन प्रणालीमा प्रविष्ट गर्ने विवरण)', size: SZ.headingSub }
    ])
  );
  out.push(detailTable(p));
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 4 — वातावरणीय प्रभाव तथा प्रचलित कानून पालना गर्ने
               स्वघोषणा पत्र
   ═══════════════════════════════════════════════════════════════ */
function declarationChildren(p: IndustryRegistrationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'वातावरणीय प्रभाव तथा प्रचलित कानून पालना गर्ने स्वघोषणा पत्र', size: SZ.heading },
      { text: '(औद्योगिक व्यवसाय ऐन, २०७६ तथा वातावरण संरक्षण ऐन, २०७६ बमोजिम)', size: SZ.headingSub }
    ])
  );

  out.push(
    bodyPara(
      `म / हामी तपसिलमा दस्तखत गर्ने ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)}) को तर्फबाट '${orDots(p.industry_name)}' (${orDots(p.industry_location)}) उद्योग दर्ता गर्न उद्योग विभाग, त्रिपुरेश्वरमा निवेदन पेश गर्दा देहाय बमोजिमको स्वघोषणा गर्दछौंः`
    )
  );

  out.push(
    bodyPara(
      '१. उद्योग स्थापना तथा सञ्चालन गर्दा वातावरण संरक्षण ऐन, २०७६, वातावरण संरक्षण नियमावली, २०७७ तथा प्रचलित कानून बमोजिम आवश्यक प्रारम्भिक वातावरणीय परीक्षण (IEE) / वातावरणीय प्रभाव मूल्याङ्कन (EIA) वा वातावरणीय मापदण्ड पूर्ण रुपमा पालना गर्नेछौं ।',
      60
    )
  );
  out.push(
    bodyPara(
      '२. उद्योगबाट निस्कने फोहोरमैला, धुवाँ, ध्वनि तथा तरल पदार्थको सुरक्षित व्यवस्थापन गरी जनस्वास्थ्य, सार्वजनिक सम्पत्ति तथा स्थानीय वातावरणमा प्रतिकूल असर पर्न दिने छैनौं ।',
      60
    )
  );
  out.push(
    bodyPara(
      '३. श्रम ऐन, २०७४, श्रम नियमावली, २०७५ तथा सामाजिक सुरक्षा ऐन, २०७४ बमोजिम श्रमिक तथा कर्मचारीहरुको न्यूनतम पारिश्रमिक, कार्यस्थल सुरक्षा तथा सामाजिक सुरक्षाको व्यवस्था नियम अनुसार गर्नेछौं ।',
      60
    )
  );
  out.push(
    bodyPara(
      '४. उद्योग दर्ताको लागि पेश गरिएका सम्पूर्ण विवरण तथा कागजातहरु सत्य–तथ्य र सही छन्; कुनै विवरण झुठा वा गलत ठहरिएमा कानून बमोजिम उद्योग दर्ता खारेजी लगायतका कारबाही सहुँला बुझाउँला भनी सहीछाप गर्दछौं ।',
      200
    )
  );
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 5 — उद्योग विभाग, त्रिपुरेश्वरमा उद्योग दर्ता
               प्रमाणपत्रको लागि निवेदन पत्र
   ═══════════════════════════════════════════════════════════════ */
function applicationChildren(p: IndustryRegistrationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.doi_dispatch_no, p.doi_app_date));
  out.push(emptyLine(40));

  /* श्रीमान् महानिर्देशकज्यू recipient block */
  out.push(para([run('श्रीमान् महानिर्देशकज्यू,', SZ.body, true)], { after: 20 }));
  out.push(para([run('उद्योग विभाग (अनलाइन प्रणाली),', SZ.body)], { after: 20 }));
  out.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.body)], { after: 100 }));

  /* centered subject */
  out.push(
    para([run('विषयः उद्योग दर्ता गरी उद्योग दर्ता प्रमाणपत्र (Industry Registration Certificate) उपलब्ध गराई पाउँ भन्ने बारे ।', SZ.body, true)],
      { align: AlignmentType.CENTER, before: 40, after: 120, line: 340 })
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraphs */
  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} (ठेगानाः ${orDots(p.registered_address)}) को मिति ${orDots(p.board_meeting_date)} को संचालक समितिको निर्णय अनुसार '${orDots(p.industry_name)}' (${orDots(p.industry_classification)}, स्थानः ${orDots(p.industry_location)}) उद्योग दर्ता गर्न औद्योगिक व्यवसाय ऐन, २०७६ बमोजिम उद्योग विभागको अनलाइन प्रणाली मार्फत यो निवेदन पेश गरेका छौं ।`,
      100
    )
  );
  out.push(
    bodyPara(
      `उद्योगको कुल पूँजी रू. ${orDots(p.total_capital)}/– (स्थिर पूँजी रू. ${orDots(p.fixed_capital)}/– तथा चालु पूँजी रू. ${orDots(p.working_capital)}/–) कायम गरी नियमानुसार लाग्ने उद्योग दर्ता दस्तुर बुझाउन तयार रहेकोले संलग्न कागजातहरु बमोजिम उद्योग दर्ता गरी उद्योग दर्ता प्रमाणपत्र (Industry Registration Certificate) उपलब्ध गराई दिनुहुन सादर अनुरोध गर्दछु ।`,
      120
    )
  );

  /* संलग्न कागजातहरु */
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 40, after: 40 }));
  INDUSTRY_REGISTRATION_DEFAULT_ENCLOSURES.forEach((item, i) => {
    out.push(para([run(`${devDigit(i + 1)}. ${item}`, SZ.annex)], { after: 30, line: 320 }));
  });

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 6 — उद्योग दर्ता प्रमाणपत्र (ढाँचा)
   ═══════════════════════════════════════════════════════════════ */

/* the government header (नेपाल सरकार → विभाग → त्रिपुरेश्वर) */
function govHeader(pageBreakBefore: boolean): Paragraph[] {
  const lines = ['नेपाल सरकार', 'उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय', 'उद्योग विभाग', 'त्रिपुरेश्वर, काठमाडौं, नेपाल'];
  return lines.map((l, i) => {
    if (i === 0 && pageBreakBefore) {
      return new Paragraph({
        pageBreakBefore: true,
        alignment: AlignmentType.CENTER,
        spacing: { after: i === lines.length - 1 ? 60 : 20, line: 300 },
        children: [run(l, SZ.gov, true)]
      });
    }
    return para([run(l, i === 0 ? SZ.gov : SZ.headingSub, true)], {
      align: AlignmentType.CENTER,
      after: i === lines.length - 1 ? 60 : 20,
      line: 300
    });
  });
}

function certificateTable(p: IndustryRegistrationPayload): Table {
  const rows: [string, string][] = [
    ['उद्योग दर्ता प्रमाणपत्र नं.', orDots(p.ind_reg_no)],
    ['दर्ता मिति', orDots(p.ind_reg_date)],
    ['उद्योगको नाम', orDots(p.industry_name)],
    ['उद्योगको वर्ग / स्तर', orDots(p.industry_classification)],
    ['उद्योगको ठेगाना / स्थान', orDots(p.industry_location)],
    ['उद्यमी / कम्पनीको नाम र ठेगाना', `${orDots(p.company_name)}, ${orDots(p.registered_address)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)})`],
    ['स्थिर पूँजी', `रू. ${orDots(p.fixed_capital)}/–`],
    ['चालु पूँजी', `रू. ${orDots(p.working_capital)}/–`],
    ['कुल पूँजी', `रू. ${orDots(p.total_capital)}/–`],
    ['मुख्य उत्पादन / सेवा', orDots(p.main_products_services)],
    ['अनुमानित रोजगारी', orDots(p.estimated_employment)]
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      ([label, value]) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(label, SZ.table, { bold: true, width: 37 }),
            cellText(value, SZ.table, { width: 63 })
          ]
        })
    )
  });
}

function certificateChildren(p: IndustryRegistrationPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  out.push(...govHeader(true));
  out.push(
    ...centeredHeading([
      { text: 'उद्योग दर्ता प्रमाणपत्र (ढाँचा)', size: SZ.heading },
      { text: '(औद्योगिक व्यवसाय ऐन, २०७६ तथा औद्योगिक व्यवसाय नियमावली, २०७६ बमोजिम)', size: SZ.headingSub }
    ])
  );
  out.push(certificateTable(p));
  out.push(
    para(
      [run('नोटः प्रचलित औद्योगिक व्यवसाय ऐन, २०७६, नियमावली तथा वातावरणीय एवं अन्य कानून बमोजिमका शर्तहरु पालना गरी उद्योग सञ्चालन गर्नुपर्नेछ ।', SZ.small, true)],
      { align: AlignmentType.JUSTIFIED, before: 100, after: 240, line: 320 }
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

/* doc १ — बैठक आह्वान block */
function noticeSign(p: IndustryRegistrationPayload): Table {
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
function minuteSign(p: IndustryRegistrationPayload): Table {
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
function detailSign(p: IndustryRegistrationPayload): Table {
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

/* doc ४ — स्वघोषणा गर्ने block */
function declarationSign(p: IndustryRegistrationPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('स्वघोषणा गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(`मितिः ${orDots(p.doi_app_date)}`)
    ]
  );
}

/* doc ५ — निवेदक / अधिकृत हस्ताक्षरकर्ता block */
function applicationSign(p: IndustryRegistrationPayload): Table {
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

/* doc ६ — प्रमाणित गर्ने अधिकारी block (उद्योग विभाग) */
function certificateSign(): Table {
  return signBlock(
    [para([run('(कार्यालयको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('प्रमाणित गर्ने अधिकारी,'),
      dotted(),
      signLine('नामः .................................'),
      signLine('पदः निर्देशक / अधिकृत'),
      signLine('उद्योग विभाग, त्रिपुरेश्वर')
    ]
  );
}

/* ── suggested download filename ─────────────────────────────── */
export function industryRegistrationFileName(p: IndustryRegistrationPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const date = ascii(p.doi_app_date).replace(/_/g, '-').slice(0, 12);
  return `DOI_Industry_Registration_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildIndustryRegistrationDocx(payload: IndustryRegistrationPayload): Promise<Uint8Array> {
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

  /* document ३ — उद्योग दर्ताको विस्तृत विवरण (new page) */
  children.push(...detailSheetChildren(payload));
  children.push(emptyLine(140));
  children.push(detailSign(payload));

  /* document ४ — वातावरणीय स्वघोषणा पत्र (new page) */
  children.push(...declarationChildren(payload));
  children.push(emptyLine(140));
  children.push(declarationSign(payload));

  /* document ५ — उद्योग विभाग निवेदन पत्र (new page) */
  children.push(...applicationChildren(payload));
  children.push(emptyLine(120));
  children.push(applicationSign(payload));

  /* document ६ — उद्योग दर्ता प्रमाणपत्र (ढाँचा) (new page) */
  children.push(...certificateChildren(payload));
  children.push(emptyLine(140));
  children.push(certificateSign());

  const document = new Document({
    creator: 'eKagajSetu',
    title: `उद्योग दर्ता प्रमाणपत्र — ${s(payload.company_name) || 'कम्पनी'}`,
    description: 'eKagajSetu — DOI Industry Registration (उद्योग दर्ता प्रमाणपत्र) auto-generated document pack',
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
