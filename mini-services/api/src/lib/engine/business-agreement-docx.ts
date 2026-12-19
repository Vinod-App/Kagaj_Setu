/* ═══════════════════════════════════════════════════════════════
   व्यवसायिक सम्झौता (Business Agreements — Supply / Distribution /
   Franchise) — dedicated DOCX renderer

   Builds the Civil Code, २०७४ (मुलुकी देवानी संहिता) and prevailing
   Nepali commercial law agreement letter exactly per the uploaded
   dynamic template
   (Business_Agreements_Supply_Distribution_Franchise_Template.docx),
   with the AGREEMENT TYPE STRICTLY driving which document is
   generated — only the chosen type's letter is ever rendered:

   atype = 'supply' (आपूर्ति) — व्यावसायिक आपूर्ति सम्झौता पत्र
   (SUPPLY AGREEMENT):
     letterhead (double rule), the centered heading + Civil Code
     sub-line, the dual-party लिखितम् intro (आपूर्तिकर्ता /
     क्रेता), धारा १ the Schedule of Goods/Services table
     (क्र.सं. | वस्तु / सेवाको विवरण | परिमाण / एकाई | दररेट /
     मूल्य (रू.) with the 3 dynamic rows), धारा २–६ (duration,
     delivery place & time, VAT/TDS payment, quality/replacement,
     confidentiality/force majeure/dispute resolution) and the
     dual party + witness signature blocks.

   atype = 'distribution' (वितरण) — आधिकारिक वितरक सम्झौता पत्र
   (DISTRIBUTION AGREEMENT):
     letterhead, centered heading + sub, the dual-party लिखितम्
     intro (मुख्य कम्पनी / आधिकारिक वितरक), धारा १–७ (territory
     & exclusivity appointment, duration, minimum sales target,
     margin/price/payment & security deposit, warehousing/MRP
     control, trademark & IP ownership, termination & dispute
     resolution) and the dual party + witness signature blocks.

   atype = 'franchise' (फ्रेन्चाइज) — फ्रेन्चाइज संचालन सम्झौता पत्र
   (FRANCHISE AGREEMENT):
     letterhead, centered heading + sub, the dual-party लिखितम्
     intro (फ्रेन्चाइजर / फ्रेन्चाइजी), धारा १–७ (brand/SOP/outlet
     rights, term, initial fee + monthly royalty % & marketing
     fee % due day, SOP/training/quality standards, audit &
     inspection rights, confidentiality/2-year non-compete &
     de-branding, governing law & arbitration per मध्यस्थता ऐन,
     २०५५) and the dual party + witness signature blocks.

   …all in Kalimati Unicode font and packed into one .docx streamed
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
  company: 30,     /* 15pt   — centered company name */
  ministry: 19,    /* 9.5pt  — ministry / registrar line */
  office: 20,      /* 10pt   — registered office line */
  meta: 19,        /* 9.5pt  — reg no | PAN | contact line */
  heading: 30,     /* 15pt   — centered document heading */
  headingSub: 20,  /* 10pt   — centered heading subtitle line */
  body: 19,        /* 9.5pt  — justified paragraphs */
  clause: 19,      /* 9.5pt  — धारा paragraphs */
  table: 19,       /* 9.5pt  — table text */
  sign: 19         /* 9.5pt  — signature blocks */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export type BusinessAgreementType = 'supply' | 'distribution' | 'franchise';

export interface BusinessAgreementPayload {
  atype: BusinessAgreementType;
  /* step १ — first party / company & execution details */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  agreement_date: string;
  execution_place: string;
  first_party_rep_name: string;
  first_party_rep_role: string;
  first_party_rep_citizenship: string;
  /* step १ — second party details */
  second_party_name: string;
  second_party_address: string;
  second_party_reg_no: string;
  second_party_pan_no: string;
  second_party_rep_name: string;
  second_party_rep_role: string;
  second_party_rep_citizenship: string;
  /* step २ — common period fields */
  effective_from: string;
  effective_to: string;
  /* step २ — Supply */
  agreement_duration: string;
  supply_item_1: string;
  supply_qty_1: string;
  supply_rate_1: string;
  supply_item_2: string;
  supply_qty_2: string;
  supply_rate_2: string;
  supply_item_3: string;
  supply_qty_3: string;
  supply_rate_3: string;
  delivery_days: string;
  delivery_location: string;
  payment_days: string;
  /* step २ — Distribution */
  product_brand_name: string;
  distribution_territory: string;
  exclusivity_type: string;
  minimum_sales_target: string;
  distributor_margin: string;
  payment_terms_dist: string;
  security_deposit: string;
  /* step २ — Franchise */
  franchise_term: string;
  franchise_brand_name: string;
  franchise_outlet_location: string;
  initial_franchise_fee: string;
  royalty_percent: string;
  marketing_fee_percent: string;
  royalty_due_day: string;
  /* step ३ — witnesses */
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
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

/** Devanagari digit conversion (clause / row numbering). */
const devDigit = (n: number): string => '०१२३४५६७८९'[n] ?? String(n);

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

/* ── the letterhead every agreement carries ────────────────────
   Per the uploaded template: centered company name, ministry line,
   ठेगानाः line, the कम्पनी दर्ता नं. | PAN | सम्पर्क line and the
   DOUBLE horizontal rule below (w:val="double" in the template). */
function letterhead(p: BusinessAgreementPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(para([run(orDots(p.company_name), SZ.company, true)], { align: AlignmentType.CENTER, after: 30, line: 293 }));
  out.push(
    para([run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिस्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry)],
      { align: AlignmentType.CENTER, after: 30, line: 293 })
  );
  out.push(para([run(`ठेगानाः ${orDots(p.registered_address)}`, SZ.office, true)], { align: AlignmentType.CENTER, after: 30, line: 293 }));
  out.push(para([run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)} | सम्पर्कः ${orDots(p.contact_no)}`, SZ.meta)],
    { align: AlignmentType.CENTER, after: 70, line: 293 }));
  /* the letterhead rule — DOUBLE line per the official template */
  out.push(
    new Paragraph({
      spacing: { after: 90, before: 0, line: 293, lineRule: 'auto' },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 1 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── centered document heading + parenthesised sub-line ──────── */
function centeredHeading(main: string, sub: string): Paragraph[] {
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30, line: 293 },
      children: [run(main, SZ.heading, true)]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30, line: 293 },
      children: [run(sub, SZ.headingSub, true)]
    })
  ];
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 30, pageBreakBefore = false): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 293, pageBreakBefore });

/* ── justified clause paragraph (दुवै-justified like the template) ── */
const clausePara = (text: string, after = 30, pageBreakBefore = false): Paragraph =>
  para([run(text, SZ.clause)], { align: AlignmentType.JUSTIFIED, after, line: 293, pageBreakBefore });

/* ═══════════════════════════════════════════════════════════════
   The dual-party लिखितम् intro — the party labels STRICTLY follow
   the chosen agreement type (Supplier/Buyer, Principal/Distributor,
   Franchisor/Franchisee).
   ═══════════════════════════════════════════════════════════════ */
function introPara(p: BusinessAgreementPayload): Paragraph {
  const first = `लिखितम् ${orDots(p.registered_address)} स्थित (दर्ता नं. ${orDots(p.reg_number)}, PAN नं. ${orDots(p.pan_number)}) को ${orDots(p.company_name)} को तर्फबाट अधिकारप्राप्त ${orDots(p.first_party_rep_role)} श्री ${orDots(p.first_party_rep_name)} (ना.प्र.नं. ${orDots(p.first_party_rep_citizenship)})`;
  const second = `${orDots(p.second_party_address)} स्थित (दर्ता नं. ${orDots(p.second_party_reg_no)}, PAN नं. ${orDots(p.second_party_pan_no)}) को ${orDots(p.second_party_name)} को तर्फबाट अधिकारप्राप्त ${orDots(p.second_party_rep_role)} श्री ${orDots(p.second_party_rep_name)} (ना.प्र.नं. ${orDots(p.second_party_rep_citizenship)})`;

  if (p.atype === 'supply') {
    return bodyPara(
      `${first} (यसपछि 'प्रथम पक्ष / आपूर्तिकर्ता (Supplier)' भनिएको) तथा ${second} (यसपछि 'दोस्रो पक्ष / क्रेता (Buyer)' भनिएको) बीच देहायका वस्तु तथा सेवाहरु आपूर्ति गर्ने सम्बन्धमा आज मिति ${orDots(p.agreement_date)} गते ${orDots(p.execution_place)} मा निम्न शर्तहरु मञ्जुर गरी यो आपूर्ति सम्झौता (Supply Agreement) सम्पन्न गरियोः`
    );
  }
  if (p.atype === 'distribution') {
    return bodyPara(
      `${first} (यसपछि 'प्रथम पक्ष / मुख्य कम्पनी (Principal)' भनिएको) तथा ${second} (यसपछि 'दोस्रो पक्ष / आधिकारिक वितरक (Authorized Distributor)' भनिएको) बीच देहायका शर्तहरु मञ्जुर गरी आज मिति ${orDots(p.agreement_date)} गते यो वितरक सम्झौता सम्पन्न गरियोः`
    );
  }
  return bodyPara(
    `${first} (यसपछि 'प्रथम पक्ष / फ्रेन्चाइजर (Franchisor)' भनिएको) तथा ${second} (यसपछि 'दोस्रो पक्ष / फ्रेन्चाइजी (Franchisee)' भनिएको) बीच '${orDots(p.franchise_brand_name)}' ब्राण्डको आउटलेट/शाखा संचालन गर्ने सम्बन्धमा आज मिति ${orDots(p.agreement_date)} गते निम्न शर्तहरु मञ्जुर गरी यो फ्रेन्चाइज सम्झौता (Franchise Agreement) सम्पन्न गरियोः`
  );
}

/* ═══════════════════════════════════════════════════════════════
   Supply — the Schedule of Goods/Services table (धारा १)
   क्र.सं. | वस्तु / सेवाको विवरण | परिमाण / एकाई | दररेट / मूल्य (रू.)
   ═══════════════════════════════════════════════════════════════ */
function supplyScheduleTable(p: BusinessAgreementPayload): Table {
  const widths = [792, 3816, 2232, 2693];
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0] }),
      cellText('वस्तु / सेवाको विवरण', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1] }),
      cellText('परिमाण / एकाई', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[2] }),
      cellText('दररेट / मूल्य (रू.)', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[3] })
    ]
  });

  const items = [
    { item: p.supply_item_1, qty: p.supply_qty_1, rate: p.supply_rate_1 },
    { item: p.supply_item_2, qty: p.supply_qty_2, rate: p.supply_rate_2 },
    { item: p.supply_item_3, qty: p.supply_qty_3, rate: p.supply_rate_3 }
  ];
  const rows = items.map(
    (r, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(`${devDigit(i + 1)}.`, SZ.table, { align: AlignmentType.CENTER, width: widths[0] }),
          cellText(s(r.item), SZ.table, { width: widths[1] }),
          cellText(s(r.qty), SZ.table, { align: AlignmentType.CENTER, width: widths[2] }),
          cellText(s(r.rate), SZ.table, { align: AlignmentType.CENTER, width: widths[3] })
        ]
      })
  );

  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    borders: { ...ALL_THIN, insideHorizontal: thin, insideVertical: thin },
    rows: [headerRow, ...rows]
  });
}

/* ═══════════════════════════════════════════════════════════════
   The dual signature table — one bold block per party cell, per
   the template's two-column layout.
   ═══════════════════════════════════════════════════════════════ */
function signatureTable(p: BusinessAgreementPayload): Table {
  const partyLabel =
    p.atype === 'supply'
      ? { first: 'प्रथम पक्ष (आपूर्तिकर्ता) को तर्फबाटः', second: 'दोस्रो पक्ष (क्रेता) को तर्फबाटः' }
      : p.atype === 'distribution'
        ? { first: 'प्रथम पक्ष (मुख्य कम्पनी) को तर्फबाटः', second: 'दोस्रो पक्ष (आधिकारिक वितरक) को तर्फबाटः' }
        : { first: 'प्रथम पक्ष (फ्रेन्चाइजर) को तर्फबाटः', second: 'दोस्रो पक्ष (फ्रेन्चाइजी) को तर्फबाटः' };

  const signCell = (label: string, repName: string, repRole: string, org: string): TableCell =>
    cell(
      [
        para([run(label, SZ.sign, true)], { after: 40, line: 293 }),
        para([run('दस्तखतः ........................................', SZ.sign, true)], { after: 40, line: 293 }),
        para([run(`नामः ${orDots(repName)}`, SZ.sign, true)], { after: 40, line: 293 }),
        para([run(`पदः ${orDots(repRole)}`, SZ.sign, true)], { after: 40, line: 293 }),
        para([run(`संस्थाः ${orDots(org)}`, SZ.sign, true)], { after: 40, line: 293 }),
        para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 293 })
      ],
      { width: 4766, vAlign: VerticalAlignTable.TOP }
    );

  return new Table({
    width: { size: 9532, type: WidthType.DXA },
    borders: { ...ALL_NONE, insideHorizontal: none, insideVertical: none },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          signCell(partyLabel.first, p.first_party_rep_name, p.first_party_rep_role, p.company_name),
          signCell(partyLabel.second, p.second_party_rep_name, p.second_party_rep_role, p.second_party_name)
        ]
      })
    ]
  });
}

/* ── the witness line (per the template) ─────────────────────── */
/* entered witness name prints in place of the dotted signature
   space; blank keeps the dots for hand signing */
const witnessName = (v: string | undefined | null): string =>
  s(v) || '........................................';
function witnessLine(p: BusinessAgreementPayload): Paragraph {
  return para(
    [
      run(
        `साक्षीहरुः १. ${witnessName(p.witness_1_name)} (ठेगानाः ${orDots(p.witness_1_address)})   २. ${witnessName(p.witness_2_name)} (ठेगानाः ${orDots(p.witness_2_address)})`,
        SZ.body
      )
    ],
    { before: 120, after: 200, line: 293 }
  );
}

/* ═══════════════════════════════════════════════════════════════
   Supply clauses (धारा १–६) — page 2 breaks before धारा २ so the
   .docx mirrors the live preview's two-page split.
   ═══════════════════════════════════════════════════════════════ */
function supplyClauses(p: BusinessAgreementPayload): (Paragraph | Table)[] {
  return [
    clausePara('१. आपूर्ति गरिने वस्तु / सेवा तथा दररेट विवरण (Schedule of Goods/Services):', 60),
    supplyScheduleTable(p),
    clausePara(
      `२. सम्झौताको अवधिः यो सम्झौता मिति ${orDots(p.effective_from)} देखि मिति ${orDots(p.effective_to)} सम्म (${orDots(p.agreement_duration)}) लागू रहनेछ । आपसी सहमतिमा लिखित नवीकरण गर्न सकिनेछ ।`,
      30,
      true
    ),
    clausePara(
      `३. डेलिभरी स्थान र समयः प्रथम पक्षले खरिद आदेश (Purchase Order) प्राप्त भएको ${orDots(p.delivery_days)} दिनभित्र ${orDots(p.delivery_location)} मा तोकिएको गुणस्तर र मापदण्ड बमोजिमका वस्तुहरु बुझाउनु पर्नेछ ।`
    ),
    clausePara(
      `४. भुक्तानी तथा कर कट्टीः वस्तु बुझिलिएको र भ्याट बिल (Tax Invoice) पेश भएको ${orDots(p.payment_days)} दिनभित्र दोस्रो पक्षले प्रचलित कानून बमोजिम अग्रिम कर कट्टी (TDS) गरी भुक्तानी गर्नेछ ।`
    ),
    clausePara(
      '५. गुणस्तर र प्रतिस्थापनः आपूर्ति गरिएका वस्तु कमसल वा म्याद गुज्रेको पाइएमा प्रथम पक्षले आफ्नै खर्चमा तत्काल सट्टापट्टा (Replace) गरिदिनु पर्नेछ ।'
    ),
    clausePara(
      '६. गोपनीयता, काबु बाहिरको परिस्थिति र विवाद समाधानः दुवै पक्षले व्यापारिक गोपनीयता कायम राख्नेछन् । विवाद उत्पन्न भएमा आपसी छलफलबाट समाधान गरिनेछ; समाधान नभएमा प्रचलित नेपाली कानून बमोजिम मध्यस्थता वा सम्बन्धित अदालतबाट निरुपण हुनेछ ।'
    )
  ];
}

/* ═══════════════════════════════════════════════════════════════
   Distribution clauses (धारा १–७) — page 2 breaks before धारा ४.
   ═══════════════════════════════════════════════════════════════ */
function distributionClauses(p: BusinessAgreementPayload): Paragraph[] {
  return [
    clausePara(
      `१. वितरक नियुक्ति र कार्यक्षेत्र (Territory): प्रथम पक्षले उत्पादित/आयातित '${orDots(p.product_brand_name)}' ब्राण्डका वस्तुहरुको बिक्री–वितरणका लागि दोस्रो पक्षलाई ${orDots(p.distribution_territory)} क्षेत्रको ${orDots(p.exclusivity_type)} आधिकारिक वितरक नियुक्ति गरेको छ ।`
    ),
    clausePara(
      `२. सम्झौताको अवधिः यो सम्झौता मिति ${orDots(p.effective_from)} देखि मिति ${orDots(p.effective_to)} सम्म (${orDots(p.agreement_duration)}) कायम रहनेछ ।`
    ),
    clausePara(
      `३. न्यूनतम बिक्री लक्ष्य (Minimum Sales Target): दोस्रो पक्षले प्रत्येक महिना / त्रैमासिक रुपमा न्यूनतम रू. ${orDots(p.minimum_sales_target)}/– बराबरको वस्तु खरिद तथा बिक्री–वितरण लक्ष्य पूरा गर्नुपर्नेछ ।`
    ),
    clausePara(
      `४. वितरक मार्जिन, मूल्य र भुक्तानीः प्रथम पक्षले तोकेको थोक/वितरक मूल्य सूची (Distributor Price List) अनुसार दोस्रो पक्षलाई ${orDots(p.distributor_margin)} कमिशन/मार्जिन प्राप्त हुनेछ । भुक्तानी ${orDots(p.payment_terms_dist)} बमोजिम हुनेछ र धरौटी बापत रू. ${orDots(p.security_deposit)}/– जम्मा रहनेछ ।`,
      30,
      true
    ),
    clausePara(
      '५. भण्डारण, प्रचार–प्रसार र मूल्य नियन्त्रणः दोस्रो पक्षले उचित गोदामको व्यवस्था गरी प्रथम पक्षले तोकेको अधिकतम खुद्रा मूल्य (MRP) भन्दा बढी मूल्यमा बिक्री गर्न पाउने छैन ।'
    ),
    clausePara(
      '६. ट्रेडमार्क तथा बौद्धिक सम्पत्तिः वस्तुको ट्रेडमार्क, लोगो तथा प्याकेजिङमा प्रथम पक्षको एकल स्वामित्व रहनेछ; दोस्रो पक्षले अनाधिकृत प्रयोग वा नक्कल गर्न पाउने छैन ।'
    ),
    clausePara(
      '७. सम्झौता भङ्ग र विवाद समाधानः शर्त उल्लंघन भएमा ३० दिनको लिखित सूचना दिई सम्झौता रद्द गर्न सकिनेछ । विवाद उत्पन्न भएमा आपसी सहमति वा प्रचलित नेपाली कानून बमोजिम समाधान गरिनेछ ।'
    )
  ];
}

/* ═══════════════════════════════════════════════════════════════
   Franchise clauses (धारा १–७) — page 2 breaks before धारा ४.
   ═══════════════════════════════════════════════════════════════ */
function franchiseClauses(p: BusinessAgreementPayload): Paragraph[] {
  return [
    clausePara(
      `१. फ्रेन्चाइज अधिकार र आउटलेट स्थानः प्रथम पक्षले विकास गरेको '${orDots(p.franchise_brand_name)}' ब्राण्ड, ट्रेडमार्क, मेनु/सेवा प्रणाली तथा संचालन कार्यविधि (SOP) प्रयोग गरी ${orDots(p.franchise_outlet_location)} मा फ्रेन्चाइज आउटलेट संचालन गर्ने अधिकार दोस्रो पक्षलाई प्रदान गरिएको छ ।`
    ),
    clausePara(
      `२. सम्झौताको अवधिः यो सम्झौता मिति ${orDots(p.effective_from)} देखि मिति ${orDots(p.effective_to)} सम्म (${orDots(p.franchise_term)}) लागू रहनेछ ।`
    ),
    clausePara(
      `३. प्रारम्भिक फ्रेन्चाइज शुल्क र रोयल्टी (Franchise Fee & Royalty): दोस्रो पक्षले प्रारम्भिक फ्रेन्चाइज शुल्क बापत एकमुष्ट रू. ${orDots(p.initial_franchise_fee)}/– बुझाउनेछ र मासिक कुल बिक्री (Gross Sales) को ${orDots(p.royalty_percent)} रोयल्टी शुल्क तथा ${orDots(p.marketing_fee_percent)} मार्केटिङ शुल्क प्रत्येक महिनाको ${orDots(p.royalty_due_day)} गतेभित्र प्रथम पक्षलाई भुक्तानी गर्नेछ ।`
    ),
    clausePara(
      '४. गुणस्तर मापदण्ड (SOP) र तालिमः प्रथम पक्षले कर्मचारी तालिम, सफ्टवेयर/मेनु प्रणाली तथा संचालन निर्देशिका उपलब्ध गराउनेछ । दोस्रो पक्षले प्रथम पक्षको गुणस्तर मापदण्ड, सजावट (Interior) र कच्चा पदार्थ सम्बन्धी नियम पूर्ण पालना गर्नुपर्नेछ ।',
      30,
      true
    ),
    clausePara(
      '५. लेखापरीक्षण र निरीक्षण अधिकारः प्रथम पक्षले पूर्वसूचना दिई आउटलेटको गुणस्तर, सरसफाई र बिक्री अभिलेख निरीक्षण तथा लेखापरीक्षण गर्न सक्नेछ ।'
    ),
    clausePara(
      '६. गोपनीयता, प्रतिस्पर्धा निषेध र समाप्तिः सम्झौता अवधिभर र समाप्त भएको २ वर्षसम्म दोस्रो पक्षले प्रथम पक्षको व्यापारिक गोपनीयता भङ्ग गर्न वा सोही प्रकृतिको प्रतिस्पर्धी व्यवसाय संचालन गर्न पाउने छैन । सम्झौता समाप्त भएमा तत्काल ब्राण्ड नाम, साइनबोर्ड र ट्रेडमार्क हटाउनु पर्नेछ ।'
    ),
    clausePara(
      '७. प्रचलित कानून र विवाद समाधानः यो सम्झौता नेपालको प्रचलित कानून बमोजिम शासित हुनेछ । विवाद उत्पन्न भएमा आपसी छलफल वा मध्यस्थता ऐन, २०५५ बमोजिम समाधान गरिनेछ ।'
    )
  ];
}

/* ── suggested download filename ─────────────────────────────── */
export function businessAgreementFileName(p: BusinessAgreementPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const typeTag = p.atype === 'supply' ? 'Supply' : p.atype === 'distribution' ? 'Distribution' : 'Franchise';
  const date = ascii(p.agreement_date).replace(/_/g, '-').slice(0, 12);
  return `Business_Agreement_${typeTag}_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildBusinessAgreementDocx(payload: BusinessAgreementPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* the letterhead (double rule) every agreement page carries */
  children.push(...letterhead(payload));

  /* the centered heading — STRICTLY the chosen type's letter */
  if (payload.atype === 'supply') {
    children.push(
      ...centeredHeading(
        'व्यावसायिक आपूर्ति सम्झौता पत्र (SUPPLY AGREEMENT)',
        '(मुलुकी देवानी संहिता, २०७४ तथा प्रचलित व्यावसायिक कानून बमोजिम तयार गरिएको)'
      )
    );
  } else if (payload.atype === 'distribution') {
    children.push(
      ...centeredHeading(
        'आधिकारिक वितरक सम्झौता पत्र (DISTRIBUTION AGREEMENT)',
        '(उत्पादक / मुख्य आयातकर्ता र आधिकारिक वितरक बीचको व्यावसायिक सम्झौता)'
      )
    );
  } else {
    children.push(
      ...centeredHeading(
        'फ्रेन्चाइज संचालन सम्झौता पत्र (FRANCHISE AGREEMENT)',
        '(ब्राण्ड, ट्रेडमार्क तथा व्यावसायिक प्रणाली प्रयोग सम्बन्धी सम्झौता)'
      )
    );
  }

  /* the dual-party लिखितम् intro — party labels follow the type */
  children.push(introPara(payload));

  /* the clauses — STRICTLY the chosen type's धारा set */
  if (payload.atype === 'supply') {
    children.push(...supplyClauses(payload));
  } else if (payload.atype === 'distribution') {
    children.push(...distributionClauses(payload));
  } else {
    children.push(...franchiseClauses(payload));
  }

  /* the dual party signature blocks + the witness line */
  children.push(emptyLine(80));
  children.push(signatureTable(payload));
  children.push(witnessLine(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `व्यवसायिक सम्झौता (${payload.atype === 'supply' ? 'Supply' : payload.atype === 'distribution' ? 'Distribution' : 'Franchise'}) — ${s(payload.company_name) || 'कम्पनी'}`,
    description:
      'eKagajSetu — Business Agreements (Supply / Distribution / Franchise — मुलुकी देवानी संहिता, २०७४) auto-generated agreement letter',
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
