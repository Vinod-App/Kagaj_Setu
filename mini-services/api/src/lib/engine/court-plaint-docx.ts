/* ═══════════════════════════════════════════════════════════════
   Court Plaint & Bakaspatra (अदालती फारिसी / बकसपत्र) —
   dedicated DOCX renderer.

   Builds the official Court Plaint & Bakaspatra suite exactly per
   the uploaded dynamic template
   (Court_Plaint_Bakaspatra_Dynamic_Template.docx):

     • अदालतमा पेश गर्ने फिरादपत्र (Court Plaint) — the श्रीमान्
         न्यायाधीशज्यूको इजलास header, the वादी / प्रतिवादी party
         boxes, बुँदा १–७, the तपसिल 7-column land schedule table,
         the इति + लेखनदास lines and the फिरादी signature with the
         right/left thumbprint (औंठाको छाप) boxes
     • वारेसनामा पत्र (Power of Attorney — मुलुकी देवानी कार्यविधि
         संहिता, २०७४ को दफा १४४) — लिखितम् body, वारेस / पक्ष
         signature pair, साक्षी १–२ and thumbprint boxes
     • अदालतमा पेश गर्ने प्रतिउत्तरपत्र (Written Statement) —
         प्रतिवादीको खण्डन बुँदा १–४, इति line and signature with
         thumbprint boxes
     • मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift) —
         दाता / ग्रहीता विवरण बुँदा १–५, the तपसिल land schedule
         table, ग्रहीता / दाता signature pair, साक्षी १–२ + लिखत
         लेख्ने and thumbprint boxes
     • स्थानीय तह (वडा कार्यालय) को बकसपत्र सिफारिस तथा
         चारकिल्ला/नाता प्रमाणित निवेदन — संलग्न १–३ and the
         निवेक (दाता) signature block

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • A4 portrait with the template's COURT FILING LEFT MARGIN
     (left 1584 twips — wider left edge for the court file punch)
   • Centered, bold, underlined headings; वादी/प्रतिवादी party
     boxes; shaded 7-column तपसिल land schedule tables; the
     दायाँ (Right) / बायाँ (Left) औंठाको छाप boxes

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

/* ── The format's own typography (measured from the template) ─── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes measured from the uploaded court template */
const SZ = {
  courtHeader: 24, /* 12pt  — श्रीमान् न्यायाधीशज्यूको इजलास */
  courtSub: 22,    /* 11pt  — court name / address */
  caseLine: 21,    /* 10.5pt — साल … दायर नं. / मुद्दाः */
  heading: 24,     /* 12pt  — centered document headings */
  headingSub: 19,  /* 9.5pt  — (मुलुकी देवानी …) sub-lines */
  body: 21,        /* 10.5pt — plaint / deed bodies */
  body10: 20,      /* 10pt  — इति / लेखनदास lines */
  sectionLabel: 21,/* 10.5pt — bold captions (संलग्न कागजातहरुः …) */
  party: 21,       /* 10.5pt — वादी / प्रतिवादी party boxes */
  table: 18,       /* 9pt   — तपसिल land schedule tables */
  sign: 19         /* 9.5pt  — signature blocks */
} as const;

/* the template's shaded label-cell colour (E2E8F0) */
const SHADE = 'E2E8F0';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface CpPropertyRow {
  sn: string;             /* क्र.सं. */
  local_level: string;    /* जिल्ला / पा. / वडा */
  old_vdc: string;        /* साविक गा.वि.स./वडा */
  sheet_no: string;       /* सिट नं. */
  kitta_no: string;       /* कित्ता नं. */
  area: string;           /* क्षेत्रफल (रो./बि.) */
  four_boundaries: string;/* कैफियत / चारकिल्ला */
}

export interface CourtPlaintPayload {
  /* step १ — court, case & filing metadata */
  court_name: string;
  court_address: string;
  fiscal_year: string;
  case_subject: string;
  case_reg_no: string;
  malpot_office_address: string;
  family_relationship: string;
  ancestor_name: string;
  deed_reg_date: string;
  deed_reg_no: string;
  bakaspatra_type: string;
  knowledge_date: string;
  dispute_specific_ground: string;
  claimed_share_ratio: string;
  claim_amount_numeric: string;
  claim_amount_words: string;
  court_fee_amount: string;
  reply_fee_amount: string;
  filing_year: string;
  filing_month: string;
  filing_day: string;
  filing_day_of_week: string;
  filing_date: string;
  lawyer_name: string;
  lawyer_bar_no: string;
  /* step २ — plaintiff, defendants, वारेस & witnesses */
  plaintiff_grandfather: string;
  plaintiff_father: string;
  plaintiff_district: string;
  plaintiff_local_level: string;
  plaintiff_ward: string;
  plaintiff_age: string;
  plaintiff_name: string;
  plaintiff_cit_no: string;
  plaintiff_phone: string;
  def1_district: string;
  def1_local_level: string;
  def1_ward: string;
  def1_father: string;
  def1_age: string;
  def1_name: string;
  def2_grandfather: string;
  def2_district: string;
  def2_local_level: string;
  def2_ward: string;
  def2_father: string;
  def2_age: string;
  def2_name: string;
  def2_cit_no: string;
  attorney_district: string;
  attorney_local_level: string;
  attorney_ward: string;
  attorney_father: string;
  attorney_age: string;
  attorney_name: string;
  attorney_cit_no: string;
  attorney_phone: string;
  wit1_district: string;
  wit1_address: string;
  wit1_age: string;
  wit1_name: string;
  wit2_district: string;
  wit2_address: string;
  wit2_age: string;
  wit2_name: string;
  /* step ३ — donor, donee & ward recommendation */
  donor_grandfather: string;
  donor_father: string;
  donor_district: string;
  donor_local_level: string;
  donor_ward: string;
  donor_age: string;
  donor_name: string;
  donor_cit_no: string;
  donor_cit_date: string;
  donor_cit_district: string;
  donor_pan: string;
  donor_phone: string;
  donor_donee_relation: string;
  donee_grandfather: string;
  donee_father: string;
  donee_district: string;
  donee_local_level: string;
  donee_ward: string;
  donee_age: string;
  donee_name: string;
  donee_cit_no: string;
  donee_cit_date: string;
  donee_cit_district: string;
  property_source_type: string;
  effective_clause_text: string;
  municipality_name: string;
  ward_no: string;
  ward_address: string;
  ward_app_date: string;
  /* step ४ — dynamic land / kitta rows */
  properties: CpPropertyRow[];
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

/** multi-line cell (justified body inside a bordered box) */
const cellBody = (lines: string[], size: number, opts: { width?: number; vAlign?: TableVerticalAlign } = {}): TableCell =>
  cell(
    lines.map((l) => para([run(l, size)], { align: AlignmentType.JUSTIFIED, after: 20, line: 300 })),
    { width: opts.width, vAlign: opts.vAlign ?? VerticalAlignTable.CENTER }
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

/* ── the दायाँ (Right) / बायाँ (Left) औंठाको छाप boxes —
       two bordered stamp boxes exactly as the template prints them ── */
function thumbprintBoxes(): Table {
  const box = (label: string): TableCell =>
    new TableCell({
      margins: { top: 60, bottom: 60, left: 56, right: 56 },
      verticalAlign: VerticalAlignTable.CENTER,
      children: [
        /* the empty stamp area */
        para([run('', SZ.sign)], { after: 160, line: 300 }),
        para([run('', SZ.sign)], { after: 160, line: 300 }),
        para([run(label, SZ.sign, true)], { align: AlignmentType.CENTER, after: 0, line: 280 })
      ]
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [box('दायाँ (Right)'), box('बायाँ (Left)')]
      })
    ]
  });
}

/* ── the वादी / प्रतिवादी party boxes — the court plaint's bordered
       party block with the right-edge count column (template style) ── */
function partyBox(p: CourtPlaintPayload): Table {
  const partyRow = (text: string[]): TableRow =>
    new TableRow({
      cantSplit: true,
      children: [cellBody(text, SZ.party, { width: 88 }), cellText('१', SZ.party, { align: AlignmentType.CENTER, width: 12 })]
    });
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      partyRow([
        `वादी (Plaintiff): ${orDots(p.plaintiff_grandfather)} को नाति/नातिनी, ${orDots(p.plaintiff_father)} को छोरा/छोरी, जिल्ला ${orDots(p.plaintiff_district)}, ${orDots(p.plaintiff_local_level)} वडा नं. ${orDots(p.plaintiff_ward)} बस्ने वर्ष ${orDots(p.plaintiff_age)} को ${orDots(p.plaintiff_name)} (ना.प्र.नं. ${orDots(p.plaintiff_cit_no)}, सम्पर्क नं. ${orDots(p.plaintiff_phone)})`
      ]),
      partyRow([
        `प्रतिवादी (Defendants):`,
        `१. जिल्ला ${orDots(p.def1_district)}, ${orDots(p.def1_local_level)} वडा नं. ${orDots(p.def1_ward)} बस्ने ${orDots(p.def1_father)} को छोरा/छोरी वर्ष ${orDots(p.def1_age)} को ${orDots(p.def1_name)}`
      ]),
      partyRow([
        `१२. ${orDots(p.def2_grandfather)} को नाति/नातिनी, ${orDots(p.def2_father)} को छोरा/छोरी, जिल्ला ${orDots(p.def2_district)}, ${orDots(p.def2_local_level)} वडा नं. ${orDots(p.def2_ward)} बस्ने वर्ष ${orDots(p.def2_age)} को ${orDots(p.def2_name)} (ना.प्र.नं. ${orDots(p.def2_cit_no)})`
      ]),
      partyRow([`१३. मालपोत कार्यालय, ${orDots(p.malpot_office_address)}`])
    ]
  });
}

/* ── the तपसिल 7-column land schedule table (template style) ─── */
function landScheduleTable(rows: CpPropertyRow[]): Table {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 8, shade: true }),
          cellText('जिल्ला / पा. / वडा', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 18, shade: true }),
          cellText('साविक गा.वि.स./वडा', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 15, shade: true }),
          cellText('सिट नं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 11, shade: true }),
          cellText('कित्ता नं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 12, shade: true }),
          cellText('क्षेत्रफल (रो./बि.)', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 14, shade: true }),
          cellText('कैफियत / चारकिल्ला', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 22, shade: true })
        ]
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            cantSplit: true,
            children: [
              cellText(orDots(r.sn), SZ.table, { align: AlignmentType.CENTER, width: 8 }),
              cellText(orDots(r.local_level), SZ.table, { width: 18 }),
              cellText(orDots(r.old_vdc), SZ.table, { width: 15 }),
              cellText(orDots(r.sheet_no), SZ.table, { align: AlignmentType.CENTER, width: 11 }),
              cellText(orDots(r.kitta_no), SZ.table, { align: AlignmentType.CENTER, width: 12 }),
              cellText(orDots(r.area), SZ.table, { align: AlignmentType.CENTER, width: 14 }),
              cellText(orDots(r.four_boundaries), SZ.table, { width: 22 })
            ]
          })
      )
    ]
  });
}

/* ── the श्रीमान् न्यायाधीशज्यूको इजलास court header block ─────── */
function courtHeader(p: CourtPlaintPayload, pageBreakBefore: boolean): Paragraph[] {
  return [
    para([run('श्रीमान् न्यायाधीशज्यूको इजलास', SZ.courtHeader, true)], { align: AlignmentType.CENTER, after: 20, line: 320, pageBreakBefore }),
    para([run(`${orDots(p.court_name)}, ${orDots(p.court_address)}`, SZ.courtSub, true)], { align: AlignmentType.CENTER, after: 20, line: 300 }),
    para([run(`साल ${orDots(p.fiscal_year)} को देवानी दायर नं. ${orDots(p.case_reg_no)}`, SZ.caseLine, true)], { align: AlignmentType.CENTER, after: 16, line: 300 }),
    para([run(`मुद्दाः ${orDots(p.case_subject)}`, SZ.caseLine, true)], { align: AlignmentType.CENTER, after: 120, line: 300 })
  ];
}

/* ── centered document heading (bold + underlined) + sub-line ──── */
function centeredHeading(main: string, sub: string, pageBreakBefore: boolean): Paragraph[] {
  return [
    para([run(main, SZ.heading, true, true)], { align: AlignmentType.CENTER, pageBreakBefore, before: pageBreakBefore ? 0 : 60, after: 20, line: 340 }),
    para([run(sub, SZ.headingSub, true)], { align: AlignmentType.CENTER, after: 100, line: 280 })
  ];
}

/* ═══════════════════════════════════════════════════════════════
   Page builder १ — अदालतमा पेश गर्ने फिरादपत्र (Court Plaint)
   ═══════════════════════════════════════════════════════════════ */
function courtPlaintChildren(p: CourtPlaintPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...courtHeader(p, pageBreakBefore));
  arr.push(partyBox(p));
  arr.push(emptyLine(100));
  arr.push(bodyPara('म फिरादी निम्नलिखित व्यहोराको फिरादपत्र लिई श्रीमान् समक्ष उपस्थित भएको छुः', SZ.body, 140));
  arr.push(
    bodyPara(
      `१. (नाता तथा हकभोगको विवरण): म फिरादी र प्रतिवादी नं. १ तथा २ बीच ${orDots(p.family_relationship)} नाता सम्बन्ध रहेको छ । मूल पुर्खा स्व. ${orDots(p.ancestor_name)} का नाममा दर्ता स्रेस्ता कायम रहेको तपसिल बमोजिमको जग्गा सगोलको पैतृक / अंशबण्डा नभएको सम्पत्ति हो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `२. (विवादित बकसपत्र लिखतको विवरण): विपक्षी प्रतिवादी नं. १ ले म फिरादीको हक हिस्सा लाग्ने सगोलको पैतृक सम्पत्ति म फिरादीको मञ्जुरी बेगर गैरकानूनी तवरले प्रतिवादी नं. २ का नाममा मालपोत कार्यालय ${orDots(p.malpot_office_address)} बाट मिति ${orDots(p.deed_reg_date)} मा रजिष्ट्रेशन नं. ${orDots(p.deed_reg_no)} को ${orDots(p.bakaspatra_type)} (बकसपत्र) लिखत पारित गरी दिए/लिएको रहेछ । उक्त कार्य मिति ${orDots(p.knowledge_date)} मा नक्कल सारी हेर्दा मात्र थाहा जानकारी हुन आयो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `३. (कानूनी आधार तथा बदर हुनुपर्ने कारण): मुलुकी देवानी संहिता, २०७४ को परिच्छेद १० (बकसपत्र सम्बन्धी व्यवस्था, दफा ४०२–४१३) तथा परिच्छेद ११ (अंशबण्डा सम्बन्धी व्यवस्था) बमोजिम सगोलको अंसियारको मञ्जुरी बिना सम्पूर्ण पैतृक सम्पत्ति वा आफ्नो हकभन्दा बढी सम्पत्ति बकसपत्र दिन नपाउने स्पष्ट कानूनी व्यवस्था छ । साथै ${orDots(p.dispute_specific_ground)} भएकोले उक्त रजिष्ट्रेशन नं. ${orDots(p.deed_reg_no)} को बकसपत्र लिखत प्रारम्भदेखि नै बदरभागी छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `४. (मागदाबी / फिराद जिकिर): अतः मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा ९५ बमोजिम हदम्याद भित्रै फिराद गर्न आएको छु । विपक्षीहरु बीच मिति ${orDots(p.deed_reg_date)} मा रजिष्ट्रेशन नं. ${orDots(p.deed_reg_no)} बाट पारित भएको बकसपत्र लिखत बदर गरी सो लिखतका आधारमा प्रतिवादी नं. २ का नाममा भएको दाखिल खारेज / नामसारी समेत बदर गरी तपसिलको जग्गामा म फिरादीको ${orDots(p.claimed_share_ratio)} हक कायम गरी दर्ता स्रेस्ता अद्यावधिक गरिदिनुहुन सादर अनुरोध गर्दछु ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `५. (बिगो तथा कोर्ट फी विवरण): विवादित जग्गाको थैली / मूल्याङ्कन बिगो रू. ${orDots(p.claim_amount_numeric)}/– (अक्षरेपी ${orDots(p.claim_amount_words)}) कायम गरी मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा ६९ बमोजिम लाग्ने कोर्ट फी रू. ${orDots(p.court_fee_amount)}/– यसै फिरादपत्र साथ दाखिला गरेको छु ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '६. (प्रमाण तथा साक्षी विवरण): यस फिरादपत्रको व्यहोरा समर्थन गर्न मालपोत कार्यालयबाट प्रमाणित बकसपत्र लिखतको नक्कल, जग्गाधनी दर्ता प्रमाणपुर्जा (लालपुर्जा), नागरिकता प्रमाणपत्र, नाता प्रमाणित पत्र तथा साक्षीहरुको नाम–ठेगाना यसै साथ संलग्न राखेको छु ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '७. माथि लेखिएको व्यहोरा ठीक साँचो छ; झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गरी पेश गरेको छु ।',
      SZ.body,
      140
    )
  );
  arr.push(
    para([run('तपसिल (विवादित / बकसपत्र लिखतमा उल्लेखित जग्गाको विवरण)', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      after: 100,
      line: 320
    })
  );
  arr.push(landScheduleTable(p.properties));
  arr.push(emptyLine(120));
  arr.push(
    bodyPara(
      `इति संवत् ${orDots(p.filing_year)} साल ${orDots(p.filing_month)} महिना ${orDots(p.filing_day)} गते रोज ${orDots(p.filing_day_of_week)} शुभम् ।`,
      SZ.body10,
      40
    )
  );
  arr.push(
    bodyPara(`लेखनदास / कानून व्यवसायीको नाम र प्रमाणपत्र नं.: ${orDots(p.lawyer_name)} (बार नं. ${orDots(p.lawyer_bar_no)})`, SZ.body10, 120)
  );
  arr.push(
    signPair(
      {
        head: 'फिरादीको सहीछाप,',
        lines: [`नाम: ${orDots(p.plaintiff_name)}`, '(दायाँ / बायाँ औंठाको छाप तल)']
      },
      { head: '', lines: [] }
    )
  );
  arr.push(emptyLine(60));
  arr.push(thumbprintBoxes());
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder २ — वारेसनामा पत्र (Power of Attorney — दफा १४४)
   ═══════════════════════════════════════════════════════════════ */
function powerOfAttorneyChildren(p: CourtPlaintPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'वारेसनामा पत्र (Power of Attorney)',
      '(मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा १४४ बमोजिम अदालतमा मुद्दा पैरवी गर्न दिइएको वारेसनामा)',
      pageBreakBefore
    )
  );
  arr.push(
    bodyPara(
      `लिखितम् ${orDots(p.plaintiff_grandfather)} को नाति/नातिनी, ${orDots(p.plaintiff_father)} को छोरा/छोरी, जिल्ला ${orDots(p.plaintiff_district)}, ${orDots(p.plaintiff_local_level)} वडा नं. ${orDots(p.plaintiff_ward)} बस्ने वर्ष ${orDots(p.plaintiff_age)} को ${orDots(p.plaintiff_name)} (ना.प्र.नं. ${orDots(p.plaintiff_cit_no)}) आगे श्रीमान् न्यायाधीशज्यूको इजलास ${orDots(p.court_name)}, ${orDots(p.court_address)} मा म फिरादी भई प्रतिवादी ${orDots(p.def1_name)} समेत उपर दायर गरेको '${orDots(p.case_subject)}' मुद्दामा म आफैं प्रत्येक तारेखमा अदालतमा उपस्थित हुन नसक्ने भएकोले जिल्ला ${orDots(p.attorney_district)}, ${orDots(p.attorney_local_level)} वडा नं. ${orDots(p.attorney_ward)} बस्ने ${orDots(p.attorney_father)} को छोरा/छोरी वर्ष ${orDots(p.attorney_age)} को ${orDots(p.attorney_name)} (ना.प्र.नं. ${orDots(p.attorney_cit_no)}, सम्पर्क नं. ${orDots(p.attorney_phone)}) लाई मेरो तर्फबाट तारेख लिने, फिराद/निवेदन/प्रमाण पेश गर्ने, साक्षी बकाउने, मिलापत्र वा पुनरावेदन गर्ने समेतका सम्पूर्ण कानूनी काम–कारबाही गर्न मुलुकी देवानी कार्यविधि संहिता, २०७४ को दफा १४४ बमोजिम वारेस नियुक्त गरी यो वारेसनामा लेखी दिएँ । निज वारेसले मेरो तर्फबाट गरेका सम्पूर्ण काम–कारबाही म आफैंले गरे सरह मान्य हुनेछ भनी राजीखुशीसाथ सहीछाप गरेको छु ।`,
      SZ.body,
      160
    )
  );
  arr.push(
    signPair(
      {
        head: 'वारेस मुकरर गरी लिने (वारेस) को सहीछापः',
        lines: [`नाम: ${orDots(p.attorney_name)}`, `ठेगाना: ${orDots(p.attorney_local_level)}-${orDots(p.attorney_ward)}`]
      },
      {
        head: 'वारेस मुकरर गरी दिने (पक्ष) को सहीछापः',
        lines: [`नाम: ${orDots(p.plaintiff_name)}`, `मितिः ${orDots(p.filing_date)}`]
      }
    )
  );
  arr.push(emptyLine(100));
  arr.push(para([run('साक्षीहरु (Witnesses):', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(
    bodyPara(
      `१. जिल्ला ${orDots(p.wit1_district)}, ${orDots(p.wit1_address)} बस्ने वर्ष ${orDots(p.wit1_age)} को ${orDots(p.wit1_name)} (दस्तखत: ..........................)`,
      SZ.body10,
      30
    )
  );
  arr.push(
    bodyPara(
      `२. जिल्ला ${orDots(p.wit2_district)}, ${orDots(p.wit2_address)} बस्ने वर्ष ${orDots(p.wit2_age)} को ${orDots(p.wit2_name)} (दस्तखत: ..........................)`,
      SZ.body10,
      120
    )
  );
  arr.push(thumbprintBoxes());
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ३ — अदालतमा पेश गर्ने प्रतिउत्तरपत्र
                   (Written Statement)
   ═══════════════════════════════════════════════════════════════ */
function writtenStatementChildren(p: CourtPlaintPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...courtHeader(p, pageBreakBefore));
  arr.push(
    para(
      [
        run(
          `प्रतिवादी ${orDots(p.def2_grandfather)} को नाति/नातिनी, ${orDots(p.def2_father)} को छोरा/छोरी, जिल्ला ${orDots(p.def2_district)}, ${orDots(p.def2_local_level)} वडा नं. ${orDots(p.def2_ward)} बस्ने वर्ष ${orDots(p.def2_age)} को ${orDots(p.def2_name)} (ना.प्र.नं. ${orDots(p.def2_cit_no)}) को प्रतिउत्तरपत्र (Written Statement)`,
          SZ.caseLine,
          true
        )
      ],
      { align: AlignmentType.CENTER, after: 140, line: 320 }
    )
  );
  arr.push(
    bodyPara(
      `१. (फिराद दाबीको खण्डन): विपक्षी वादीले म प्रतिवादी समेत उपर मिति ${orDots(p.deed_reg_date)} को रजिष्ट्रेशन नं. ${orDots(p.deed_reg_no)} को बकसपत्र लिखत बदर गरिपाउँ भनी दायर गरेको फिरादपत्रको व्यहोरा सरासर झुठा, कपोलकल्पित तथा कानून विपरीत भएकोले अस्वीकार गर्दछु ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `२. (कानूनी स्वामित्व तथा बकसपत्रको वैधता): विवादित जग्गा दाता ${orDots(p.def1_name)} को एकलौटी निजी आर्जन / बण्डा भई पाएको स्वआर्जनको सम्पत्ति हो । मुलुकी देवानी संहिता, २०७४ को दफा ४०२ र ४०४ बमोजिम आफ्नो निजी आर्जन वा बण्डा भई पाएको सम्पत्ति आफ्नो खुशीराजीले जसलाई पनि बकसपत्र दिन पाउने दाताको पूर्ण कानूनी अधिकार रहेको छ । सोही अधिकार प्रयोग गरी दाताले होस ठेगानमा रही मालपोत कार्यालय ${orDots(p.malpot_office_address)} बाट रीतपूर्वक रजिष्ट्रेशन पास गरी म प्रतिवादीलाई बकसपत्र दिनुभएको हो ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      '३. (हदम्याद तथा भोगचलन): उक्त बकसपत्र पारित भएपश्चात् म प्रतिवादीको नाममा दाखिल खारेज भई जग्गाधनी प्रमाणपुर्जा समेत बनी मेरो शान्तिपूर्ण भोगचलन कायम छ । साथै वादीले हदम्याद नघाई बदनियतपूर्वक दायर गरेको फिराद खारेजभागी छ ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `४. (प्रतिउत्तर जिकिर): अतः वादीको झुठा फिराद दाबी खारेज गरी मिति ${orDots(p.deed_reg_date)} को रजिष्ट्रेशन नं. ${orDots(p.deed_reg_no)} को बकसपत्र लिखत सदर कायम राखी म प्रतिवादीलाई झुठा मुद्दाको झन्झटबाट फुर्सद दिलाई पाउँ भनी प्रतिउत्तर फी रू. ${orDots(p.reply_fee_amount)}/– साथ पेश गरेको छु ।`,
      SZ.body,
      140
    )
  );
  arr.push(
    bodyPara(
      `इति संवत् ${orDots(p.filing_year)} साल .................... महिना .......... गते रोज .......... शुभम् ।`,
      SZ.body10,
      120
    )
  );
  arr.push(
    signPair(
      {
        head: 'प्रतिउत्तरवालाको दस्तखत:',
        lines: [`नाम: ${orDots(p.def2_name)}`, '(औंठाको छाप तल)']
      },
      { head: '', lines: [] }
    )
  );
  arr.push(emptyLine(60));
  arr.push(thumbprintBoxes());
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ४ — मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत
                   (Deed of Gift)
   ═══════════════════════════════════════════════════════════════ */
function deedOfGiftChildren(p: CourtPlaintPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift)',
      '(मुलुकी देवानी संहिता, २०७४ को परिच्छेद १०, दफा ४०२–४१३ तथा जग्गा (नापजाँच) ऐन बमोजिम)',
      pageBreakBefore
    )
  );
  arr.push(
    bodyPara(
      `श्री मालपोत कार्यालय, ${orDots(p.malpot_office_address)} मार्फत रजिष्ट्रेशन पारित हुने गरी लिखत गरिदिएको बकसपत्रः`,
      SZ.body,
      140
    )
  );
  arr.push(
    bodyPara(
      `१. (बकसपत्र दिने दाताको विवरण): ${orDots(p.donor_grandfather)} को नाति/नातिनी, ${orDots(p.donor_father)} को छोरा/छोरी, जिल्ला ${orDots(p.donor_district)}, ${orDots(p.donor_local_level)} वडा नं. ${orDots(p.donor_ward)} बस्ने वर्ष ${orDots(p.donor_age)} को ${orDots(p.donor_name)} (ना.प्र.नं. ${orDots(p.donor_cit_no)}, जारी मिति ${orDots(p.donor_cit_date)}, जारी जिल्ला ${orDots(p.donor_cit_district)}, PAN नं. ${orDots(p.donor_pan)}) आगे ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `२. (बकसपत्र पाउने ग्रहीताको विवरण): मेरो ${orDots(p.donor_donee_relation)} नाता पर्ने ${orDots(p.donee_grandfather)} को नाति/नातिनी, ${orDots(p.donee_father)} को छोरा/छोरी, जिल्ला ${orDots(p.donee_district)}, ${orDots(p.donee_local_level)} वडा नं. ${orDots(p.donee_ward)} बस्ने वर्ष ${orDots(p.donee_age)} को ${orDots(p.donee_name)} (ना.प्र.नं. ${orDots(p.donee_cit_no)}, जारी मिति ${orDots(p.donee_cit_date)}, जारी जिल्ला ${orDots(p.donee_cit_district)}) लाई ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `३. (बकसपत्रको प्रकृति तथा स्वामित्व): मेरा नाममा मालपोत कार्यालय ${orDots(p.malpot_office_address)} मा दर्ता स्रेस्ता कायम भई मेरो एकलौटी हकभोग चलनमा रहेको र मलाई ${orDots(p.property_source_type)} बाट प्राप्त भएको तपसिलमा लेखिएको जग्गा म दाताको कसैको करकाप, जालसाज वा दबाब बिना मेरो पूर्ण होस ठेगानमा रही स्वेच्छाले तपाइँ ग्रहीता ${orDots(p.donee_name)} ले मेरो सेवा–टहल तथा पालनपोषण गरे बापत / स्नेहपूर्वक ${orDots(p.bakaspatra_type)} (हालैको बकसपत्र / शेषपछिको बकसपत्र) गरी यो लिखत गरिदिएको छु ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `४. (थैली / मूल्याङ्कन विवरण): उल्लिखित जग्गाको मालपोत कार्यालयबाट निर्धारित न्यूनतम मूल्याङ्कन अनुसार थैली बिगो रू. ${orDots(p.claim_amount_numeric)}/– (अक्षरेपी ${orDots(p.claim_amount_words)}) कायम गरी नियमानुसार लाग्ने रजिष्ट्रेशन दस्तुर दाखिला गरिएको छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `${'५. (हक हस्तान्तरण तथा दायित्व): '}${orDots(p.effective_clause_text)} यस जग्गामा अन्य कसैको हकदाबी, बैंक धितो वा रोक्का छैन; भएमा म दाता स्वयंले व्यहोर्नेछु भनी साक्षीहरुको रोहबरमा राजीखुशीसाथ सहीछाप गरी यो बकसपत्र लिखत मालपोत कार्यालय समक्ष पेश गरेको छु ।`,
      SZ.body,
      140
    )
  );
  arr.push(
    para([run('तपसिल (बकसपत्र दिइएको जग्गाको विवरण)', SZ.heading, true, true)], {
      align: AlignmentType.CENTER,
      after: 100,
      line: 320
    })
  );
  arr.push(landScheduleTable(p.properties));
  arr.push(emptyLine(120));
  arr.push(
    signPair(
      {
        head: 'बकसपत्र लिने (ग्रहीता) को सहीछापः',
        lines: [`नाम: ${orDots(p.donee_name)}`, '(दायाँ / बायाँ औंठाको छाप)']
      },
      {
        head: 'बकसपत्र दिने (दाता) को सहीछापः',
        lines: [`नाम: ${orDots(p.donor_name)}`, '(दायाँ / बायाँ औंठाको छाप)']
      }
    )
  );
  arr.push(emptyLine(100));
  arr.push(para([run('साक्षीहरु (Witnesses) तथा लिखत लेख्ने:', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(
    bodyPara(
      `१. साक्षी: जिल्ला ${orDots(p.wit1_district)}, ${orDots(p.wit1_address)} बस्ने वर्ष ${orDots(p.wit1_age)} को ${orDots(p.wit1_name)} (दस्तखत: ..........................)`,
      SZ.body10,
      30
    )
  );
  arr.push(
    bodyPara(
      `२. साक्षी: जिल्ला ${orDots(p.wit2_district)}, ${orDots(p.wit2_address)} बस्ने वर्ष ${orDots(p.wit2_age)} को ${orDots(p.wit2_name)} (दस्तखत: ..........................)`,
      SZ.body10,
      30
    )
  );
  arr.push(
    bodyPara(
      `३. लिखत मस्यौदा गर्ने: ${orDots(p.lawyer_name)} (प्रमाणपत्र नं. ${orDots(p.lawyer_bar_no)}) | मितिः ${orDots(p.deed_reg_date)}`,
      SZ.body10,
      120
    )
  );
  arr.push(thumbprintBoxes());
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ५ — स्थानीय तह (वडा कार्यालय) को बकसपत्र
                   सिफारिस तथा चारकिल्ला/नाता प्रमाणित निवेदन
   ═══════════════════════════════════════════════════════════════ */
function wardRecommendationChildren(p: CourtPlaintPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const first = p.properties[0];
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    para([run(`मितिः ${orDots(p.ward_app_date)}`, SZ.body, true)], { align: AlignmentType.RIGHT, after: 90, line: 300, pageBreakBefore })
  );
  arr.push(para([run('श्रीमान् वडा अध्यक्षज्यू,', SZ.body, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.municipality_name)},`, SZ.body)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.ward_no)} नं. वडा कार्यालय, ${orDots(p.ward_address)} ।`, SZ.body)], { after: 110, line: 320 }));
  arr.push(
    para(
      [
        run(
          'विषयः बकसपत्र लिखत पारित प्रयोजनको लागि घर/बाटो, चारकिल्ला तथा नाता प्रमाणित सिफारिस गरिपाउँ भन्ने बारे ।',
          SZ.body,
          true,
          true
        )
      ],
      { align: AlignmentType.CENTER, after: 110, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.body, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा जिल्ला ${orDots(p.donor_district)}, ${orDots(p.municipality_name)} वडा नं. ${orDots(p.ward_no)} स्थायी ठेगाना भई बस्ने म निवेदक ${orDots(p.donor_name)} (ना.प्र.नं. ${orDots(p.donor_cit_no)}) का नाममा मालपोत कार्यालय ${orDots(p.malpot_office_address)} मा दर्ता स्रेस्ता कायम रहेको तहाँ वडा नं. ${orDots(p.ward_no)} अन्तर्गत पर्ने सिट नं. ${orDots(first?.sheet_no)}, कित्ता नं. ${orDots(first?.kitta_no)}, क्षेत्रफल ${orDots(first?.area)} भएको जग्गा मेरो ${orDots(p.donor_donee_relation)} नाता पर्ने ${orDots(p.donee_name)} (ना.प्र.नं. ${orDots(p.donee_cit_no)}) लाई ${orDots(p.bakaspatra_type)} लिखत मार्फत रजिष्ट्रेशन पास गरी दिनुपर्ने भएको छ । चालु आ.व. ${orDots(p.fiscal_year)} सम्मको तिर्नुपर्ने सम्पूर्ण मालपोत / सम्पत्ति कर चुक्ता गरिसकेकोले मालपोत कार्यालय ${orDots(p.malpot_office_address)} मा पेश गर्न घर/बाटोको अवस्था, चारकिल्ला विवरण तथा दाता–ग्रहीता बीचको नाता प्रमाणित सिफारिस पत्र प्रदान गरिदिनुहुन आवश्यक कागजातहरु संलग्न राखी सादर अनुरोध गर्दछु ।`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. जग्गाधनी दर्ता प्रमाणपुर्जा (लालपुर्जा) र चालु आ.व. को मालपोत / सम्पत्ति कर तिरेको रसिद – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. बकसपत्र दिने दाता र लिने ग्रहीताको नेपाली नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. नापि नक्सा / ट्रेस नक्सा र दाता–ग्रहीता बीचको नाता खुल्ने कागजातको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      {
        head: 'निवेदक (दाता) को दस्तखत:',
        lines: [`नामः ${orDots(p.donor_name)}`, `ठेगानाः ${orDots(p.municipality_name)}-${orDots(p.ward_no)}`, `सम्पर्क नं.ः ${orDots(p.donor_phone)}`]
      },
      { head: '', lines: [] }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function courtPlaintFileName(p: CourtPlaintPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.plaintiff_name) || 'Party';
  return `Court_Plaint_Bakaspatra_Pack_${who}.docx`;
}

/* ── payload → .docx bytes — the five court documents ────────── */
export async function buildCourtPlaintBakaspatraDocx(payload: CourtPlaintPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* the five documents, page for page like the template */
  children.push(...courtPlaintChildren(payload, false));
  children.push(...powerOfAttorneyChildren(payload, true));
  children.push(...writtenStatementChildren(payload, true));
  children.push(...deedOfGiftChildren(payload, true));
  children.push(...wardRecommendationChildren(payload, true));

  const docTitle = `अदालती फारिसी / बकसपत्र प्याक — ${s(payload.plaintiff_name) || 'पक्ष'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description:
      "eKagajSetu — Court Plaint & Bakaspatra pack (अदालतमा पेश गर्ने फिरादपत्र + वारेसनामा पत्र (Power of Attorney — दफा १४४) + अदालतमा पेश गर्ने प्रतिउत्तरपत्र (Written Statement) + मालपोत कार्यालयमा पेश गर्ने बकसपत्र लिखत (Deed of Gift) + स्थानीय तह (वडा कार्यालय) को बकसपत्र सिफारिस तथा चारकिल्ला/नाता प्रमाणित निवेदन) auto-generated document pack",
    sections: [
      {
        properties: {
          page: {
            /* A4 portrait with the court template's margins — the
               wider 1584-twip LEFT edge is the court-filing margin */
            size: { width: 11909, height: 16834 },
            margin: { top: 1224, right: 1152, bottom: 1152, left: 1584, header: 720, footer: 720, gutter: 0 }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
