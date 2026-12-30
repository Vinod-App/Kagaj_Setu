/* ═══════════════════════════════════════════════════════════════
   Foreign Company Branch Liaison
   (विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता) — dedicated DOCX
   renderer.

   Strictly matches Foreign_Company_Branch_Liaison_Template_v2_EN.docx
   / Foreign_Company_Branch_Liaison_Pack_v2_EN.docx (English,
   Times New Roman, Companies Act 2063 Section 154 & Chapter 16,
   CAMIS portal) across 6 pages:

     Page 1: Schedule – Application Form (Section 154), Particulars 1–9,
             8-item Enclosures list, official seal & signature block.
     Page 2: Certified True Copy of the Board Resolution (Resolutions
             1–3, Certified True Copy / Attested By blocks).
     Page 3: Power of Attorney (PoA) (Clauses 1–5, Principal / Accepted
             by Attorney blocks).
     Page 4: Memorandum of Association (MOA) (Clauses 1–6 including
             Nepal Operations Clause, Certified True Copy / Attested By).
     Page 5: Articles of Association (AOA) (Articles 1–7 including
             governance, NFRS audit, bank accounts & seal, Certified True
             Copy / Attested By).
     Page 6: Particulars of Directors, Secretary & Key Officers table
             (Section 154(2)(e)) + Statutory Declaration of Compliance
             (1–4) + Date/Place & Declared by signature block.

   • Times New Roman font on EVERY run (ascii/hAnsi/cs/eastAsia)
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

const TIMES = {
  ascii: 'Times New Roman',
  hAnsi: 'Times New Roman',
  cs: 'Times New Roman',
  eastAsia: 'Times New Roman'
};

const SZ = {
  title: 26,      /* 13pt */
  subtitle: 22,   /* 11pt */
  italicSub: 20,  /* 10pt */
  body: 21,       /* 10.5pt */
  bodySmall: 20,  /* 10pt */
  table: 19,      /* 9.5pt */
  sign: 20        /* 10pt */
} as const;

const SHADE = 'F1F5F9';

export interface FcDirectorRow {
  d_name: string;        /* Full Name */
  d_addr: string;        /* Residential Address */
  d_nat: string;         /* Nationality */
  d_designation: string; /* Designation */
}

export interface ForeignCompanyBranchLiaisonPayload {
  /* Step 1 — Parent Foreign Company & Filing Metadata */
  app_date: string;
  ocr_address: string;
  office_type: string;
  parent_company_name: string;
  home_country: string;
  parent_reg_no: string;
  parent_inc_date: string;
  parent_address: string;
  parent_auth_capital: string;
  parent_paid_capital: string;
  parent_core_objectives: string;
  /* Step 2 — Nepal Office, Representative & Commencement */
  nepal_office_address: string;
  commencement_date: string;
  nepal_objectives: string;
  rep_name: string;
  rep_address: string;
  rep_designation: string;
  rep_id_no: string;
  rep_contact: string;
  rep_email: string;
  /* Step 3 — Board Resolution & Power of Attorney (PoA) */
  board_meeting_date: string;
  board_meeting_venue: string;
  director_name: string;
  secretary_name: string;
  poa_date: string;
  /* Step 4 — Directors, Secretary & Key Officers Table (Section 154(2)(e)) */
  directors: FcDirectorRow[];
}

const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

const orDots = (v: string | undefined | null): string => s(v) || '....................';

const run = (
  text: string,
  size: number,
  opts: { bold?: boolean; italics?: boolean; underline?: boolean } = {}
): TextRun =>
  new TextRun({
    text,
    font: TIMES,
    size,
    bold: opts.bold ?? false,
    italics: opts.italics ?? false,
    ...(opts.underline ? { underline: {} } : {})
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
  } = {}
): Paragraph =>
  new Paragraph({
    children,
    alignment: opts.align ?? AlignmentType.LEFT,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    ...(opts.indentLeft ? { indent: { left: opts.indentLeft } } : {}),
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 70,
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

function tableCell(
  text: string,
  opts: { widthPct: number; bold?: boolean; shade?: boolean; align?: Align }
): TableCell {
  return new TableCell({
    width: { size: opts.widthPct, type: WidthType.PERCENTAGE },
    margins: CELL_MARGIN,
    ...(opts.shade
      ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: SHADE } }
      : {}),
    children: [
      para([run(text, SZ.table, { bold: opts.bold ?? false })], {
        align: opts.align ?? AlignmentType.LEFT,
        after: 0,
        line: 250
      })
    ]
  });
}

function twoColSignature(leftLines: Paragraph[], rightLines: Paragraph[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 200, bottom: 40, left: 0, right: 120 },
            children: leftLines
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 200, bottom: 40, left: 120, right: 0 },
            children: rightLines
          })
        ]
      })
    ]
  });
}

function certifiedAttestedBlock(
  p: ForeignCompanyBranchLiaisonPayload,
  includeDate = false
): Table {
  const left: Paragraph[] = [
    para([run('CERTIFIED TRUE COPY', SZ.sign, { bold: true })], { after: 300 }),
    para([run('..................................', SZ.sign)], { after: 35 }),
    para([run(`Name: ${orDots(p.director_name)}`, SZ.sign, { bold: true })], { after: 25 }),
    para([run('Designation: Director / Chairperson', SZ.sign, { bold: true })], { after: includeDate ? 25 : 0 }),
    ...(includeDate
      ? [para([run(`Date: ${orDots(p.board_meeting_date)}`, SZ.sign, { bold: true })], { after: 0 })]
      : [])
  ];
  const right: Paragraph[] = [
    para([run('ATTESTED BY:', SZ.sign, { bold: true })], { after: 300 }),
    para([run('..................................', SZ.sign)], { after: 35 }),
    para([run(`Name: ${orDots(p.secretary_name)}`, SZ.sign, { bold: true })], { after: 25 }),
    para([run('Designation: Company Secretary', SZ.sign, { bold: true })], { after: 25 }),
    para([run('(Company Seal)', SZ.sign, { bold: true })], { after: 0 })
  ];
  return twoColSignature(left, right);
}

function buildPage1(p: ForeignCompanyBranchLiaisonPayload): Array<Paragraph | Table> {
  const parentName = orDots(p.parent_company_name);
  const homeCountry = orDots(p.home_country);
  const regNo = orDots(p.parent_reg_no);
  const incDate = orDots(p.parent_inc_date);
  const parentAddr = orDots(p.parent_address);
  const ocrAddr = orDots(p.ocr_address || 'Tripureshwor, Kathmandu, Nepal');
  const officeType = orDots(p.office_type || 'Branch / Liaison');
  const nepalAddr = orDots(p.nepal_office_address);
  const startDate = orDots(p.commencement_date);
  const nepalObj = orDots(p.nepal_objectives);
  const repName = orDots(p.rep_name);
  const repAddr = orDots(p.rep_address);
  const repDesig = orDots(p.rep_designation || 'Authorized Representative');
  const repContact = orDots(p.rep_contact);
  const repEmail = orDots(p.rep_email);
  const appDate = orDots(p.app_date);

  const particulars = [
    `1. Name of the Parent Foreign Company: ${parentName}`,
    `2. Country of Incorporation & Registration No.: ${homeCountry} | Reg. No.: ${regNo}`,
    `3. Date of Incorporation: ${incDate}`,
    `4. Registered Office Address (Home Country): ${parentAddr}`,
    `5. Type of Office to be Registered in Nepal: ${officeType} Office (Branch / Liaison)`,
    `6. Proposed Address of Office in Nepal: ${nepalAddr}`,
    `7. Name & Address of Authorized Representative in Nepal: ${repName}, ${repAddr}`,
    `8. Proposed Commencement Date in Nepal: ${startDate}`,
    `9. Primary Objective / Nature of Activities in Nepal: ${nepalObj}`
  ];

  const enclosures = [
    '1. Notarized copy of Certificate of Incorporation of the Foreign Company.',
    '2. Full Memorandum of Association (MOA) & Articles of Association (AOA) (notarized copies with English translation if originally in another language).',
    '3. Certified copy of Board Resolution resolving to open a Branch/Liaison Office in Nepal.',
    '4. Power of Attorney (PoA) appointing the Authorized Representative in Nepal.',
    '5. Full particulars of Directors, Managing Director, and Company Secretary.',
    '6. Statutory Declaration of compliance with the prevailing laws of Nepal.',
    '7. Approval/Permission from the concerned Government authority (if applicable for Branch Office).',
    '8. Passport/Citizenship copy of the Authorized Representative residing in Nepal.'
  ];

  return [
    para([run('SCHEDULE – APPLICATION FORM', SZ.subtitle, { bold: true })], {
      align: AlignmentType.CENTER,
      after: 20
    }),
    para([run('(Pursuant to Section 154 of the Companies Act, 2063 (2006) of Nepal)', SZ.italicSub, { italics: true })], {
      align: AlignmentType.CENTER,
      after: 30
    }),
    para([run('APPLICATION FOR REGISTRATION OF BRANCH / LIAISON OFFICE', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 140
    }),
    para([run(`Date: ${appDate}`, SZ.bodySmall, { bold: true })], {
      align: AlignmentType.RIGHT,
      after: 80
    }),
    para([run('To,', SZ.bodySmall, { bold: true })], { after: 20 }),
    para([run('The Registrar of Companies,', SZ.bodySmall, { bold: true })], { after: 20 }),
    para([run('Office of the Company Registrar (CAMIS Portal),', SZ.bodySmall, { bold: true })], { after: 20 }),
    para([run(`${ocrAddr}.`, SZ.bodySmall, { bold: true })], { after: 140 }),
    para([run(`Subject: Application for Registration of ${officeType} Office in Nepal.`, SZ.subtitle, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 120
    }),
    para([run('Dear Sir/Madam,', SZ.bodySmall)], { after: 60 }),
    para(
      [
        run(
          `We, the undersigned, on behalf of ${parentName}, a company duly incorporated and existing under the laws of ${homeCountry} (Registration No.: ${regNo}), having its principal registered office at ${parentAddr}, hereby submit this application pursuant to Section 154 of the Companies Act, 2063 (2006) of Nepal for the registration of a ${officeType} Office in Nepal.`,
          SZ.bodySmall
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 100, line: 270 }
    ),
    para([run('Particulars of the Foreign Company and Proposed Office in Nepal:', SZ.bodySmall, { bold: true, underline: true })], {
      after: 50
    }),
    ...particulars.map((line) =>
      para([run(line, SZ.table)], { indentLeft: 240, after: 32, line: 240 })
    ),
    para([run('Enclosures Submitted Herewith:', SZ.bodySmall, { bold: true, underline: true })], {
      before: 90,
      after: 50
    }),
    ...enclosures.map((line) =>
      para([run(line, SZ.table)], { indentLeft: 240, after: 30, line: 235 })
    ),
    twoColSignature(
      [
        para([run('', SZ.sign)], { after: 320 }),
        para([run('..................................', SZ.sign)], { after: 30 }),
        para([run('(Official Seal / Stamp of Parent Company)', SZ.sign, { bold: true })], { after: 0 })
      ],
      [
        para([run(`For and on behalf of ${parentName}`, SZ.sign, { bold: true })], { after: 280 }),
        para([run('..................................', SZ.sign)], { after: 30 }),
        para([run(`Authorized Signatory / Representative: ${repName}`, SZ.sign, { bold: true })], { after: 22 }),
        para([run(`Designation: ${repDesig}`, SZ.sign, { bold: true })], { after: 22 }),
        para([run(`Contact / Email: ${repContact} / ${repEmail}`, SZ.sign, { bold: true })], { after: 0 })
      ]
    )
  ];
}

function buildPage2(p: ForeignCompanyBranchLiaisonPayload): Array<Paragraph | Table> {
  const parentName = orDots(p.parent_company_name);
  const parentUpper = parentName.toUpperCase();
  const homeCountry = orDots(p.home_country);
  const regNo = orDots(p.parent_reg_no);
  const parentAddr = orDots(p.parent_address);
  const officeType = orDots(p.office_type || 'Branch / Liaison');
  const nepalAddr = orDots(p.nepal_office_address);
  const repName = orDots(p.rep_name);
  const repId = orDots(p.rep_id_no);
  const repAddr = orDots(p.rep_address);
  const meetingDate = orDots(p.board_meeting_date);
  const meetingVenue = orDots(p.board_meeting_venue);

  return [
    para([run(parentUpper, SZ.title, { bold: true })], {
      align: AlignmentType.CENTER,
      after: 20,
      pageBreakBefore: true
    }),
    para([run(`(Incorporated under the laws of ${homeCountry}) | Reg. No.: ${regNo}`, SZ.italicSub, { italics: true })], {
      align: AlignmentType.CENTER,
      after: 20
    }),
    para([run(`Registered Office: ${parentAddr}`, SZ.bodySmall)], {
      align: AlignmentType.CENTER,
      after: 140
    }),
    para([run('CERTIFIED TRUE COPY OF THE BOARD RESOLUTION', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 120
    }),
    para(
      [
        run(
          `Passed at the meeting of the Board of Directors of ${parentName} duly convened and held on ${meetingDate} at ${meetingVenue}.`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 120, line: 280 }
    ),
    para([run('1. Opening of Branch / Liaison Office in Nepal:', SZ.body, { bold: true })], { after: 45 }),
    para(
      [
        run(
          `"RESOLVED THAT pursuant to the Memorandum and Articles of Association of the Company and Section 154 of the Companies Act, 2063 (2006) of Nepal, the Company hereby approves the establishment and registration of a ${officeType} Office in Nepal located at ${nepalAddr}, to carry out the activities described in the application."`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 120, line: 280 }
    ),
    para([run('2. Appointment of Authorized Representative in Nepal:', SZ.body, { bold: true })], { after: 45 }),
    para(
      [
        run(
          `"RESOLVED FURTHER THAT Mr./Ms. ${repName}, holding Passport/Citizenship No. ${repId} and residing at ${repAddr}, be and is hereby appointed as the Authorized Representative / Country Representative of the Company in Nepal to manage day-to-day affairs, accept notices, and represent the Company before the Office of the Company Registrar (OCR), Inland Revenue Department (IRD), and other statutory authorities in Nepal."`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 120, line: 280 }
    ),
    para([run('3. Execution of Documents and Filing:', SZ.body, { bold: true })], { after: 45 }),
    para(
      [
        run(
          `"RESOLVED FURTHER THAT the Authorized Representative be and is hereby empowered to execute, sign, verify, submit, and collect all necessary applications, declarations, affidavits, and statutory documents through the CAMIS portal of the Office of the Company Registrar, Nepal, and to do all such acts, deeds, and things as may be necessary to give effect to the above resolutions."`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 220, line: 280 }
    ),
    certifiedAttestedBlock(p, true)
  ];
}

function buildPage3(p: ForeignCompanyBranchLiaisonPayload): Array<Paragraph | Table> {
  const parentName = orDots(p.parent_company_name);
  const homeCountry = orDots(p.home_country);
  const regNo = orDots(p.parent_reg_no);
  const parentAddr = orDots(p.parent_address);
  const officeType = orDots(p.office_type || 'Branch / Liaison');
  const repName = orDots(p.rep_name);
  const repId = orDots(p.rep_id_no);
  const repAddr = orDots(p.rep_address);
  const repContact = orDots(p.rep_contact);
  const poaDate = orDots(p.poa_date);

  const clauses = [
    `1. To apply for, register, renew, and maintain the ${officeType} Office of the Principal at the Office of the Company Registrar (OCR), Kathmandu, Nepal pursuant to Section 154 of the Companies Act, 2063 (2006).`,
    "2. To sign, verify, execute, and file all statutory forms, declarations, MOA/AOA copies, and responses via OCR's CAMIS online portal.",
    '3. To accept service of any legal process, summons, notice, or statutory correspondence issued in Nepal on behalf of the Principal.',
    '4. To obtain Permanent Account Number (PAN), open and operate bank accounts in Nepal, execute office lease agreements, and employ local personnel as required.',
    '5. To represent the Principal before the Government of Nepal, Inland Revenue Department (IRD), Nepal Rastra Bank (NRB), Department of Industry (DOI), and local municipal authorities.'
  ];

  return [
    para([run('POWER OF ATTORNEY', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 160,
      pageBreakBefore: true
    }),
    para(
      [
        run(
          `KNOW ALL MEN BY THESE PRESENTS that ${parentName}, a company duly incorporated under the laws of ${homeCountry} (Reg. No.: ${regNo}), having its registered office at ${parentAddr} (hereinafter referred to as the "Principal"), does hereby nominate, constitute, and appoint Mr./Ms. ${repName}, holding Passport/Citizenship No. ${repId}, residing at ${repAddr} (hereinafter referred to as the "Attorney"), as its true and lawful Attorney in Nepal to perform the following acts, deeds, and things on behalf of the Principal:`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 120, line: 280 }
    ),
    ...clauses.map((c) =>
      para([run(c, SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 260, after: 75, line: 275 })
    ),
    para(
      [
        run(
          'The Principal hereby agrees to ratify and confirm all acts, deeds, and things lawfully done by the said Attorney by virtue of this Power of Attorney.',
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, before: 60, after: 120, line: 280 }
    ),
    para(
      [run(`IN WITNESS WHEREOF, the Principal has caused this Power of Attorney to be executed on this ${poaDate}.`, SZ.body, { bold: true })],
      { after: 200 }
    ),
    twoColSignature(
      [
        para([run(`For Principal (${parentName}):`, SZ.sign, { bold: true })], { after: 300 }),
        para([run('..................................', SZ.sign)], { after: 30 }),
        para([run(`Name: ${orDots(p.director_name)}`, SZ.sign, { bold: true })], { after: 22 }),
        para([run('Designation: Director / Authorized Signatory', SZ.sign, { bold: true })], { after: 22 }),
        para([run('(Company Seal)', SZ.sign, { bold: true })], { after: 0 })
      ],
      [
        para([run('Accepted by Attorney:', SZ.sign, { bold: true })], { after: 300 }),
        para([run('..................................', SZ.sign)], { after: 30 }),
        para([run(`Name: ${repName}`, SZ.sign, { bold: true })], { after: 22 }),
        para([run(`ID/Passport No.: ${repId}`, SZ.sign, { bold: true })], { after: 22 }),
        para([run(`Contact: ${repContact}`, SZ.sign, { bold: true })], { after: 0 })
      ]
    )
  ];
}

function buildPage4(p: ForeignCompanyBranchLiaisonPayload): Array<Paragraph | Table> {
  const parentName = orDots(p.parent_company_name);
  const parentUpper = parentName.toUpperCase();
  const homeCountry = orDots(p.home_country);
  const regNo = orDots(p.parent_reg_no);
  const parentAddr = orDots(p.parent_address);
  const nepalAddr = orDots(p.nepal_office_address);
  const officeType = orDots(p.office_type || 'Branch / Liaison');
  const coreObj = orDots(p.parent_core_objectives);
  const nepalObj = orDots(p.nepal_objectives);
  const authCap = orDots(p.parent_auth_capital);
  const paidCap = orDots(p.parent_paid_capital);

  return [
    para([run('MEMORANDUM OF ASSOCIATION (MOA)', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 25,
      pageBreakBefore: true
    }),
    para([run(`OF ${parentUpper}`, SZ.subtitle, { bold: true })], {
      align: AlignmentType.CENTER,
      after: 20
    }),
    para([run(`(Company Registration No.: ${regNo} | Incorporated in ${homeCountry})`, SZ.italicSub, { italics: true })], {
      align: AlignmentType.CENTER,
      after: 160
    }),
    para([run('1. Name of the Company:', SZ.body, { bold: true })], { after: 35 }),
    para([run(`The name of the Company is "${parentName}".`, SZ.body)], { indentLeft: 240, after: 100 }),
    para([run('2. Registered Office:', SZ.body, { bold: true })], { after: 35 }),
    para(
      [
        run(
          `The principal registered office of the Company is situated at ${parentAddr} in ${homeCountry}. The Company may establish branch, liaison, or representative offices outside its home country, including in Nepal (${nepalAddr}).`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 100, line: 275 }
    ),
    para([run('3. Objectives of the Company:', SZ.body, { bold: true })], { after: 35 }),
    para([run('The main objects for which the Company is established are as follows:', SZ.body)], { indentLeft: 240, after: 40 }),
    para([run(`(a) ${coreObj}`, SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 420, after: 45, line: 270 }),
    para([run(`(b) To carry out permitted activities of the ${officeType} Office in Nepal, namely: ${nepalObj}`, SZ.body)], {
      align: AlignmentType.JUSTIFIED,
      indentLeft: 420,
      after: 45,
      line: 270
    }),
    para([run(`(c) To enter into agreements, contracts, and arrangements incidental or conducive to the attainment of the above objects in compliance with the laws of ${homeCountry} and Nepal.`, SZ.body)], {
      align: AlignmentType.JUSTIFIED,
      indentLeft: 420,
      after: 100,
      line: 270
    }),
    para([run('4. Liability of Members:', SZ.body, { bold: true })], { after: 35 }),
    para([run('The liability of the members/shareholders is limited to the unpaid amount, if any, on the shares respectively held by them.', SZ.body)], {
      align: AlignmentType.JUSTIFIED,
      indentLeft: 240,
      after: 100,
      line: 275
    }),
    para([run('5. Share Capital:', SZ.body, { bold: true })], { after: 35 }),
    para([run(`The Authorized Share Capital of the Company is ${authCap}, and the Paid-Up Share Capital is ${paidCap}.`, SZ.body)], {
      align: AlignmentType.JUSTIFIED,
      indentLeft: 240,
      after: 100,
      line: 275
    }),
    para([run('6. Nepal Operations Clause:', SZ.body, { bold: true })], { after: 35 }),
    para(
      [
        run(
          `The ${officeType} Office established in Nepal shall operate strictly under the authority granted by the Board of Directors and in compliance with Section 154 and Chapter 16 of the Companies Act, 2063 (2006) of Nepal.`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 220, line: 275 }
    ),
    certifiedAttestedBlock(p, false)
  ];
}

function buildPage5(p: ForeignCompanyBranchLiaisonPayload): Array<Paragraph | Table> {
  const parentName = orDots(p.parent_company_name);
  const parentUpper = parentName.toUpperCase();
  const officeType = orDots(p.office_type || 'Branch / Liaison');

  const articles: Array<[string, string]> = [
    [
      '1. Interpretation:',
      `In these Articles, "Company" means ${parentName}, "Board" means the Board of Directors of the Company, and "Nepal Office" means the ${officeType} Office registered in Nepal under Section 154 of the Companies Act, 2063.`
    ],
    [
      '2. Share Capital and Transfer:',
      'The shares of the Company shall be issued, allotted, and transferred strictly in accordance with the corporate laws of the home country and Board resolutions.'
    ],
    [
      '3. Board of Directors:',
      'The business and affairs of the Company shall be managed by the Board of Directors, who may exercise all powers not expressly reserved to the General Meeting by statute or these Articles.'
    ],
    [
      '4. Establishment & Governance of Foreign Branch / Liaison Office:',
      'The Board may establish, regulate, and close branch or liaison offices in Nepal or elsewhere, appoint an Authorized Representative (Country Representative) via Power of Attorney, and define the scope of authority for local operations.'
    ],
    [
      '5. Accounts, Audit & Compliance in Nepal:',
      'The Nepal Office shall maintain separate books of accounts in compliance with Nepal Financial Reporting Standards (NFRS) / prevailing tax laws, get its annual accounts audited by a licensed auditor in Nepal, and file annual returns with OCR and IRD within the prescribed statutory period.'
    ],
    [
      '6. Bank Accounts & Signing Authority:',
      'Bank accounts of the Nepal Office shall be opened and operated under the joint or sole signature of the Authorized Representative or such other officers as designated by the Board Resolution.'
    ],
    [
      '7. Company Seal & Execution of Instruments:',
      'The Common Seal of the Company (or the official stamp of the Nepal Office) shall be kept in safe custody and affixed only pursuant to the authority of the Board or the Power of Attorney.'
    ]
  ];

  return [
    para([run('ARTICLES OF ASSOCIATION (AOA)', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 25,
      pageBreakBefore: true
    }),
    para([run(`OF ${parentUpper}`, SZ.subtitle, { bold: true })], {
      align: AlignmentType.CENTER,
      after: 20
    }),
    para([run('(Internal Governance Regulations & Foreign Office Administration)', SZ.italicSub, { italics: true })], {
      align: AlignmentType.CENTER,
      after: 160
    }),
    ...articles.flatMap(([title, body]) => [
      para([run(title, SZ.body, { bold: true })], { after: 30 }),
      para([run(body, SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 95, line: 270 })
    ]),
    para([run('', SZ.body)], { after: 60 }),
    certifiedAttestedBlock(p, false)
  ];
}

function buildPage6(p: ForeignCompanyBranchLiaisonPayload): Array<Paragraph | Table> {
  const parentName = orDots(p.parent_company_name);
  const officeType = orDots(p.office_type || 'Branch / Liaison');
  const repName = orDots(p.rep_name);
  const repId = orDots(p.rep_id_no);
  const appDate = orDots(p.app_date);

  const safeDirs: FcDirectorRow[] =
    p.directors && p.directors.length > 0
      ? p.directors
      : [
          { d_name: '', d_addr: '', d_nat: '', d_designation: 'Chairperson / Director' },
          { d_name: '', d_addr: '', d_nat: '', d_designation: 'Managing Director' },
          { d_name: '', d_addr: '', d_nat: '', d_designation: 'Company Secretary' }
        ];

  const dirTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_ALL,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          tableCell('S.N.', { widthPct: 8, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('Full Name', { widthPct: 24, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('Residential Address', { widthPct: 26, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('Nationality', { widthPct: 18, bold: true, shade: true, align: AlignmentType.CENTER }),
          tableCell('Designation', { widthPct: 24, bold: true, shade: true, align: AlignmentType.CENTER })
        ]
      }),
      ...safeDirs.map((d, i) =>
        new TableRow({
          children: [
            tableCell(`${i + 1}.`, { widthPct: 8, align: AlignmentType.CENTER }),
            tableCell(s(d.d_name) || '....................', { widthPct: 24 }),
            tableCell(s(d.d_addr) || '....................', { widthPct: 26 }),
            tableCell(s(d.d_nat) || '....................', { widthPct: 18, align: AlignmentType.CENTER }),
            tableCell(s(d.d_designation) || '....................', { widthPct: 24, align: AlignmentType.CENTER })
          ]
        })
      )
    ]
  });

  const declItems = [
    '1. All statements, documents, certificates, MOA, AOA, and translations submitted with this application are true, complete, and correct copies of the originals.',
    `2. The proposed ${officeType} Office shall strictly comply with the Companies Act, 2063 (2006), Income Tax Act, 2058, Labor Act, 2074, and all other prevailing laws of Nepal.`,
    '3. In the case of a Liaison Office, the office shall NOT engage in any direct commercial, income-generating, or revenue-earning business activities in Nepal.',
    '4. The Office shall promptly notify the Office of the Company Registrar of any subsequent changes in its Charter/MOA/AOA, Directors, Authorized Representative, or registered address within the statutory timeframe.'
  ];

  return [
    para([run('PARTICULARS OF DIRECTORS, SECRETARY & KEY OFFICERS', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      after: 25,
      pageBreakBefore: true
    }),
    para([run(`(Pursuant to Section 154(2)(e) of the Companies Act, 2063 - ${parentName})`, SZ.italicSub, { italics: true })], {
      align: AlignmentType.CENTER,
      after: 120
    }),
    dirTable,
    para([run('STATUTORY DECLARATION OF COMPLIANCE', SZ.title, { bold: true, underline: true })], {
      align: AlignmentType.CENTER,
      before: 220,
      after: 100
    }),
    para(
      [
        run(
          `I, ${repName}, the duly appointed Authorized Representative of ${parentName}, hereby solemnly declare and affirm that:`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 80, line: 275 }
    ),
    ...declItems.map((line) =>
      para([run(line, SZ.bodySmall)], { align: AlignmentType.JUSTIFIED, indentLeft: 240, after: 60, line: 265 })
    ),
    twoColSignature(
      [
        para([run(`Date: ${appDate}`, SZ.sign, { bold: true })], { after: 25 }),
        para([run('Place: Kathmandu, Nepal', SZ.sign, { bold: true })], { after: 0 })
      ],
      [
        para([run('Declared by:', SZ.sign, { bold: true })], { after: 260 }),
        para([run('..................................', SZ.sign)], { after: 30 }),
        para([run(`Name: ${repName}`, SZ.sign, { bold: true })], { after: 22 }),
        para([run('Authorized Representative', SZ.sign, { bold: true })], { after: 22 }),
        para([run(`Passport/Citizenship No.: ${repId}`, SZ.sign, { bold: true })], { after: 0 })
      ]
    )
  ];
}

export async function buildForeignCompanyBranchLiaisonDocx(
  payload: ForeignCompanyBranchLiaisonPayload
): Promise<Uint8Array> {
  const doc = new Document({
    creator: 'eKagajSetu',
    title: 'Foreign Company Branch / Liaison Office Registration Pack (Section 154)',
    styles: {
      default: {
        document: {
          run: {
            font: TIMES,
            size: SZ.bodySmall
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
          ...buildPage3(payload),
          ...buildPage4(payload),
          ...buildPage5(payload),
          ...buildPage6(payload)
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

export function foreignCompanyBranchLiaisonFileName(
  payload: ForeignCompanyBranchLiaisonPayload
): string {
  const clean = s(payload.parent_reg_no || payload.parent_company_name || 'pack')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 40);
  return `Foreign_Company_Branch_Liaison_Pack_${clean || 'doc'}.docx`;
}
