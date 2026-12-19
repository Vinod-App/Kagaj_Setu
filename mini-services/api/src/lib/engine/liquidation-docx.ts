/* ═══════════════════════════════════════════════════════════════
   Liquidation / De-registration (परिसमापन / खारेजी) — dedicated
   DOCX renderer.

   Builds the official CAMIS Company Liquidation / De-registration
   pack exactly per the uploaded dynamic template (CAMIS_Company_
   Liquidation_Deregistration_Template-v2.docx):

     • संचालक समितिको बैठक आह्वान (letterhead, dispatch line,
         meeting date/time/venue, agenda १–४)
     • संचालक समितिको बैठकको निर्णय (माइन्युट) — the
         संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम
         and संचालकको पद, plus प्रस्ताव १–३
     • संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति
         माइन्युट) per कम्पनी ऐन, २०६३ को दफा १२८ — the same
         attendance table plus the appointment / fee / powers
         proposals
     • विशेष साधारण सभाको निर्णय (माइन्युट) — the EGM
         shareholder attendance table (क्र.सं. / नाम / कित्ता /
         दस्तखत) plus विशेष प्रस्ताव १–३
     • शोधक्षमताको घोषणापत्र (Declaration of Solvency — दफा १२७)
         — declarations १–४ plus the directors' signatory table
         (क्र.सं. / नाम / पद / दस्तखत–औंठा छाप) and the
         घोषणा मिति / स्थान line
     • लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (दफा १३३/१३४) — the
         6-row report table plus the दफा १३५ strike-off request
         and the dual signature block
     • कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन
         पत्र — संलग्न १–६
     • आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन —
         संलग्न १–३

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
export interface LqDirector {
  name: string;  /* संचालकको नाम */
  role: string;  /* संचालकको पद */
}

export interface LqShareholder {
  sn: string;     /* क्र.सं. */
  name: string;   /* शेयरधनीको नाम */
  kitta: string;  /* शेयर संख्या (कित्ता) */
}

export interface LiquidationPayload {
  /* company, letterhead & filing metadata (step १) */
  company_name: string;
  registered_address: string;
  reg_number: string;
  company_reg_date: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  contract_place: string;
  applicable_section: string;
  liquidation_reason: string;
  notice_dispatch_no: string;
  notice_date: string;
  board_meeting_date: string;
  board_meeting_time: string;
  liquidator_appt_date: string;
  liquidator_appt_time: string;
  egm_date: string;
  egm_time: string;
  camis_dispatch_no: string;
  camis_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  /* liquidator & auditor (step ३) */
  liquidator_name: string;
  liquidator_address: string;
  liquidator_id: string;
  liquidator_fee: string;
  auditor_name: string;
  auditor_ican: string;
  /* solvency, final report & IRO (step ४) */
  solvency_as_of_date: string;
  total_assets: string;
  total_liabilities: string;
  debt_status_text: string;
  solvency_date: string;
  public_notice_date: string;
  newspaper_name: string;
  realized_assets: string;
  settled_liabilities: string;
  liquidation_expenses: string;
  surplus_distributed: string;
  final_report_date: string;
  iro_office_name: string;
  iro_office_address: string;
  iro_dispatch_no: string;
  iro_app_date: string;
  tax_clearance_date: string;
  /* dynamic rows */
  directors: LqDirector[];
  shareholders: LqShareholder[];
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
function letterhead(p: LiquidationPayload, pageBreakBefore: boolean): Paragraph[] {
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
function directorsAttendanceTable(directors: LqDirector[]): Table {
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
   Page builder १ — संचालक समितिको बैठक आह्वान
   ═══════════════════════════════════════════════════════════════ */
function boardCallChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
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
      'कम्पनी ऐन, २०६३ को परिच्छेद १० (दफा १२६–१३५) वा दफा १३६ बमोजिम यस कम्पनीको खारेजी / दर्ता खारेजी (Liquidation / De-registration), शोधक्षमताको घोषणापत्र (Declaration of Solvency), लिक्विडेटर र लेखापरीक्षक नियुक्ति तथा विशेष साधारण सभा आह्वान गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।',
      SZ.body,
      140
    )
  );
  arr.push(para([run('बैठक बस्ने विवरणः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body10)], { after: 120, line: 320 }));
  arr.push(para([run('छलफलका विषयहरु (Agenda):', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(para([run('१. कम्पनी स्वेच्छिक खारेजी (Voluntary Liquidation) वा दफा १३६ बमोजिम दर्ता खारेजी (De-registration) प्रक्रिया अगाडि बढाउने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 320 }));
  arr.push(para([run('२. कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम शोधक्षमताको घोषणापत्र (Declaration of Solvency) स्वीकृत गर्ने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 320 }));
  arr.push(para([run('३. कम्पनी खारेजी सम्बन्धी विशेष प्रस्ताव पारित गर्न विशेष साधारण सभा (EGM) आह्वान गर्ने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 320 }));
  arr.push(para([run('४. लिक्विडेटर नियुक्ति, कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा CAMIS प्रणालीमा निवेदन पेश गर्ने अख्तियारी सम्बन्धमा ।', SZ.clause)], { after: 160, line: 320 }));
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
function boardMinuteChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(...centeredHeading('संचालक समितिको बैठकको निर्णय (माइन्युट)', '(कम्पनी खारेजी / दर्ता खारेजी प्रक्रिया तथा विशेष साधारण सभा आह्वान सम्बन्धी)', false));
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
      `प्रस्ताव नं. १ (कम्पनी खारेजी गर्ने सम्बन्धी): यस ${orDots(p.company_name)} को ${orDots(p.liquidation_reason)} भएकोले कम्पनी ऐन, २०६३ को ${orDots(p.applicable_section)} बमोजिम कम्पनीलाई खारेजी / दर्ता खारेजी (Liquidation / De-registration) मा लैजाने निर्णय पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      'प्रस्ताव नं. २ (शोधक्षमताको घोषणापत्र स्वीकृति): कम्पनीले तिर्नुपर्ने कुनै ऋण, साहुको दाबी वा सरकारी बक्यौता नरहेको वा भएमा तिर्न सक्ने क्षमता रहेको व्यहोरा प्रमाणित गर्दै कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम संचालकहरुको शोधक्षमताको घोषणापत्र (Declaration of Solvency) स्वीकृत गरियो ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. ३ (विशेष साधारण सभा आह्वान तथा अख्तियारी): कम्पनी खारेजी सम्बन्धी विशेष प्रस्ताव पारित गर्न मिति ${orDots(p.egm_date)} गते विशेष साधारण सभा बोलाउने तथा आन्तरिक राजस्व कार्यालयबाट खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र लिन र कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा आवश्यक निवेदन एवं कागजात पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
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
   Page builder ३ — लिक्विडेटर नियुक्ति माइन्युट (दफा १२८)
   ═══════════════════════════════════════════════════════════════ */
function liquidatorMinuteChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'संचालक समितिको बैठकको निर्णय (लिक्विडेटर नियुक्ति माइन्युट)',
      '(कम्पनी ऐन, २०६३ को दफा १२८ बमोजिम लिक्विडेटर नियुक्ति तथा काम, कर्तव्य र अधिकार तोक्ने सम्बन्धी)',
      false
    )
  );
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.liquidator_appt_date)} गते समय ${orDots(p.liquidator_appt_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) कार्य सम्पन्न गर्न लिक्विडेटर (Liquidator) नियुक्ति गर्ने विषयमा छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संचालकहरुको उपस्थितिः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(directorsAttendanceTable(p.directors));
  arr.push(emptyLine(120));
  arr.push(para([run('लिक्विडेटर नियुक्ति सम्बन्धी निर्णयहरुः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(
    bodyPara(
      `प्रस्ताव नं. १ (लिक्विडेटर नियुक्ति): यस ${orDots(p.company_name)} को खारेजी / दर्ता खारेजी प्रक्रिया व्यवस्थित रुपमा सम्पन्न गर्न कम्पनी ऐन, २०६३ को दफा १२८ बमोजिम लिक्विडेटर (Liquidator) पदमा श्री ${orDots(p.liquidator_name)} (ठेगानाः ${orDots(p.liquidator_address)}, इजाजत/ना.प्र.नं.ः ${orDots(p.liquidator_id)}) लाई मिति ${orDots(p.liquidator_appt_date)} देखि लागू हुने गरी नियुक्त गर्ने निर्णय पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. २ (पारिश्रमिक तथा अवधि): नियुक्त लिक्विडेटर श्री ${orDots(p.liquidator_name)} को पारिश्रमिक तथा खारेजी व्यवस्थापन खर्च रू. ${orDots(p.liquidator_fee)}/– तोक्ने र खारेजी कार्य सम्पन्न नहुँदासम्मको अवधि कायम रहने निर्णय गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. ३ (काम, कर्तव्य, अधिकार तथा CAMIS अख्तियारी): कम्पनीको चल–अचल सम्पत्ति तथा हिसाबकिताब बुझिलिने, सार्वजनिक सूचना प्रकाशित गर्ने, साहु/कर्मचारी तथा कर कार्यालयसँग हिसाब फर्स्यौट गर्ने, अन्तिम खारेजी प्रतिवेदन तयार गर्ने तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा आवश्यक कागजात पेश गर्ने सम्पूर्ण अख्तियारी लिक्विडेटर श्री ${orDots(p.liquidator_name)} लाई प्रदान गर्ने निर्णय गरियो ।`,
      SZ.body,
      160
    )
  );
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निर्णय प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, `मितिः ${orDots(p.liquidator_appt_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ४ — विशेष साधारण सभाको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function egmMinuteChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'विशेष साधारण सभाको निर्णय (माइन्युट)',
      '(कम्पनी ऐन, २०६३ को दफा १२६ / दफा १३६ बमोजिम कम्पनी खारेजी सम्बन्धी विशेष प्रस्ताव)',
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
      `विशेष प्रस्ताव नं. १ (कम्पनी खारेजी / दर्ता खारेजी गर्ने): यस ${orDots(p.company_name)} ले ${orDots(p.liquidation_reason)} भएकोले आजैका मिति ${orDots(p.egm_date)} देखि लागू हुने गरी कम्पनी ऐन, २०६३ को ${orDots(p.applicable_section)} बमोजिम कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) गर्ने विशेष प्रस्ताव सर्वसम्मत पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. २ (लिक्विडेटर तथा लेखापरीक्षक नियुक्ति अनुमोदन): कम्पनी ऐन, २०६३ को दफा १२८ बमोजिम कम्पनी खारेजी कार्य सम्पन्न गर्न लिक्विडेटर (Liquidator) पदमा श्री ${orDots(p.liquidator_name)} (ठेगानाः ${orDots(p.liquidator_address)}, इजाजत/ना.प्र.नं.ः ${orDots(p.liquidator_id)}) लाई पारिश्रमिक रू. ${orDots(p.liquidator_fee)}/– तोकी नियुक्त गर्ने तथा खारेजी अवधिभरको लेखापरीक्षण गर्न लेखापरीक्षक श्री ${orDots(p.auditor_name)} (ICAN नं. ${orDots(p.auditor_ican)}) लाई नियुक्त गर्ने निर्णय पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. ३ (अख्तियारी प्रदान): उपर्युक्त निर्णयहरु अनुसार आन्तरिक राजस्व कार्यालयबाट स्थायी लेखा नं. (PAN) खारेजी एवं कर चुक्ता प्रमाणपत्र लिन तथा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा निवेदन, शोधक्षमताको घोषणापत्र, प्रतिवेदन र आवश्यक कागजातहरु पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} एवं लिक्विडेटर श्री ${orDots(p.liquidator_name)} लाई संयुक्त वा छुट्टाछुट्टै अख्तियारी प्रदान गरियो ।`,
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
   Page builder ५ — शोधक्षमताको घोषणापत्र (दफा १२७)
   ═══════════════════════════════════════════════════════════════ */
function solvencyChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      'शोधक्षमताको घोषणापत्र (Declaration of Solvency)',
      '(कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम संचालकहरुले गरेको लिखित घोषणा)',
      false
    )
  );
  arr.push(
    bodyPara(
      `हामी तपसिलमा दस्तखत गर्ने ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)}, रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}) का संचालकहरुले कम्पनीको सम्पूर्ण हिसाबकिताब, सम्पत्ति तथा दायित्वको यथार्थ जाँचबुझ गरी कम्पनी ऐन, २०६३ को दफा १२७ को उपदफा (१) बमोजिम देहाय बमोजिमको लिखित घोषणा गर्दछौंः`,
      SZ.body,
      140
    )
  );
  arr.push(
    bodyPara(
      `१. यस कम्पनीको मिति ${orDots(p.solvency_as_of_date)} सम्मको वासलात तथा वित्तीय विवरण अनुसार कुल सम्पत्ति रू. ${orDots(p.total_assets)}/– र कुल दायित्व रू. ${orDots(p.total_liabilities)}/– रहेको छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `२. यस कम्पनी उपर कुनै बैंक, वित्तीय संस्था, साहु–महाजन, कर्मचारी वा नेपाल सरकारको कर/राजस्व लगायत कुनै किसिमको तिर्नुपर्ने ऋण तथा दायित्व ${orDots(p.debt_status_text)} ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '३. यदि कम्पनी उपर कुनै दायित्व वा दाबी प्रमाणित भएमा कम्पनी खारेजीको प्रस्ताव पारित भएको मितिले एक (१) वर्षभित्र कम्पनीको सम्पत्तिबाट वा आवश्यक परेमा हामी संचालकहरुले व्यक्तिगत रुपमा समेत शतप्रतिशत चुक्ता गर्न पूर्ण रुपमा सक्षम छौं ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '४. माथि उल्लिखित व्यहोरा ठीक साँचो छ; झुटो ठहरे कम्पनी ऐन, २०६३ तथा प्रचलित नेपाल कानून बमोजिम सहुँला बुझाउँला भनी राजीखुशीसाथ सहीछाप गरी यो शोधक्षमताको घोषणापत्र पेश गरेका छौं ।',
      SZ.body,
      140
    )
  );
  arr.push(para([run('घोषणा गर्ने संचालकहरुको विवरण तथा सहीछापः', SZ.sectionLabel, true)], { after: 40, line: 320 }));

  /* the directors' signatory table (क्र.सं. / नाम / पद / दस्तखत) —
     the template prints the serial as 1. 2. 3. */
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
            cellText('संचालकको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[1], shade: true }),
            cellText('संचालकको पद', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[2], shade: true }),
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
  arr.push(emptyLine(140));
  arr.push(
    para(
      [run(`घोषणा मितिः ${orDots(p.solvency_date)}  |  स्थानः ${orDots(p.contract_place)}`, SZ.sign, true)],
      { align: AlignmentType.CENTER, after: 60, line: 300 }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ६ — लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (दफा १३३/१३४)
   ═══════════════════════════════════════════════════════════════ */
function finalReportChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading(
      "लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (Liquidator's Final Report)",
      '(कम्पनी ऐन, २०६३ को दफा १३३ तथा दफा १३४ बमोजिम तयार गरिएको)',
      false
    )
  );
  arr.push(
    bodyPara(
      `यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)}) को मिति ${orDots(p.egm_date)} को विशेष साधारण सभाको निर्णय अनुसार नियुक्त लिक्विडेटर म ${orDots(p.liquidator_name)} ले कम्पनी ऐन, २०६३ को परिच्छेद १० बमोजिम कम्पनीको खारेजी कार्य सम्पन्न गरी देहाय बमोजिमको अन्तिम प्रतिवेदन पेश गरेको छुः`,
      SZ.body,
      140
    )
  );

  /* the 6-row report table — shaded bold label column per template */
  const rows: [string, string][] = [
    ['१. सार्वजनिक सूचना प्रकाशन विवरण', `मिति ${orDots(p.public_notice_date)} को राष्ट्रिय दैनिक '${orDots(p.newspaper_name)}' पत्रिकामा सूचना प्रकाशित गरिएको; कुनै दाबी/विरोध नपरेको ।`],
    ['२. सम्पत्ति असुली तथा नगद मौज्दात', `कम्पनीको नाममा रहेको चल/अचल सम्पत्ति रू. ${orDots(p.realized_assets)}/– असुल/फर्स्यौट गरिएको ।`],
    ['३. साहु तथा सरकारी दायित्व भुक्तानी', `कर्मचारी, साहु तथा कर दायित्व रू. ${orDots(p.settled_liabilities)}/– पूर्ण रुपमा फर्स्यौट गरिएको ।`],
    ['४. आन्तरिक राजस्व कार्यालय (PAN) स्थिति', `कर कार्यालय ${orDots(p.iro_office_name)} बाट मिति ${orDots(p.tax_clearance_date)} मा कर चुक्ता / PAN खारेजी प्रमाणपत्र प्राप्त भएको ।`],
    ['५. खारेजी खर्च तथा पारिश्रमिक', `लिक्विडेटर तथा लेखापरीक्षण खर्च रू. ${orDots(p.liquidation_expenses)}/– कट्टा गरिएको ।`],
    ['६. शेयरधनीलाई फिर्ता बाँकी रकम', `बाँकी खुद रकम रू. ${orDots(p.surplus_distributed)}/– शेयरधनीहरुलाई दामासाहीले फिर्ता वितरण गरिएको ।`]
  ];
  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: rows.map(
        ([label, text]) =>
          new TableRow({
            cantSplit: true,
            children: [
              cellText(label, SZ.table, { bold: true, width: 34, shade: true }),
              cellText(text, SZ.table, { width: 66 })
            ]
          })
      )
    })
  );
  arr.push(emptyLine(140));
  arr.push(
    bodyPara(
      'उपर्युक्त बमोजिम कम्पनीको सम्पूर्ण कारोबार, सम्पत्ति, दायित्व तथा कर हिसाब फर्स्यौट भइसकेको र कम्पनीको नाममा कुनै चल–अचल सम्पत्ति वा दायित्व बाँकी नरहेकोले कम्पनी ऐन, २०६३ को दफा १३५ बमोजिम कम्पनीको दर्ता किताबबाट नाम कट्टा गरी कम्पनी खारेज गरिदिनुहुन प्रमाणित गर्दछु ।',
      SZ.body,
      160
    )
  );
  arr.push(
    signPair(
      {
        head: 'कम्पनीको तर्फबाट प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, '(छाप)']
      },
      {
        head: 'प्रतिवेदन पेश गर्ने लिक्विडेटर,',
        lines: [`नामः ${orDots(p.liquidator_name)}`, `ठेगानाः ${orDots(p.liquidator_address)}`, `मितिः ${orDots(p.final_report_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ७ — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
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
      [run('विषयः कम्पनी खारेजी / दर्ता खारेजी (Company Liquidation / De-registration) गरी दर्ता किताबबाट नाम कट्टा गरिपाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा मिति ${orDots(p.company_reg_date)} मा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} (ठेगानाः ${orDots(p.registered_address)}) को ${orDots(p.liquidation_reason)} भएकोले मिति ${orDots(p.egm_date)} को विशेष साधारण सभाको निर्णय तथा कम्पनी ऐन, २०६३ को ${orDots(p.applicable_section)} बमोजिम कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) गर्नुपर्ने भएको छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `कम्पनीको सम्पूर्ण हिसाबकिताब फर्स्यौट भई आन्तरिक राजस्व कार्यालय ${orDots(p.iro_office_name)} बाट मिति ${orDots(p.tax_clearance_date)} मा खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र समेत प्राप्त भइसकेकोले आवश्यक सम्पूर्ण कागजातहरु यसै निवेदन साथ CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको छ । नियमानुसार लाग्ने खारेजी दस्तुर बुझाउन तयार रहेकोले कम्पनीको दर्ता खारेज गरी दर्ता किताबबाट नाम कट्टा गरिदिनुहुन सादर अनुरोध गर्दछु ।`,
      SZ.body,
      120
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. संचालक समितिको बैठक आह्वान, कम्पनी खारेजी तथा लिक्विडेटर नियुक्ति सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. कम्पनी खारेजी सम्बन्धी विशेष साधारण सभाको निर्णय (माइन्युट) – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. कम्पनी ऐन, २०६३ को दफा १२७ बमोजिम संचालकहरुको शोधक्षमताको घोषणापत्र – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('४. लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन तथा अन्तिम लेखापरीक्षण प्रतिवेदन (वासलात/नाफा नोक्सान) – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('५. आन्तरिक राजस्व कार्यालयबाट जारी कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा पत्रिका सूचना – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('६. निवेदक/संचालक तथा लिक्विडेटरको नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 160, line: 320 }));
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
   Page builder ८ — आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन
   ═══════════════════════════════════════════════════════════════ */
function iroApplicationChildren(p: LiquidationPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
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
      [run('विषयः कम्पनी खारेजी (Liquidation) प्रयोजनको लागि कर चुक्ता प्रमाणपत्र (Tax Clearance) तथा स्थायी लेखा नं. (PAN) खारेज गरिपाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)}, ठेगानाः ${orDots(p.registered_address)}) को मिति ${orDots(p.egm_date)} को विशेष साधारण सभाको निर्णय अनुसार कम्पनी खारेजी / दर्ता खारेजी (Liquidation / De-registration) गर्ने निर्णय भएको छ । कम्पनीको सुरु दर्ता मिति ${orDots(p.company_reg_date)} देखि खारेजी मिति ${orDots(p.egm_date)} सम्मको सम्पूर्ण आय विवरण (Income Tax Return), मूल्य अभिवृद्धि कर (VAT) तथा अग्रिम कर कट्टी (TDS) विवरण दाखिला गरी तिर्नुपर्ने सम्पूर्ण कर राजस्व चुक्ता गरिसकिएकोले कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा पेश गर्नको लागि खारेजी प्रयोजनको कर चुक्ता प्रमाणपत्र (Tax Clearance Certificate) प्रदान गरी स्थायी लेखा नं. (PAN) खारेज गरिदिनुहुन सादर निवेदन गर्दछु ।`,
      SZ.body,
      120
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. कम्पनी खारेजी सम्बन्धी संचालक समिति, लिक्विडेटर नियुक्ति तथा विशेष साधारण सभाको माइन्युट – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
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

/* ── suggested download filename ─────────────────────────────── */
export function liquidationFileName(p: LiquidationPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.company_name) || 'Company';
  return `Liquidation_Deregistration_Pack_${who}.docx`;
}

/* ── payload → .docx bytes — the eight CAMIS documents ───────── */
export async function buildLiquidationDocx(payload: LiquidationPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* the eight documents, page for page like the template */
  children.push(...boardCallChildren(payload, false));
  children.push(...boardMinuteChildren(payload, true));
  children.push(...liquidatorMinuteChildren(payload, true));
  children.push(...egmMinuteChildren(payload, true));
  children.push(...solvencyChildren(payload, true));
  children.push(...finalReportChildren(payload, true));
  children.push(...camisApplicationChildren(payload, true));
  children.push(...iroApplicationChildren(payload, true));

  const docTitle = `कम्पनी खारेजी / दर्ता खारेजी प्याक — ${s(payload.company_name) || 'कम्पनी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description:
      'eKagajSetu — Liquidation / De-registration pack (संचालक समितिको बैठक आह्वान + संचालक समितिको बैठकको निर्णय (माइन्युट) + लिक्विडेटर नियुक्ति माइन्युट (दफा १२८) + विशेष साधारण सभाको निर्णय (माइन्युट) + शोधक्षमताको घोषणापत्र (दफा १२७) + लिक्विडेटरको अन्तिम खारेजी प्रतिवेदन (दफा १३३/१३४) + कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र + आन्तरिक राजस्व कार्यालय (PAN खारेजी / कर चुक्ता) निवेदन) auto-generated document pack',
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
