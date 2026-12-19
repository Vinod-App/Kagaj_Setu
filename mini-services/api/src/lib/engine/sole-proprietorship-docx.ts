/* ═══════════════════════════════════════════════════════════════
   व्यवसाय / एकल स्वामित्व दर्ता (Business / Sole Proprietorship
   Registration) — dedicated DOCX renderer

   Builds the complete sole proprietorship registration document
   pack exactly per the uploaded dynamic template
   (Sole_Proprietorship_Business_Registration_Template.docx) under
   the Private Firm Registration Act, 2014 (प्राइभेट फर्म
   रजिष्ट्रेशन ऐन, २०१४) / Rules, 2034 (नियमावली, २०३४), the Civil
   Code, 2074 (मुलुकी देवानी संहिता, २०७४) and the Income Tax Act,
   2058 / VAT Act, 2052 — linking and generating the COMPLETE
   five-document set cleanly upon proceeding:

   १. प्राइभेट फर्म दर्ता दरखास्त फाराम — the official firm
      registration application with the 11-row specification table
      (क्र.सं. + विवरण), the right/left ल्याप्चे (thumbprint) boxes
      and the proprietor signature block.

   २. परिवारको मञ्जुरीनामा पत्र — the family consent letter with
      the consent giver details, the right/left thumbprint boxes
      and the consent giver signature block.

   ३. वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र — the ward
      office registration recommendation application with the
      three enclosures.

   ४. घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि) — the
      commercial lease agreement under मुलुकी देवानी संहिता,
      २०७४ (भाग–४, परिच्छेद–९) with clauses १–६ and the
      landlord / proprietor / witness signature blocks.

   ५. आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT)
      दर्ता निवेदन तथा कबुलियतनामा — the IRD PAN/VAT registration
      application with the taxpayer declaration/undertaking and
      the three enclosures.

   …all in Kalimati Unicode font with centered headings and the
   double-rule heading separator, packed into one .docx streamed
   straight back as a downloadable file.

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved. Adding this module
   changes nothing elsewhere in the API.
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
  heading: 28,    /* 14pt   — centered document heading */
  headingSub: 19, /* 9.5pt  — centered act/reference sub-line */
  date: 19,       /* 9.5pt  — मितिः line */
  office: 19,     /* 9.5pt  — addressee lines */
  subject: 20,    /* 10pt   — विषयः line (bold) */
  body: 19,       /* 9.5pt  — justified paragraphs */
  clause: 19,     /* 9.5pt  — numbered clause paragraphs */
  table: 19,      /* 9.5pt  — table text */
  sign: 19        /* 9.5pt  — signature blocks */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export interface SoleProprietorshipPayload {
  /* step १ — registering office, firm details & proprietor details */
  application_date: string;
  registering_officer_title: string;
  registering_office_name: string;
  registering_office_address: string;
  firm_name_np: string;
  firm_name_en: string;
  firm_district: string;
  firm_municipality: string;
  firm_ward: string;
  firm_tole: string;
  firm_contact: string;
  business_objectives: string;
  firm_capital: string;
  firm_capital_words: string;
  proprietor_name: string;
  proprietor_perm_address: string;
  proprietor_citizenship_no: string;
  citizenship_district: string;
  citizenship_date: string;
  father_or_spouse_name: string;
  grandfather_name: string;
  /* step २ — family consent, ward recommendation & commercial rent */
  consent_giver_name: string;
  consent_giver_relation: string;
  consent_giver_citizenship: string;
  landlord_name: string;
  landlord_address: string;
  landlord_citizenship: string;
  landlord_contact: string;
  property_kitta_no: string;
  rented_portion: string;
  rent_agreement_date: string;
  rent_from_date: string;
  rent_to_date: string;
  rent_duration: string;
  monthly_rent_amount: string;
  monthly_rent_words: string;
  rent_payment_day: string;
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* step ३ — IRD (PAN / VAT) registration */
  ird_office_location: string;
  tax_reg_type: string;
  firm_reg_no: string;
  firm_reg_date: string;
  ird_submission_no: string;
  proprietor_personal_pan: string;
}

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
  opts: { align?: Align; before?: number; after?: number; line?: number; pageBreakBefore?: boolean } = {}
): Paragraph =>
  new Paragraph({
    pageBreakBefore: opts.pageBreakBefore ?? false,
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 100, line: opts.line ?? 340 },
    children
  });

const emptyLine = (after = 60): Paragraph =>
  new Paragraph({ spacing: { after }, children: [run('', SZ.body)] });

/** Devanagari digit conversion (row / clause numbering). */
const devDigit = (n: number): string => String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[+d]!);

/* ── table plumbing ───────────────────────────────────────────── */
const thin = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_THIN = { top: thin, bottom: thin, left: thin, right: thin };
const ALL_NONE = { top: none, bottom: none, left: none, right: none };

const CELL_MARGINS = { top: 32, bottom: 32, left: 35, right: 35 };

const cell = (
  children: Paragraph[],
  opts: { width?: number; vAlign?: TableVerticalAlign; span?: number; shading?: string } = {}
): TableCell =>
  new TableCell({
    children,
    margins: CELL_MARGINS,
    verticalAlign: opts.vAlign ?? VerticalAlignTable.CENTER,
    columnSpan: opts.span,
    ...(opts.shading ? { shading: { fill: opts.shading } } : {}),
    ...(opts.width !== undefined ? { width: { size: opts.width, type: WidthType.DXA } } : {})
  });

const cellText = (
  text: string,
  size: number,
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; after?: number; line?: number } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: opts.after ?? 0, line: opts.line ?? 293 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span, shading: opts.bold ? 'E2E8F0' : undefined }
  );

/* ═══════════════════════════════════════════════════════════════
   The centered document heading + parenthesised act sub-line +
   the DOUBLE horizontal rule below (the letterhead separator
   every document in the pack carries).
   ═══════════════════════════════════════════════════════════════ */
function centeredHeading(main: string, sub: string, pageBreakBefore = false): Paragraph[] {
  return [
    new Paragraph({
      pageBreakBefore,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30, line: 293 },
      children: [run(main, SZ.heading, true)]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30, line: 293 },
      children: [run(sub, SZ.headingSub, true)]
    }),
    /* the double-rule letterhead separator */
    new Paragraph({
      spacing: { after: 90, before: 0, line: 293, lineRule: 'auto' },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 1 } },
      children: [run('', SZ.headingSub)]
    })
  ];
}

/* ── मितिः + addressee block (श्रीमान् … चार लाइन) ───────────── */
function addresseeBlock(
  date: string,
  lines: string[],
  pageBreakBefore = false
): Paragraph[] {
  const out: Paragraph[] = [
    para([run(`मितिः ${orDots(date)}`, SZ.date, true)], { align: AlignmentType.RIGHT, after: 40, line: 293, pageBreakBefore })
  ];
  lines.forEach((l, i) => {
    out.push(para([run(l, SZ.office, i === 0)], { after: 30, line: 293 }));
  });
  return out;
}

/* ── विषय line (bold) ───────────────────────────────────────── */
const subjectLine = (text: string): Paragraph =>
  para([run(`विषयः ${text}`, SZ.subject, true)], { after: 60, line: 293 });

/* ── महोदय, opener + justified body ─────────────────────────── */
const bodyPara = (text: string, after = 30): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 293 });

/* ═══════════════════════════════════════════════════════════════
   The right / left ल्याप्चे (thumbprint) boxes — a bordered
   two-column table, one box per side, exactly like the template's
   "ल्याप्चे सहीछापः [ दायाँ ]   [ बायाँ ]" row.
   ═══════════════════════════════════════════════════════════════ */
function thumbprintTable(): Table {
  const boxCell = (label: string): TableCell =>
    cell(
      [
        para([run(label, SZ.sign, true)], { align: AlignmentType.CENTER, after: 140, line: 293 }),
        para([run('(ल्याप्चे)', SZ.sign)], { align: AlignmentType.CENTER, after: 0, line: 293 })
      ],
      { width: 4766, vAlign: VerticalAlignTable.CENTER }
    );

  return new Table({
    width: { size: 9532, type: WidthType.DXA },
    borders: { ...ALL_THIN, insideHorizontal: thin, insideVertical: thin },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [boxCell('दायाँ'), boxCell('बायाँ')]
      })
    ]
  });
}

const thumbprintLabel = (before = 120): Paragraph =>
  para([run('ल्याप्चे सहीछापः', SZ.sign, true)], { before, after: 60, line: 293 });

/* ═══════════════════════════════════════════════════════════════
   Document १ — प्राइभेट फर्म दर्ता दरखास्त फाराम
   (the 11-row specification table + thumbprint boxes + the
   proprietor signature block)
   ═══════════════════════════════════════════════════════════════ */
function firmApplicationDoc(p: SoleProprietorshipPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(
    ...centeredHeading(
      'प्राइभेट फर्म दर्ता दरखास्त फाराम',
      '(प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४ तथा नियमावली, २०३४ बमोजिम)'
    )
  );

  out.push(
    ...addresseeBlock(p.application_date, [
      `श्रीमान् ${orDots(p.registering_officer_title)},`,
      `${orDots(p.registering_office_name)},`,
      `${orDots(p.registering_office_address)} ।`
    ])
  );

  out.push(subjectLine('प्राइभेट फर्म (एकल स्वामित्व व्यवसाय) दर्ता गरिपाउँ ।'));

  out.push(
    bodyPara(
      `महोदय, म तपसिल बमोजिमको विवरण भएको प्राइभेट फर्म (एकल स्वामित्व व्यवसाय) संचालन गर्न इच्छुक भएकोले प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४ तथा प्रचलित कानून बमोजिम नियमानुसारको दस्तुर र आवश्यक कागजातहरु संलग्न गरी यो दरखास्त पेश गरेको छु । मेरो नाममा फर्म दर्ता गरी दर्ता प्रमाणपत्र उपलब्ध गराइदिनुहुन अनुरोध गर्दछु ।`,
      60
    )
  );

  /* the 11-row specification table (क्र.सं. | विवरण | जानकारी) */
  const rows: [string, string][] = [
    ['प्रस्तावित फर्मको नाम (नेपालीमा)', orDots(p.firm_name_np)],
    ['प्रस्तावित फर्मको नाम (अंग्रेजीमा)', orDots(p.firm_name_en)],
    [
      'फर्म रहने ठेगाना',
      `${orDots(p.firm_district)} जिल्ला, ${orDots(p.firm_municipality)} वडा नं. ${orDots(p.firm_ward)}, ${orDots(p.firm_tole)} (सम्पर्कः ${orDots(p.firm_contact)})`
    ],
    ['व्यवसायको उद्देश्य / प्रकृति', orDots(p.business_objectives)],
    ['फर्मको कुल पूँजी (रू.)', `रू. ${orDots(p.firm_capital)}/– (अक्षरेपीः ${orDots(p.firm_capital_words)})`],
    ['प्रोप्राइटरको पूरा नाम, थर', orDots(p.proprietor_name)],
    ['प्रोप्राइटरको स्थायी ठेगाना', orDots(p.proprietor_perm_address)],
    [
      'नागरिकता नं. र जारी जिल्ला/मिति',
      `ना.प्र.नं. ${orDots(p.proprietor_citizenship_no)}, जारी जिल्लाः ${orDots(p.citizenship_district)}, मितिः ${orDots(p.citizenship_date)}`
    ],
    ['बाबु / पतिको नाम', orDots(p.father_or_spouse_name)],
    ['बाजे / ससुराको नाम', orDots(p.grandfather_name)],
    [
      'संलग्न कागजातहरु',
      'नागरिकता प्रतिलिपि, पासपोर्ट साइज फोटो, घरबहाल सम्झौता / लालपुर्जा, मञ्जुरीनामा तथा वडा सिफारिस'
    ]
  ];

  const widths = [792, 3120, 5620];
  out.push(
    new Table({
      width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      borders: { ...ALL_THIN, insideHorizontal: thin, insideVertical: thin },
      rows: [
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: [
            cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0] }),
            cellText('विवरण', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1] }),
            cellText('जानकारी', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[2] })
          ]
        }),
        ...rows.map(
          (r, i) =>
            new TableRow({
              cantSplit: true,
              children: [
                cellText(`${devDigit(i + 1)}.`, SZ.table, { align: AlignmentType.CENTER, width: widths[0] }),
                cellText(r[0], SZ.table, { width: widths[1] }),
                cellText(r[1], SZ.table, { width: widths[2] })
              ]
            })
        )
      ]
    })
  );

  /* the right/left thumbprint boxes */
  out.push(thumbprintLabel(160));
  out.push(thumbprintTable());

  /* the proprietor signature block */
  out.push(emptyLine(60));
  out.push(
    para([run('दरखास्तवाल / प्रोप्राइटरको,', SZ.sign, true)], { after: 40, line: 293 }),
    para([run('दस्तखतः ........................................', SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`नामः ${orDots(p.proprietor_name)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`सम्पर्क नं.ः ${orDots(p.firm_contact)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`मितिः ${orDots(p.application_date)}`, SZ.sign, true)], { after: 200, line: 293 })
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document २ — परिवारको मञ्जुरीनामा पत्र
   (the family consent letter with thumbprint boxes and the
   consent giver signature block)
   ═══════════════════════════════════════════════════════════════ */
function familyConsentDoc(p: SoleProprietorshipPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(
    ...centeredHeading(
      'परिवारको मञ्जुरीनामा पत्र',
      '(प्राइभेट फर्म रजिष्ट्रेशन नियमावली, २०३४ बमोजिम)',
      true
    )
  );

  out.push(
    ...addresseeBlock(p.application_date, [
      `श्रीमान् ${orDots(p.registering_officer_title)},`,
      `${orDots(p.registering_office_name)}, ${orDots(p.registering_office_address)} ।`
    ])
  );

  out.push(subjectLine('प्राइभेट फर्म दर्ता गर्न मञ्जुरी दिएको बारे ।'));

  out.push(
    bodyPara(
      `महोदय, उपर्युक्त सम्बन्धमा मेरो एकाघर सगोलको ${orDots(p.consent_giver_relation)} श्री ${orDots(p.proprietor_name)} (ना.प्र.नं. ${orDots(p.proprietor_citizenship_no)}) ले ${orDots(p.firm_district)} जिल्ला, ${orDots(p.firm_municipality)} वडा नं. ${orDots(p.firm_ward)} मा रू. ${orDots(p.firm_capital)}/– पूँजी लगानी गरी '${orDots(p.firm_name_np)}' नामक प्राइभेट फर्म दर्ता गरी ${orDots(p.business_objectives)} सम्बन्धी व्यवसाय संचालन गर्न तहाँ कार्यालयमा दरखास्त पेश गर्नुभएकोमा सो फर्म दर्ता गरी व्यवसाय संचालन गर्न मेरो पूर्ण मञ्जुरी रहेको व्यहोरा प्रमाणित गर्दछु । भविष्यमा यस फर्मको कारोबार र दायित्वको सम्बन्धमा मेरो कुनै उजुरबाजुर रहने छैन भनी सहीछाप गरिदिएँ ।`,
      60
    )
  );

  /* the right/left thumbprint boxes */
  out.push(thumbprintLabel(160));
  out.push(thumbprintTable());

  /* the consent giver signature block */
  out.push(emptyLine(60));
  out.push(
    para([run('मञ्जुरीनामा दिनेको,', SZ.sign, true)], { after: 40, line: 293 }),
    para([run('दस्तखतः ........................................', SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`नामः ${orDots(p.consent_giver_name)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`नाताः ${orDots(p.consent_giver_relation)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`नागरिकता नं.ः ${orDots(p.consent_giver_citizenship)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`ठेगानाः ${orDots(p.proprietor_perm_address)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`मितिः ${orDots(p.application_date)}`, SZ.sign, true)], { after: 200, line: 293 })
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document ३ — वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र
   (the ward office registration recommendation application with
   the three enclosures)
   ═══════════════════════════════════════════════════════════════ */
function wardRecommendationDoc(p: SoleProprietorshipPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(
    ...centeredHeading(
      'वडा कार्यालयमा पेश गर्ने सिफारिस निवेदन पत्र',
      '(व्यवसाय / प्राइभेट फर्म दर्ताका लागि वडा तहबाट सिफारिस लिन बुझाइने निवेदन)',
      true
    )
  );

  out.push(
    ...addresseeBlock(p.application_date, [
      'श्रीमान् वडा अध्यक्षज्यू,',
      `${orDots(p.firm_municipality)},`,
      `${orDots(p.firm_ward)} नं. वडा कार्यालय, ${orDots(p.firm_district)} ।`
    ])
  );

  out.push(subjectLine('व्यवसाय / प्राइभेट फर्म दर्ता सिफारिस गरिपाउँ ।'));

  out.push(
    bodyPara(
      `महोदय, उपर्युक्त सम्बन्धमा म निवेदक ${orDots(p.proprietor_perm_address)} स्थायी ठेगाना भई हाल यस वडा नं. ${orDots(p.firm_ward)}, ${orDots(p.firm_tole)} स्थित श्री ${orDots(p.landlord_name)} को घर/कोठा (कित्ता नं. ${orDots(p.property_kitta_no)}) बहालमा लिई / आफ्नै घरजग्गामा '${orDots(p.firm_name_np)}' नामक प्राइभेट फर्म दर्ता गरी ${orDots(p.business_objectives)} व्यवसाय संचालन गर्न लागेको छु ।`
    )
  );

  out.push(
    bodyPara(
      `तसर्थ, आवश्यक कागजातहरु (नागरिकता प्रमाणपत्रको प्रतिलिपि, घरबहाल सम्झौता/लालपुर्जाको प्रतिलिपि तथा मञ्जुरीनामा) संलग्न गरी यो निवेदन पेश गरेको छु । नियमानुसार लाग्ने शुल्क बुझी ${orDots(p.registering_office_name)} तथा आन्तरिक राजस्व कार्यालयमा व्यवसाय दर्ता गर्नका लागि सिफारिस उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछु ।`,
      60
    )
  );

  /* the enclosures */
  out.push(
    para(
      [
        run('संलग्न कागजातहरुः', SZ.sign, true),
        run(' १. नागरिकता प्रतिलिपि – १ थान', SZ.sign),
        run('   २. घरबहाल सम्झौता / लालपुर्जा – १ थान', SZ.sign),
        run('   ३. चालु आ.व. को मालपोत/बहाल कर रसिद', SZ.sign)
      ],
      { after: 120, line: 293 }
    )
  );

  /* the applicant signature block */
  out.push(
    para([run('निवेदक,', SZ.sign, true)], { after: 40, line: 293 }),
    para([run('दस्तखतः ........................................', SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`नामः ${orDots(p.proprietor_name)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`प्रोप्राइटर, ${orDots(p.firm_name_np)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`सम्पर्क नं.ः ${orDots(p.firm_contact)}`, SZ.sign, true)], { after: 200, line: 293 })
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document ४ — घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि)
   (the commercial lease agreement under मुलुकी देवानी संहिता,
   २०७४ with clauses १–६, the landlord / proprietor signature
   blocks and the two witnesses)
   ═══════════════════════════════════════════════════════════════ */
function commercialLeaseDoc(p: SoleProprietorshipPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(
    ...centeredHeading(
      'घरबहाल सम्झौता पत्र (व्यावसायिक प्रयोजनको लागि)',
      '(मुलुकी देवानी संहिता, २०७४ को भाग–४ परिच्छेद–९ बमोजिम)',
      true
    )
  );

  out.push(
    bodyPara(
      `लिखितम् ${orDots(p.landlord_address)} बस्ने नागरिकता नं. ${orDots(p.landlord_citizenship)} भएको श्री ${orDots(p.landlord_name)} (यसपछि 'प्रथम पक्ष / घरधनी' भनिएको) तथा ${orDots(p.proprietor_perm_address)} बस्ने नागरिकता नं. ${orDots(p.proprietor_citizenship_no)} भएको '${orDots(p.firm_name_np)}' का प्रोप्राइटर श्री ${orDots(p.proprietor_name)} (यसपछि 'दोस्रो पक्ष / बहालवाला' भनिएको) बीच प्रथम पक्षको हकभोगमा रहेको ${orDots(p.firm_district)} जिल्ला, ${orDots(p.firm_municipality)} वडा नं. ${orDots(p.firm_ward)}, ${orDots(p.firm_tole)} स्थित कित्ता नं. ${orDots(p.property_kitta_no)} को घरको ${orDots(p.rented_portion)} व्यावसायिक प्रयोजनको लागि बहालमा लिने–दिने सम्बन्धमा आज मिति ${orDots(p.rent_agreement_date)} गते निम्न शर्तहरु मञ्जुर गरी यो घरबहाल सम्झौता सम्पन्न गरियोः`,
      60
    )
  );

  const clauses: string[] = [
    `१. बहाल अवधिः यो घरबहाल सम्झौता मिति ${orDots(p.rent_from_date)} देखि मिति ${orDots(p.rent_to_date)} सम्म (${orDots(p.rent_duration)}) लागू रहनेछ । आपसी सहमतिमा नवीकरण गर्न सकिनेछ ।`,
    `२. मासिक बहाल रकम र भुक्तानीः मासिक घरबहाल रकम रू. ${orDots(p.monthly_rent_amount)}/– (अक्षरेपीः ${orDots(p.monthly_rent_words)}) कायम गरिएको छ । दोस्रो पक्षले प्रत्येक महिनाको ${orDots(p.rent_payment_day)} गतेभित्र बहाल रकम भुक्तानी गर्नेछ र प्रचलित कानून बमोजिम घरबहाल कर स्थानीय तहमा दाखिला गरिनेछ ।`,
    '३. बिजुली, पानी र सरसफाई महसुलः बहालमा लिएको भागमा खपत हुने बिजुली, खानेपानी, इन्टरनेट तथा फोहोरमैला महसुल दोस्रो पक्षले समयमै भुक्तानी गर्नुपर्नेछ ।',
    '४. संरचना परिवर्तन र मर्मत सम्भारः घरधनीको लिखित सहमति बिना घरको मूल संरचना भत्काउन वा हेरफेर गर्न पाइने छैन । सानातिना मर्मत दोस्रो पक्षले गर्नेछ ।',
    `५. व्यवसाय दर्ता तथा संचालन मञ्जुरीः बहालमा लिएको उक्त स्थानमा दोस्रो पक्षले '${orDots(p.firm_name_np)}' दर्ता गरी कानूनी रुपमा व्यवसाय संचालन गर्न घरधनीको पूर्ण मञ्जुरी रहेको छ ।`,
    '६. सम्झौता भङ्ग र सूचनाः बहाल अवधि समाप्त हुनुअगावै खाली गर्नुपरेमा वा खाली गराउनुपरेमा कम्तीमा ३५ (पैँतीस) दिन अगावै लिखित सूचना दिनुपर्नेछ ।'
  ];
  for (const c of clauses) out.push(bodyPara(c));

  /* the dual signature table — प्रथम पक्ष (घरधनी) | दोस्रो पक्ष (बहालवाला) */
  const signCell = (label: string, lines: string[]): TableCell =>
    cell(
      [
        para([run(label, SZ.sign, true)], { after: 40, line: 293 }),
        para([run('दस्तखतः ........................................', SZ.sign, true)], { after: 40, line: 293 }),
        ...lines.map((l) => para([run(l, SZ.sign, true)], { after: 40, line: 293 }))
      ],
      { width: 4766, vAlign: VerticalAlignTable.TOP }
    );

  out.push(emptyLine(80));
  out.push(
    new Table({
      width: { size: 9532, type: WidthType.DXA },
      borders: { ...ALL_NONE, insideHorizontal: none, insideVertical: none },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            signCell('प्रथम पक्ष (घरधनी) को सहीछापः', [
              `नामः ${orDots(p.landlord_name)}`,
              `ना.प्र.नं.ः ${orDots(p.landlord_citizenship)}`,
              `सम्पर्क नं.ः ${orDots(p.landlord_contact)}`
            ]),
            signCell('दोस्रो पक्ष (बहालवाला / प्रोप्राइटर) को सहीछापः', [
              `नामः ${orDots(p.proprietor_name)}`,
              `फर्मः ${orDots(p.firm_name_np)}`,
              `सम्पर्क नं.ः ${orDots(p.firm_contact)}`
            ])
          ]
        })
      ]
    })
  );

  /* the witness line — entered names print in place of the dotted
     signature space; blank keeps the dots for hand signing */
  const witnessName = (v: string | undefined | null): string =>
    s(v) || '........................................';
  out.push(
    para(
      [
        run(
          `साक्षीहरुः १. ${witnessName(p.witness_1_name)} (ठेगानाः ${orDots(p.witness_1_address)})   २. ${witnessName(p.witness_2_name)} (ठेगानाः ${orDots(p.witness_2_address)})`,
          SZ.sign
        )
      ],
      { before: 120, after: 200, line: 293 }
    )
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document ५ — आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर
   (PAN / VAT) दर्ता निवेदन तथा कबुलियतनामा
   (the IRD PAN/VAT registration application with the taxpayer
   declaration/undertaking and the three enclosures)
   ═══════════════════════════════════════════════════════════════ */
function irdPanVatDoc(p: SoleProprietorshipPayload): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  out.push(
    ...centeredHeading(
      'आन्तरिक राजस्व कार्यालयमा स्थायी लेखा नम्बर (PAN / VAT) दर्ता निवेदन तथा कबुलियतनामा',
      '(आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ बमोजिम)',
      true
    )
  );

  out.push(
    ...addresseeBlock(p.application_date, [
      'श्रीमान् प्रमुख कर अधिकृतज्यू,',
      `आन्तरिक राजस्व कार्यालय / करदाता सेवा कार्यालय, ${orDots(p.ird_office_location)} ।`
    ])
  );

  out.push(subjectLine(`व्यवसायको स्थायी लेखा नम्बर (${orDots(p.tax_reg_type)}) दर्ता गरिपाउँ ।`));

  out.push(
    bodyPara(
      `महोदय, उपर्युक्त सम्बन्धमा ${orDots(p.registering_office_name)} मा दर्ता नं. ${orDots(p.firm_reg_no)} (मिति ${orDots(p.firm_reg_date)}) मा दर्ता भएको यस '${orDots(p.firm_name_np)}' (ठेगानाः ${orDots(p.firm_municipality)}-${orDots(p.firm_ward)}, ${orDots(p.firm_tole)}, ${orDots(p.firm_district)}) को ${orDots(p.business_objectives)} सम्बन्धी व्यवसायिक कारोबार संचालन गर्नका लागि ${orDots(p.tax_reg_type)} प्रमाणपत्र आवश्यक भएकोले अनलाइन प्रणाली (Taxpayer Portal) मार्फत सबमिसन नं. ${orDots(p.ird_submission_no)} बाट विवरण भरी आवश्यक कागजातहरु संलग्न राखी यो निवेदन पेश गरेको छु ।`,
      60
    )
  );

  /* the taxpayer declaration / undertaking */
  out.push(
    para([run('करदाताको स्वघोषणा / कबुलियतनामाः', SZ.sign, true)], { before: 60, after: 40, line: 293 })
  );
  out.push(
    bodyPara(
      '१. यस व्यवसायबाट हुने सम्पूर्ण आय–व्यय तथा खरिद–बिक्रीको यथार्थ हिसाबकिताब प्रचलित आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२ बमोजिम अद्यावधिक राख्नेछु ।'
    ),
    bodyPara(
      '२. प्रत्येक आर्थिक वर्ष समाप्त भएपछि तोकिएको म्यादभित्र आय विवरण (Tax Return) तथा कर रकम समयमै दाखिला गर्नेछु ।'
    ),
    bodyPara(
      '३. मैले पेश गरेको व्यवसायको ठेगाना, कारोबार विवरण तथा संलग्न कागजातहरु सत्य–तथ्य छन्; झुठा ठहरिएमा प्रचलित कर कानून बमोजिम सहुँला बुझाउँला ।',
      60
    )
  );

  /* the enclosures */
  out.push(
    para(
      [
        run('संलग्न कागजातहरुः', SZ.sign, true),
        run(' १. फर्म दर्ता प्रमाणपत्रको प्रतिलिपि', SZ.sign),
        run('   २. प्रोप्राइटरको नागरिकता प्रतिलिपि', SZ.sign),
        run('   ३. घरबहाल सम्झौता र व्यवसाय स्थलको नक्सा (Location Map)', SZ.sign)
      ],
      { after: 120, line: 293 }
    )
  );

  /* the applicant signature block */
  out.push(
    para([run('निवेदक / प्रोप्राइटर,', SZ.sign, true)], { after: 40, line: 293 }),
    para([run('दस्तखतः ........................................', SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`नामः ${orDots(p.proprietor_name)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`फर्मः ${orDots(p.firm_name_np)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`व्यक्तिगत PAN नं.ः ${orDots(p.proprietor_personal_pan)}`, SZ.sign, true)], { after: 40, line: 293 }),
    para([run(`सम्पर्क नं.ः ${orDots(p.firm_contact)}`, SZ.sign, true)], { after: 200, line: 293 })
  );

  return out;
}

/* ── suggested download filename ─────────────────────────────── */
export function soleProprietorshipFileName(p: SoleProprietorshipPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const firm = ascii(p.firm_name_en) || ascii(p.firm_name_np) || 'Firm';
  const date = ascii(p.application_date).replace(/_/g, '-').slice(0, 12);
  return `Sole_Proprietorship_Registration_${firm}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildSoleProprietorshipDocx(payload: SoleProprietorshipPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* the COMPLETE five-document set, in order */
  children.push(...firmApplicationDoc(payload));
  children.push(...familyConsentDoc(payload));
  children.push(...wardRecommendationDoc(payload));
  children.push(...commercialLeaseDoc(payload));
  children.push(...irdPanVatDoc(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `व्यवसाय / एकल स्वामित्व दर्ता — ${s(payload.firm_name_np) || s(payload.firm_name_en) || 'प्राइभेट फर्म'}`,
    description:
      'eKagajSetu — Business / Sole Proprietorship Registration pack (प्राइभेट फर्म रजिष्ट्रेशन ऐन, २०१४ तथा नियमावली, २०३४; मुलुकी देवानी संहिता, २०७४; आयकर ऐन, २०५८ तथा मूल्य अभिवृद्धि कर ऐन, २०५२) auto-generated document set',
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
