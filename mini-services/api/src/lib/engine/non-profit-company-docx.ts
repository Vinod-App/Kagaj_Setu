/* ═══════════════════════════════════════════════════════════════
   Non Profit Company (मुनाफा वितरण नगर्ने कम्पनी) — dedicated
   DOCX renderer.

   Strictly matches Non_Profit_Company_Full_Template.docx /
   Non_Profit_Company_Full_Pack.docx (Nepali Unicode, Kalimati
   font, Companies Act 2063 Sections 18(6), 20(4), and 4(1)):

     Part 1: प्रबन्धपत्र (दफा १८(६)) — Sections 1–17, full objectives
             (क–ङ + optional extras), activities ((क)–(ज) incl.
             (ज)(1)–(6)), mandatory 15-day license-copy clause,
             5-row founders & witnesses table, drafter block.
     Part 2: नियमावली (दफा २०(४)) — Chapters 1–5, Rules 1–39,
             5-row founders & witnesses table (incl. साक्षीको सहिछाप),
             drafter block.
     Part 3: संस्थापना निवेदन (दफा ४(१)) — Formal OCR application,
             तपसिल (1–3), 2-column applicants signature grid (1–5).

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
  heading: 26,      /* 13pt */
  subheading: 22,   /* 11pt */
  body: 20,         /* 10pt */
  table: 17,        /* 8.5pt */
  sign: 19          /* 9.5pt */
} as const;

const SHADE = 'F1F5F9';

export interface NpcFounderRow {
  name: string;
  addr: string;
  phone: string;
  father: string;
  id: string;
  witness_name: string;
  witness_address: string;
  witness_citizenship: string;
}

export interface NonProfitCompanyPayload {
  /* Step 1 — Company Identity & Capital Metadata */
  company_name_np: string;
  company_name_en: string;
  registered_address: string;
  ocr_address: string;
  app_date: string;
  initial_capital: string;
  membership_fee: string;
  board_count: string;
  board_tenure: string;
  b1: string;
  b2: string;
  b3: string;
  b4: string;
  b5: string;
  /* Step 2 — Objectives & Activities */
  objectives: string[];
  activities: string[];
  /* Step 3 — 5 Founders & Witnesses */
  founders: NpcFounderRow[];
  /* Step 4 — Drafter & Execution Metadata */
  drafter_name: string;
  drafter_license: string;
  draft_date: string;
  /* Optional Admin boilerplate note */
  legal_boilerplate_note?: string;
}

export const DEFAULT_NPC_OBJECTIVES: string[] = [
  'क) विद्यालयको पहुँच बाहिर रहेका तथा विद्यालय गएर पनि बीचैमा पढाइ छाडेका विद्यार्थीहरुको पहिचान गरी तिनीहरुको समस्या पहिल्याई समस्याको समाधान गर्ने र अध्ययन कार्यलाई निरन्तरता दिने कार्यमा सहयोग गरी विद्यालय छाड्ने दरमा कमी ल्याउने ।',
  'ख) गरिब, जेहेन्दार तथा असहाय विद्यार्थीहरुको लागि छात्रवृत्ति, पाठ्यपुस्तक तथा विद्यालय पोशाक प्रदान गरी विद्यालय तह तथा उच्च तहसम्मको शिक्षा हासिल गर्न सहयोग गर्ने ।',
  'ग) पठन पाठनको लागि आवश्यक पर्ने विद्यालयको भवन निर्माण गर्ने कार्यमा आर्थिक तथा प्राविधिक सहयोग उपलब्ध गराउने ।',
  'घ) विद्यालयलाई आवश्यक पर्ने शैक्षिक, खेलकुद तथा प्रयोगशालाका सामग्रीहरु उपलब्ध गराई गुणस्तरीय शिक्षा प्रदान गर्न सहयोग गर्ने ।',
  'ङ) राष्ट्रिय तथा अन्तर्राष्ट्रिय स्तरमा शैक्षिक गोष्ठी, मेला तथा अन्तरक्रिया कार्यक्रमको आयोजना गरी शिक्षा क्षेत्रमा विकास भएका नयाँ एवं नवीनतम प्रविधिहरु भित्र्याई शैक्षिक क्रियाकलापहरु सञ्चालन गर्न सहयोगी भूमिका खेल्ने ।'
];

export const DEFAULT_NPC_ACTIVITIES: string[] = [
  '(क) कम्पनीलाई आवश्यक पर्ने जग्गा, भवन, सवारी साधन र आवश्यक उपकरण खरिद गर्ने वा भाडामा लिई प्रयोग गर्ने तथा कम्पनीलाई आवश्यक नपर्ने कम्पनीको नाममा रहेका जग्गा, सवारी साधन तथा उपकरणहरु बिक्री गर्ने ।',
  '(ख) कम्पनीलाई आवश्यक पर्ने कर्मचारी नियुक्त गर्ने तथा तिनको सेवाका शर्तहरु निर्धारण गर्ने ।',
  '(ग) कम्पनीमा लगानी भएको शेयरको रकम तथा त्यसबाट आर्जित रकम बैंकमा जम्मा गरी बैंक खाता संचालन गर्ने ।',
  '(घ) कम्पनीलाई आवश्यक पर्ने रकम बैंक वा वित्तीय संस्थाबाट धितो राखी वा नराखी कर्जा लिने ।',
  '(ङ) राष्ट्रिय तथा अन्तर्राष्ट्रिय पत्रपत्रिका, रेडियो, टेलिभिजन, वेबसाइट लगायत विभिन्न संचार माध्यमहरुबाट कम्पनीले गर्ने कार्यहरुको बारेमा प्रचार प्रसार गर्ने ।',
  '(च) उल्लेखित उद्देश्यहरु हासिल गर्न स्वदेश वा विदेशमा शाखा/उपशाखा खोल्न वा आवश्यकता अनुसार सम्बन्धित निकायबाट प्राप्त हुन सक्ने सहयोगको नियमानुसार माग गर्ने ।',
  '(छ) नेपाल सरकार तथा अन्य निकायबाट प्राप्त हुने सहयोगको नियमानुसार माग गर्ने ।',
  '(ज) अन्य आवश्यक कुराहरु :',
  '(1) कम्पनीको नाममा विभिन्न प्रकारका बिलहरु जस्तै बिल अफ एक्सचेन्ज, लेटर अफ क्रेडिट, ड्राफ्ट, नेगोसिएबल र ट्रान्सफरएबल बिलहरु तथा ग्यारेण्टी स्वीकृत गर्न, जारी गर्न तथा दरपिठ गर्न सक्नेछ ।',
  '(2) चुस्त प्रशासनिक व्यवस्थापन गर्न, अनुशासन कायम गर्न, आर्थिक सुशासन कायम गर्न, विभिन्न प्रकारका कोषहरुको व्यवस्था गरी सञ्चालन गर्न, नियम, विनियमहरु बनाउन र लागू गर्न सक्नेछ ।',
  '(3) स्वदेशी तथा विदेशी कम्पनीहरुबाट समय-समयमा हुने शैक्षिक प्रदर्शनीहरुमा सहभागी हुने र यस्ता कार्यक्रमहरु आयोजना तथा व्यवस्थापन गर्ने ।',
  '(4) कम्पनीको जायजेथाहरुको बीमा गराउने ।',
  '(5) कम्पनीको उद्देश्यसँग मिल्दोजुल्दो उद्देश्य भएका स्वदेशी तथा विदेशी कम्पनी, व्यक्ति, फर्म, उद्योग, योजना, परियोजना वा संघसंस्थाहरुसँग संयुक्त भई कार्य गर्ने ।',
  '(6) सरकारी तथा गैरसरकारी संघसंस्था, कम्पनीसँग समन्वय र सहभागितामा कम्पनीले विभिन्न कार्यहरु गर्नेछ ।'
];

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
  } = {}
): Paragraph =>
  new Paragraph({
    children,
    alignment: opts.align ?? AlignmentType.LEFT,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    ...(opts.indentLeft ? { indent: { left: opts.indentLeft } } : {}),
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 55,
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
const CELL_MARGIN = { top: 65, bottom: 65, left: 80, right: 80 } as const;

function multiLineCell(
  lines: string[],
  opts: { widthPct: number; bold?: boolean; shade?: boolean; align?: Align }
): TableCell {
  return new TableCell({
    width: { size: opts.widthPct, type: WidthType.PERCENTAGE },
    margins: CELL_MARGIN,
    ...(opts.shade
      ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: SHADE } }
      : {}),
    children: lines.map((line, i) =>
      para([run(line, SZ.table, opts.bold ?? false)], {
        align: opts.align ?? AlignmentType.LEFT,
        after: i === lines.length - 1 ? 0 : 25,
        line: 225
      })
    )
  });
}

function normalizedFounders(rows: NpcFounderRow[]): NpcFounderRow[] {
  const out = (rows ?? []).slice(0, 10);
  while (out.length < 5) {
    out.push({
      name: '',
      addr: '',
      phone: '',
      father: '',
      id: '',
      witness_name: '',
      witness_address: '',
      witness_citizenship: ''
    });
  }
  return out;
}

function buildMoaFoundersTable(founders: NpcFounderRow[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_ALL,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          multiLineCell(['संस्थापकको नाम,', 'ठेगाना र सहिछाप'], { widthPct: 26, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['बाबु/पतिको नाम'], { widthPct: 16, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['नागरिकता नं. र', 'जिल्ला / राहदानी नं.'], { widthPct: 18, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['साक्षीको नाम, थर,', 'ठेगाना र सहिछाप'], { widthPct: 24, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['साक्षीको नागरिकता', 'नं. र जिल्ला'], { widthPct: 16, bold: true, shade: true, align: AlignmentType.CENTER })
        ]
      }),
      ...founders.map((f) =>
        new TableRow({
          children: [
            multiLineCell([
              `नाम : ${orDots(f.name)}`,
              `ठेगाना : ${orDots(f.addr)}`,
              `फोन नं. : ${orDots(f.phone)}`,
              'दस्तखत : ............'
            ], { widthPct: 26 }),
            multiLineCell([orDots(f.father)], { widthPct: 16, align: AlignmentType.CENTER }),
            multiLineCell([orDots(f.id)], { widthPct: 18, align: AlignmentType.CENTER }),
            multiLineCell([
              `नाम : ${orDots(f.witness_name)}`,
              `ठेगाना : ${orDots(f.witness_address)}`,
              'दस्तखत : ............'
            ], { widthPct: 24 }),
            multiLineCell([orDots(f.witness_citizenship)], { widthPct: 16, align: AlignmentType.CENTER })
          ]
        })
      )
    ]
  });
}

function buildAoaFoundersTable(founders: NpcFounderRow[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS_ALL,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          multiLineCell(['संस्थापकको नाम,', 'ठेगाना र सहिछाप'], { widthPct: 24, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['बाबु/पतिको नाम'], { widthPct: 14, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['नागरिकता नं. र', 'जिल्ला / राहदानी नं.'], { widthPct: 15, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['साक्षीको', 'सहिछाप'], { widthPct: 12, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['साक्षीको नाम,', 'थर, ठेगाना'], { widthPct: 21, bold: true, shade: true, align: AlignmentType.CENTER }),
          multiLineCell(['साक्षीको नागरिकता', 'नं. र जिल्ला'], { widthPct: 14, bold: true, shade: true, align: AlignmentType.CENTER })
        ]
      }),
      ...founders.map((f) =>
        new TableRow({
          children: [
            multiLineCell([
              `नाम : ${orDots(f.name)}`,
              `ठेगाना : ${orDots(f.addr)}`,
              `फोन नं. : ${orDots(f.phone)}`,
              'दस्तखत : ............'
            ], { widthPct: 24 }),
            multiLineCell([orDots(f.father)], { widthPct: 14, align: AlignmentType.CENTER }),
            multiLineCell([orDots(f.id)], { widthPct: 15, align: AlignmentType.CENTER }),
            multiLineCell(['............'], { widthPct: 12, align: AlignmentType.CENTER }),
            multiLineCell([
              `नाम : ${orDots(f.witness_name)}`,
              `ठेगाना : ${orDots(f.witness_address)}`
            ], { widthPct: 21 }),
            multiLineCell([orDots(f.witness_citizenship)], { widthPct: 14, align: AlignmentType.CENTER })
          ]
        })
      )
    ]
  });
}

function drafterBlock(p: NonProfitCompanyPayload): Paragraph[] {
  return [
    para(
      [run(`मस्यौदाकार : अधिवक्ता ${orDots(p.drafter_name)}   प्र.प.नं. ${orDots(p.drafter_license)}`, SZ.sign, true)],
      { before: 160, after: 30 }
    ),
    para([run(`इति संवत् ${orDots(p.draft_date)} शुभम् ।`, SZ.sign)], { after: 40 })
  ];
}

function buildMoa(p: NonProfitCompanyPayload, founders: NpcFounderRow[]): Array<Paragraph | Table> {
  const nameNp = orDots(p.company_name_np);
  const nameEn = orDots(p.company_name_en);
  const addr = orDots(p.registered_address);
  const initCap = orDots(p.initial_capital || 'रू. २५,००,०००/–');
  const memFee = orDots(p.membership_fee || 'रू. १०,०००/–');
  const objs = (p.objectives ?? []).map((x) => s(x)).filter(Boolean);
  const acts = (p.activities ?? []).map((x) => s(x)).filter(Boolean);
  const finalObjs = objs.length ? objs : DEFAULT_NPC_OBJECTIVES;
  const finalActs = acts.length ? acts : DEFAULT_NPC_ACTIVITIES;

  return [
    para([run('दफा 18 को उपदफा (6) सँग सम्बन्धित', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 20 }),
    para([run('कम्पनी ऐन, 2063 अन्तर्गत संस्थापित', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 20 }),
    para([run('(मुनाफा वितरण नगर्ने कम्पनी)', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 30 }),
    para([run(`${nameNp} को`, SZ.heading, true)], { align: AlignmentType.CENTER, after: 20 }),
    para([run('प्रबन्धपत्र', SZ.heading, true, true)], { align: AlignmentType.CENTER, after: 140 }),

    para([run(`1. कम्पनीको नाम : यस कम्पनीको नाम ${nameNp} हुनेछ । यसलाई अंग्रेजीमा ${nameEn} भनिनेछ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 270 }),
    para([run(`2. कम्पनीको रजिष्टर्ड कार्यालय : यस कम्पनीको रजिष्टर्ड कार्यालय ${addr} मा रहने छ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 270 }),
    para([run('3. कम्पनीले गर्ने व्यवसाय वा कारोबारको प्रकृति :- कम्पनी मुनाफा रहित, जनहितकारी, सामाजिक प्रकृतिको सेवामूलक हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 270 }),

    para([run('4. कम्पनीको उद्देश्य : यसका उद्देश्यहरु देहाय बमोजिम हुनेछन् :-', SZ.body, true)], { after: 35 }),
    ...finalObjs.map((line) => para([run(line, SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 260, after: 35, line: 265 })),
    para([run('2) कम्पनीले उपदफा (1) बमोजिमको उद्देश्य प्रचलित कानून बमोजिम सम्बन्धित निकायबाट अनुमति वा इजाजत प्राप्त गर्नुपर्ने भएमा सो प्राप्त गरी मात्र कार्यान्वयन गर्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 35, line: 265 }),
    para([run('3) उपदफा (1) मा उल्लिखित उद्देश्यको सम्बन्धमा अनुमति वा इजाजत प्राप्त गरेको 15 दिनभित्र त्यस्तो अनुमति वा इजाजत पत्रको प्रतिलिपि कार्यालयमा पेश गरिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 55, line: 265 }),

    para([run('5. कम्पनीको उद्देश्य प्राप्त गर्न गरिने कामहरु : यस कम्पनीले दफा 3 बमोजिमका उद्देश्य प्राप्त गर्न देहायका कामहरु गर्नेछ :-', SZ.body, true)], { after: 35 }),
    ...finalActs.map((line) => para([run(line, SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 260, after: 35, line: 265 })),

    para([run(`6. कम्पनीको प्रारम्भिक पूँजी रकम : कम्पनी संचालनार्थ प्रारम्भिक पूँजी रकम हाल ${initCap} आवश्यक देखिएको छ । उक्त रकम दाताहरु एवं संचालकहरुको सहयोगबाट प्राप्त गरिनेछ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 270 }),
    para([run('7. कम्पनीको लागि शेयर पूँजी आवश्यक नपर्ने :', SZ.body, true)], { after: 30 }),
    para([run('1) यो कम्पनी संस्थापना गर्दा कुनै शेयर पूँजी आवश्यक पर्ने छैन । तर कम्पनीले आफ्ना सदस्यहरुबाट कुनै किसिमको सदस्यता शुल्क र कसैबाट कुनै दान वा अनुदान प्राप्त गर्न सक्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run(`2) कम्पनीको सदस्य बन्ने व्यक्तिहरुले एकमुष्ट ${memFee} कम्पनीलाई बुझाउनु पर्नेछ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run('3) कम्पनीका सदस्यहरुबाट प्राप्त एकमुष्ट रकम, अनुदान रकम वा स्थापना शुल्क बापतको रकम छुट्टै कोषमा गरिनेछ र सो रकम कम्पनीको पूँजी हुनेछ । यस्तो रकम कम्पनीको नियमित कारोबारको सिलसिलामा वा कम्पनीको उद्देश्य हासिल गर्न खर्च गर्न सकिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run('4) कम्पनीको उद्देश्य परिपूर्ति गर्न छुट्टै अक्षय कोषको स्थापना संचालन गर्न सकिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 55, line: 265 }),

    para([run('8. मुनाफा वितरण गर्न नपाउने :', SZ.body, true)], { after: 30 }),
    para([run('1) कम्पनीको आर्जन गरेको मुनाफाबाट लाभांश, बोनस वा अन्य कुनै रकम यसका सदस्य वा कर्मचारीलाई वितरण गरिने छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run('2) कम्पनीले आर्जन गरेको मुनाफा कम्पनीले पूँजी वृद्धि गर्न वा कम्पनीको उद्देश्य प्राप्तिका लागि मात्र खर्च गरिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 55, line: 265 }),

    para([run('9. कम्पनीको सदस्यता प्राप्ति र नवीकरण :', SZ.body, true)], { after: 30 }),
    para([run('9.1 कम्पनीको सदस्यता प्राप्तिका लागि आवश्यक शर्त तथा योग्यता : यस कम्पनीको सदस्यको लागि देहाय बमोजिमको शर्त तथा योग्यता निर्धारण गरिएको छ । क) नेपाली नागरिक हुनु पर्ने । ख) 16 वर्ष पूरा गरेको हुनु पर्ने । ग) नैतिक पतन हुने फौजदारी मुद्दामा अदालतबाट सजाय नपाएको हुनु पर्ने । घ) मानसिक सन्तुलन नगुमाएको हुनु पर्ने । ङ) सार्वजनिक सम्पत्ति हिनामिना गरेको नठहरेको हुनु पर्ने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run('9.2 सदस्यहरुको किसिम : यस कम्पनीमा देहाय बमोजिम 3 प्रकारका सदस्यहरुको वर्गीकरण गरिएको छ । क) संस्थापक सदस्य : यस कम्पनी दर्ता हुँदाको बखत कम्पनीको प्रबन्धपत्र तथा नियमावलीमा हस्ताक्षर गर्ने व्यक्तिहरु कम्पनीको संस्थापक सदस्य मानिनेछन् । साथै संस्थापक सदस्य स्वतः आजीवन सदस्य प्राप्त गर्न सक्नेछन् । ख) आजीवन सदस्य : संस्थाको विकासको लागि विशेष सहयोग पुऱ्याउन इच्छुक व्यक्तिहरुलाई तोकिएको प्रक्रिया अन्तर्गत कम्पनीको संचालक समितिले आजीवन सदस्यता प्रदान गर्न सक्नेछ । ग) मानार्थ सदस्य : संस्थाको उद्देश्य कार्यान्वयनमा अतुलनीय योगदान पुऱ्याउने प्रतिष्ठित स्वदेशी एवं विदेशी नागरिकलाई कम्पनीले मानार्थ सदस्य प्रदान गर्न सक्नेछ । तर मानार्थ सदस्यहरुको मताधिकार रहने छैन र कुनै प्रकारको शुल्क तिर्नु बुझाउनु पर्ने छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run('9.3 सदस्यता प्राप्त गर्न सक्ने : उल्लेखित दफा 9(1) बमोजिमको योग्यता भएको व्यक्तिले दफा 9(2) बमोजिमको कम्पनीको आजीवन सदस्यता प्राप्तिका लागि निवेदन गरेमा कम्पनीको संचालक समितिले तोकिएको प्रक्रिया तथा शुल्क लिई सदस्यता प्रदान गर्न सक्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 30, line: 265 }),
    para([run('9.4 नवीकरण गरी राख्नु नपर्ने : यस कम्पनीमा सदस्यता हुन चाहने व्यक्तिहरुले एकमुष्ट रकम बुझाई आजीवन सदस्य मात्र लिन सक्ने भएको र साधारण सदस्यको व्यवस्था नगरिएकोले नवीकरण गर्ने व्यवस्था गरिएको छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 55, line: 265 }),

    para([run('10. सदस्यता हस्तान्तरण नहुने : कम्पनी सदस्यता कुनै किसिमले हस्तान्तरण हुने छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('11. सदस्यता समाप्त हुने अवस्था : यस कम्पनी सदस्यता देहायको अवस्थामा कायम रहने छैन । क) कम्पनीको सदस्यताबाट राजीनामा दिएमा, ख) कम्पनीको सदस्यको मृत्यु भएमा, ग) कुनै संगठित संस्था कम्पनीको सदस्य भएकोमा त्यस्तो संस्था खारेज भएमा वा अन्य संगठित संस्थासँग गाभिएमा, घ) कम्पनीको सदस्य दामासाहीमा परेमा, ङ) प्रचलित कानून बमोजिम कम्पनीको सदस्य कायम रहन अयोग्य भएमा, च) कम्पनीको दफा 9(1) बमोजिम सदस्यको अयोग्यता ठहर भएमा ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('12. दायित्व सीमित हुने : कुनै सदस्यले लिखित रूपमा स्वीकार गरेको अवस्था बाहेक कम्पनीको ऋण वा दायित्वमा यसको सदस्य जिम्मेवार हुनेछैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('13. अन्य आवश्यक कुराहरु :', SZ.body, true)], { after: 30 }),
    para([run('1) कम्पनीको संस्थापन गर्दा लागेको खर्च कम्पनीले नै व्यहोर्नु पर्ने कुराहरु यस कम्पनीको संस्थापन पूर्व र कम्पनी संस्थापना गर्दा वा सो पछि भए गरेको खर्चमा पनि कम्पनीको नाममा आर्जित सम्पत्तिबाट त्यसको भुक्तानी गरिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 28, line: 265 }),
    para([run('2) कम्पनीले कारोबार शुरु गर्दाको अवस्थामा संस्थापकले सदस्यता बापत बुझाउनु पर्ने रकम तत्काल बुझाउनु पर्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 28, line: 265 }),
    para([run('3) कम्पनीको काम शुरु गर्दाको अवस्थामा संस्थापक वा अन्य कुनै व्यक्तिबाट कम्पनीले कुनै किसिमसँग कुनै सम्पत्ति प्राप्त गर्ने कुरा संस्थापक वा अन्य व्यक्तिबाट कम्पनी संचालनको सिलसिलामा घर जग्गा वा अन्य सम्पत्ति धितो जमानतको रुपमा बैंक वा वित्तीय संस्थामा राखी व्यवसाय संचालन गर्न सक्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 28, line: 265 }),
    para([run('4) संस्थापक वा अन्य कुनै व्यक्तिले कम्पनीबाट कुनै विशेष सहुलियत वा अधिकार पाउने कुरा : संस्था वा अन्य कुनै व्यक्तिले यस कम्पनीको सम्पूर्ण संचालक समितिको पूर्ण बैठकको निर्णयद्वारा कुनै पनि किसिमको विशेष सहुलियत वा अधिकार पाउन सक्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 28, line: 265 }),
    para([run('5) यस कम्पनीको छुट्टै छाप हुनेछ र कम्पनीको तर्फबाट तयार पारिने कुनै पनि कागजमा सोही छापले प्रमाणित गरी राखिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 28, line: 265 }),
    para([run('6) यस कम्पनीले आफ्नो दैनिक कार्य संचालनको लागि यसै कम्पनीको प्रबन्धपत्र, नियमावली तथा प्रचलित कानूनसँग नबाझिने गरी विनियम बनाई लागू गर्न सक्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 28, line: 265 }),
    para([run('7) यस प्रबन्धपत्रमा नपरेका कुराहरु कम्पनी ऐन, 2063 अनुसार हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, indentLeft: 200, after: 55, line: 265 }),

    para([run('14. कम्पनीको प्रकृति अनुरुप कुनै थप व्यवस्था गर्ने भए : कम्पनीको प्रकृति अनुरुप थप व्यवस्था गर्न जरुरी नभएकोले हाल सो सम्बन्धमा व्यवस्था गरिएको छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('15. प्रबन्धपत्रमा संशोधन भएमा लागू हुने अवस्था : यस प्रबन्धपत्रमा कम्पनीले कुनै संशोधन गर्नु पर्ने भएमा कम्पनी ऐनको दफा 83 बमोजिम प्रस्ताव पारित गरी सो प्रस्ताव कार्यालयबाट अभिलेख भएपछि मात्र प्रबन्धपत्रमा संशोधन भएको मानिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('16. प्रबन्धपत्र बाझिएको हदसम्म अमान्य हुने : यस प्रबन्धपत्रमा लेखिएको कुरा कम्पनी ऐन, 2063 वा अन्य प्रचलित कानूनसँग बाझिएमा बाझिएको हदसम्म स्वतः बदर हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run(`17. संस्थापकहरुको विवरण र उद्घोषण : हामी "${nameNp}" का संस्थापकहरुले यो कम्पनी संस्थापना गरी प्रचलित कानून बमोजिम संचालन गर्न मञ्जुर गरेका छौं । यो प्रबन्धपत्रमा उल्लेखित हाम्रो नाम, ठेगाना, हस्ताक्षर र साक्षी सम्बन्धी व्यहोरा ठीक साँचो हो । कुनै कारणले झुट्टा ठहरिन गएमा कम्पनी दर्ता पश्चात सिर्जना हुने दायित्व व्यहोर्न हामी तयार छौं । यो प्रबन्धपत्रमा लेखिएका कुरा साँचो हो, झुट्टा ठहरे कानून बमोजिम सहँला बुझाउँला भनी सहीछाप गरेका छौं ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, after: 90, line: 265 }),

    buildMoaFoundersTable(founders),
    ...drafterBlock(p),
    ...(s(p.legal_boilerplate_note) ? [para([run(s(p.legal_boilerplate_note), SZ.sign)], { after: 40 })] : [])
  ];
}

function buildAoa(p: NonProfitCompanyPayload, founders: NpcFounderRow[]): Array<Paragraph | Table> {
  const nameNp = orDots(p.company_name_np);
  const nameEn = orDots(p.company_name_en);
  const addr = orDots(p.registered_address);
  const bCount = orDots(p.board_count || '५');
  const bTenure = orDots(p.board_tenure || '४');

  return [
    para([run('दफा 20 को उपदफा (4) सँग सम्बन्धित', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 20, pageBreakBefore: true }),
    para([run('कम्पनी ऐन, 2063 अन्तर्गत संस्थापित', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 20 }),
    para([run('(मुनाफा वितरण नगर्ने कम्पनी)', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 30 }),
    para([run(`${nameNp} को`, SZ.heading, true)], { align: AlignmentType.CENTER, after: 20 }),
    para([run('नियमावली', SZ.heading, true, true)], { align: AlignmentType.CENTER, after: 120 }),

    para([run('परिच्छेद 1 — प्रारम्भिक', SZ.subheading, true)], { align: AlignmentType.CENTER, after: 60 }),
    para([run(`1. कम्पनीको नाम : यस कम्पनीको नाम ${nameNp} हुनेछ । यसलाई अंग्रेजीमा ${nameEn} भनिनेछ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run(`2. कम्पनीको रजिष्टर्ड कार्यालय रहने ठेगाना : यस कम्पनीको रजिष्टर्ड कार्यालय ${addr} मा रहने छ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run(`3. परिभाषा : विषय वा प्रसङ्गले अर्को अर्थ नलागेमा यस नियमावलीमा : क) ऐन भन्नाले कम्पनी ऐन, 2063 सम्झनु पर्छ । ख) कार्यालय भन्नाले कम्पनी रजिष्ट्रारको कार्यालयलाई सम्झनु पर्छ । ग) कम्पनी भन्नाले "${nameNp}" लाई जनाउनेछ । घ) संचालक समिति भन्नाले यस कम्पनीको संचालक समितिलाई जनाउनेछ । ङ) सभा भन्नाले यस कम्पनीको साधारण सभालाई जनाउनेछ । च) विनियम भन्नाले यस कम्पनीको प्रबन्धपत्र तथा नियमावलीको अधीनस्थ रही कार्यालय संचालनार्थ बन्ने विनियमलाई जनाउनेछ । छ) पदाधिकारी भन्नाले कम्पनीको संचालक, कार्यकारी प्रमुख, प्रबन्धकलाई जनाउनेछ ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('4. कम्पनीको उद्देश्य : कम्पनीको उद्देश्य प्रबन्धपत्रको दफा 4 मा उल्लेख भए बमोजिम हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),

    para([run('परिच्छेद 2 — साधारण सभा', SZ.subheading, true)], { align: AlignmentType.CENTER, before: 80, after: 60 }),
    para([run('5. कम्पनीको सभा बोलाउने तरिका र सभाका लागि दिनु पर्ने सूचना सम्बन्धी कुराहरु : 1) यस कम्पनीको साधारण सभा देहाय बमोजिम हुनेछन् : क) वार्षिक साधारण सभा, ख) विशेष साधारण सभा । 2) यस कम्पनीको प्रथम वार्षिक साधारण सभा कम्पनी संस्थापना भएको मितिले 1 (एक) वर्ष भित्रमा गरिनेछ र त्यसपछिका वार्षिक साधारण सभाहरु आर्थिक वर्ष समाप्त भएको मितिले 6 (छ) महिना भित्र गरिनेछ । 3) वार्षिक साधारण सभा गर्न कम्तीमा 21 (एक्काइस) दिन अगावै र विशेष साधारण सभा गर्न कम्तीमा 7 दिन अगावै सूचना दिइनेछ । 4) संचालक समितिको अध्यक्ष वा तोकेको पदाधिकारीले साधारण सभा बोलाउनेछ । 5) तोकिएको पदाधिकारीले नबोलाएमा कम्तीमा 51 प्रतिशत संचालक उपस्थित भई साधारण सभा बोलाउन सक्नेछन् । 6) गणपूरक संख्या नपुगेमा 15 दिनको म्याद दिई पुनः साधारण सभा बोलाइनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('6. साधारण सभाको कार्यविधि : 1) अध्यक्षता संचालक समितिको अध्यक्षले गर्नेछ । 2) अध्यक्ष अनुपस्थित भएमा उपस्थित शेयरधनी/सदस्य मध्येबाट छानिएको व्यक्तिले अध्यक्षता गर्नेछ । 3) गणपूरक संख्या यकिन गरी सभा संचालन हुनेछ । 4) प्रत्येक प्रस्तावमा छलफल गरी निर्णय हुनेछ । 5) बहुमतको आधारमा निर्णय हुनेछ; विशेष प्रस्तावको हकमा 75 प्रतिशत मत चाहिनेछ । 6) मत बराबर भएमा अध्यक्षको निर्णायक मत हुनेछ । 7) 75 प्रतिशत स्वीकृति बिना सूचना बाहिरको विषयमा निर्णय हुने छैन । 8) मत संकलन अध्यक्षले तोकेको प्रक्रिया अनुसार हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('7. साधारण सभामा पेश गर्ने अन्य विषय : सर्वसम्मत सहमति भएमा नयाँ प्रस्ताव प्रस्तुत गर्न सकिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('8. विशेष प्रस्ताव : विनियम तर्जुमा गरी विशेष प्रस्तावबाट पारित गरी लागू गर्न सकिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('9. विशेष साधारण सभा : ऐन बमोजिम विशेष साधारण सभा बोलाउन सक्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('10. गणपूरक संख्या : कुल सदस्यहरुको 67 प्रतिशत भन्दा बढी उपस्थित नभई काम कारबाही हुने छैन; पुनः बोलाइएको सभामा 51 प्रतिशत भए पुग्नेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('11. मतदान : एक सदस्य एक मतको आधारमा मतदान हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('12. साधारण सभाको निर्णयको विवरणको अभिलेख : 1) छुट्टै अभिलेख राखी अध्यक्ष तथा कम्पनी सचिवले हस्ताक्षर गर्ने । 2) रजिष्टर्ड कार्यालयमा राखी सदस्यलाई निरीक्षण गर्न दिने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),

    para([run('परिच्छेद 3 — संचालक समिति', SZ.subheading, true)], { align: AlignmentType.CENTER, before: 80, after: 60 }),
    para([run(`13. संचालक समितिको गठन, संख्या र कार्यकाल : 1) नियुक्ति/निर्वाचन वार्षिक साधारण सभाबाट हुनेछ । 2) ${bCount} जनाको संचालक समिति हुनेछ । 3) कार्यकाल ${bTenure} वर्षको हुनेछ । 4) रिक्त पदमा बाँकी अवधिको लागि संचालक समितिले नियुक्त गर्न सक्नेछ । 5) वैकल्पिक संचालक नियुक्त गर्न सकिनेछ । 6) प्रथम संचालक समिति : क) ${orDots(p.b1)} ख) ${orDots(p.b2)} ग) ${orDots(p.b3)} घ) ${orDots(p.b4)} ङ) ${orDots(p.b5)} ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('14. संचालक पुनः नियुक्त हुन सक्ने वा नसक्ने : संचालकहरु पुनः नियुक्त हुन सक्नेछन् ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('15. संचालकको पारिश्रमिक, भत्ता र सुविधा : नियमित तलब सुविधा लिन पाइने छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('16. संचालकको योग्यता : सदस्यता प्राप्त व्यक्ति मात्र संचालक हुन सक्नेछन् ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('17. संचालक समितिको काम, कर्तव्य र अधिकारहरु : क) संचालन, रेखदेख, निरीक्षण र व्यवस्थापन, ख) आर्थिक स्रोत जुटाउने, ग) उद्देश्य कार्यान्वयन, घ) कार्यक्रम निश्चित गर्ने, ङ) विनियम बनाउने, च) सल्लाहकार नियुक्त गर्ने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('18. अधिकार प्रत्यायोजन व्यवस्था : निर्णय गरी अधिकार प्रत्यायोजन गर्न सकिनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('19. प्रबन्ध संचालक सम्बन्धी व्यवस्था : 1 जना प्रबन्ध संचालक नियुक्त गर्न सकिनेछ । 19.1 योग्यता, पारिश्रमिक तथा काम, कर्तव्य र अधिकार प्रबन्धपत्र/नियमावली तथा ऐन बमोजिम हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('20. प्रमुख कार्यकारी अधिकृत सम्बन्धी व्यवस्था : प्रबन्ध संचालकको व्यवस्था भएकोले अन्य व्यवस्था गरिएको छैन ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('21. संचालक समितिको बैठक बोलाउने : अध्यक्षको निर्देशनमा कम्पनी सचिवले बोलाउनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('22. संचालक समितिका बैठक सम्बन्धी कार्यविधि : 1) आवश्यकता अनुसार वा 25% संचालकको मागमा 15 दिन भित्र । 2) लिखित वा विद्युतीय माध्यमबाट सूचना । 3) स्वयं वा वैकल्पिक संचालक उपस्थित । 4) 51% गणपूरक संख्या । 5) अध्यक्षको अध्यक्षता । 6) बहुमत/निर्णायक मत । 7) असहमति राय राख्न पाउने । 8) सर्वसम्मत लिखित सहमति ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('23. संचालक समितिको निर्णयको अभिलेख : 1) माइन्युटमा कम्तीमा 51% उपस्थित संचालकको सही । 2) विद्युतीय/कम्प्युटर अभिलेख । 3) निरीक्षण व्यवस्था ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('24. सदस्य तथा संचालकहरुको आचार संहिता : कारोबार शुरु गरेको 1 वर्ष भित्र साधारण सभाबाट लागू गर्ने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),

    para([run('परिच्छेद 4 — हिसाब किताब, लेखा तथा लेखापरीक्षण', SZ.subheading, true)], { align: AlignmentType.CENTER, before: 80, after: 60 }),
    para([run('25. कम्पनीको खर्च सम्बन्धी व्यवस्था : 1-4) पूँजीगत अवस्था, आम्दानी, स्वीकृत आधार र नातेदार नियुक्तिमा साधारण सभाको पूर्व स्वीकृति तथा 35 दिन भित्र जानकारी ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('26. लेखापरीक्षण समिति सम्बन्धी व्यवस्था : 1-7) लेखा मापदण्ड, दैनिक अद्यावधिक, वार्षिक लेखापरीक्षण, नियुक्ति भएको 15 दिन भित्र जानकारी, प्रतिवेदन, निरीक्षण, तथा समाज कल्याण परिषद् र कम्पनी रजिष्ट्रारको कार्यालयमा वार्षिक प्रतिवेदन बुझाउने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),

    para([run('परिच्छेद 5 — विविध', SZ.subheading, true)], { align: AlignmentType.CENTER, before: 80, after: 60 }),
    para([run('27. सूचना : विद्युतीय वा अन्य माध्यमबाट दिन सकिने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('28. कम्पनी सचिव : योग्यता पुगेको व्यक्ति नियुक्त गर्न सकिने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('29. कम्पनीको छाप : 1) प्रबन्ध संचालकको जिम्मामा रहने । 2) अनधिकृत प्रयोगबाट दायित्व भए असुल उपर गरिने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('30. प्रतिलिपि दस्तुर : 1) रु. 10/-, 2-4) प्रति पृष्ठ रु. 5/- ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('31. कम्पनीको ऋण लिने वा दिने व्यवस्था : साधारण सभालाई मात्र अधिकार ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('32. कम्पनी गाभ्ने : 1) दफा 3(1) को कम्पनीसँग गाभिने/गाभ्ने छैन । 2) समान उद्देश्य भएको मुनाफा वितरण नगर्ने कम्पनी बीच विशेष प्रस्तावबाट गाभ्न सकिने ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('33. कम्पनीको खारेजी : 1-3) विशेष प्रस्तावबाट लिक्विडेटर तथा लेखापरीक्षक नियुक्त गरी खारेजी ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('34. कम्पनीको खारेजी र जायजेथा : विघटन हुँदा दायित्व भुक्तानी गरी बाँकी जायजेथा नेपाल सरकारको हुनेछ ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('35. विशेष व्यवस्था : हाल कुनै व्यवस्था नभएको ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('36. अन्य आवश्यक कुराहरु : 1) आ.व. श्रावण 1-आषाढ मसान्त, 2) योजना, 3) विनियम, 4) वैदेशिक सहयोगमा समाज कल्याण ऐन 2049 को दफा 16 बमोजिम पूर्व स्वीकृति, 5) सल्लाहकार/उपसमिति ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('37. नियमावलीमा संशोधन : विशेष प्रस्ताव पारित गरी कार्यालयबाट अभिलेख भएपछि लागू ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run('38. बाझिएको हदसम्म निष्क्रिय : ऐन, कानून वा प्रबन्धपत्रसँग बाझिएमा स्वतः बदर ।', SZ.body)], { align: AlignmentType.JUSTIFIED, line: 265 }),
    para([run(`39. संस्थापकहरुको विवरण र उद्घोषण : हामी "${nameNp}" का संस्थापकहरुले यो कम्पनी संस्थापना गरी प्रचलित कानून बमोजिम संचालन गर्न मञ्जुर गरेका छौं ।`, SZ.body)], { align: AlignmentType.JUSTIFIED, after: 80, line: 265 }),

    buildAoaFoundersTable(founders),
    ...drafterBlock(p)
  ];
}

function buildApplication(p: NonProfitCompanyPayload, founders: NpcFounderRow[]): Array<Paragraph | Table> {
  const nameNp = orDots(p.company_name_np);
  const ocr = orDots(p.ocr_address || 'त्रिपुरेश्वर, काठमाडौं');
  const appDate = orDots(p.app_date);

  const applicantCell = (f: NpcFounderRow | undefined, idx: number | null): TableCell =>
    !f || idx === null
      ? multiLineCell([''], { widthPct: 50 })
      : multiLineCell([
          `${idx + 1}. नाम : ${orDots(f.name)}`,
          `ठेगाना : ${orDots(f.addr)}`,
          `फोन नं. : ${orDots(f.phone)}`,
          'दस्तखत : ............'
        ], { widthPct: 50 });

  const rows: TableRow[] = [];
  for (let i = 0; i < founders.length; i += 2) {
    rows.push(
      new TableRow({
        children: [
          applicantCell(founders[i], i),
          applicantCell(founders[i + 1], i + 1 < founders.length ? i + 1 : null)
        ]
      })
    );
  }

  return [
    para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.subheading, true)], { after: 25, pageBreakBefore: true }),
    para([run('कम्पनी रजिष्ट्रारको कार्यालय,', SZ.subheading, true)], { after: 25 }),
    para([run(`${ocr} ।`, SZ.subheading, true)], { after: 90 }),
    para([run(`मिति : ${appDate}`, SZ.subheading, true)], { align: AlignmentType.RIGHT, after: 100 }),
    para([run('विषय : मुनाफा वितरण नगर्ने कम्पनी संस्थापना गरी पाऊँ ।', SZ.subheading, true, true)], {
      align: AlignmentType.CENTER,
      after: 120
    }),
    para([run('महोदय,', SZ.body)], { after: 60 }),
    para(
      [
        run(
          `हामीलाई "${nameNp}" नामको मुनाफा वितरण नगर्ने कम्पनी संस्थापना गर्ने इच्छा भएको हुँदा कम्पनी ऐन, 2063 को दफा 4 को उपदफा (1) बमोजिम कम्पनी संस्थापना गर्न तपसिल बमोजिमका कागजातहरु संलग्न राखी यो निवेदन पेश गरेका छौं । उक्त कम्पनी हाम्रो नाममा दर्ता गरी पाऊँ । हामी संचालकहरु कालोसूचीमा नपरेको जानकारी गराउँछौं ।`,
          SZ.body
        )
      ],
      { align: AlignmentType.JUSTIFIED, after: 110, line: 280 }
    ),
    para([run('तपसिल :', SZ.body, true, true)], { after: 45 }),
    para([run('1. प्रबन्धपत्र तथा नियमावली,', SZ.body)], { indentLeft: 240, after: 35 }),
    para([run('2. संस्थापकहरुको नागरिकताको प्रमाणपत्रको प्रतिलिपि,', SZ.body)], { indentLeft: 240, after: 35 }),
    para([run('3. उपर्युक्त व्यहोरा साँचो छ, झुट्टा ठहरे कानून बमोजिम सहँला बुझाउँला ।', SZ.body)], { indentLeft: 240, after: 100 }),
    para([run('निवेदकहरु :', SZ.body, true, true)], { after: 60 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: BORDERS_ALL,
      rows
    })
  ];
}

export async function buildNonProfitCompanyDocx(payload: NonProfitCompanyPayload): Promise<Uint8Array> {
  const founders = normalizedFounders(payload.founders);
  const doc = new Document({
    creator: 'eKagajSetu',
    title: 'Non Profit Company Full Pack (Companies Act 2063 §18(6), §20(4), §4(1))',
    styles: {
      default: {
        document: {
          run: {
            font: KALIMATI,
            size: SZ.body
          }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, /* A4 in twips */
            margin: { top: 820, right: 820, bottom: 820, left: 820 }
          }
        },
        children: [
          ...buildMoa(payload, founders),
          ...buildAoa(payload, founders),
          ...buildApplication(payload, founders)
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

export function nonProfitCompanyFileName(payload: NonProfitCompanyPayload): string {
  const clean = s(payload.company_name_en || payload.company_name_np || 'non_profit')
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
    .slice(0, 40);
  return `Non_Profit_Company_Full_Pack_${clean || 'doc'}.docx`;
}
