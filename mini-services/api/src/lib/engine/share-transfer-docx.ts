/* ═══════════════════════════════════════════════════════════════
   Share Transfer Deed (शेयर हस्तान्तरण) — dedicated DOCX renderer.

   Builds the official CAMIS Share Purchase & Sale pack exactly per
   the uploaded dynamic template (CAMIS_Share_Purchase_Sale_
   Dynamic_Template-v2.docx) — with the MULTI-SHAREHOLDER
   AUTO-GENERATION rule:

     • शेयर बिक्री निवेदन (seller's approval application) — one
         page PER SELLER (mentions the paired buyer)
     • दा.खा. निवेदन (buyer's Dakhil Kharej application) — one
         page PER BUYER (mentions the paired seller)
     • शेयर बिक्री लिखत (हस्तान्तरण लिखत) per कम्पनी ऐन, २०६३ को
         दफा ४२ — one page PER TRANSFER PAIR
     • संचालक समितिको बैठक आह्वान (once — letterhead, dispatch
         line, meeting date/time/venue, agenda १–४)
     • संचालक समितिको बैठकको निर्णय (माइन्युट) (once — the
         संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम
         and संचालकको पद, plus प्रस्ताव १–३ with multi-pair
         enumeration)
     • नियमावली संशोधनको विशेष साधारण सभा माइन्युट तथा संशोधन
         विवरण (once — कम्पनी ऐन, २०६३ दफा २१ comparative table)
     • कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन
         पत्र (once — संलग्न १–६)
     • अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १)
         (once — the 12-column register with देखि/सम्म/जम्मा थान
         sub-header, dynamic rows and the जम्मा कायम शेयर totals)
     • लगानीको श्रोत फारम (once — the 7-column investor table
         with the जम्मा लगानी रकम totals row)

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings; company letterheads
     with the template's double horizontal rule; shaded bold
     table labels; signature/stamp blocks per the template
   • Totals (जम्मा कित्ता / भुक्तानी / लगानी रकम) auto-summed from
     the visitor's dynamic rows (Nepali-digit aware) when the
     form leaves them blank — exactly like the template.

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
import { toEnglishDigits, formatIndianNumber } from './nepali';

/* ── The format's own typography (lifted from the template) ──── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes measured from the uploaded CAMIS template */
const SZ = {
  letterheadName: 30, /* 15pt   — company name (centered bold) */
  ministry: 18,       /* 9pt    — (नेपाल सरकार … दर्ता भएको) line */
  letterheadAddr: 20, /* 10pt   — ठेगानाः line (centered bold) */
  letterheadReg: 18,  /* 9pt    — दर्ता | PAN | सम्पर्क line */
  refLine: 20,        /* 10pt   — पत्र संख्या / चलानी / मिति (right bold) */
  dateLine: 20,       /* 10pt   — मितिः (right bold) */
  addressee: 21,      /* 10.5pt — श्रीमान् … block (bold) */
  subject: 23,        /* 11.5pt — विषय line (centered bold underline) */
  heading: 25,        /* 12.5pt — centered document headings */
  headingSub: 19,     /* 9.5pt  — (कम्पनी ऐन …) sub-lines */
  body: 21,           /* 10.5pt — application / deed bodies */
  body10: 20,         /* 10pt   — संलग्न / विवरण lines */
  sectionLabel: 20,   /* 10pt   — bold captions (बैठक बस्ने विवरणः …) */
  clause: 20,         /* 10pt   — numbered resolution / agenda lines */
  table: 18,          /* 9pt    — tables */
  register: 15,       /* 7.5pt  — the 12-column register book table */
  sign: 19            /* 9.5pt  — signature blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface StDirector {
  name: string;  /* संचालकको नाम */
  role: string;  /* संचालकको पद */
}

export interface StSeller {
  name: string;              /* बिक्रीकर्ताको नाम */
  father: string;            /* बाबु / पतिको नाम */
  cit_no: string;            /* ना.प्र.प.नं. */
  cit_dist: string;          /* ना.प्र. जिल्ला */
  address: string;           /* स्थायी ठेगाना */
  age: string;               /* उमेर */
  phone: string;             /* सम्पर्क */
  kitta_from: string;        /* कित्ता नं. देखि */
  kitta_to: string;          /* कित्ता नं. सम्म */
  total_kitta: string;       /* जम्मा कित्ता */
  paid_amount: string;       /* चुक्ता रकम */
  sale_amount: string;       /* बिक्री मूल्य / सर्वेक्षण रकम */
  consideration_words: string; /* रकम अक्षरेपी */
  deed_date: string;         /* लिखत मिति */
  deed_day: string;          /* रोज / बार */
  app_date: string;          /* शेयर बिक्री निवेदन मिति */
}

export interface StBuyer {
  name: string;              /* खरीदकर्ताको नाम */
  father: string;            /* बाबु / पतिको नाम */
  cit_no: string;            /* ना.प्र.प.नं. */
  cit_dist: string;          /* ना.प्र. जिल्ला */
  address: string;           /* स्थायी ठेगाना */
  age: string;               /* उमेर */
  phone: string;             /* सम्पर्क */
  dakhil_app_date: string;   /* दा.खा. निवेदन मिति */
}

export interface StRegisterRow {
  name_address: string;  /* शेयरधनीको नाम तथा ठेगाना */
  father: string;        /* बाबु वा पतिको नाम */
  cit_dist: string;      /* ना.प्र.प.नं. र जिल्ला */
  kitta_from: string;    /* कि.नं. देखि */
  kitta_to: string;      /* कि.नं. सम्म */
  total_kitta: string;   /* जम्मा थान */
  paid: string;          /* भुक्तानी भएको रु */
  unpaid: string;        /* भुक्तानी हुन बाँकी रु. */
  reg_date: string;      /* नाम दर्ता मिति */
  cancel_date: string;   /* खारेज मिति */
  remarks: string;       /* हकदार / कैफियत */
}

export interface StInvestRow {
  name: string;           /* लगानीकर्ताको नाम */
  address_phone: string;  /* ठेगाना / फोन नं. */
  security_type: string;  /* धितोपत्रको किसिम */
  amount: string;         /* लगानी रकम */
  source: string;         /* लगानीको श्रोत */
  remarks: string;        /* कैफियत */
}

export interface ShareTransferPayload {
  /* company, letterhead & filing metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  face_value: string;
  notice_dispatch_no: string;
  notice_date: string;
  board_meeting_date: string;
  board_meeting_time: string;
  egm_date: string;
  camis_dispatch_no: string;
  camis_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  moa_aoa_clause_no: string;
  old_clause_text: string;
  new_clause_text: string;
  amendment_reason: string;
  /* dynamic party / register / fund rows */
  directors: StDirector[];
  sellers: StSeller[];
  buyers: StBuyer[];
  register: StRegisterRow[];
  invest: StInvestRow[];
  /* deed witnesses */
  witness_1_name: string;
  witness_1_address: string;
  witness_2_name: string;
  witness_2_address: string;
  /* totals (auto-summed by the form; blank → engine re-sums) */
  total_kitta_all: string;
  total_paid_all: string;
  total_unpaid_all: string;
  total_invest_amount: string;
}

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

/** parse a Nepali- or English-digit amount ("रू. १२,३४५" → 12345) */
function num(v: string | undefined | null): number | null {
  const raw = toEnglishDigits(s(v)).replace(/[^\d.-]/g, '');
  if (raw === '' || raw === '-' || raw === '.') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Nepali-numeral grouping ("1,234,567" → "१२,३४,५६७") */
const fmtNpr = (n: number): string => formatIndianNumber(n, true);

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
function letterhead(p: ShareTransferPayload, pageBreakBefore: boolean): Paragraph[] {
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

/* ── seller ↔ buyer transfer pairs — index-wise; a single seller
       selling to N buyers (or N sellers to one buyer) produces
       one deed per transfer item ──────────────────────────────── */
export function makeSharePairs(payload: ShareTransferPayload): { seller: StSeller; buyer: StBuyer; i: number }[] {
  const n = Math.max(payload.sellers.length, payload.buyers.length);
  return Array.from({ length: n }, (_, i) => ({
    seller: payload.sellers[Math.min(i, payload.sellers.length - 1)],
    buyer: payload.buyers[Math.min(i, payload.buyers.length - 1)],
    i
  }));
}

/* ═══════════════════════════════════════════════════════════════
   Page builder १ — शेयर बिक्री निवेदन (per seller)
   ═══════════════════════════════════════════════════════════════ */
function sellerApprovalChildren(
  p: ShareTransferPayload,
  seller: StSeller,
  buyer: StBuyer,
  pageBreakBefore: boolean
): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(para([run(`मितिः ${orDots(seller.app_date)}`, SZ.dateLine, true)], { align: AlignmentType.RIGHT, pageBreakBefore, after: 90, line: 300 }));
  arr.push(para([run('श्रीमान् संचालकज्यू / अध्यक्षज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.company_name)},`, SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(orDots(p.registered_address), SZ.addressee)], { after: 110, line: 320 }));
  arr.push(
    para([run('विषयः मेरो नामको शेयर बिक्री हस्तान्तरण गर्न स्वीकृति पाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 })
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा म निवेदक ${orDots(seller.name)} (बाबु/पतिको नामः ${orDots(seller.father)}, ना.प्र.प.नं.ः ${orDots(seller.cit_no)}, जिल्लाः ${orDots(seller.cit_dist)}, स्थायी ठेगानाः ${orDots(seller.address)}) को नाममा यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को संस्थापक शेयरमध्ये कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता (प्रति कित्ता रू. ${orDots(p.face_value)}/– का दरले चुक्ता मूल्य रू. ${orDots(seller.paid_amount)}/–) शेयर कायम रहेकोमा मेरो व्यक्तिगत एवं घरायसी कारणले उक्त शेयर बिक्री गर्नुपर्ने भएकोले कम्पनी ऐन, २०६३ तथा कम्पनीको नियमावली बमोजिम खरीदकर्ता श्री ${orDots(buyer.name)} (ठेगानाः ${orDots(buyer.address)}, ना.प्र.प.नं.ः ${orDots(buyer.cit_no)}, जिल्लाः ${orDots(buyer.cit_dist)}) लाई रू. ${orDots(seller.sale_amount)}/– मा बिक्री हस्तान्तरण गर्न स्वीकृति प्रदान गरिदिनुहुन सादर निवेदन गर्दछु ।`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. शेयर बिक्रीकर्ता तथा खरीदकर्ताको नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. सक्कल शेयर प्रमाणपत्रको प्रतिलिपि – १ थान ।', SZ.body10)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      {
        head: 'औंठा छापः',
        lines: ['[ दायाँ ]          [ बायाँ ]']
      },
      {
        head: 'निवेदक (शेयर बिक्रीकर्ता),',
        lines: [`नामः ${orDots(seller.name)}`, `ठेगानाः ${orDots(seller.address)}`, `सम्पर्क नं.ः ${orDots(seller.phone)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder २ — दा.खा. निवेदन (per buyer)
   ═══════════════════════════════════════════════════════════════ */
function dakhilKharejChildren(
  p: ShareTransferPayload,
  seller: StSeller,
  buyer: StBuyer,
  pageBreakBefore: boolean
): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(para([run(`मितिः ${orDots(buyer.dakhil_app_date)}`, SZ.dateLine, true)], { align: AlignmentType.RIGHT, pageBreakBefore, after: 90, line: 300 }));
  arr.push(para([run('श्रीमान् संचालकज्यू / अध्यक्षज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.company_name)},`, SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(orDots(p.registered_address), SZ.addressee)], { after: 110, line: 320 }));
  arr.push(
    para([run('विषयः खरीद गरेको शेयर दाखिल खारेज (दा.खा.) गरी शेयरवालाको दर्ता किताबमा नाम दर्ता गरिपाउँ भन्ने बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 })
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) का शेयरधनी श्री ${orDots(seller.name)} को नाममा दर्ता कायम रहेको कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता (भुक्तानी भएको रू. ${orDots(seller.paid_amount)}/–) शेयर मैले मिति ${orDots(seller.deed_date)} को शेयर बिक्री लिखत (हस्तान्तरण लिखत) मार्फत रू. ${orDots(seller.sale_amount)}/– मा खरीद गरिलिएकोले कम्पनी ऐन, २०६३ को दफा ४२ तथा कम्पनीको नियमावली बमोजिम बिक्रीकर्ताको नामबाट खारेज गरी म खरीदकर्ता ${orDots(buyer.name)} (बाबु/पतिको नामः ${orDots(buyer.father)}, ना.प्र.प.नं.ः ${orDots(buyer.cit_no)}, जिल्लाः ${orDots(buyer.cit_dist)}, ठेगानाः ${orDots(buyer.address)}) को नाममा दाखिल खारेज (दा.खा.) गरी शेयरवालाको दर्ता किताबमा अद्यावधिक गरिदिनुहुन र सोको विवरण CAMIS प्रणालीमा समेत अद्यावधिक गरिदिनुहुन सादर निवेदन गर्दछु ।`,
      SZ.body,
      140
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run('१. शेयर बिक्री लिखत (हस्तान्तरण लिखत) को सक्कल – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. खरीदकर्ताको नागरिकता प्रमाणपत्र तथा लगानीको श्रोत फारम – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. दा.खा. दस्तुर भुक्तानी रसिद – १ थान ।', SZ.body10)], { after: 160, line: 320 }));
  arr.push(
    signPair(
      {
        head: 'औंठा छापः',
        lines: ['[ दायाँ ]          [ बायाँ ]']
      },
      {
        head: 'निवेदक (शेयर खरीदकर्ता),',
        lines: [`नामः ${orDots(buyer.name)}`, `ठेगानाः ${orDots(buyer.address)}`, `सम्पर्क नं.ः ${orDots(buyer.phone)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ३ — शेयर बिक्री लिखत (per transfer pair)
   ═══════════════════════════════════════════════════════════════ */
function deedChildren(
  p: ShareTransferPayload,
  seller: StSeller,
  buyer: StBuyer,
  pageBreakBefore: boolean
): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...centeredHeading('शेयर बिक्री लिखत (हस्तान्तरण लिखत)', '(कम्पनी ऐन, २०६३ को दफा ४२ तथा कम्पनी नियमावली, २०६४ बमोजिम)', pageBreakBefore));
  arr.push(
    bodyPara(
      `लिखितम् धनीको नाम ${orDots(buyer.address)} बस्ने श्री ${orDots(buyer.father)} को छोरा/छोरी/पत्नी (ना.प्र.प.नं. ${orDots(buyer.cit_no)}, जिल्ला ${orDots(buyer.cit_dist)}) वर्ष ${orDots(buyer.age)} को श्री ${orDots(buyer.name)} (यसपछि "खरीदकर्ता" भनिएको) आगे ${orDots(seller.address)} बस्ने श्री ${orDots(seller.father)} को छोरा/छोरी/पत्नी (ना.प्र.प.नं. ${orDots(seller.cit_no)}, जिल्ला ${orDots(seller.cit_dist)}) वर्ष ${orDots(seller.age)} को श्री ${orDots(seller.name)} (यसपछि "बिक्रीकर्ता" भनिएको) ले यो शेयर बिक्री लिखत लेखी सहीछाप गरी दिएको व्यहोरा के छ भनेः`,
      SZ.body,
      130
    )
  );
  arr.push(
    bodyPara(
      `कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर, काठमाडौंमा दर्ता नं. ${orDots(p.reg_number)} मा दर्ता रहेको ${orDots(p.company_name)} (ठेगानाः ${orDots(p.registered_address)}) मा म बिक्रीकर्ताको नाममा दर्ता कायम रहेको प्रति शेयर अंकित मूल्य रू. ${orDots(p.face_value)}/– दरको कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता (चुक्ता पूँजी रू. ${orDots(seller.paid_amount)}/–) शेयर मेरो घर व्यवहार चलाउन रकमको आवश्यकता परेकोले आजका मितिमा तपाईं खरीदकर्ता श्री ${orDots(buyer.name)} लाई आपसी सहमतिमा जम्मा रू. ${orDots(seller.sale_amount)}/– (अक्षरेपीः ${orDots(seller.consideration_words)}) मा बिक्री गरी उक्त सम्पूर्ण बिक्री रकम नगद/बैंक मार्फत बुझिलिएँ ।`,
      SZ.body,
      130
    )
  );
  arr.push(
    bodyPara(
      `आजका मितिदेखि उक्त कित्ता नं. ${orDots(seller.kitta_from)} देखि ${orDots(seller.kitta_to)} सम्म जम्मा ${orDots(seller.total_kitta)} कित्ता शेयरमा मेरो कुनै हक, स्वामित्व वा दाबी रहने छैन । कम्पनीको शेयरवालाको दर्ता किताब र CAMIS प्रणालीमा मेरो नाम खारेज गरी तपाईं खरीदकर्ताको नाममा दाखिल खारेज (दा.खा.) गरिदिनुभएमा मेरो पूर्ण मञ्जुरी छ भनी साक्षीहरुको रोहवरमा दुवै पक्षले राजीखुशीसाथ सहीछाप गरिदियौं ।`,
      SZ.body,
      170
    )
  );
  arr.push(
    signPair(
      {
        head: 'बिक्रीकर्ताको सहीछाप (दायाँ/बायाँ औंठा छाप):',
        lines: [`नामः ${orDots(seller.name)}`, `ना.प्र.नं.ः ${orDots(seller.cit_no)}`]
      },
      {
        head: 'खरीदकर्ताको सहीछाप (दायाँ/बायाँ औंठा छाप):',
        lines: [`नामः ${orDots(buyer.name)}`, `ना.प्र.नं.ः ${orDots(buyer.cit_no)}`]
      }
    )
  );
  arr.push(emptyLine(100));
  arr.push(para([run('साक्षीहरुः', SZ.body10, true)], { after: 30, line: 320 }));
  arr.push(para([run(`१. नामः ${orDots(p.witness_1_name)}, ठेगानाः ${orDots(p.witness_1_address)} — सहीः ..............................`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`२. नामः ${orDots(p.witness_2_name)}, ठेगानाः ${orDots(p.witness_2_address)} — सहीः ..............................`, SZ.body10)], { after: 110, line: 320 }));
  arr.push(
    para([run(`इति सम्वत् ${orDots(seller.deed_date)} गते रोज ${orDots(seller.deed_day)} शुभम् ।`, SZ.subject, true)],
      { align: AlignmentType.CENTER, after: 0, line: 320 })
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ४ — संचालक समितिको बैठक आह्वान
   ═══════════════════════════════════════════════════════════════ */
function boardCallChildren(p: ShareTransferPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para([run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.notice_dispatch_no)}  |  मितिः ${orDots(p.notice_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 90, line: 300 })
  );
  arr.push(
    para([run('संचालक समितिको बैठक आह्वान सम्बन्धी सूचना', SZ.heading, true, true)],
      { align: AlignmentType.CENTER, after: 100, line: 340 })
  );
  arr.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.addressee, true)], { after: 90, line: 320 }));
  arr.push(
    bodyPara(
      'कम्पनी ऐन, २०६३ तथा यस कम्पनीको नियमावलीको व्यवस्था बमोजिम शेयर बिक्री स्वीकृति, शेयर दाखिल खारेज (दा.खा.), शेयरवालाको दर्ता किताब अद्यावधिक तथा नियमावली संशोधन सम्बन्धी विशेष साधारण सभा बोलाउने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।',
      SZ.body,
      120
    )
  );
  arr.push(para([run('बैठक बस्ने विवरणः', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run(`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body10)], { after: 110, line: 320 }));
  arr.push(para([run('छलफलका विषयहरु (Agenda):', SZ.sectionLabel, true)], { after: 40, line: 320 }));
  arr.push(para([run('१. शेयरधनीको शेयर बिक्री स्वीकृति तथा खरीदकर्ताको नाममा शेयर दाखिल खारेज (दा.खा.) गर्ने सम्बन्धमा ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. शेयरवालाको दर्ता किताब (दफा ४६) र लगानीको श्रोत फारम स्वीकृत गरी CAMIS मा पेश गर्ने सम्बन्धमा ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. शेयर संरचना परिवर्तन अनुसार कम्पनीको नियमावली संशोधन गर्न विशेष साधारण सभा आह्वान गर्ने सम्बन्धमा ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('४. विविध ।', SZ.body10)], { after: 160, line: 320 }));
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
   Page builder ५ — संचालक समितिको बैठकको निर्णय (माइन्युट)
   The संचालकहरुको उपस्थिति table carries ONLY संचालकको नाम and
   संचालकको पद — exactly as the CAMIS template prints it.
   ═══════════════════════════════════════════════════════════════ */
function boardMinuteChildren(p: ShareTransferPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(...centeredHeading('संचालक समितिको बैठकको निर्णय (माइन्युट)', '(शेयर खरिद बिक्री स्वीकृति, दाखिल खारेज तथा CAMIS अद्यावधिक सम्बन्धी)', false));
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.board_meeting_date)} गते समय ${orDots(p.board_meeting_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`,
      SZ.body,
      120
    )
  );
  arr.push(para([run('संचालकहरुको उपस्थितिः', SZ.sectionLabel, true)], { after: 60, line: 320 }));

  /* the attendance table — संचालकको नाम | संचालकको पद ONLY */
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
            cellText('संचालकको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 50, shade: true }),
            cellText('संचालकको पद', SZ.table, { bold: true, align: AlignmentType.CENTER, width: 50, shade: true })
          ]
        }),
        ...p.directors.map(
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
    })
  );
  arr.push(emptyLine(120));

  arr.push(para([run('निर्णयहरुः', SZ.sectionLabel, true)], { after: 60, line: 320 }));

  /* प्रस्ताव १ — single pair keeps the template's exact sentence;
     multiple pairs get the enumerated multi-transfer resolution */
  const pairs = makeSharePairs(p);
  if (pairs.length <= 1) {
    const pr = pairs[0];
    arr.push(
      bodyPara(
        `प्रस्ताव नं. १ (शेयर बिक्री स्वीकृति तथा दाखिल खारेज सम्बन्धी): यस कम्पनीका शेयरधनी श्री ${orDots(pr.seller.name)} ले आफ्नो नामको कित्ता नं. ${orDots(pr.seller.kitta_from)} देखि ${orDots(pr.seller.kitta_to)} सम्म जम्मा ${orDots(pr.seller.total_kitta)} कित्ता (चुक्ता रू. ${orDots(pr.seller.paid_amount)}/–) शेयर श्री ${orDots(pr.buyer.name)} लाई बिक्री गर्न स्वीकृति माग गर्नुभएको र खरीदकर्ता श्री ${orDots(pr.buyer.name)} ले मिति ${orDots(pr.seller.deed_date)} को शेयर बिक्री लिखत सहित दाखिल खारेज (दा.खा.) गरिपाउँ भनी निवेदन पेश गर्नुभएकोले कम्पनी ऐन, २०६३ को दफा ४२ तथा नियमावली बमोजिम बिक्रीकर्ताको नामबाट खारेज गरी खरीदकर्ता श्री ${orDots(pr.buyer.name)} को नाममा दाखिल खारेज (दा.खा.) गर्ने निर्णय पारित गरियो ।`,
        SZ.body,
        120
      )
    );
  } else {
    arr.push(
      bodyPara(
        'प्रस्ताव नं. १ (शेयर बिक्री स्वीकृति तथा दाखिल खारेज सम्बन्धी): यस कम्पनीका शेयरधनीहरुबाट देहाय बमोजिमका शेयर बिक्री स्वीकृति तथा दा.खा. निवेदनहरु पेश भएकोले कम्पनी ऐन, २०६३ को दफा ४२ तथा नियमावली बमोजिम देहायका सम्पूर्ण हस्तान्तरण विवरणअनुसार बिक्रीकर्ताको नामबाट खारेज गरी सम्बन्धित खरीदकर्ताका नाममा दाखिल खारेज (दा.खा.) गर्ने निर्णय पारित गरियोः',
        SZ.body,
        80
      )
    );
    pairs.forEach((pr, idx) => {
      const marks = ['१.', '२.', '३.', '४.', '५.', '६.', '७.', '८.', '९.', '१०.', '११.', '१२.', '१३.', '१४.', '१५.', '१६.', '१७.', '१८.', '१९.', '२०.'];
      arr.push(
        para([run(`${marks[idx] ?? `${idx + 1}.`} श्री ${orDots(pr.seller.name)} — कित्ता नं. ${orDots(pr.seller.kitta_from)} देखि ${orDots(pr.seller.kitta_to)} सम्म जम्मा ${orDots(pr.seller.total_kitta)} कित्ता (चुक्ता रू. ${orDots(pr.seller.paid_amount)}/–) → खरीदकर्ता श्री ${orDots(pr.buyer.name)} ।`, SZ.clause)],
          { align: AlignmentType.JUSTIFIED, after: idx === pairs.length - 1 ? 120 : 30, line: 320 })
      );
    });
  }

  arr.push(
    bodyPara(
      'प्रस्ताव नं. २ (शेयरवालाको दर्ता किताब तथा लगानीको श्रोत स्वीकृति): शेयर दाखिल खारेज भएपश्चात् अद्यावधिक गरिएको शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १ बमोजिम) तथा खरीदकर्ताको लगानीको श्रोत फारम स्वीकृत गर्ने निर्णय गरियो ।',
      SZ.body,
      120
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. ३ (नियमावली संशोधनको लागि विशेष साधारण सभा तथा अख्तियारी): शेयर स्वामित्व विवरण अद्यावधिक गर्न कम्पनीको नियमावली संशोधन गर्नुपर्ने भएकोले मिति ${orDots(p.egm_date)} गते विशेष साधारण सभा बोलाउने तथा कम्पनी रजिष्ट्रारको कार्यालयको CAMIS अनलाइन प्रणालीमा शेयर लगत, दा.खा. विवरण र नियमावली संशोधन पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
      SZ.body,
      170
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
   Page builder ६ — नियमावली संशोधन EGM माइन्युट तथा विवरण
   ═══════════════════════════════════════════════════════════════ */
function egmMinuteChildren(p: ShareTransferPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(...centeredHeading('विशेष साधारण सभाको निर्णय (नियमावली संशोधन माइन्युट)', '(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम नियमावली संशोधन सम्बन्धी विशेष प्रस्ताव)', false));
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.egm_date)} गते का दिन यस ${orDots(p.company_name)} को कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा बसेको विशेष साधारण सभामा शेयर खरिद बिक्री एवं दाखिल खारेज पश्चात् कायम हुन आएको शेयरधनीहरुको विवरण अनुसार कम्पनीको नियमावली, २०६४ को दफा ${orDots(p.moa_aoa_clause_no)} संशोधन गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(para([run('नियमावली संशोधनको तुलनात्मक तालिका (महलवारी विवरण):', SZ.sectionLabel, true)], { after: 60, line: 320 }));

  /* the 4-column comparative table */
  const CW = [16, 28, 28, 28];
  const head = (text: string, width: number): TableCell =>
    cellText(text, SZ.table, { bold: true, align: AlignmentType.CENTER, width, shade: true });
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
            head('नियमावली दफा', CW[0]),
            head('साबिकको व्यवस्था', CW[1]),
            head('संशोधन गरिएको व्यवस्था', CW[2]),
            head('संशोधन गर्नुपर्नाको कारण', CW[3])
          ]
        }),
        new TableRow({
          cantSplit: true,
          children: [
            cellText(`दफा ${orDots(p.moa_aoa_clause_no)}`, SZ.table, { align: AlignmentType.CENTER, width: CW[0] }),
            cellText(orDots(p.old_clause_text), SZ.table, { align: AlignmentType.JUSTIFIED, width: CW[1] }),
            cellText(orDots(p.new_clause_text), SZ.table, { align: AlignmentType.JUSTIFIED, width: CW[2] }),
            cellText(orDots(p.amendment_reason), SZ.table, { align: AlignmentType.JUSTIFIED, width: CW[3] })
          ]
        })
      ]
    })
  );
  arr.push(emptyLine(120));
  arr.push(
    bodyPara(
      `उपर्युक्त बमोजिम संशोधित नियमावली कम्पनी ऐन, २०६३ को दफा २१ बमोजिम अभिलेखन एवं स्वीकृतिको लागि कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय पारित गरियो ।`,
      SZ.body,
      170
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
   Page builder ७ — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: ShareTransferPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para([run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.camis_dispatch_no)}  |  मितिः ${orDots(p.camis_app_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 90, line: 300 })
  );
  arr.push(para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run('कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),', SZ.addressee)], { after: 20, line: 320 }));
  arr.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.addressee)], { after: 110, line: 320 }));
  arr.push(
    para([run('विषयः शेयर खरिद बिक्री, दाखिल खारेज (दा.खा.), अद्यावधिक शेयर लगत, लगानीको श्रोत तथा नियमावली संशोधन CAMIS मा पेश गरिएको बारे ।', SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 110, line: 320 })
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी ऐन, २०६३ को दफा २१, ४२, ४६ तथा ५१ बमोजिम यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}, ठेगानाः ${orDots(p.registered_address)}) का शेयरधनीको शेयर खरिद बिक्री हस्तान्तरण, दाखिल खारेज (दा.खा.), अद्यावधिक शेयरवालाको दर्ता किताब, खरीदकर्ताको लगानीको श्रोत फारम तथा नियमावली संशोधन सम्बन्धी निर्णयहरु CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको व्यहोरा अनुरोध छ ।`,
      SZ.body,
      120
    )
  );
  arr.push(para([run('संलग्न कागजातहरुः', SZ.body10, true)], { after: 40, line: 320 }));
  arr.push(para([run('१. शेयर बिक्रीकर्ताको निवेदन तथा खरीदकर्ताको दाखिल खारेज (दा.खा.) निवेदन – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('२. सक्कल शेयर बिक्री लिखत (हस्तान्तरण लिखत) – १ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('३. संचालक समितिको बैठक आह्वान तथा शेयर दा.खा. सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('४. नियमावली संशोधन सम्बन्धी विशेष साधारण सभाको माइन्युट तथा संशोधन विवरण – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('५. अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६) तथा लगानीको श्रोत फारम – १/१ थान ।', SZ.body10)], { after: 20, line: 320 }));
  arr.push(para([run('६. बिक्रीकर्ता तथा खरीदकर्ताको नागरिकता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 110, line: 320 }));
  arr.push(bodyPara('तसर्थ, CAMIS प्रणालीमा पेश गरिएका विवरणहरु अभिलेखमा जनाई नियमानुसार स्वीकृत/प्रमाणित गरिदिनुहुन सादर अनुरोध गर्दछु ।', SZ.body, 170));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निवेदक / प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, orDots(p.company_name)]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ८ — अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६(१))
   ═══════════════════════════════════════════════════════════════ */
function registerChildren(p: ShareTransferPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    para([run('दफा ४६ को उपदफा १ सँग सम्बन्धित', SZ.letterheadReg)], { align: AlignmentType.RIGHT, pageBreakBefore, after: 40, line: 280 })
  );
  arr.push(para([run(orDots(p.company_name), SZ.heading, true)], { align: AlignmentType.CENTER, after: 20, line: 300 }));
  arr.push(para([run(`(${orDots(p.reg_number)})`, SZ.letterheadAddr, true)], { align: AlignmentType.CENTER, after: 20, line: 280 }));
  arr.push(para([run(orDots(p.registered_address), SZ.letterheadAddr, true)], { align: AlignmentType.CENTER, after: 40, line: 280 }));
  arr.push(para([run('अद्यावधिक शेयरवालाको दर्ता किताब', SZ.heading, true, true)], { align: AlignmentType.CENTER, after: 140, line: 320 }));

  /* ── the 12-column register table ──
     1 सि.नं. | 2 नाम तथा ठेगाना | 3 बाबु वा पतिको नाम |
     4 ना.प्र.प.नं. र जिल्ला | 5-7 शेयर संख्या कि.नं. (देखि / सम्म /
     जम्मा थान) | 8 भुक्तानी भएको रु | 9 भुक्तानी हुन बाँकी रु. |
     10 दर्ता मिति | 11 खारेज मिति | 12 हकदार / कैफियत */
  const W = [4.5, 15, 11, 10, 6, 6, 6.5, 9.5, 9.5, 7.5, 7.5, 7]; /* = 100 */
  const head = (text: string, width: number, extra: { span?: number; rowSpan?: number } = {}): TableCell =>
    cellText(text, SZ.register, { bold: true, align: AlignmentType.CENTER, width, shade: true, ...extra });

  const headerRow0 = new TableRow({
    tableHeader: true,
    children: [
      head('सि.नं.', W[0], { rowSpan: 2 }),
      head('शेयरधनीको / डिविन्चरवालाको नाम तथा ठेगाना', W[1], { rowSpan: 2 }),
      head('बाबु वा पतिको नाम', W[2], { rowSpan: 2 }),
      head('ना.प्र.प.नं. र जिल्ला', W[3], { rowSpan: 2 }),
      head('शेयर संख्या कि. नं.', W[4] + W[5] + W[6], { span: 3 }),
      head('भुक्तानी भएको रु', W[7], { rowSpan: 2 }),
      head('भुक्तानी हुन बाँकी रु.', W[8], { rowSpan: 2 }),
      head('शेयरधनीको रुपमा नाम दर्ता भएको मिति', W[9], { rowSpan: 2 }),
      head('शेयरधनीको नाम खारेज भएको मिति', W[10], { rowSpan: 2 }),
      head('शेयरधनीको शेषपछिको हकदार / कैफियत', W[11], { rowSpan: 2 })
    ]
  });
  const headerRow1 = new TableRow({
    tableHeader: true,
    children: [head('देखि', W[4]), head('सम्म', W[5]), head('जम्मा थान', W[6])]
  });

  /* raw text — empty register cells stay blank (official style) */
  const shCell = (text: string, width: number, align: Align = AlignmentType.LEFT): TableCell =>
    cellText(s(text), SZ.register, { align, width });

  const shRows = p.register.filter(
    (r) => s(r.name_address) || s(r.total_kitta) || s(r.paid) || s(r.cit_dist)
  );

  const dataRows: TableRow[] = shRows.map(
    (r, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          shCell(fmtNpr(i + 1), W[0], AlignmentType.CENTER),
          shCell(r.name_address, W[1]),
          shCell(r.father, W[2]),
          shCell(r.cit_dist, W[3]),
          shCell(r.kitta_from, W[4], AlignmentType.CENTER),
          shCell(r.kitta_to, W[5], AlignmentType.CENTER),
          shCell(r.total_kitta, W[6], AlignmentType.CENTER),
          shCell(r.paid, W[7], AlignmentType.RIGHT),
          shCell(r.unpaid, W[8], AlignmentType.RIGHT),
          shCell(r.reg_date, W[9], AlignmentType.CENTER),
          shCell(r.cancel_date, W[10], AlignmentType.CENTER),
          shCell(r.remarks, W[11])
        ]
      })
  );

  /* one blank spare row (official register-book style) */
  const blankRow = new TableRow({
    cantSplit: true,
    children: W.map((w) => shCell('', w, AlignmentType.CENTER))
  });

  /* totals — the form's auto-summed values, with the engine's own
     Nepali-digit-aware re-sum as the fallback */
  const sumOf = (f: (r: StRegisterRow) => string): { text: string; any: boolean } => {
    let any = false, acc = 0;
    for (const r of shRows) {
      const n = num(f(r));
      if (n !== null) { any = true; acc += n; }
    }
    return { text: any ? fmtNpr(acc) : '………', any };
  };
  const kitta = sumOf((r) => r.total_kitta);
  const paid = sumOf((r) => r.paid);
  const unpaid = sumOf((r) => r.unpaid);

  const totalRow = new TableRow({
    children: [
      cellText('जम्मा कायम शेयर', SZ.register, { bold: true, align: AlignmentType.CENTER, span: 6, shade: true }),
      cellText(s(p.total_kitta_all) || kitta.text, SZ.register, { bold: true, align: AlignmentType.CENTER, width: W[6], shade: true }),
      cellText(s(p.total_paid_all) || paid.text, SZ.register, { bold: true, align: AlignmentType.RIGHT, width: W[7], shade: true }),
      cellText(s(p.total_unpaid_all) || unpaid.text, SZ.register, { bold: true, align: AlignmentType.RIGHT, width: W[8], shade: true }),
      cellText('', SZ.register, { span: 3, shade: true })
    ]
  });

  arr.push(
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ALL_THIN,
      rows: [headerRow0, headerRow1, ...dataRows, blankRow, totalRow]
    })
  );
  arr.push(emptyLine(200));

  /* प्रमाणित गर्ने block */
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `दर्जाः ${orDots(p.chairperson_role)}`, `मितिः ${orDots(p.camis_app_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ९ — लगानीको श्रोत फारम
   ═══════════════════════════════════════════════════════════════ */
function investFormChildren(p: ShareTransferPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(
    para([run('लगानीको श्रोत फारम', SZ.heading, true, true)],
      { align: AlignmentType.CENTER, pageBreakBefore, after: 140, line: 320 })
  );
  arr.push(para([run(`कम्पनीको नामः ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)})`, SZ.body, true)], { after: 30, line: 320 }));
  arr.push(para([run(`ठेगानाः ${orDots(p.registered_address)}`, SZ.body, true)], { after: 140, line: 320 }));

  /* 7-column investor table */
  const W = [6, 18, 20, 13, 13, 18, 12]; /* = 100 */
  const head = (text: string, width: number): TableCell =>
    cellText(text, SZ.table, { bold: true, align: AlignmentType.CENTER, width, shade: true });

  const invRows = p.invest.filter(
    (r) => s(r.name) || s(r.amount) || s(r.source) || s(r.address_phone)
  );

  const dataRows: TableRow[] = invRows.map(
    (r, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(fmtNpr(i + 1), SZ.table, { align: AlignmentType.CENTER, width: W[0] }),
          cellText(orDots(r.name), SZ.table, { width: W[1] }),
          cellText(orDots(r.address_phone), SZ.table, { width: W[2] }),
          cellText(orDots(r.security_type), SZ.table, { width: W[3] }),
          cellText(orDots(r.amount), SZ.table, { align: AlignmentType.RIGHT, width: W[4] }),
          cellText(orDots(r.source), SZ.table, { width: W[5] }),
          cellText(orDots(r.remarks), SZ.table, { width: W[6] })
        ]
      })
  );

  /* जम्मा लगानी रकम — form value first, engine re-sum fallback */
  let invAcc = 0, invAny = false;
  for (const r of invRows) {
    const n = num(r.amount);
    if (n !== null) { invAny = true; invAcc += n; }
  }
  const investTotal = s(p.total_invest_amount) || (invAny ? fmtNpr(invAcc) : '………');

  const totalRow = new TableRow({
    children: [
      cellText('जम्मा लगानी रकम', SZ.table, { bold: true, align: AlignmentType.CENTER, span: 4, shade: true }),
      cellText(investTotal, SZ.table, { bold: true, align: AlignmentType.RIGHT, width: W[4], shade: true }),
      cellText('', SZ.table, { span: 2, shade: true })
    ]
  });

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
            head('क्र स', W[0]),
            head('लगानीकर्ताको नाम', W[1]),
            head('स्थायी बसोवास ठेगाना / फोन नं', W[2]),
            head('धितोपत्रको किसिम', W[3]),
            head('लगानी रकम', W[4]),
            head('लगानीको श्रोत', W[5]),
            head('कैफियत', W[6])
          ]
        }),
        ...(dataRows.length
          ? dataRows
          : [
              new TableRow({
                cantSplit: true,
                children: W.map((w) => cellText('………', SZ.table, { align: AlignmentType.CENTER, width: w }))
              })
            ]),
        totalRow
      ]
    })
  );
  arr.push(emptyLine(220));

  /* प्रमाणित गर्नेको दस्तखत block */
  arr.push(
    signPair(
      { head: '', lines: ['प्रमाणित गर्नेको दस्तखतः'] },
      {
        head: '',
        lines: [
          `नामः ${orDots(p.chairperson_name)}`,
          `दर्जाः ${orDots(p.chairperson_role)}`,
          `मितिः ${orDots(p.camis_app_date)}`,
          'कम्पनीको छापः ..............................'
        ]
      }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function shareTransferFileName(p: ShareTransferPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.company_name) || ascii(p.sellers[0]?.name) || 'Company';
  return `Share_Transfer_Deed_Pack_${who}.docx`;
}

/* ── payload → .docx bytes — MULTI-SHAREHOLDER AUTO-GENERATION ──
     Per-seller शेयर बिक्री निवेदन + per-buyer दा.खा. निवेदन +
     per-pair शेयर बिक्री लिखत, then the six consolidated pages. */
export async function buildShareTransferDocx(payload: ShareTransferPayload): Promise<Uint8Array> {
  const pairs = makeSharePairs(payload);
  const children: (Paragraph | Table)[] = [];

  /* शेयर बिक्री निवेदन — one per seller (page 1 has no break) */
  payload.sellers.forEach((seller, i) => {
    const buyer = pairs[Math.min(i, pairs.length - 1)]?.buyer ?? payload.buyers[0];
    children.push(...sellerApprovalChildren(payload, seller, buyer, i > 0));
  });

  /* दा.खा. निवेदन — one per buyer */
  payload.buyers.forEach((buyer, i) => {
    const seller = pairs[Math.min(i, pairs.length - 1)]?.seller ?? payload.sellers[0];
    children.push(...dakhilKharejChildren(payload, seller, buyer, true));
  });

  /* शेयर बिक्री लिखत — one per transfer pair */
  pairs.forEach((pr) => {
    children.push(...deedChildren(payload, pr.seller, pr.buyer, true));
  });

  /* the six consolidated documents */
  children.push(...boardCallChildren(payload, true));
  children.push(...boardMinuteChildren(payload, true));
  children.push(...egmMinuteChildren(payload, true));
  children.push(...camisApplicationChildren(payload, true));
  children.push(...registerChildren(payload, true));
  children.push(...investFormChildren(payload, true));

  const docTitle = `शेयर हस्तान्तरण लिखत प्याक — ${s(payload.company_name) || 'कम्पनी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description:
      'eKagajSetu — Share Transfer Deed pack (शेयर बिक्री निवेदन + दा.खा. निवेदन + शेयर बिक्री लिखत (कम्पनी ऐन, २०६३ को दफा ४२) + संचालक समितिको बैठक आह्वान + संचालक समितिको बैठकको निर्णय (माइन्युट) + नियमावली संशोधनको विशेष साधारण सभा माइन्युट + कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र + अद्यावधिक शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) + लगानीको श्रोत फारम) auto-generated document pack',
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
