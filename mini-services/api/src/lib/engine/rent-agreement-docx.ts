/* ═══════════════════════════════════════════════════════════════
   House Rent Agreement (घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र) —
   dedicated DOCX renderer.

   Builds the official house rent pack exactly per the uploaded
   dynamic template (House_Rent_Agreement_Pack_Dynamic_Template.docx)
   — three documents, each on its own A4 page:

     Page 1 — घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र (House Rent
                Agreement, मुलुकी देवानी संहिता, २०७४): centered
                underlined heading + act sub-line, the सम्झौता मिति /
                अवधि line, the four bordered landlord / tenant /
                property / financial label-value tables, the शर्त
                तथा बन्देज क)–ङ) clauses, the two-party signature
                blocks and the two witness blocks.
     Page 2 — घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र
                (स्थानीय सरकार सञ्चालन ऐन, २०७४): मिति, श्रीमान् वडा
                अध्यक्षज्यू block, centered विषय, महोदय body, the
                संलग्न कागजात १–४ list and both party signatures.
     Page 3 — घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने
                सहमति पत्र: भाग (क) मासिक घर बहाल बुझाई बुझेको
                भरपाई (Monthly Rent Receipt) + भाग (ख) बहाल सम्झौता
                समाप्ति, धरौटी मिलान तथा खाली बुझाएको सहमति पत्र,
                each with its own signature pair.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings; shaded bold table labels
   • Template text and placeholder substitution preserved verbatim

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

/* half-point sizes lifted from the uploaded rent template */
const SZ = {
  heading: 29,     /* 14.5pt — centered underlined document heading */
  headingSub: 19,  /* 9.5pt   — centered act / purpose sub-line */
  dateLine: 21,    /* 10.5pt  — सम्झौता मिति / अवधि centered line */
  body: 21,        /* 10.5pt  — justified paragraphs */
  sectionLabel: 21,/* 10.5pt  — bold section captions (१. २. …) */
  table: 19,       /* 9.5pt   — label/value tables */
  sign: 19         /* 9.5pt   — signature / witness blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface RentAgreementPayload {
  /* agreement dates & term */
  agreement_date: string;         /* सम्झौता मिति */
  lease_start_date: string;       /* बहाल अवधि — देखि */
  lease_end_date: string;         /* बहाल अवधि — सम्म */
  lease_duration: string;         /* बहाल अवधि (जस्तोः १ वर्ष) */
  /* landlord / lessor (घरधनी / बहालमा दिने पक्ष) */
  landlord_name: string;
  landlord_address: string;
  landlord_cit_no: string;
  landlord_cit_district: string;
  landlord_phone: string;
  landlord_email: string;
  /* tenant / lessee (बहालमा लिने व्यक्ति / संस्था) */
  tenant_name: string;
  tenant_rep_name: string;
  tenant_rep_role: string;
  tenant_address: string;
  tenant_reg_pan: string;
  tenant_cit_no: string;
  tenant_phone: string;
  /* rented property (बहालमा दिइएको घर / कोठा / फ्ल्याट) */
  property_address: string;
  property_ward: string;
  property_municipality: string;
  kitta_no: string;
  rented_portion_desc: string;
  rent_purpose: string;
  /* rent, deposit, payment & notice terms */
  monthly_rent: string;
  monthly_rent_words: string;
  rent_tax_arrangement: string;
  utility_arrangement: string;
  security_deposit: string;
  deposit_terms: string;
  payment_due_day: string;
  payment_method: string;
  notice_days: string;
  /* witnesses (साक्षीहरू) */
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* receipt & handover / settlement */
  receipt_date: string;
  rent_month_year: string;
  handover_date: string;
  deducted_amount: string;
  refunded_amount: string;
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

/* ── bordered label/value table (the template's section tables) ── */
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

/* ── centered document heading (bold + underlined + sub-line) ── */
function centeredHeading(main: string, sub: string, pageBreakBefore: boolean): Paragraph[] {
  return [
    para([run(main, SZ.heading, true, true)], { align: AlignmentType.CENTER, pageBreakBefore, before: pageBreakBefore ? 0 : 60, after: 20, line: 340 }),
    para([run(sub, SZ.headingSub, true)], { align: AlignmentType.CENTER, after: 140, line: 280 })
  ];
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 120): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 340 });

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
   Page 1 — घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र
   ═══════════════════════════════════════════════════════════════ */
function agreementChildren(p: RentAgreementPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'घर / कोठा / फ्ल्याट बहाल सम्झौता पत्र (House Rent Agreement)',
      '(मुलुकी देवानी संहिता, २०७४ तथा प्रचलित नेपाल कानून बमोजिम तयार गरिएको बहाल सम्झौता)',
      pageBreakBefore
    )
  );

  /* सम्झौता मिति / अवधि line */
  arr.push(
    para(
      [run(`सम्झौता मितिः ${orDots(p.agreement_date)}  |  अवधिः ${orDots(p.lease_start_date)} देखि ${orDots(p.lease_end_date)} सम्म (${orDots(p.lease_duration)})`, SZ.dateLine, true)],
      { align: AlignmentType.CENTER, after: 140, line: 320 }
    )
  );

  /* १. घरधनी / बहालमा दिने पक्षको विवरण */
  arr.push(para([run('१. घरधनी / बहालमा दिने पक्षको विवरण (Landlord / Lessor):', SZ.sectionLabel, true)], { after: 60 }));
  arr.push(
    labelValueTable([
      ['घरधनीको पूरा नाम', orDots(p.landlord_name)],
      ['स्थायी / अस्थायी ठेगाना', orDots(p.landlord_address)],
      ['नागरिकता नं. तथा जारी जिल्ला', `${orDots(p.landlord_cit_no)} (${orDots(p.landlord_cit_district)})`],
      ['सम्पर्क नं. तथा इमेल', `${orDots(p.landlord_phone)}  |  ${orDots(p.landlord_email)}`]
    ])
  );
  arr.push(emptyLine(100));

  /* २. बहालमा लिने व्यक्ति / संस्थाको विवरण */
  arr.push(para([run('२. बहालमा लिने व्यक्ति / संस्थाको विवरण (Tenant / Lessee):', SZ.sectionLabel, true)], { after: 60 }));
  arr.push(
    labelValueTable([
      ['बहालमा लिनेको नाम / संस्था', orDots(p.tenant_name)],
      ['प्रतिनिधि / संचालकको नाम (संस्था भए)', `${orDots(p.tenant_rep_name)} (${orDots(p.tenant_rep_role)})`],
      ['ठेगाना / दर्ता / PAN नं.', `${orDots(p.tenant_address)}  |  दर्ता/PAN: ${orDots(p.tenant_reg_pan)}`],
      ['नागरिकता नं. तथा सम्पर्क नं.', `${orDots(p.tenant_cit_no)}  |  सम्पर्कः ${orDots(p.tenant_phone)}`]
    ])
  );
  arr.push(emptyLine(100));

  /* ३. बहालमा दिइएको घर / कोठा / फ्ल्याटको विवरण */
  arr.push(para([run('३. बहालमा दिइएको घर / कोठा / फ्ल्याटको विवरण:', SZ.sectionLabel, true)], { after: 60 }));
  arr.push(
    labelValueTable([
      ['बहाल सम्पत्ति रहेको ठेगाना', `${orDots(p.property_address)} (वडा नं. ${orDots(p.property_ward)}, ${orDots(p.property_municipality)})`],
      ['कित्ता नं. तथा क्षेत्रफल', `कि.नं. ${orDots(p.kitta_no)}  |  विवरण/कोठा संख्याः ${orDots(p.rented_portion_desc)}`],
      ['प्रयोग गर्ने प्रयोजन (Purpose)', orDots(p.rent_purpose)]
    ])
  );
  arr.push(emptyLine(100));

  /* ४. मासिक बहाल रकम, धरौटी तथा भुक्तानी विवरण */
  arr.push(para([run('४. मासिक बहाल रकम, धरौटी तथा भुक्तानी विवरण:', SZ.sectionLabel, true)], { after: 60 }));
  arr.push(
    labelValueTable([
      ['मासिक बहाल रकम (Monthly Rent)', `रू. ${orDots(p.monthly_rent)}।– (${orDots(p.monthly_rent_words)})`],
      ['बहाल कर / सेवा शुल्क व्यवस्था', `${orDots(p.rent_tax_arrangement)}  |  पानी/बिजुली/फोहोरः ${orDots(p.utility_arrangement)}`],
      ['अग्रिम / धरौटी रकम (Security Deposit)', `रू. ${orDots(p.security_deposit)}।– (समायोजन/फिर्ताः ${orDots(p.deposit_terms)})`],
      ['बहाल बुझाउने समय तथा माध्यम', `प्रत्येक महिनाको ${orDots(p.payment_due_day)} गते भित्र  |  माध्यमः ${orDots(p.payment_method)}`]
    ])
  );
  arr.push(emptyLine(100));

  /* ५. सम्झौताका मुख्य शर्त तथा बन्देजहरु */
  arr.push(para([run('५. सम्झौताका मुख्य शर्त तथा बन्देजहरुः', SZ.sectionLabel, true)], { after: 60 }));
  arr.push(
    bodyPara(
      `क) बहालमा लिने पक्षले बहालमा लिएको घर/कोठा/फ्ल्याट ${orDots(p.rent_purpose)} प्रयोजनका लागि मात्र प्रयोग गर्नेछ र घरधनीको लिखित सहमति बिना उप–बहाल (Sub-let) मा दिन वा प्रयोजन परिवर्तन गर्न पाउने छैन ।`,
      60
    )
  );
  arr.push(
    bodyPara(
      `ख) प्रत्येक महिनाको ${orDots(p.payment_due_day)} गते भित्र मासिक बहाल रकम बुझाउनुपर्नेछ । तोकिएको म्याद नाघेमा आपसी समझदारी वा प्रचलित कानून बमोजिम हुनेछ ।`,
      60
    )
  );
  arr.push(
    bodyPara(
      'ग) बहालमा लिने पक्षले बहालमा लिएको संरचना, भित्ता, झ्याल–ढोका, सेनिटरी तथा विद्युतीय सामग्रीको सामान्य हेरचाह र सरसफाइ गर्नुपर्नेछ; असामान्य क्षति पुर्‍याएमा मर्मत वा क्षतिपूर्ति व्यहोर्नुपर्नेछ ।',
      60
    )
  );
  arr.push(
    bodyPara(
      `घ) सम्झौता अवधि समाप्त हुनुभन्दा कम्तीमा ${orDots(p.notice_days)} दिन अगावै लिखित पूर्व सूचना दिई सम्झौता नवीकरण वा खाली गर्न सकिनेछ । सम्झौता समाप्त भई घर/कोठा खाली बुझाउँदा धरौटी रकमबाट बक्यौता बहाल, बिजुली/पानी/फोहोर वा क्षति बापतको रकम कट्टा गरी बाँकी धरौटी रकम फिर्ता गरिनेछ ।`,
      60
    )
  );
  arr.push(
    bodyPara(
      'ङ) यस सम्झौतामा उल्लेख नभएका कुराहरु मुलुकी देवानी संहिता, २०७४ तथा प्रचलित नेपाल कानून बमोजिम हुनेछ । सम्झौता सम्बन्धी कुनै विवाद उत्पन्न भएमा आपसी छलफलबाट समाधान गरिनेछ; समाधान नभए प्रचलित कानून बमोजिम हुनेछ ।',
      200
    )
  );

  /* party signature blocks */
  arr.push(
    signPair(
      {
        head: 'बहालमा लिनेको दस्तखतः',
        lines: [`नामः ${orDots(p.tenant_name)}`, `प्रतिनिधिः ${orDots(p.tenant_rep_name)}`, `मितिः ${orDots(p.agreement_date)}`]
      },
      {
        head: 'घरधनी / बहालमा दिनेको दस्तखतः',
        lines: [`नामः ${orDots(p.landlord_name)}`, `ना.प्र.नं.ः ${orDots(p.landlord_cit_no)}`, `मितिः ${orDots(p.agreement_date)}`]
      }
    )
  );
  arr.push(emptyLine(160));

  /* witness blocks */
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
            witness('साक्षी नं. १ः', p.witness_1_name, p.witness_1_address),
            witness('साक्षी नं. २ः', p.witness_2_name, p.witness_2_address)
          ]
        })
      ]
    })
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 2 — घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र
   ═══════════════════════════════════════════════════════════════ */
function wardLetterChildren(p: RentAgreementPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'घर बहाल सम्झौता दर्ता एवं बहाल कर सिफारिस निवेदन पत्र',
      '(स्थानीय सरकार सञ्चालन ऐन, २०७४ बमोजिम वडा / नगरपालिका कार्यालयमा पेश गरिने निवेदन)',
      pageBreakBefore
    )
  );

  arr.push(para([run(`मितिः ${orDots(p.agreement_date)}`, SZ.dateLine, true)], { align: AlignmentType.RIGHT, after: 100, line: 320 }));

  /* श्रीमान् वडा अध्यक्षज्यू block */
  arr.push(para([run('श्रीमान् वडा अध्यक्षज्यू / प्रमुख प्रशासकीय अधिकृतज्यू,', SZ.body, true)], { after: 30, line: 340 }));
  arr.push(para([run(`${orDots(p.property_municipality)} – ${orDots(p.property_ward)} नं. वडा कार्यालय,`, SZ.body, true)], { after: 30, line: 340 }));
  arr.push(para([run(`${orDots(p.property_address)} ।`, SZ.body, true)], { after: 120, line: 340 }));

  /* centered underlined विषय */
  arr.push(
    para(
      [run('विषयः घर बहाल सम्झौता दर्ता तथा बहाल सम्बन्धी सिफारिस / प्रमाणित गरी पाउँ भन्ने बारे ।', SZ.body, true, true)],
      { align: AlignmentType.CENTER, before: 20, after: 120, line: 340 }
    )
  );
  arr.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा ${orDots(p.property_municipality)} वडा नं. ${orDots(p.property_ward)} (कि.नं. ${orDots(p.kitta_no)}, ठेगानाः ${orDots(p.property_address)}) मा रहेको घर/कोठा/फ्ल्याट (${orDots(p.rented_portion_desc)}) मिति ${orDots(p.lease_start_date)} देखि लागू हुने गरी मासिक रू. ${orDots(p.monthly_rent)}।– बहाल कायम रहने गरी घरधनी श्री ${orDots(p.landlord_name)} र बहालमा लिने ${orDots(p.tenant_name)} बीच मिति ${orDots(p.agreement_date)} मा लिखित घर बहाल सम्झौता सम्पन्न भएको व्यहोरा अनुरोध छ ।`,
      100
    )
  );
  arr.push(
    bodyPara(
      `उक्त बहाल सम्झौता कार्यालयको अभिलेखमा दर्ता गरी ${orDots(p.rent_purpose)} प्रयोजनका लागि आवश्यक घर बहाल सम्झौता प्रमाणित / बहाल कर सम्बन्धी सिफारिस उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछौं ।`,
      140
    )
  );

  /* संलग्न कागजातहरु */
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { after: 50 }));
  const enclosures = [
    '१. घरधनी र बहालमा लिने पक्ष बीच सम्पन्न घर बहाल सम्झौता पत्रको प्रतिलिपि – १ थान ।',
    '२. घरधनीको नेपाली नागरिकताको प्रमाणपत्र तथा जग्गाधनी दर्ता प्रमाणपुर्जा (लालपुर्जा) को प्रतिलिपि – १/१ थान ।',
    '३. बहालमा लिने व्यक्तिको नागरिकता वा संस्थाको दर्ता प्रमाणपत्र / PAN प्रमाणपत्रको प्रतिलिपि – १ थान ।',
    '४. चालु आ.व. को मालपोत / सम्पत्ति कर तिरेको रसिदको प्रतिलिपि – १ थान ।'
  ];
  for (const e of enclosures) {
    arr.push(para([run(e, SZ.body)], { after: 30, line: 320 }));
  }
  arr.push(emptyLine(140));

  /* both party signature blocks */
  arr.push(
    signPair(
      {
        head: 'घरधनीको दस्तखतः',
        lines: [`नामः ${orDots(p.landlord_name)}`, `सम्पर्क नं.ः ${orDots(p.landlord_phone)}`]
      },
      {
        head: 'बहालमा लिनेको दस्तखतः',
        lines: [`नामः ${orDots(p.tenant_name)}`, `सम्पर्क नं.ः ${orDots(p.tenant_phone)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page 3 — घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने
            सहमति पत्र (भाग क + भाग ख)
   ═══════════════════════════════════════════════════════════════ */
function settlementChildren(p: RentAgreementPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    ...centeredHeading(
      'घर बहाल भुक्तानी भरपाई तथा सम्झौता समाप्ति / खाली गर्ने सहमति पत्र',
      '(मासिक बहाल भरपाई, धरौटी हिसाब मिलान तथा सम्झौता अन्त्य/नवीकरण प्रयोजनको लागि)',
      pageBreakBefore
    )
  );

  arr.push(para([run(`मितिः ${orDots(p.receipt_date)}`, SZ.dateLine, true)], { align: AlignmentType.RIGHT, after: 100, line: 320 }));

  /* भाग (क) — monthly rent receipt */
  arr.push(para([run('भाग (क): मासिक घर बहाल बुझाई बुझेको भरपाई (Monthly Rent Receipt)', SZ.sectionLabel, true, true)], { after: 80 }));
  arr.push(
    bodyPara(
      `श्री ${orDots(p.property_address)} स्थित घर/कोठा/फ्ल्याट (${orDots(p.rented_portion_desc)}) को मिति ${orDots(p.agreement_date)} को घर बहाल सम्झौता बमोजिम ${orDots(p.rent_month_year)} महिनाको मासिक बहाल रकम रू. ${orDots(p.monthly_rent)}।– (अक्षरेपी रू. ${orDots(p.monthly_rent_words)}) बहालमा लिने ${orDots(p.tenant_name)} बाट माध्यम (${orDots(p.payment_method)}) मार्फत आज मिति ${orDots(p.receipt_date)} मा घरधनी श्री ${orDots(p.landlord_name)} ले पूर्ण रुपमा बुझिलिएको भरपाई सहीछाप गरी दिएँ ।`,
      160
    )
  );
  arr.push(
    signPair(
      {
        head: 'बहाल बुझाउनेको दस्तखतः',
        lines: [`नामः ${orDots(p.tenant_name)}`]
      },
      {
        head: 'बहाल बुझिलिने घरधनीको दस्तखतः',
        lines: [`नामः ${orDots(p.landlord_name)}`]
      }
    )
  );
  arr.push(emptyLine(200));

  /* भाग (ख) — termination, deposit settlement & handover */
  arr.push(para([run('भाग (ख): बहाल सम्झौता समाप्ति, धरौटी मिलान तथा खाली बुझाएको सहमति पत्र', SZ.sectionLabel, true, true)], { after: 80 }));
  arr.push(
    bodyPara(
      `हामी घरधनी श्री ${orDots(p.landlord_name)} र बहालमा लिने ${orDots(p.tenant_name)} बीच मिति ${orDots(p.agreement_date)} मा सम्पन्न घर बहाल सम्झौता बमोजिम बहालमा लिइएको ${orDots(p.property_address)} स्थित ${orDots(p.rented_portion_desc)} आज मिति ${orDots(p.handover_date)} का दिन खाली गरी/बुझाइएको छ । यस अवधि सम्मको बहाल तथा उपयोग शुल्क हिसाब मिलान गर्दा धरौटी रकम रू. ${orDots(p.security_deposit)}।– मध्ये कट्टा भएको रकम रू. ${orDots(p.deducted_amount)}।– र फिर्ता भएको धरौटी रकम रू. ${orDots(p.refunded_amount)}।– बुझिलिएको / हिसाब चुक्ता भएको व्यहोरा दुवै पक्ष मञ्जुर गरी सहीछाप गर्दछौं ।`,
      160
    )
  );
  arr.push(
    signPair(
      {
        head: 'खाली बुझाउने / धरौटी बुझ्नेको दस्तखतः',
        lines: [`नामः ${orDots(p.tenant_name)}`, `मितिः ${orDots(p.handover_date)}`]
      },
      {
        head: 'खाली बुझिलिने घरधनीको दस्तखतः',
        lines: [`नामः ${orDots(p.landlord_name)}`, `मितिः ${orDots(p.handover_date)}`]
      }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function rentAgreementFileName(p: RentAgreementPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.tenant_name) || ascii(p.landlord_name) || 'House';
  return `House_Rent_Agreement_Pack_${who}.docx`;
}

/* ── payload → .docx bytes (three pages, template order) ─────── */
export async function buildRentAgreementDocx(payload: RentAgreementPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];
  children.push(...agreementChildren(payload, false));
  children.push(...wardLetterChildren(payload, true));
  children.push(...settlementChildren(payload, true));

  const docTitle = `घर बहाल सम्झौता प्याक — ${s(payload.landlord_name) || 'घरधनी'} / ${s(payload.tenant_name) || 'बहालमा लिने'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description: 'eKagajSetu — House Rent Agreement pack (rent agreement + ward registration application + receipt & settlement consent) auto-generated document pack',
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
