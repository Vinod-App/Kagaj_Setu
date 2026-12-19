/* ═══════════════════════════════════════════════════════════════
   Employment Contract (रोजगार सम्झौता) — dedicated DOCX renderer.

   Builds the official 4-page Employment Contract suite exactly per
   the uploaded dynamic template
   (Employment_Contract_Pack_Dynamic_Template.docx):

     Page 1 — नियुक्ति पत्र (Appointment Letter): centered company
                letterhead (name 15pt bold / registered office /
                reg-no | PAN | contact) with the double horizontal
                rule, the पत्र संख्या / चलानी नं. / मिति reference
                line, the श्री employee address block, the centered
                underlined विषय line, the महोदय body paragraphs,
                the 5-row appointment summary table (पद तथा तह /
                नियुक्ति प्रकार तथा परीक्षणकाल / कार्यस्थल / मासिक
                पारिश्रमिक तथा सुविधा / दशैं खर्च–संचय कोष–SSF) and
                the two-column employee / employer signature blocks.
     Page 2 — रोजगार करारनामा (Employment Contract) — नेपालको श्रम
                ऐन, २०७४ को दफा ११ तथा श्रम नियमावली, २०७५ बमोजिम:
                centered underlined heading + double rule, the
                करार नं. / मिति / स्थान line, the opening paragraph,
                the प्रथम पक्ष (रोजगारदाता) / दोस्रो पक्ष (कर्मचारी)
                party table, the करारका शर्त तथा व्यवस्थाहरु clauses
                १.–७., the साक्षीहरु line and the two-column
                signature/stamp pair.
     Page 3 — कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता
                कबुलियतनामा (NDA): letterhead + double rule again,
                the centered heading, the 8-row Joining KYC table
                (name & DOB / addresses / cit-PAN-SSF / parents &
                spouse / education & experience / bank / emergency
                contact / joining date & time), the गोपनीयता तथा
                आचारसंहिता कबुलियतनामा declaration block and the
                employee-thumbprint / HR-certification signature
                pair.
     Page 4 — परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र र अनुभव तथा
                कार्यमुक्ति प्रमाणपत्र: खण्ड (क) Confirmation Letter
                with the employee / authorized-signatory pair and
                खण्ड (ख) Experience & Relieving Letter with the
                विषय line, the service-certification paragraph and
                the company-stamp / certifying-officer block.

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

/* half-point sizes lifted from the uploaded employment template */
const SZ = {
  letterheadName: 30, /* 15pt   — company name (centered bold) */
  letterheadAddr: 20, /* 10pt   — registered office line */
  letterheadReg: 19,  /* 9.5pt  — reg no. | PAN | contact line */
  refLine: 20,        /* 10pt   — पत्र संख्या / चलानी / मिति (right bold) */
  addressee: 22,      /* 11pt   — श्री {{employee_name}}, (bold) */
  addrLine: 21,       /* 10.5pt — ठेगानाः line */
  citLine: 20,        /* 10pt   — ना.प्र.नं. | सम्पर्क line */
  subject: 24,        /* 12pt   — विषय line (centered bold underline) */
  headingBig: 29,     /* 14.5pt — रोजगार करारनामा heading */
  headingMid: 25,     /* 12.5pt — Joining KYC heading */
  heading: 24,        /* 12pt   — विषय / खण्ड headings */
  headingSub: 19,     /* 9.5pt  — (श्रम ऐन …) sub-line + करार नं. line */
  metaLine: 19,       /* 9.5pt  — करार नं. / मिति / स्थान centered line */
  body: 21,           /* 10.5pt — appointment letter body */
  body10: 20,         /* 10pt   — contract / certificate body */
  sectionLabel: 20,   /* 10pt   — करारका शर्त … caption (bold underline) */
  clause: 18,         /* 9pt    — करार clauses १.–७. */
  witness: 18,        /* 9pt    — साक्षीहरु line (bold) */
  table: 18,          /* 9pt    — tables */
  sign: 19            /* 9.5pt  — signature blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface EmploymentPayload {
  /* company, letterhead & contract metadata */
  company_name: string;       /* कम्पनीको नाम (letterhead) */
  company_address: string;    /* रजिष्टर्ड कार्यालय */
  reg_number: string;         /* कम्पनी दर्ता नं. */
  pan_number: string;         /* स्थायी लेखा नं. (PAN) */
  company_phone: string;      /* सम्पर्क */
  fiscal_year: string;        /* पत्र संख्या (आ.व.) */
  dispatch_no: string;        /* चलानी नं. */
  issue_date: string;         /* मिति (नियुक्ति पत्र) */
  contract_no: string;        /* करार नं. */
  contract_date: string;      /* करार मिति */
  contract_place: string;     /* करार स्थान */
  employer_rep: string;       /* रोजगारदाता प्रतिनिधि */
  employer_role: string;      /* प्रतिनिधिको पद */
  /* employee personal, identification, bank & emergency (Joining KYC) */
  employee_name: string;      /* कर्मचारीको नाम */
  employee_guardian: string;  /* बाबु / पतिको नाम */
  employee_spouse: string;    /* पति / पत्नी वा अन्य */
  employee_dob: string;       /* जन्म मिति */
  employee_address: string;   /* स्थायी ठेगाना */
  employee_temp_address: string; /* हालको ठेगाना */
  employee_cit_no: string;    /* नागरिकता नं. */
  employee_pan: string;       /* कर्मचारीको PAN */
  employee_ssf: string;       /* SSF नं. */
  employee_phone: string;     /* सम्पर्क */
  employee_education: string; /* शैक्षिक योग्यता */
  employee_experience: string;/* अनुभव */
  bank_name: string;          /* बैंक */
  bank_account_no: string;    /* खाता नं. */
  emergency_contact_name: string; /* आपत्कालीन सम्पर्क व्यक्ति */
  emergency_relation: string;    /* नाता */
  emergency_phone: string;       /* आपत्कालीन सम्पर्क फोन */
  /* role, terms, compensation, schedule & witnesses */
  job_title: string;          /* पद */
  job_level: string;          /* तह */
  department: string;         /* विभाग */
  employment_type: string;    /* रोजगारीको किसिम */
  contract_duration: string;  /* करार अवधि */
  probation_period: string;   /* परीक्षणकाल */
  joining_date: string;       /* कार्यभार सम्हालेको मिति */
  work_location: string;      /* कार्यस्थल */
  job_duties: string;         /* मुख्य जिम्मेवारी */
  daily_hours: string;        /* दैनिक कार्यसमय */
  weekly_hours: string;       /* साप्ताहिक कार्यसमय */
  weekly_off: string;         /* साप्ताहिक बिदा */
  basic_salary: string;       /* आधारभूत तलब */
  allowances: string;         /* भत्ता */
  gross_salary: string;       /* जम्मा तलब */
  benefits_summary: string;   /* दशैं खर्च / संचय कोष / SSF */
  notice_days: string;        /* सूचना अवधि */
  witness_1_name: string;     /* साक्षी १ */
  witness_1_address: string;
  witness_2_name: string;     /* साक्षी २ */
  witness_2_address: string;
  /* confirmation & experience / relieving */
  confirmation_date: string;  /* सेवा निरन्तरता मिति */
  relieving_date: string;     /* कार्यमुक्ति मिति */
  conduct_remark: string;     /* आचरण / कार्यसम्पादन टिप्पणी */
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

/* ── bordered label/value table (appointment summary rows) ────── */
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

/* ── bordered block table: shaded label cell + multi-line value
       cell (the party table & the 8-row Joining KYC table) ─────── */
function blockTable(rows: [string, string[]][], labelWidth = 26): Table {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      ([label, lines]) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(label, SZ.table, { bold: true, width: labelWidth, shade: true }),
            cell(
              lines.map((l, i) =>
                para([run(l, SZ.table)], { after: i === lines.length - 1 ? 0 : 24, line: 280 })
              ),
              { width: 100 - labelWidth, vAlign: VerticalAlignTable.CENTER }
            )
          ]
        })
    )
  });
}

/* ── the company letterhead (name / office / reg-PAN-phone) with
       the template's double horizontal rule ────────────────────── */
function letterhead(p: EmploymentPayload, pageBreakBefore: boolean): Paragraph[] {
  return [
    para([run(orDots(p.company_name), SZ.letterheadName, true)], { align: AlignmentType.CENTER, pageBreakBefore, after: 20, line: 320 }),
    para([run(`रजिष्टर्ड कार्यालयः ${orDots(p.company_address)}`, SZ.letterheadAddr, true)], { align: AlignmentType.CENTER, after: 20, line: 280 }),
    para(
      [run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)}  |  स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)}  |  सम्पर्कः ${orDots(p.company_phone)}`, SZ.letterheadReg)],
      { align: AlignmentType.CENTER, after: 0, line: 280 }
    ),
    /* the double horizontal rule under the letterhead */
    new Paragraph({
      spacing: { before: 40, after: 140 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
      children: [run('', SZ.letterheadReg)]
    })
  ];
}

/* ── centered document heading (bold + underlined) + optional
       sub-line + the template's double horizontal rule ─────────── */
function centeredHeading(
  main: string,
  sub?: string,
  opts: { pageBreakBefore?: boolean; rule?: boolean; after?: number } = {}
): Paragraph[] {
  const out: Paragraph[] = [
    para([run(main, opts.pageBreakBefore ? SZ.headingBig : SZ.headingBig, true, true)], {
      align: AlignmentType.CENTER,
      pageBreakBefore: opts.pageBreakBefore ?? false,
      before: opts.pageBreakBefore ? 0 : 60,
      after: 20,
      line: 340
    })
  ];
  if (sub) {
    out.push(para([run(sub, SZ.headingSub, true)], { align: AlignmentType.CENTER, after: 30, line: 280 }));
  }
  if (opts.rule !== false) {
    out.push(
      new Paragraph({
        spacing: { before: 0, after: opts.after ?? 140 },
        border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
        children: [run('', SZ.headingSub)]
      })
    );
  }
  return out;
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, size: number = SZ.body, after: number = 120): Paragraph =>
  para([run(text, size)], { align: AlignmentType.JUSTIFIED, after, line: 340 });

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
   Page 1 — नियुक्ति पत्र (Appointment Letter)
   ═══════════════════════════════════════════════════════════════ */
function appointmentChildren(p: EmploymentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));

  /* पत्र संख्या / चलानी नं. / मिति — right-aligned bold */
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.dispatch_no)}  |  मितिः ${orDots(p.issue_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 140, line: 300 }
    )
  );

  /* श्री employee address block */
  arr.push(para([run(`श्री ${orDots(p.employee_name)},`, SZ.addressee, true)], { after: 30, line: 320 }));
  arr.push(para([run(`ठेगानाः ${orDots(p.employee_address)}`, SZ.addrLine)], { after: 30, line: 320 }));
  arr.push(
    para(
      [run(`ना.प्र.नं.ः ${orDots(p.employee_cit_no)}  |  सम्पर्कः ${orDots(p.employee_phone)}`, SZ.citLine)],
      { after: 120, line: 300 }
    )
  );

  /* विषय — centered bold underline */
  arr.push(
    para([run(`विषयः ${orDots(p.job_title)} पदमा नियुक्ति गरिएको बारे ।`, SZ.subject, true, true)], {
      align: AlignmentType.CENTER,
      after: 120,
      line: 320
    })
  );

  /* महोदय + body */
  arr.push(para([run('महोदय,', SZ.body)], { after: 80 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} को रिक्त रहेको ${orDots(p.job_title)} पदमा (विभागः ${orDots(p.department)}, रोजगारीको किसिमः ${orDots(p.employment_type)}) तपाईंलाई श्रम ऐन, २०७४ तथा कम्पनीको प्रचलित कर्मचारी सेवा शर्त नियमावलीको अधीनमा रही मिति ${orDots(p.joining_date)} गते देखि लागू हुने गरी नियुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।`
    )
  );
  arr.push(emptyLine(40));

  /* the 5-row appointment summary table */
  arr.push(
    labelValueTable([
      ['पद तथा तह / विभाग', `${orDots(p.job_title)} (${orDots(p.job_level)}) — ${orDots(p.department)}`],
      ['नियुक्ति प्रकार तथा परीक्षणकाल', `${orDots(p.employment_type)}  |  परीक्षणकालः ${orDots(p.probation_period)}`],
      ['कार्यस्थल (Work Location)', orDots(p.work_location)],
      ['मासिक पारिश्रमिक तथा सुविधा', `आधारभूत तलब रू. ${orDots(p.basic_salary)} + भत्ता रू. ${orDots(p.allowances)} (जम्मा मासिक रू. ${orDots(p.gross_salary)})`],
      ['दशैं खर्च / संचय कोष / SSF', orDots(p.benefits_summary)]
    ])
  );
  arr.push(emptyLine(80));

  /* closing paragraph */
  arr.push(
    bodyPara(
      `तपाईंले मिति ${orDots(p.joining_date)} गते भित्र आवश्यक शैक्षिक योग्यता, नागरिकता, पान (PAN) प्रमाणपत्र तथा निरोगिताको प्रमाणपत्र सहित उपस्थित भई रोजगार करारनामा (Employment Contract) मा सहीछाप गरी कार्यभार सम्हाल्नुहुन अनुरोध छ । सफल कार्यकालको शुभकामना व्यक्त गर्दछौं ।`,
      SZ.body,
      200
    )
  );
  arr.push(emptyLine(60));

  /* employee / employer signature pair */
  arr.push(
    signPair(
      {
        head: 'नियुक्ति बुझिलिने कर्मचारीः',
        lines: [`नामः ${orDots(p.employee_name)}`, `मितिः ${orDots(p.joining_date)}`]
      },
      {
        head: 'कम्पनीको तर्फबाट (रोजगारदाता):',
        lines: [`नामः ${orDots(p.employer_rep)}`, `पदः ${orDots(p.employer_role)} (छाप)`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 2 — रोजगार करारनामा (श्रम ऐन, २०७४ को दफा ११ बमोजिम)
   ═══════════════════════════════════════════════════════════════ */
function contractChildren(p: EmploymentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading('रोजगार करारनामा (Employment Contract)', '(नेपालको श्रम ऐन, २०७४ को दफा ११ तथा श्रम नियमावली, २०७५ बमोजिम तयार गरिएको)', {
      pageBreakBefore
    })
  );

  /* करार नं. / मिति / स्थान line */
  arr.push(
    para(
      [run(`करार नं.ः ${orDots(p.contract_no)}  |  मितिः ${orDots(p.contract_date)}  |  स्थानः ${orDots(p.contract_place)}`, SZ.metaLine, true)],
      { align: AlignmentType.CENTER, after: 140, line: 320 }
    )
  );

  /* opening paragraph */
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.contract_date)} गते का दिन ${orDots(p.contract_place)} मा देहायका रोजगारदाता र श्रमिक/कर्मचारीबीच श्रम ऐन, २०७४ बमोजिम सेवा शर्त, पारिश्रमिक, कामको समय तथा दायित्व निर्धारण गर्न यो रोजगार करारनामा गरिएको छः`,
      SZ.body10
    )
  );
  arr.push(emptyLine(40));

  /* the party table */
  arr.push(
    blockTable([
      [
        'प्रथम पक्ष (रोजगारदाता)',
        [
          `संस्था/कम्पनीः ${orDots(p.company_name)}  |  ठेगानाः ${orDots(p.company_address)}`,
          `दर्ता नं.ः ${orDots(p.reg_number)}  |  PAN: ${orDots(p.pan_number)}  |  प्रतिनिधिः ${orDots(p.employer_rep)} (${orDots(p.employer_role)})`
        ]
      ],
      [
        'दोस्रो पक्ष (कर्मचारी)',
        [
          `नामः ${orDots(p.employee_name)}  |  बाबु/पतिको नामः ${orDots(p.employee_guardian)}`,
          `ठेगानाः ${orDots(p.employee_address)}  |  ना.प्र.नं.ः ${orDots(p.employee_cit_no)}`,
          `PAN: ${orDots(p.employee_pan)}  |  फोनः ${orDots(p.employee_phone)}`
        ]
      ]
    ])
  );
  arr.push(emptyLine(80));

  /* करारका शर्त तथा व्यवस्थाहरु */
  arr.push(para([run('करारका शर्त तथा व्यवस्थाहरुः', SZ.sectionLabel, true, true)], { after: 70 }));
  const clause = (text: string, after = 50): Paragraph =>
    para([run(text, SZ.clause)], { align: AlignmentType.JUSTIFIED, after, line: 300 });
  arr.push(
    clause(
      `१. पद, कार्यविवरण र कार्यस्थलः दोस्रो पक्षले ${orDots(p.job_title)} पदमा रही ${orDots(p.work_location)} मा कार्य सम्पादन गर्नेछ । पद अनुसारको मुख्य जिम्मेवारीः ${orDots(p.job_duties)} ।`
    )
  );
  arr.push(
    clause(
      `२. करार अवधि र परीक्षणकालः यो करार मिति ${orDots(p.joining_date)} देखि लागू हुनेछ (${orDots(p.employment_type)} — अवधिः ${orDots(p.contract_duration)}) । सुरुको ${orDots(p.probation_period)} परीक्षणकाल रहनेछ ।`
    )
  );
  arr.push(
    clause(
      `३. काम गर्ने समय र बिदाः दैनिक ${orDots(p.daily_hours)} घण्टा (साप्ताहिक ${orDots(p.weekly_hours)} घण्टा) काम गर्नुपर्नेछ । साप्ताहिक बिदा ${orDots(p.weekly_off)} रहनेछ र घरबिदा, बिरामी बिदा तथा सार्वजनिक बिदा श्रम ऐन, २०७४ बमोजिम हुनेछ ।`
    )
  );
  arr.push(
    clause(
      `४. पारिश्रमिक, भत्ता र सामाजिक सुरक्षाः मासिक आधारभूत तलब रू. ${orDots(p.basic_salary)}, भत्ता रू. ${orDots(p.allowances)} (जम्मा रू. ${orDots(p.gross_salary)}) प्रत्येक महिना भुक्तानी गरिनेछ । ${orDots(p.benefits_summary)} र आयकर कानून बमोजिम कट्टी हुनेछ ।`
    )
  );
  arr.push(
    clause(
      '५. आचरण, गोपनीयता र नन–कम्पिटः दोस्रो पक्षले कम्पनीको व्यावसायिक सूचना, ग्राहक विवरण र सफ्टवेयर/डाटा गोप्य राख्नेछ । अन्यत्र दोहोरो रोजगारी वा प्रतिस्पर्धी कार्य गर्न पाइने छैन ।'
    )
  );
  arr.push(
    clause(
      `६. करार अन्त्य र सूचना अवधिः राजीनामा दिन वा सेवा अन्त्य गर्न श्रम ऐन, २०७४ को दफा १४४ बमोजिम ${orDots(p.notice_days)} दिनको अग्रिम लिखित सूचना दिनुपर्नेछ ।`
    )
  );
  arr.push(
    clause(
      '७. विवाद समाधानः आपसी छलफलबाट विवाद समाधान नभए प्रचलित श्रम ऐन, २०७४ तथा नेपाल कानून बमोजिम हुनेछ ।',
      100
    )
  );

  /* साक्षीहरु line */
  arr.push(
    para(
      [
        run(
          `साक्षीहरुः (१) ${orDots(p.witness_1_name)} (${orDots(p.witness_1_address)})   |   (२) ${orDots(p.witness_2_name)} (${orDots(p.witness_2_address)})`,
          SZ.witness,
          true
        )
      ],
      { after: 140, line: 300 }
    )
  );

  /* two-column signature/stamp blocks */
  arr.push(
    signPair(
      {
        head: 'प्रथम पक्ष (रोजगारदाता) को सहीछापः',
        lines: [`नामः ${orDots(p.employer_rep)} (${orDots(p.company_name)} - छाप)`]
      },
      {
        head: 'दोस्रो पक्ष (कर्मचारी) को सहीछापः',
        lines: [`नामः ${orDots(p.employee_name)}`, `मितिः ${orDots(p.contract_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 3 — कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा
             गोपनीयता कबुलियतनामा (NDA)
   ═══════════════════════════════════════════════════════════════ */
function kycChildren(p: EmploymentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading('कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA)', undefined, {
      after: 120
    })
  );

  /* the 8-row Joining KYC table */
  arr.push(
    blockTable(
      [
        ['कर्मचारीको पूरा नाम / जन्म मिति', [`${orDots(p.employee_name)}  |  जन्म मितिः ${orDots(p.employee_dob)}`]],
        ['स्थायी तथा हालको ठेगाना', [`स्थायीः ${orDots(p.employee_address)}`, `हालः ${orDots(p.employee_temp_address)}`]],
        [
          'ना.प्र.नं. / PAN नं. / SSF नं.',
          [`ना.प्र.नं.ः ${orDots(p.employee_cit_no)}  |  PAN: ${orDots(p.employee_pan)}  |  SSF: ${orDots(p.employee_ssf)}`]
        ],
        ['बाबु/आमा तथा पति/पत्नीको नाम', [`बाबुः ${orDots(p.employee_guardian)}  |  अन्यः ${orDots(p.employee_spouse)}`]],
        ['शैक्षिक योग्यता तथा अनुभव', [`${orDots(p.employee_education)}  |  अनुभवः ${orDots(p.employee_experience)}`]],
        ['बैंक खाता विवरण (तलब भुक्तानी)', [`बैंकः ${orDots(p.bank_name)}  |  खाता नं.ः ${orDots(p.bank_account_no)}`]],
        ['आपत्कालीन सम्पर्क व्यक्ति', [`${orDots(p.emergency_contact_name)} (${orDots(p.emergency_relation)}) — फोनः ${orDots(p.emergency_phone)}`]],
        ['कार्यभार सम्हालेको मिति र समय', [`मितिः ${orDots(p.joining_date)}  |  समयः बिहान १०:०० बजे`]]
      ],
      32
    )
  );
  arr.push(emptyLine(120));

  /* गोपनीयता तथा आचारसंहिता कबुलियतनामा declaration block */
  arr.push(
    para([run('गोपनीयता तथा आचारसंहिता कबुलियतनामा (Non-Disclosure & Code of Conduct):', SZ.body, true, true)], {
      after: 80
    })
  );
  arr.push(
    bodyPara(
      `म ${orDots(p.employee_name)} यस ${orDots(p.company_name)} मा ${orDots(p.job_title)} पदमा कार्यरत रहँदा तथा सेवाबाट अलग भएपछि समेत कम्पनीको गोप्य सूचना, ग्राहक सूची, वित्तीय विवरण, पासवर्ड, सफ्टवेयर कोड तथा बौद्धिक सम्पत्ति तेस्रो पक्षलाई नदिने र दुरुपयोग नगर्ने कबुल गर्दछु । माथि उल्लिखित व्यक्तिगत विवरण सत्य र दुरुस्त छन्; झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गरिदिएँ ।`,
      SZ.body10,
      160
    )
  );

  /* employee thumbprint / HR certification pair */
  arr.push(
    signPair(
      {
        head: 'कर्मचारीको सहीछाप (दायाँ/बायाँ औंठा छाप सहित):',
        lines: [`नामः ${orDots(p.employee_name)}`, `मितिः ${orDots(p.joining_date)}`]
      },
      {
        head: 'प्रमाणित गर्ने (HR / प्रशासन प्रमुख):',
        lines: [`नामः ${orDots(p.employer_rep)} (${orDots(p.company_name)} - छाप)`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 4 — खण्ड (क) Confirmation + खण्ड (ख) Experience & Relieving
   ═══════════════════════════════════════════════════════════════ */
function certificateChildren(p: EmploymentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));

  /* खण्ड (क) — Confirmation Letter */
  arr.push(
    ...centeredHeading('खण्ड (क): परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र (Confirmation Letter)', undefined, {
      after: 120
    })
  );
  arr.push(
    bodyPara(
      `मिति ${orDots(p.confirmation_date)} — श्री ${orDots(p.employee_name)} (${orDots(p.job_title)}, ${orDots(p.department)}) ले मिति ${orDots(p.joining_date)} देखि ${orDots(p.probation_period)} को परीक्षणकाल सन्तोषजनक रुपमा सम्पन्न गर्नुभएकोले मिति ${orDots(p.confirmation_date)} देखि लागू हुने गरी सेवा निरन्तरता (Confirmation) प्रदान गरिएको व्यहोरा जानकारी गराइन्छ । करारका अन्य शर्त तथा सुविधा यथावत् रहनेछन् ।`,
      SZ.body10,
      160
    )
  );
  arr.push(
    signPair(
      {
        head: 'बुझिलिने कर्मचारीः',
        lines: [`नामः ${orDots(p.employee_name)}`]
      },
      {
        head: 'अधिकृत हस्ताक्षरकर्ताः',
        lines: [`नामः ${orDots(p.employer_rep)} (${orDots(p.employer_role)})`]
      }
    )
  );
  arr.push(emptyLine(200));

  /* खण्ड (ख) — Experience & Relieving Letter */
  arr.push(
    ...centeredHeading('खण्ड (ख): अनुभव तथा कार्यमुक्ति प्रमाणपत्र (Experience & Relieving Letter)', undefined, {
      after: 100
    })
  );
  arr.push(
    para([run('विषयः अनुभव तथा कार्यमुक्ति प्रमाणपत्र ।', SZ.subject, true)], {
      align: AlignmentType.CENTER,
      after: 100,
      line: 320
    })
  );
  arr.push(
    bodyPara(
      `प्रमाणित गरिन्छ कि श्री ${orDots(p.employee_name)} (ठेगानाः ${orDots(p.employee_address)}, ना.प्र.नं.ः ${orDots(p.employee_cit_no)}) यस ${orDots(p.company_name)} मा मिति ${orDots(p.joining_date)} देखि मिति ${orDots(p.relieving_date)} सम्म ${orDots(p.job_title)} पदमा कार्यरत रहनुभएको थियो । कार्यरत रहँदा उहाँको कार्यसम्पादन, इमान्दारिता र आचरण ${orDots(p.conduct_remark)} रहेको र कम्पनीसँगको सम्पूर्ण हिसाब तथा जिन्सी सामान फर्स्यौट भइसकेकोले यो अनुभव तथा कार्यमुक्ति प्रमाणपत्र प्रदान गरिएको छ । उहाँको उज्ज्वल भविष्यको कामना गर्दछौं ।`,
      SZ.body10,
      160
    )
  );

  /* company stamp / certifying officer block */
  arr.push(
    signPair(
      {
        head: '',
        lines: ['(कम्पनीको छाप)']
      },
      {
        head: 'प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.employer_rep)}`, `पदः ${orDots(p.employer_role)}  |  मितिः ${orDots(p.relieving_date)}`]
      }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function employmentFileName(p: EmploymentPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.employee_name) || ascii(p.company_name) || 'Employee';
  return `Employment_Contract_Pack_${who}.docx`;
}

/* ── payload → .docx bytes (four pages, template order) ──────── */
export async function buildEmploymentDocx(payload: EmploymentPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];
  children.push(...appointmentChildren(payload, false));
  children.push(...contractChildren(payload, true));
  children.push(...kycChildren(payload, true));
  children.push(...certificateChildren(payload, true));

  const docTitle = `रोजगार सम्झौता प्याक — ${s(payload.company_name) || 'कम्पनी'} / ${s(payload.employee_name) || 'कर्मचारी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description:
      'eKagajSetu — Employment Contract pack (नियुक्ति पत्र + रोजगार करारनामा (श्रम ऐन, २०७४ को दफा ११) + कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA) + परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र र अनुभव तथा कार्यमुक्ति प्रमाणपत्र) auto-generated document pack',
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
