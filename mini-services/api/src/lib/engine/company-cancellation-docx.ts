/* ═══════════════════════════════════════════════════════════════
   Company Registration Cancellation (कम्पनी दर्ता खारेजी) —
   dedicated DOCX renderer.

   Builds the official CAMIS Company Registration Cancellation
   (Companies Act 2063 §136) suite exactly per the uploaded dynamic
   template (CAMIS_Company_Registration_Cancellation_Template.docx):

     • संचालक समितिको बैठक आह्वान सम्बन्धी सूचना (letterhead, dispatch
         line, meeting date/time/venue, agenda १–४)
     • संचालक समितिको बैठकको निर्णय (माइन्युट) — the
         संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम
         and संचालकको पद, plus प्रस्ताव १–३
     • विशेष साधारण सभाको निर्णय (माइन्युट) — the EGM
         shareholder attendance table (क्र.सं. / नाम / कित्ता /
         दस्तखत) plus विशेष प्रस्ताव १–३
     • संचालक तथा शेयरधनीहरुको उद्घोषण एवं कबुलियतनामा पत्र —
         declarations १–४ plus the कबुलियतनामा signatory table
         (क्र.सं. / नाम, थर / हैसियत / पद / दस्तखत–औंठा छाप) and
         the मिति / स्थान line
     • कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्ने
         निवेदन पत्र — संलग्न १–६
     • आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन
         पत्र — संलग्न १–३
     • स्थानीय तह (वडा कार्यालय) व्यवसाय दर्ता खारेजी निवेदन
         पत्र — संलग्न १–३

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings; company letterheads
     with the template's double horizontal rule; shaded bold
     table labels; signature/stamp blocks per the template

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

/* half-point sizes measured from the uploaded CAMIS template */
const SZ = {
  letterheadName: 30, /* 15pt   — company name (centered bold) */
  ministry: 18,       /* 9pt    — (नेपाल सरकार … दर्ता भएको) line */
  letterheadAddr: 20, /* 10pt   — ठेगानाः line (centered bold) */
  letterheadReg: 18,  /* 9pt    — दर्ता | PAN | सम्पर्क line */
  refLine: 20,        /* 10pt   — पत्र संख्या / चलानी / मिति (right bold) */
  addressee: 21,      /* 10.5pt — श्रीमान् … block (bold) */
  subject: 23,        /* 11.5pt — विषय line (centered bold underline) */
  heading: 25,        /* 12.5pt — centered document headings */
  headingSub: 19,     /* 9.5pt  — (कम्पनी ऐन …) sub-lines */
  body: 21,           /* 10.5pt — application bodies */
  body10: 20,         /* 10pt   — संलग्न / विवरण lines */
  sectionLabel: 20,   /* 10pt   — bold captions (बैठक बस्ने विवरणः …) */
  clause: 20,         /* 10pt   — numbered resolution / agenda lines */
  table: 18,          /* 9pt    — tables */
  sign: 19            /* 9.5pt  — signature blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface CcDirector {
  name: string;  /* संचालकको नाम */
  role: string;  /* संचालकको पद */
}

export interface CcShareholder {
  sn: string;     /* क्र.सं. */
  name: string;   /* शेयरधनीको नाम */
  kitta: string;  /* शेयर संख्या (कित्ता) */
}

export interface CompanyCancellationPayload {
  /* company, letterhead & cancellation metadata (step १) */
  company_name: string;
  registered_address: string;
  reg_number: string;
  company_reg_date: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  contract_place: string;
  cancellation_reason: string;
  operation_status_text: string;
  closure_audit_date: string;
  declaration_date: string;
  notice_dispatch_no: string;
  notice_date: string;
  board_meeting_date: string;
  board_meeting_time: string;
  egm_date: string;
  egm_time: string;
  camis_dispatch_no: string;
  camis_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  /* IRO & ward office (step ४) */
  iro_office_name: string;
  iro_office_address: string;
  iro_dispatch_no: string;
  iro_app_date: string;
  tax_clearance_date: string;
  municipality_name: string;
  ward_no: string;
  ward_address: string;
  ward_reg_date: string;
  ward_reg_no: string;
  ward_dispatch_no: string;
  ward_app_date: string;
  /* dynamic rows */
  directors: CcDirector[];
  shareholders: CcShareholder[];
}

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

const run = (text: string, size: number, bold = false, underline = false): TextRun =>
  new TextRun({ text, font: KALIMATI, size, bold, ...(underline ? { underline: {} } : {}) });

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

const para = (
  children: TextRun[],
  opts: { align?: Align; before?: number; after?: number; line?: number; pageBreakBefore?: boolean } = {}
): Paragraph =>
  new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 100, line: opts.line ?? 340 },
    children
  });

const emptyLine = (after = 60): Paragraph =>
  new Paragraph({ spacing: { after }, children: [run('', SZ.body)] });

/** justified body paragraph */
const bodyPara = (text: string, size: number = SZ.body, after: number = 120, pageBreakBefore = false): Paragraph =>
  para([run(text, size)], { align: AlignmentType.JUSTIFIED, after, line: 340, pageBreakBefore });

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

/* ── the two-column signature pair (borderless, template style) ── */
function signPair(
  left: { head: string; lines: string[] },
  right: { head: string; lines: string[] }
): Table {
  const side = (b: { head: string; lines: string[] }): TableCell =>
    cell(
      [
        ...(b.head ? [para([run(b.head, SZ.sign, true)], { after: 40, line: 300 })] : []),
        para([run('/  /', SZ.sign, true)], { after: 60, line: 300 }),
        para([run('..............................................', SZ.sign, true)], { after: 30, line: 300 }),
        ...b.lines.map((l) => para([run(l, SZ.sign, true)], { after: 20, line: 300 }))
      ],
      { width: 50, vAlign: VerticalAlignTable.BOTTOM }
    );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_NONE,
    rows: [
      new TableRow({
        children: [side(left), side(right)]
      })
    ]
  });
}

/* ── the CAMIS 4-line letterhead (name / ministry line / address /
       reg-PAN-contact) with the template's double horizontal rule ── */
function letterhead(p: CompanyCancellationPayload, pageBreakBefore: boolean): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(
    pageBreakBefore
      ? new Paragraph({
          pageBreakBefore: true,
          alignment: AlignmentType.CENTER,
          spacing: { after: 30, line: 300 },
          children: [run(orDots(p.company_name), SZ.letterheadName, true)]
        })
      : para([run(orDots(p.company_name), SZ.letterheadName, true)], { align: AlignmentType.CENTER, after: 30, line: 300 })
  );
  out.push(
    para([run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry, true)],
      { align: AlignmentType.CENTER, after: 20, line: 280 })
  );
  out.push(para([run(`ठेगानाः ${orDots(p.registered_address)}`, SZ.letterheadAddr, true)], { align: AlignmentType.CENTER, after: 16, line: 280 }));
  out.push(
    para(
      [run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)} | सम्पर्कः ${orDots(p.contact_no)}`, SZ.letterheadReg)],
      { align: AlignmentType.CENTER, after: 30, line: 280 }
    )
  );
  /* the template's double horizontal rule under the letterhead */
  out.push(
    new Paragraph({
      spacing: { before: 0, after: 140 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
      children: [run('', SZ.letterheadReg)]
    })
  );
  return out;
}

/* ── centered document heading (bold + underlined) + sub-line ── */
function centeredHeading(main: string, sub: string, pageBreakBefore: boolean): Paragraph[] {
  return [
    para([run(main, SZ.heading, true, true)], { align: AlignmentType.CENTER, pageBreakBefore, before: pageBreakBefore ? 0 : 60, after: 20, line: 340 }),
    para([run(sub, SZ.headingSub, true)], { align: AlignmentType.CENTER, after: 100, line: 280 })
  ];
}

/* ── the संचालकहरुको उपस्थिति table — संचालकको नाम and
       संचालकको पद ONLY, exactly as the CAMIS template prints it ── */
function directorsAttendanceTable(directors: CcDirector[]): Table {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          cellText('संचालकको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 50, shade: true }),
          cellText('संचालकको पद', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 50, shade: true })
        ]
      }),
      ...directors.map(
        (d) =>
          new TableRow({
            cantSplit: true,
            children: [
              cellText(orDots(d.name), SZ.table, { width: 50 }),
              cellText(orDots(d.role), SZ.table, { width: 50 })
            ]
          })
      )
    ]
  });
}

/* ═══════════════════════════════════════════════════════════════
   Page builder १ — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
   ═══════════════════════════════════════════════════════════════ */
function boardCallChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.notice_dispatch_no)}  |  मितिः ${orDots(p.notice_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 90, line: 300 }
    )
  );
  arr.push(
    para([run('संचालक समितिको बैठक आह्वान सम्बन्धी सूचना', SZ.heading, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 })
  );
  arr.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.addressee, true)], { after: 110, line: 320 }));
  arr.push(
    bodyPara(
      'कम्पनी ऐन, २०६३ को दफा १३६ (कम्पनीको दर्ता खारेजी - Company Registration Cancellation) बमोजिम यस कम्पनीको कारोबार सञ्चालनमा नरहेको / स्वेच्छिक रुपमा दर्ता खारेज गरी कम्पनी रजिस्ट्रारको कार्यालयको दर्ता किताबबाट नाम कट्टा गराउने, विशेष साधारण सभा आह्वान गर्ने तथा आन्तरिक राजस्व कार्यालयबाट कर चुक्ता र CAMIS अनलाइन प्रणालीमा निवेदन पेश गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।',
      SZ.body,
      140
    )
  );
  arr.push(para([run('बैठक बस्ने विवरणः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body10)], { after: 120, line: 320 }));
  arr.push(para([run('छलफलका विषयहरु (Agenda):', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(para([run('१. कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेजी (Company Registration Cancellation) प्रक्रिया अगाडि बढाउने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 320 }));
  arr.push(para([run('२. कम्पनीको सम्पत्ति तथा दायित्व शून्य रहेको उद्घोषण पत्र (Declaration of Zero Assets & Liabilities) स्वीकृत गर्ने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 320 }));
  arr.push(para([run('३. कम्पनी दर्ता खारेजी सम्बन्धी विशेष प्रस्ताव पारित गर्न विशेष साधारण सभा (EGM) आह्वान गर्ने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 320 }));
  arr.push(para([run('४. कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा CAMIS अनलाइन प्रणालीमा निवेदन एवं कागजात पेश गर्ने अख्तियारी सम्बन्धमा ।', SZ.clause)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'बैठक आह्वान गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder २ — संचालक समितिको बैठकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function boardMinuteChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'संचालक समितिको बैठकको निर्णय (माइन्युट)',
      '(कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनी दर्ता खारेजी तथा विशेष साधारण सभा आह्वान सम्बन्धी)',
      false
    )
  );
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.board_meeting_date)} गते समय ${orDots(p.board_meeting_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संचालकहरुको उपस्थितिः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(directorsAttendanceTable(p.directors));
  arr.push(emptyLine(120));
  arr.push(para([run('निर्णयहरुः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(
    bodyPara(
      `प्रस्ताव नं. १ (कम्पनी दर्ता खारेजी गर्ने सम्बन्धी): यस ${orDots(p.company_name)} को ${orDots(p.cancellation_reason)} भएकोले कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेज (Company Registration Cancellation) गरी दर्ता किताबबाट नाम कट्टा गराउने निर्णय पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      'प्रस्ताव नं. २ (सम्पत्ति तथा दायित्व शून्य रहेको उद्घोषण स्वीकृति): कम्पनीको नाममा हाल कुनै चल–अचल सम्पत्ति, बैंक मौज्दात, साहु ऋण वा सरकारी दायित्व बाँकी नरहेको व्यहोरा प्रमाणित गर्दै संचालकहरुको लिखित कबुलियतनामा / उद्घोषण पत्र स्वीकृत गरियो ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. ३ (विशेष साधारण सभा आह्वान तथा CAMIS अख्तियारी): कम्पनी दर्ता खारेजी सम्बन्धी विशेष प्रस्ताव पारित गर्न मिति ${orDots(p.egm_date)} गते विशेष साधारण सभा बोलाउने तथा आन्तरिक राजस्व कार्यालयबाट खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र लिन र कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा आवश्यक निवेदन एवं कागजात पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
      SZ.body,
      160
    )
  );
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निर्णय प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, `मितिः ${orDots(p.board_meeting_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ३ — विशेष साधारण सभाको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function egmMinuteChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'विशेष साधारण सभाको निर्णय (माइन्युट)',
      '(कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनी दर्ता खारेजी सम्बन्धी विशेष प्रस्ताव)',
      false
    )
  );
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.egm_date)} गते समय ${orDots(p.egm_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा बसेको विशेष साधारण सभामा कम्पनीका सम्पूर्ण शेयरधनीहरुको उपस्थितिमा देहाय बमोजिमका विशेष प्रस्तावहरु सर्वसम्मत रुपमा पारित गरियोः`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('उपस्थित शेयरधनीहरुको विवरणः', SZ.sectionLabel, true)], { after: 40, line: 320 }));

  /* the EGM shareholder attendance table (क्र.सं. / नाम / कित्ता / दस्तखत) */
  const W = [10, 44, 24, 22];
  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: [
            cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[0], shade: true }),
            cellText('शेयरधनीको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[1], shade: true }),
            cellText('शेयर संख्या (कित्ता)', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[2], shade: true }),
            cellText('दस्तखत', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[3], shade: true })
          ]
        }),
        ...p.shareholders.map(
          (sh) =>
            new TableRow({
              cantSplit: true,
              children: [
                cellText(orDots(sh.sn), SZ.table, { align: AlignmentType.CENTER, width: W[0] }),
                cellText(orDots(sh.name), SZ.table, { width: W[1] }),
                cellText(orDots(sh.kitta), SZ.table, { align: AlignmentType.CENTER, width: W[2] }),
                cellText('', SZ.table, { width: W[3] })
              ]
            })
        )
      ]
    })
  );
  arr.push(emptyLine(120));
  arr.push(para([run('पारित विशेष प्रस्तावहरुः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. १ (कम्पनीको दर्ता खारेजी गर्ने सम्बन्धी): यस ${orDots(p.company_name)} को ${orDots(p.cancellation_reason)} भएकोले आजैका मिति ${orDots(p.egm_date)} देखि लागू हुने गरी कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेज (Company Registration Cancellation) गरी दर्ता किताबबाट नाम कट्टा गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. २ (अन्तिम लेखापरीक्षण तथा हिसाब फर्स्यौट अनुमोदन): कम्पनीको मिति ${orDots(p.closure_audit_date)} सम्मको अन्तिम लेखापरीक्षण प्रतिवेदन (वासलात तथा नाफा नोक्सान हिसाब) अनुमोदन गर्दै कम्पनीको नाममा कुनै चल–अचल सम्पत्ति, शेयर लगानी, बैंक ऋण वा साहु दायित्व बाँकी नरहेको व्यहोरा प्रमाणित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. ३ (कर चुक्ता तथा CAMIS निवेदन अख्तियारी): उपर्युक्त निर्णयहरु अनुसार आन्तरिक राजस्व कार्यालय ${orDots(p.iro_office_name)} बाट स्थायी लेखा नं. (PAN) खारेजी एवं कर चुक्ता प्रमाणपत्र लिन तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा कम्पनी दर्ता खारेजीको निवेदन, उद्घोषण पत्र र आवश्यक कागजातहरु पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गरियो ।`,
      SZ.body,
      160
    )
  );
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निर्णय प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, `मितिः ${orDots(p.egm_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ४ — संचालक तथा शेयरधनीहरुको उद्घोषण एवं
                     कबुलियतनामा पत्र (दफा १३६)
   ═══════════════════════════════════════════════════════════════ */
function declarationChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'संचालक तथा शेयरधनीहरुको उद्घोषण एवं कबुलियतनामा पत्र',
      '(कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनी दर्ता खारेजी प्रयोजनको लागि पेश गरिएको)',
      false
    )
  );
  arr.push(
    bodyPara(
      `हामी तपसिलमा दस्तखत गर्ने ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)}, रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}) का सम्पूर्ण संचालक तथा शेयरधनीहरुले कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेज (Registration Cancellation) गराउन देहाय बमोजिको लिखित उद्घोषण एवं कबुलियतनामा गर्दछौंः`,
      SZ.body,
      140
    )
  );
  arr.push(
    bodyPara(
      `१. यस कम्पनीको मिति ${orDots(p.company_reg_date)} मा दर्ता भएपश्चात् ${orDots(p.operation_status_text)} र मिति ${orDots(p.egm_date)} को विशेष साधारण सभाबाट कम्पनी दर्ता खारेज गर्ने विशेष प्रस्ताव सर्वसम्मत पारित भएको छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '२. यस कम्पनीको नाममा कुनै चल वा अचल सम्पत्ति, जग्गा–जमिन, सवारी साधन, बैंक मौज्दात वा अन्य कुनै लगानी बाँकी नरहेको र कम्पनीले तिर्नुपर्ने साहु–महाजन, बैंक ऋण, कर्मचारी पारिश्रमिक वा सरकारी राजस्व दायित्व पूर्ण रुपमा शून्य (०.००) रहेको छ ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '३. यस कम्पनी उपर कुनै अदालत, न्यायाधिकरण वा सरकारी निकायमा कुनै मुद्दा–मामिला वा उजुरी विचाराधीन रहेको छैन ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '४. भविष्यमा यस कम्पनीको नाममा कुनै दायित्व, कर बक्यौता वा कसैको दाबी प्रमाणित हुन आएमा सोको सम्पूर्ण व्यक्तिगत तथा सामूहिक जवाफदेही हामी संचालक तथा शेयरधनीहरुले वहन गरी शतप्रतिशत चुक्ता गर्नेछौं; व्यहोरा झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गर्दछौं ।',
      SZ.body,
      160
    )
  );
  arr.push(para([run('कबुलियतनामा गर्ने संचालक / शेयरधनीहरुको विवरणः', SZ.sectionLabel, true)], { after: 40, line: 320 }));

  /* the कबुलियतनामा signatory table — क्र.सं. / नाम, थर /
     हैसियत / पद / दस्तखत–औंठा छाप (the directors list) */
  const W = [10, 34, 28, 28];
  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: [
            cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[0], shade: true }),
            cellText('नाम, थर', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[1], shade: true }),
            cellText('हैसियत / पद', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[2], shade: true }),
            cellText('दस्तखत / औंठा छाप', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[3], shade: true })
          ]
        }),
        ...p.directors.map(
          (d, i) =>
            new TableRow({
              cantSplit: true,
              children: [
                cellText(`${i + 1}.`, SZ.table, { align: AlignmentType.CENTER, width: W[0] }),
                cellText(orDots(d.name), SZ.table, { width: W[1] }),
                cellText(orDots(d.role), SZ.table, { width: W[2] }),
                cellText('', SZ.table, { width: W[3] })
              ]
            })
        )
      ]
    })
  );
  arr.push(emptyLine(100));
  arr.push(
    para(
      [run(`मितिः ${orDots(p.declaration_date)}  |  स्थानः ${orDots(p.contract_place)}`, SZ.body10, true)],
      { align: AlignmentType.CENTER, after: 60, line: 300 }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ५ — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.camis_dispatch_no)}  |  मितिः ${orDots(p.camis_app_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 90, line: 300 }
    )
  );
  arr.push(para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run('कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),', SZ.addressee)], { after: 20, line: 320 }));
  arr.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.addressee)], { after: 110, line: 320 }));
  arr.push(
    para(
      [run('विषयः कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेज (Company Registration Cancellation) गरी दर्ता किताबबाट नाम कट्टा गरिपाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा मिति ${orDots(p.company_reg_date)} मा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} (ठेगानाः ${orDots(p.registered_address)}) को ${orDots(p.cancellation_reason)} भएकोले मिति ${orDots(p.egm_date)} को विशेष साधारण सभाबाट कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेज (Company Registration Cancellation) गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरिएको छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `यस कम्पनीको नाममा कुनै चल–अचल सम्पत्ति वा तिर्नुपर्ने दायित्व बाँकी नरहेको र आन्तरिक राजस्व कार्यालय ${orDots(p.iro_office_name)} बाट मिति ${orDots(p.tax_clearance_date)} मा खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र समेत प्राप्त भइसकेकोले आवश्यक सम्पूर्ण कागजातहरु यसै निवेदन साथ CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको छ । नियमानुसार लाग्ने खारेजी दस्तुर बुझाउन तयार रहेकोले कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनीको दर्ता खारेज गरी दर्ता किताबबाट नाम कट्टा गरिदिनुहुन सादर अनुरोध गर्दछु ।`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. संचालक समितिको बैठक आह्वान तथा कम्पनी दर्ता खारेजी सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. कम्पनी दर्ता खारेजी सम्बन्धी विशेष साधारण सभाको निर्णय (माइन्युट) – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. संचालक तथा शेयरधनीहरुको सम्पत्ति/दायित्व शून्य रहेको उद्घोषण एवं कबुलियतनामा पत्र – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('४. खारेजी मितिसम्मको अन्तिम लेखापरीक्षण प्रतिवेदन (Final Audit Report) – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('५. आन्तरिक राजस्व कार्यालयबाट जारी कर चुक्ता प्रमाणपत्र (Tax Clearance / PAN खारेजी) – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('६. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा निवेदकको नागरिकता प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निवेदक / अधिकृत हस्ताक्षरकर्ता,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, orDots(p.company_name), `सम्पर्क नं.ः ${orDots(p.contact_no)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ६ — आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन
   ═══════════════════════════════════════════════════════════════ */
function iroApplicationChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.iro_dispatch_no)}  |  मितिः ${orDots(p.iro_app_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 90, line: 300 }
    )
  );
  arr.push(para([run('श्रीमान् प्रमुख कर अधिकृतज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.iro_office_name)},`, SZ.addressee)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.iro_office_address)} ।`, SZ.addressee)], { after: 110, line: 320 }));
  arr.push(
    para(
      [run('विषयः कम्पनी दर्ता खारेजी (Registration Cancellation) प्रयोजनको लागि कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा स्थायी लेखा नं. (PAN) खारेज गरिपाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)}, ठेगानाः ${orDots(p.registered_address)}) को मिति ${orDots(p.egm_date)} को विशेष साधारण सभाको निर्णय अनुसार कम्पनी ऐन, २०६३ को दफा १३६ बमोजिम कम्पनी दर्ता खारेज (Registration Cancellation) गर्ने निर्णय भएको छ । कम्पनी दर्ता मिति ${orDots(p.company_reg_date)} देखि खारेजी मिति ${orDots(p.egm_date)} सम्मको सम्पूर्ण आय विवरण (Income Tax Return), मूल्य अभिवृद्धि कर (VAT) तथा अग्रिम कर कट्टी (TDS) विवरण दाखिला गरी तिर्नुपर्ने सम्पूर्ण कर राजस्व चुक्ता गरिसकिएकोले कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्नको लागि खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) प्रदान गरी स्थायी लेखा नं. (PAN) खारेज गरिदिनुहुन सादर निवेदन गर्दछु ।`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. कम्पनी दर्ता खारेजी सम्बन्धी संचालक समिति तथा विशेष साधारण सभाको माइन्युटको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. खारेजी मितिसम्मको लेखापरीक्षण प्रतिवेदन (Final Audit Report) तथा कर दाखिला भौचर – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. कम्पनी दर्ता प्रमाणपत्र, प्रबन्धपत्र, नियमावली तथा सक्कल PAN प्रमाणपत्र – १/१ थान ।', SZ.body10)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निवेदक,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, orDots(p.company_name)]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ७ — स्थानीय तह (वडा कार्यालय) व्यवसाय दर्ता
                     खारेजी निवेदन पत्र
   ═══════════════════════════════════════════════════════════════ */
function wardApplicationChildren(p: CompanyCancellationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.ward_dispatch_no)}  |  मितिः ${orDots(p.ward_app_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 90, line: 300 }
    )
  );
  arr.push(para([run('श्रीमान् वडा अध्यक्षज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.municipality_name)},`, SZ.addressee)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.ward_no)} नं. वडा कार्यालय, ${orDots(p.ward_address)} ।`, SZ.addressee)], { after: 110, line: 320 }));
  arr.push(
    para(
      [run('विषयः व्यवसाय दर्ता खारेज गरिपाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा तहाँ वडा कार्यालयमा मिति ${orDots(p.ward_reg_date)} मा व्यवसाय दर्ता नं. ${orDots(p.ward_reg_no)} मा दर्ता रहेको यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)}) को व्यावसायिक कारोबार बन्द भई मिति ${orDots(p.egm_date)} को विशेष साधारण सभाको निर्णय अनुसार कम्पनी दर्ता खारेज गर्ने निर्णय भएकोले चालु आ.व. ${orDots(p.fiscal_year)} सम्मको तिर्नुपर्ने व्यवसाय कर चुक्ता गरी व्यवसाय दर्ता खारेज गरिदिनुहुन आवश्यक कागजातहरु संलग्न राखी सादर अनुरोध गर्दछु ।`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. सक्कल व्यवसाय दर्ता प्रमाणपत्र तथा व्यवसाय कर तिरेको रसिद – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. कम्पनी दर्ता खारेजी सम्बन्धी विशेष साधारण सभाको माइन्युट तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. निवेदकको नागरिकता प्रमाणपत्रको प्रतिलिपि – १ थान ।', SZ.body10)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निवेदक,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, orDots(p.company_name)]
      }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function companyCancellationFileName(p: CompanyCancellationPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.company_name) || 'Company';
  return `Company_Registration_Cancellation_Pack_${who}.docx`;
}

/* ── payload → .docx bytes — the seven CAMIS documents ───────── */
export async function buildCompanyCancellationDocx(payload: CompanyCancellationPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* the seven documents, page for page like the template */
  children.push(...boardCallChildren(payload, false));
  children.push(...boardMinuteChildren(payload, true));
  children.push(...egmMinuteChildren(payload, true));
  children.push(...declarationChildren(payload, true));
  children.push(...camisApplicationChildren(payload, true));
  children.push(...iroApplicationChildren(payload, true));
  children.push(...wardApplicationChildren(payload, true));

  const docTitle = `कम्पनी दर्ता खारेजी प्याक — ${s(payload.company_name) || 'कम्पनी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description:
      'eKagajSetu — Company Registration Cancellation (§136) pack (संचालक समितिको बैठक आह्वान + संचालक समितिको बैठकको निर्णय (माइन्युट) + विशेष साधारण सभाको निर्णय (माइन्युट) + संचालक तथा शेयरधनीहरुको उद्घोषण एवं कबुलियतनामा पत्र + कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्ने निवेदन पत्र + आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन पत्र + स्थानीय तह (वडा कार्यालय) व्यवसाय दर्ता खारेजी निवेदन पत्र) auto-generated document pack',
    sections: [
      {
        properties: {
          page: {
            /* A4 portrait with the template's margins */
            size: { width: 11909, height: 16834 },
            margin: { top: 1080, right: 1152, bottom: 1080, left: 1224, header: 720, footer: 720, gutter: 0 }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
