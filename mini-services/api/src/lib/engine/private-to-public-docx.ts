/* ═══════════════════════════════════════════════════════════════
   Private to Public Conversion (प्राइभेटबाट पब्लिक कम्पनीमा परिणत)
   — dedicated DOCX renderer.

   Strictly matches Private_to_Public_Conversion_Template.docx /
   Private_to_Public_Conversion_Pack.docx (Companies Act 2063,
   Section 13 & Section 21) across 3 pages:

     Page 1: Letterhead, CAMIS Application (प्राइभेट लिमिटेड कम्पनीलाई
             पब्लिक लिमिटेड कम्पनीमा परिणत गरी पाऊँ भन्ने बारे),
             enclosures 1–7 (including audited financial statements
             & Section 13 docs), stamp & signature block.
     Page 2: Letterhead, EGM Minute (विशेष साधारण सभाको निर्णय),
             attendance table with क्र.सं. | शेयरधनीको नाम, थर | पद | दस्तखत
             (strictly पद / Role — never कित्ता संख्या), Resolutions 1–3,
             certification & signature block.
     Page 3: Letterhead, three-column comparative tables (तिनमहले) for
             क) प्रबन्धपत्र (MOA) and ख) नियमावली (AOA), certification
             & signature block.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Self-contained: touches no other service, template or DB table.
   ═══════════════════════════════════════════════════════════════ */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';

const KALIMATI = {
  ascii: 'Kalimati',
  hAnsi: 'Kalimati',
  cs: 'Kalimati',
  eastAsia: 'Kalimati'
};

const SZ = {
  letterheadName: 30, /* 15pt */
  ministry: 18,       /* 9pt */
  letterheadAddr: 20, /* 10pt */
  letterheadReg: 18,  /* 9pt */
  refLine: 20,        /* 10pt */
  addressee: 21,      /* 10.5pt */
  subject: 22,        /* 11pt */
  heading: 24,        /* 12pt */
  headingSub: 19,     /* 9.5pt */
  body: 21,           /* 10.5pt */
  body10: 20,         /* 10pt */
  sectionLabel: 20,   /* 10pt */
  table: 18,          /* 9pt */
  sign: 19            /* 9.5pt */
} as const;

const SHADE = 'F1F5F9';

export interface Prv2PubShareholder {
  name: string; /* शेयरधनीको नाम, थर */
  role: string; /* पद (Role — NOT share count) */
}

export interface Prv2PubClauseRow {
  old_text: string; /* साबिकको व्यवस्था */
  new_text: string; /* संशोधन गरिएको व्यवस्था */
  reason: string;   /* संशोधन गर्नुपर्नाको कारण */
}

export interface PrivateToPublicPayload {
  /* Step 1 — Company & Filing Metadata */
  old_company_name: string;
  new_company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  ocr_address: string;
  fiscal_year: string;
  dispatch_no: string;
  app_date: string;
  /* Step 2 — EGM & Capital Details */
  egm_date: string;
  egm_time: string;
  shareholder_count: string;
  paid_capital: string;
  old_capital_clause: string;
  new_capital_clause: string;
  chairperson_name: string;
  chairperson_role: string;
  /* Step 3 — Attending Shareholders / Officers Table (Role, NOT share count) */
  shareholders: Prv2PubShareholder[];
  /* Step 4 — Three-column Comparative Amendment Tables (तिनमहले) */
  moa_rows: Prv2PubClauseRow[];
  aoa_rows: Prv2PubClauseRow[];
}

const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

const orDots = (v: string | undefined | null): string => s(v) || '………';

const run = (text: string, size: number, bold = false, underline = false): TextRun =>
  new TextRun({
    text,
    font: KALIMATI,
    size,
    bold,
    ...(underline ? { underline: {} } : {})
  });

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

const para = (
  children: TextRun[],
  opts: {
    align?: Align;
    before?: number;
    after?: number;
    line?: number;
    pageBreakBefore?: boolean;
    indentLeft?: number;
    bottomBorder?: { size: number; color: string; style?: (typeof BorderStyle)[keyof typeof BorderStyle] };
  } = {}
): Paragraph =>
  new Paragraph({
    children,
    alignment: opts.align ?? AlignmentType.LEFT,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    ...(opts.indentLeft ? { indent: { left: opts.indentLeft } } : {}),
    ...(opts.bottomBorder
      ? {
          border: {
            bottom: {
              style: opts.bottomBorder.style ?? BorderStyle.SINGLE,
              size: opts.bottomBorder.size,
              color: opts.bottomBorder.color,
              space: 4
            }
          }
        }
      : {}),
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 60,
      ...(opts.line ? { line: opts.line } : {})
    }
  });

const BORDER_THIN = { style: BorderStyle.SINGLE, size: 6, color: '000000' } as const;
const BORDERS_ALL = {
  top: BORDER_THIN,
  bottom: BORDER_THIN,
  left: BORDER_THIN,
  right: BORDER_THIN,
  insideHorizontal: BORDER_THIN,
  insideVertical: BORDER_THIN
};
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
const BORDERS_NONE = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER
};

const CELL_MARGIN = { top: 80, bottom: 80, left: 100, right: 100 } as const;

function letterhead(p: PrivateToPublicPayload, pageBreakBefore = false): Paragraph[] {
  const oldName = orDots(p.old_company_name);
  const addr = orDots(p.registered_address);
  const regNo = orDots(p.reg_number);
  const panNo = orDots(p.pan_number);
  const contact = orDots(p.contact_no);
  return [
    para([run(oldName, SZ.letterheadName, true)], {
      align: AlignmentType.CENTER,
      before: 0,
      after: 30,
      pageBreakBefore
    }),
    para(
      [run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry)],
      { align: AlignmentType.CENTER, after: 25 }
    ),
    para([run(`ठेगानाः ${addr}`, SZ.letterheadAddr)], {
      align: AlignmentType.CENTER,
      after: 25
    }),
    para(
      [run(`कम्पनी दर्ता नं. ${regNo} | स्थायी लेखा नं. (PAN): ${panNo} | सम्पर्कः ${contact}`, SZ.letterheadReg)],
      {
        align: AlignmentType.CENTER,
        after: 140,
        bottomBorder: { style: BorderStyle.DOUBLE, size: 6, color: '000000' }
      }
    )
  ];
}

function signatureBlock(heading: string, dateText: string, p: PrivateToPublicPayload): Table {
  const chairName = orDots(p.chairperson_name);
  const chairRole = orDots(p.chairperson_role || 'अध्यक्ष');
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 200, bottom: 40, left: 0, right: 120 },
            children: [
              para([run('', SZ.sign)], { after: 340 }),
              para([run('..........................................', SZ.sign)], { after: 40 }),
              para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0 })
            ]
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 200, bottom: 40, left: 160, right: 0 },
            children: [
              para([run(heading, SZ.sign, true)], { after: 260 }),
              para([run('..........................................', SZ.sign)], { after: 40 }),
              para([run(`नामः ${chairName}`, SZ.sign, true)], { after: 25 }),
              para([run(`पदः ${chairRole}`, SZ.sign)], { after: 25 }),
              para([run(`मितिः ${orDots(dateText)}`, SZ.sign)], { after: 0 })
            ]
          })
        ]
      })
    ]
  });
}

function tableCell(
  text: string,
  opts: {
    widthPct: number;
    bold?: boolean;
    shade?: boolean;
    align?: Align;
    size?: number;
  }
): TableCell {
  return new TableCell({
    width: { size: opts.widthPct, type: WidthType.PERCENTAGE },
    margins: CELL_MARGIN,
    ...(opts.shade
      ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: SHADE } }
      : {}),
    children: [
      para([run(text, opts.size ?? SZ.table, opts.bold ?? false)], {
        align: opts.align ?? AlignmentType.LEFT,
        after: 0,
        line: 260
      })
    ]
  });
}

function buildPage1(p: PrivateToPublicPayload): Array<Paragraph | Table> {
  const ocrAddr = orDots(p.ocr_address || 'त्रिपुरेश्वर, काठमाडौं');
  const oldName = orDots(p.old_company_name);
  const newName = orDots(p.new_company_name);
  const addr = orDots(p.registered_address);
  const regNo = orDots(p.reg_number);
  const fy = orDots(p.fiscal_year || '२०८३/८४');
  const dispatch = orDots(p.dispatch_no);
  const appDate = orDots(p.app_date);
  const egmDate = orDots(p.egm_date);
  const shCount = orDots(p.shareholder_count);
  const paidCap = orDots(p.paid_capital);

  const enclosures = [
    '1. प्राइभेट कम्पनीबाट पब्लिक कम्पनीमा परिणत गर्ने सम्बन्धी विशेष साधारण सभाको माइन्युटको प्रमाणित प्रतिलिपि - 1 थान ।',
    '2. संशोधित प्रबन्धपत्र र नियमावलीको महलवारी (तिनमहले) तुलनात्मक विवरण - 1/1 थान ।',
    '3. संशोधित प्रबन्धपत्र र नियमावलीको अद्यावधिक पाठ (प्रत्येक पृष्ठमा हस्ताक्षर सहित) - 2/2 प्रति ।',
    '4. अद्यावधिक शेयरवालाको दर्ता किताब (दफा 46) / शेयर लगत प्रमाणित प्रतिलिपि - 1 थान ।',
    '5. साहु/ऋणदाताको कुनै दाबी वा आपत्ति नरहेको संचालक समितिको उद्घोषण पत्र - 1 थान ।',
    '6. लेखापरीक्षित वित्तीय विवरण तथा दफा 13 बमोजिमको आवश्यक कागजातहरु - 1/1 थान ।',
    '7. तोकिएको दस्तुर भुक्तानी गरेको भौचर / अनलाइन रसिद - 1 थान ।'
  ];

  return [
    ...letterhead(p, false),
    para(
      [run(`पत्र संख्याः ${fy}  |  चलानी नं.ः ${dispatch}  |  मितिः ${appDate}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, before: 40, after: 180 }
    ),
    para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.addressee, true)], { after: 30 }),
    para([run('कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),', SZ.addressee, true)], { after: 30 }),
    para([run(`${ocrAddr} ।`, SZ.addressee, true)], { after: 200 }),
    para(
      [run('विषयः प्राइभेट लिमिटेड कम्पनीलाई पब्लिक लिमिटेड कम्पनीमा परिणत गरी पाऊँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 200 }
    ),
    para([run('महोदय,', SZ.body)], { after: 80 }),
    para(
      [
        run(
          `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, ${ocrAddr} मा दर्ता नं. ${regNo} मा दर्ता भई सञ्चालनमा रहेको यस ${oldName} (ठेगानाः ${addr}) को हाल कायम शेयरधनी संख्या ${shCount} जना तथा चुक्ता पूँजी रु. ${paidCap}/- रहेको र कम्पनी ऐन, 2063 को दफा 13(1) बमोजिम प्राइभेट कम्पनीलाई पब्लिक कम्पनीमा परिणत गर्न आवश्यक कानूनी शर्त पूरा भएकोले मिति ${egmDate} मा बसेको विशेष साधारण सभाबाट विशेष प्रस्ताव पारित गरी '${oldName}' लाई '${newName}' मा परिणत गर्ने निर्णय गरिएको हुँदा कम्पनी ऐन, 2063 को दफा 13(2) बमोजिम परिणत गरी संशोधित प्रबन्धपत्र तथा नियमावली अभिलेखन र प्रमाणपत्र प्रदान गरिदिनुहुन देहायका कागजातहरु सहित सादर निवेदन गर्दछु ।`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 180, line: 320 }
    ),
    para([run('संलग्न कागजातहरुः', SZ.sectionLabel, true, true)], { after: 80 }),
    ...enclosures.map((line) =>
      para([run(line, SZ.body10)], {
        indentLeft: 320,
        after: 55,
        line: 290
      })
    ),
    signatureBlock('निवेदक / अख्तियारप्राप्त व्यक्ति,', appDate, p)
  ];
}

function buildPage2(p: PrivateToPublicPayload): Array<Paragraph | Table> {
  const oldName = orDots(p.old_company_name);
  const newName = orDots(p.new_company_name);
  const addr = orDots(p.registered_address);
  const regNo = orDots(p.reg_number);
  const ocrAddr = orDots(p.ocr_address || 'त्रिपुरेश्वर, काठमाडौं');
  const egmDate = orDots(p.egm_date);
  const egmTime = orDots(p.egm_time);
  const shCount = orDots(p.shareholder_count);
  const paidCap = orDots(p.paid_capital);
  const chairName = orDots(p.chairperson_name);
  const chairRole = orDots(p.chairperson_role || 'अध्यक्ष');

  const rows = (p.shareholders && p.shareholders.length > 0 ? p.shareholders : [
    { name: '', role: '' },
    { name: '', role: '' },
    { name: '', role: '' }
  ]).slice(0, 40);

  const attendanceTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_ALL,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tableCell('क्र.सं.', { widthPct: 10, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('शेयरधनीको नाम, थर', { widthPct: 45, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('पद', { widthPct: 22, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('दस्तखत', { widthPct: 23, bold: true, shade: true, align: AlignmentType.CENTER })
        ]
      }),
      ...rows.map((row, idx) =>
        new TableRow({
          children: [
            tableCell(`${idx + 1}.`, { widthPct: 10, align: AlignmentType.CENTER }),
            tableCell(s(row.name) || '………', { widthPct: 45 }),
            tableCell(s(row.role) || '………', { widthPct: 22, align: AlignmentType.CENTER }),
            tableCell('...............', { widthPct: 23, align: AlignmentType.CENTER })
          ]
        })
      )
    ]
  });

  return [
    ...letterhead(p, true),
    para([run('विशेष साधारण सभाको निर्णय (माइन्युट)', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      before: 40,
      after: 40
    }),
    para(
      [run('(कम्पनी ऐन, 2063 को दफा 13 बमोजिम प्राइभेट कम्पनीलाई पब्लिक कम्पनीमा परिणत गर्ने विशेष प्रस्ताव)', SZ.headingSub, true)],
      { align: AlignmentType.CENTER, after: 160 }
    ),
    para(
      [
        run(
          `आज मिति ${egmDate} गते समय ${egmTime} बजे यस ${oldName} (दर्ता नं. ${regNo}) को रजिष्टर्ड कार्यालय ${addr} मा ${chairRole} श्री ${chairName} को अध्यक्षतामा गणपूरक संख्या पुग्ने देहायका शेयरधनीहरुको उपस्थितिमा बसेको विशेष साधारण सभामा निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत (विशेष प्रस्तावको रुपमा) निर्णय पारित गरियोः`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 140, line: 300 }
    ),
    para([run('उपस्थित शेयरधनीहरुको विवरण (संक्षिप्त):', SZ.sectionLabel, true)], { after: 70 }),
    attendanceTable,
    para([run('प्रस्ताव नं. 1 — प्राइभेट लिमिटेडबाट पब्लिक लिमिटेड कम्पनीमा परिणत गर्ने बारेः', SZ.sectionLabel, true)], {
      before: 180,
      after: 50
    }),
    para(
      [
        run(
          `यस ${oldName} को शेयरधनी संख्या ${shCount} जना रहेको, चुक्ता पूँजी रु. ${paidCap}/- रहेको र कम्पनीको व्यावसायिक दायरा विस्तार गर्दै सर्वसाधारणमा शेयर जारी गर्न एवं संस्थागत सुशासन सुदृढ बनाउन कम्पनी ऐन, 2063 को दफा 13(1) बमोजिम प्राइभेट लिमिटेड कम्पनीबाट पब्लिक लिमिटेड कम्पनीमा परिणत गरी कम्पनीको नाम '${newName}' कायम गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 120, line: 295 }
    ),
    para([run('प्रस्ताव नं. 2 — प्रबन्धपत्र र नियमावली संशोधन गर्ने बारेः', SZ.sectionLabel, true)], {
      before: 60,
      after: 50
    }),
    para(
      [
        run(
          `प्राइभेट कम्पनीबाट पब्लिक कम्पनीमा परिणत भएपश्चात् कम्पनीको नामको अन्त्यमा 'लिमिटेड' राख्ने, शेयर हस्तान्तरण सम्बन्धी बन्देज हटाई शेयरधनीको अधिकतम संख्याको सीमा नरहने तथा संचालक समिति र स्वतन्त्र संचालक सम्बन्धी व्यवस्था पब्लिक कम्पनी अनुरुप हुने गरी संलग्न तिनमहले (महलवारी) तुलनात्मक तालिका बमोजिम प्रबन्धपत्र तथा नियमावली संशोधन गर्ने विशेष प्रस्ताव पारित गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 120, line: 295 }
    ),
    para([run('प्रस्ताव नं. 3 — अख्तियारी प्रदान गर्ने बारेः', SZ.sectionLabel, true)], {
      before: 60,
      after: 50
    }),
    para(
      [
        run(
          `उपर्युक्त निर्णयहरु कम्पनी ऐन, 2063 को दफा 13 र दफा 21 बमोजिम अभिलेखन तथा स्वीकृतिको लागि कम्पनी रजिष्ट्रारको कार्यालय, ${ocrAddr} को CAMIS अनलाइन प्रणाली मार्फत निवेदन, माइन्युट, तिनमहले विवरण तथा संशोधित प्रबन्धपत्र/नियमावली पेश गर्न र आवश्यक दस्तखत एवं पत्राचार गर्न ${chairRole} श्री ${chairName} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
          SZ.body10
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 140, line: 295 }
    ),
    signatureBlock('निर्णय प्रमाणित गर्ने,', egmDate, p)
  ];
}

function buildComparativeTable(rows: Prv2PubClauseRow[]): Table {
  const safeRows = rows.length > 0 ? rows : [{ old_text: '………', new_text: '………', reason: '………' }];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_ALL,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tableCell('साबिकको व्यवस्था', { widthPct: 35, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('संशोधन गरिएको व्यवस्था', { widthPct: 36, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('संशोधन गर्नुपर्नाको कारण', { widthPct: 29, bold: true, shade: true, align: AlignmentType.CENTER })
        ]
      }),
      ...safeRows.map((r) =>
        new TableRow({
          children: [
            tableCell(s(r.old_text) || '………', { widthPct: 35 }),
            tableCell(s(r.new_text) || '………', { widthPct: 36 }),
            tableCell(s(r.reason) || '………', { widthPct: 29 })
          ]
        })
      )
    ]
  });
}

function buildPage3(p: PrivateToPublicPayload): Array<Paragraph | Table> {
  const egmDate = orDots(p.egm_date);
  return [
    ...letterhead(p, true),
    para([run('प्रबन्धपत्र तथा नियमावली संशोधनको तिनमहले (महलवारी) विवरण', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      before: 40,
      after: 40
    }),
    para([run('(कम्पनी ऐन, 2063 को दफा 13 तथा दफा 21 बमोजिम)', SZ.headingSub, true)], {
      align: AlignmentType.CENTER,
      after: 160
    }),
    para([run('क) प्रबन्धपत्र (Memorandum of Association - MOA) संशोधनः', SZ.sectionLabel, true)], {
      after: 70
    }),
    buildComparativeTable(p.moa_rows),
    para([run('ख) नियमावली (Articles of Association - AOA) संशोधनः', SZ.sectionLabel, true)], {
      before: 200,
      after: 70
    }),
    buildComparativeTable(p.aoa_rows),
    signatureBlock('प्रमाणित गर्ने,', egmDate, p)
  ];
}

export async function buildPrivateToPublicDocx(payload: PrivateToPublicPayload): Promise<Uint8Array> {
  const doc = new Document({
    creator: 'eKagajSetu',
    title: 'Private to Public Conversion Pack (Companies Act 2063 §13 & §21)',
    styles: {
      default: {
        document: {
          run: {
            font: KALIMATI,
            size: SZ.body10
          }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, /* A4 in twips */
            margin: { top: 850, right: 850, bottom: 850, left: 850 }
          }
        },
        children: [
          ...buildPage1(payload),
          ...buildPage2(payload),
          ...buildPage3(payload)
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

export function privateToPublicFileName(payload: PrivateToPublicPayload): string {
  const clean = s(payload.reg_number || 'pack')
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
    .slice(0, 40);
  return `Private_to_Public_Conversion_Pack_${clean || 'doc'}.docx`;
}
