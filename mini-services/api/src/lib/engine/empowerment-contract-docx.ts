/* ═══════════════════════════════════════════════════════════════
   Empowerment Contract (सशक्तिकरण करारनामा) — dedicated DOCX
   renderer.

   Builds the official empowerment contract suite exactly per the
   uploaded dynamic template
   (Empowerment_Contract_Dynamic_Template_v2.docx) — four documents,
   each on its own A4 page:

     Page 1 — सशक्तिकरण करारनामा (Empowerment Contract — क्षमता
                विकास, सीप हस्तान्तरण, आर्थिक/सामाजिक सशक्तिकरण
                एवं सहकार्य सम्झौता): centered underlined heading,
                double rule, the करार नं./मिति/स्थान line, the
                opening paragraph, the structured पहिलो पक्ष /
                दोस्रो पक्ष / करार अवधि तथा स्थान party table, the
                करारका मुख्य शर्तहरु १.–५. clauses, the two-column
                signature/stamp blocks and the साक्षीहरु block.
     Page 2 — सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम
                (Empowerment Program Enrollment & Consent Form):
                कार्यक्रम / करार सन्दर्भ line, the participant
                details table (name, address, ID, phone/email,
                guardian, scope & goal), the मञ्जुरी तथा
                कबुलियतनामा consent declaration block and the
                participant / organizer signature pair.
     Page 3 — सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता
                प्रमाणिकरण (Empowerment Progress Report &
                Milestone / Completion Certificate): करार नं. /
                मूल्यांकन मिति / अवस्था line, the 4-row milestone
                evaluation table (सीप / स्रोत / प्रभाव / अनुपालन),
                the प्रमाणिकरण certification block and the
                participant / certifying-officer signature pair.
     Page 4 — सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति
                पत्र (Empowerment Contract Amendment / Termination
                & Settlement Agreement): opening paragraph, the
                अवस्था / फर्स्यौट / बाँकी दाबी clauses १.–३. and
                the two-party signature/stamp pair.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings + double horizontal rules
   • Shaded bold table labels; template text & placeholders
     substituted verbatim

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

/* half-point sizes lifted from the uploaded empowerment template */
const SZ = {
  heading: 29,     /* 14.5pt — centered underlined document heading */
  headingSub: 19,  /* 9.5pt   — centered purpose sub-line */
  dateLine: 21,    /* 10.5pt  — करार नं. / मिति / स्थान centered line */
  body: 21,        /* 10.5pt  — justified paragraphs */
  sectionLabel: 21,/* 10.5pt  — bold section captions */
  table: 19,       /* 9.5pt   — label/value + milestone tables */
  sign: 19         /* 9.5pt   — signature / witness blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface EmpowermentPayload {
  /* contract & program metadata */
  contract_no: string;        /* करार नं. */
  contract_date: string;      /* करार मिति */
  contract_place: string;     /* करार स्थान */
  program_name: string;       /* कार्यक्रम / परियोजनाको नाम */
  /* first party — सशक्तिकरण प्रदायक */
  party1_name: string;
  party1_address: string;
  party1_rep: string;
  party1_role: string;
  party1_id: string;
  party1_phone: string;
  /* second party — सशक्तिकरण प्राप्तकर्ता / सहभागी */
  party2_name: string;
  party2_address: string;
  party2_id: string;
  party2_phone: string;
  party2_email: string;
  guardian_name: string;
  guardian_phone: string;
  /* scope, terms, duration & witnesses */
  empowerment_scope: string;
  participant_goal: string;
  support_package: string;
  financial_terms: string;
  start_date: string;
  end_date: string;
  duration: string;
  worksite_address: string;
  notice_days: string;
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* progress report, completion & settlement */
  review_date: string;
  milestone_status: string;
  skill_outcome: string;
  resource_outcome: string;
  impact_outcome: string;
  compliance_outcome: string;
  settlement_date: string;
  settlement_status: string;
  settlement_details: string;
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

/* ── table plumbing ───────────────────────────────────────────── */
const thin = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_THIN = { top: thin, bottom: thin, left: thin, right: thin };
const ALL_NONE = { top: none, bottom: none, left: none, right: none };

const CELL_MARGINS = { top: 36, bottom: 36, left: 56, right: 56 };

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
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; shade?: boolean } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: 0, line: 260 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span, shade: opts.shade }
  );

/* ── bordered label/value table (participant details etc.) ────── */
function labelValueTable(rows: [string, string][]): Table {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      ([label, value]) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(label, SZ.table, { bold: true, width: 38, shade: true }),
            cellText(value, SZ.table, { width: 62 })
          ]
        })
    )
  });
}

/* ── bordered party-block table: shaded label cell + multi-line
       value cell (the template's पहिलो पक्ष / दोस्रो पक्ष /
       करार अवधि rows) ─────────────────────────────────────────── */
function blockTable(rows: [string, string[]][]): Table {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      ([label, lines]) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(label, SZ.table, { bold: true, width: 26, shade: true }),
            cell(
              lines.map((l, i) =>
                para([run(l, SZ.table)], { after: i === lines.length - 1 ? 0 : 24, line: 280 })
              ),
              { width: 74, vAlign: VerticalAlignTable.CENTER }
            )
          ]
        })
    )
  });
}

/* ── the 4-row milestone evaluation table (3 columns + header) ── */
function milestoneTable(rows: [string, string, string][]): Table {
  const header = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 10, shade: true }),
      cellText('सशक्तिकरण क्रियाकलाप / सूचक', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 46, shade: true }),
      cellText('प्राप्त उपलब्धि / अवस्था', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 44, shade: true })
    ]
  });
  const dataRows = rows.map(
    ([no, activity, outcome]) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(no, SZ.table, { align: AlignmentType.CENTER, width: 10 }),
          cellText(activity, SZ.table, { width: 46 }),
          cellText(outcome, SZ.table, { width: 44 })
        ]
      })
  );
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [header, ...dataRows]
  });
}

/* ── centered document heading (bold + underlined + sub-line)
       followed by the template's double horizontal rule ───────── */
function centeredHeading(main: string, sub: string, pageBreakBefore: boolean): Paragraph[] {
  return [
    para([run(main, SZ.heading, true, true)], { align: AlignmentType.CENTER, pageBreakBefore, before: pageBreakBefore ? 0 : 60, after: 20, line: 340 }),
    para([run(sub, SZ.headingSub, true)], { align: AlignmentType.CENTER, after: 40, line: 280 }),
    /* the double horizontal rule under the heading */
    new Paragraph({
      spacing: { before: 0, after: 140 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
      children: [run('', SZ.headingSub)]
    })
  ];
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 120): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 340 });

/* ── clause paragraph: bold lead (१. उद्देश्य तथा दायराः) + text ── */
const clausePara = (lead: string, text: string, after = 60): Paragraph =>
  para([run(lead, SZ.body, true), run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 340 });

/* ── the two-column signature pair (borderless, template style) ── */
function signPair(
  left: { head: string; lines: string[] },
  right: { head: string; lines: string[] }
): Table {
  const side = (b: { head: string; lines: string[] }): TableCell =>
    cell(
      [
        para([run(b.head, SZ.sign, true)], { after: 40, line: 300 }),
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

/* ═══════════════════════════════════════════════════════════════
   Page 1 — सशक्तिकरण करारनामा (Empowerment Contract)
   ═══════════════════════════════════════════════════════════════ */
function contractChildren(p: EmpowermentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'सशक्तिकरण करारनामा',
      '(Empowerment Contract — क्षमता विकास, सीप हस्तान्तरण, आर्थिक/सामाजिक सशक्तिकरण एवं सहकार्य सम्झौता)',
      pageBreakBefore
    )
  );

  /* करार नं. / मिति / स्थान line */
  arr.push(
    para(
      [run(`करार नं.ः ${orDots(p.contract_no)}  |  मितिः ${orDots(p.contract_date)}  |  स्थानः ${orDots(p.contract_place)}`, SZ.dateLine, true)],
      { align: AlignmentType.CENTER, after: 140, line: 320 }
    )
  );

  /* opening paragraph */
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.contract_date)} गते का दिन ${orDots(p.contract_place)} मा देहाय बमोजिमका दुई पक्षहरुबीच ${orDots(p.empowerment_scope)} सम्बन्धी क्षमता अभिवृद्धि, सीप तालिम, स्रोत/पहुँच विस्तार वा सशक्तिकरण कार्यक्रम सञ्चालन गर्न यो सशक्तिकरण करारनामा (Empowerment Contract) गरिएको छः`
    )
  );

  /* the structured party / term table */
  arr.push(
    blockTable([
      [
        'पहिलो पक्ष\n(सशक्तिकरण प्रदायक)',
        [
          `नाम / संस्थाः ${orDots(p.party1_name)}  |  ठेगानाः ${orDots(p.party1_address)}`,
          `प्रतिनिधि / पदः ${orDots(p.party1_rep)} (${orDots(p.party1_role)})`,
          `दर्ता/PAN/ना.प्र.नं.ः ${orDots(p.party1_id)}  |  सम्पर्कः ${orDots(p.party1_phone)}`
        ]
      ],
      [
        'दोस्रो पक्ष\n(सशक्तिकरण प्राप्तकर्ता)',
        [
          `नाम / समूहः ${orDots(p.party2_name)}  |  ठेगानाः ${orDots(p.party2_address)}`,
          `ना.प्र.नं. / दर्ता नं.ः ${orDots(p.party2_id)}  |  सम्पर्कः ${orDots(p.party2_phone)}`,
          `कार्यक्रम / क्षेत्रः ${orDots(p.empowerment_scope)}`
        ]
      ],
      [
        'करार अवधि तथा स्थान',
        [
          `सुरु मितिः ${orDots(p.start_date)}  |  समाप्ति मितिः ${orDots(p.end_date)}  |  अवधिः ${orDots(p.duration)}`,
          `कार्यस्थलः ${orDots(p.worksite_address)}`
        ]
      ]
    ])
  );
  arr.push(emptyLine(100));

  /* करारका मुख्य शर्तहरु */
  arr.push(para([run('करारका मुख्य शर्तहरुः', SZ.sectionLabel, true)], { after: 60 }));
  arr.push(
    clausePara(
      '१. उद्देश्य तथा दायराः ',
      `दोस्रो पक्षको ${orDots(p.empowerment_scope)} सम्बन्धी क्षमता, सीप र आत्मनिर्भरता बढाउन पहिलो पक्षले ${orDots(p.support_package)} उपलब्ध गराउने र दोस्रो पक्षले सो अवसरको सदुपयोग गर्नेछ ।`
    )
  );
  arr.push(clausePara('२. आर्थिक / स्रोत सहयोग तथा भुक्तानीः ', orDots(p.financial_terms)));
  arr.push(
    clausePara(
      '३. गोपनीयता, नैतिकता तथा सुरक्षाः ',
      'दुवै पक्षले आदानप्रदान हुने सूचना गोप्य राख्ने, भेदभाव/शोषण नगर्ने र प्रचलित नेपाल कानूनको पालना गर्नेछन् ।'
    )
  );
  arr.push(
    clausePara(
      '४. अनुगमन तथा समाप्तिः ',
      `अवधि (${orDots(p.start_date)} देखि ${orDots(p.end_date)}) भित्र प्रगति समीक्षा गरिनेछ । शर्त उल्लंघन भएमा ${orDots(p.notice_days)} दिनको लिखित सूचना दिई करार संशोधन वा अन्त्य गर्न सकिनेछ ।`
    )
  );
  arr.push(
    clausePara(
      '५. विवाद समाधानः ',
      'आपसी छलफल र मेलमिलापबाट विवाद समाधान गरिनेछ; नभए प्रचलित नेपाल कानून बमोजिम हुनेछ ।',
      200
    )
  );

  /* two-column signature/stamp blocks */
  arr.push(
    signPair(
      {
        head: 'पहिलो पक्षको सहीछापः',
        lines: [`नामः ${orDots(p.party1_rep)}`, `${orDots(p.party1_name)} (छाप)`]
      },
      {
        head: 'दोस्रो पक्षको सहीछापः',
        lines: [`नामः ${orDots(p.party2_name)}`, `मितिः ${orDots(p.contract_date)}`]
      }
    )
  );
  arr.push(emptyLine(160));

  /* साक्षीहरु block */
  const witness = (head: string, name: string, address: string): TableCell =>
    cell(
      [
        para([run(head, SZ.sign, true)], { after: 60, line: 300 }),
        para([run(`नामः ${orDots(name)}`, SZ.sign, true)], { after: 20, line: 300 }),
        para([run(`ठेगानाः ${orDots(address)}`, SZ.sign, true)], { after: 60, line: 300 }),
        para([run('दस्तखतः ..............................', SZ.sign, true)], { after: 20, line: 300 })
      ],
      { width: 50, vAlign: VerticalAlignTable.BOTTOM }
    );
  arr.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_NONE,
      rows: [
        new TableRow({
          children: [
            witness('साक्षी (१)ः', p.witness_1_name, p.witness_1_address),
            witness('साक्षी (२)ः', p.witness_2_name, p.witness_2_address)
          ]
        })
      ]
    })
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 2 — सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम
   ═══════════════════════════════════════════════════════════════ */
function consentFormChildren(p: EmpowermentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'सशक्तिकरण कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम',
      '(Empowerment Program Enrollment & Consent Form)',
      pageBreakBefore
    )
  );

  /* कार्यक्रम / करार सन्दर्भ line */
  arr.push(
    para(
      [run(`कार्यक्रम / परियोजनाको नामः ${orDots(p.program_name)}  |  करार सन्दर्भ नं.ः ${orDots(p.contract_no)}`, SZ.dateLine, true)],
      { align: AlignmentType.CENTER, after: 140, line: 320 }
    )
  );

  /* participant details table */
  arr.push(
    labelValueTable([
      ['सहभागी / प्राप्तकर्ताको पूरा नाम', orDots(p.party2_name)],
      ['स्थायी तथा अस्थायी ठेगाना', `${orDots(p.party2_address)}  |  कार्यस्थलः ${orDots(p.worksite_address)}`],
      ['ना.प्र.नं. / पहिचान पत्र नं.', orDots(p.party2_id)],
      ['सम्पर्क फोन / इमेल', `${orDots(p.party2_phone)}  |  ${orDots(p.party2_email)}`],
      ['संरक्षक / आपत्कालीन सम्पर्क', `${orDots(p.guardian_name)} (${orDots(p.guardian_phone)})`],
      ['सशक्तिकरण क्षेत्र र अपेक्षा', `${orDots(p.empowerment_scope)} — ${orDots(p.participant_goal)}`]
    ])
  );
  arr.push(emptyLine(120));

  /* मञ्जुरी तथा कबुलियतनामा consent declaration block */
  arr.push(
    para([run('मञ्जुरी तथा कबुलियतनामाः', SZ.sectionLabel, true, true)], { after: 80 })
  );
  arr.push(
    bodyPara(
      `म ${orDots(p.party2_name)} यस ${orDots(p.program_name)} अन्तर्गतको सशक्तिकरण करारनामाका सम्पूर्ण शर्त, तालिम/स्रोत उपयोग नियम तथा आचारसंहिता पूर्ण रुपमा बुझी राजीखुशीले सहभागी हुन मञ्जुर गर्दछु । प्रदान गरिएको सामग्री, तालिम वा सहयोगको सही सदुपयोग गर्ने र कार्यक्रमको प्रगति अनुगमनमा सत्यतथ्य विवरण उपलब्ध गराउने प्रतिबद्धता व्यक्त गर्दछु ।`,
      200
    )
  );

  /* participant / organizer signature pair */
  arr.push(
    signPair(
      {
        head: 'सहभागी / प्राप्तकर्ताको दस्तखतः',
        lines: [`नामः ${orDots(p.party2_name)}`, `मितिः ${orDots(p.contract_date)}`]
      },
      {
        head: 'आयोजक / प्रदायक संस्थाको तर्फबाटः',
        lines: [`नामः ${orDots(p.party1_rep)}`, `${orDots(p.party1_name)} (छाप)`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 3 — सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण
   ═══════════════════════════════════════════════════════════════ */
function progressReportChildren(p: EmpowermentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'सशक्तिकरण प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण',
      '(Empowerment Progress Report & Milestone / Completion Certificate)',
      pageBreakBefore
    )
  );

  /* करार नं. / मूल्यांकन मिति / अवस्था line */
  arr.push(
    para(
      [run(`करार नं.ः ${orDots(p.contract_no)}  |  मूल्यांकन मितिः ${orDots(p.review_date)}  |  अवस्थाः ${orDots(p.milestone_status)}`, SZ.dateLine, true)],
      { align: AlignmentType.CENTER, after: 140, line: 320 }
    )
  );

  /* the 4-row milestone evaluation table */
  arr.push(
    milestoneTable([
      ['१', 'सीप विकास / तालिम तथा ज्ञान हस्तान्तरण', orDots(p.skill_outcome)],
      ['२', 'आर्थिक / स्रोत / उपकरण वा पहुँच सहयोग उपयोग', orDots(p.resource_outcome)],
      ['३', 'आत्मनिर्भरता / आयआर्जन वा नेतृत्व क्षमता सुधार', orDots(p.impact_outcome)],
      ['४', 'अभिलेख, प्रतिवेदन तथा अनुपालन अवस्था', orDots(p.compliance_outcome)]
    ])
  );
  arr.push(emptyLine(120));

  /* प्रमाणिकरण certification block */
  arr.push(para([run('प्रमाणिकरणः', SZ.sectionLabel, true, true)], { after: 80 }));
  arr.push(
    bodyPara(
      `उपर्युक्त करार नं. ${orDots(p.contract_no)} बमोजिम ${orDots(p.party2_name)} संग सम्पन्न गरिएको सशक्तिकरण कार्यक्रमको मूल्यांकन/समीक्षा मिति ${orDots(p.review_date)} मा गरि विवरण सत्य र दुरुस्त रहेको प्रमाणित गरिन्छ ।`,
      200
    )
  );

  /* participant / certifying officer signature pair */
  arr.push(
    signPair(
      {
        head: 'प्राप्तकर्ता / सहभागीको सहीछापः',
        lines: [`नामः ${orDots(p.party2_name)}`]
      },
      {
        head: 'प्रमाणित गर्ने अधिकारीः',
        lines: [`नामः ${orDots(p.party1_rep)}`, `पदः ${orDots(p.party1_role)} (${orDots(p.party1_name)})`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 4 — सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र
   ═══════════════════════════════════════════════════════════════ */
function settlementChildren(p: EmpowermentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'सशक्तिकरण करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र',
      '(Empowerment Contract Amendment / Termination & Settlement Agreement)',
      pageBreakBefore
    )
  );

  /* opening paragraph */
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.settlement_date)} गते का दिन करार नं. ${orDots(p.contract_no)} (मितिः ${orDots(p.contract_date)}) बमोजिम सम्पन्न सशक्तिकरण करारनामाको सम्बन्धमा पहिलो पक्ष ${orDots(p.party1_name)} र दोस्रो पक्ष ${orDots(p.party2_name)} बीच देहाय बमोजिमको सहमति भई आपसी फर्स्यौट गरिएको छः`
    )
  );

  /* settlement clauses */
  arr.push(
    clausePara(
      '१. करारको अवस्थाः ',
      `करार अवधि (${orDots(p.start_date)} देखि ${orDots(p.end_date)}) ${orDots(p.settlement_status)} भएको छ ।`
    )
  );
  arr.push(clausePara('२. आर्थिक / सामग्री फर्स्यौटः ', orDots(p.settlement_details)));
  arr.push(
    clausePara(
      '३. बाँकी दाबी नरहनेः ',
      'उल्लिखित शर्त तथा फर्स्यौट बमोजिम दुवै पक्षबीच करार सम्बन्धी कुनै बाँकी हिसाब, दायित्व वा दाबी नरहने गरी यो सहमति पत्रमा सहीछाप गरियो ।',
      200
    )
  );

  /* two-column signature/stamp blocks */
  arr.push(
    signPair(
      {
        head: 'पहिलो पक्षको सहीछापः',
        lines: [`नामः ${orDots(p.party1_rep)}`, `${orDots(p.party1_name)} (छाप)`]
      },
      {
        head: 'दोस्रो पक्षको सहीछापः',
        lines: [`नामः ${orDots(p.party2_name)}`, `मितिः ${orDots(p.settlement_date)}`]
      }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function empowermentFileName(p: EmpowermentPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.party2_name) || ascii(p.party1_name) || 'Participant';
  return `Empowerment_Contract_Pack_${who}.docx`;
}

/* ── payload → .docx bytes (four pages, template order) ──────── */
export async function buildEmpowermentDocx(payload: EmpowermentPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];
  children.push(...contractChildren(payload, false));
  children.push(...consentFormChildren(payload, true));
  children.push(...progressReportChildren(payload, true));
  children.push(...settlementChildren(payload, true));

  const docTitle = `सशक्तिकरण करारनामा प्याक — ${s(payload.party1_name) || 'प्रदायक'} / ${s(payload.party2_name) || 'सहभागी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description: 'eKagajSetu — Empowerment Contract pack (सशक्तिकरण करारनामा + सहभागिता तथा मञ्जुरीनामा फारम + प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण + संशोधन/समाप्ति तथा फर्स्यौट सहमति पत्र) auto-generated document pack',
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
