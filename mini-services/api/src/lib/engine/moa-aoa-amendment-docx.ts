/* ═══════════════════════════════════════════════════════════════
   MOA / AOA Amendment (प्रवन्धपत्र / नियमावली संशोधन) — dedicated
   DOCX renderer.

   Builds the official CAMIS MOA / AOA Amendment pack exactly per
   the uploaded dynamic template
   (CAMIS_MOA_AOA_Amendment_Dynamic_Template.docx) — eight
   documents:

     • संचालक समितिको बैठक आह्वान सम्बन्धी सूचना (once — letterhead,
         dispatch line, meeting date/time/venue, agenda १–४ with
         the amendment-scope label)
     • संचालक समितिको बैठकको निर्णय (माइन्युट) (once — the
         संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम
         and संचालकको पद, plus प्रस्ताव १–३)
     • विशेष साधारण सभाको निर्णय (माइन्युट) (once — the
         उपस्थित शेयरधनीहरुको विवरण table with क्र.सं. / नाम /
         कित्ता / दस्तखत columns, plus विशेष प्रस्ताव १–३)
     • प्रबन्धपत्र (MOA) संशोधन विवरण (once — the महलवारी
         तुलनात्मक तालिका: दफा / साविक / संशोधित / कारण)
     • नियमावली (AOA) तथा अन्य विवरण संशोधन (once — the same
         comparative table for the AOA / other-record clauses)
     • संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ (Amended
         Text Sheet) (once — क) amended MOA clauses + ख) amended
         AOA clauses, one paragraph per line)
     • कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र
         (once — विषय carries the scope label, संलग्न १–५)
     • अन्य निकायमा अभिलेख अद्यावधिक निवेदन (once — addressed to
         the other office head / name / address, संलग्न १–३)

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings; company letterheads
     with the template's double horizontal rule; shaded bold
     table labels; signature/stamp blocks per the template
   • Empty dynamic tables print a dotted placeholder row; the
     shareholders' दस्तखत column always prints blank (signature
     space) — exactly like the template.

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
import { formatIndianNumber } from './nepali';

/* ── The format's own typography (lifted from the template) ──── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes measured from the uploaded CAMIS template */
const SZ = {
  letterheadName: 30, /* 15pt   — company name (centered bold) */
  ministry: 18,       /* 9pt    — (नेपाल सरकार … दर्ता भएको) line */
  letterheadAddr: 20, /* 10pt   — ठेगानाः line (centered bold) */
  letterheadReg: 18,  /* 9pt    — दर्ता | PAN | सम्पर्क line */
  refLine: 20,        /* 10pt   — पत्र संख्या / चलानी / मिति (right bold) */
  addressee: 21,      /* 10.5pt — श्रीमान् … block (bold) */
  subject: 22,        /* 11pt   — विषय line (centered bold underline) */
  heading: 25,        /* 12.5pt — centered document headings */
  headingSub: 19,     /* 9.5pt  — (कम्पनी ऐन …) sub-lines */
  body: 21,           /* 10.5pt — application bodies */
  body10: 20,         /* 10pt   — संलग्न / विवरण lines */
  sectionLabel: 20,   /* 10pt   — bold captions (बैठक बस्ने विवरणः …) */
  clause: 20,         /* 10pt   — numbered resolution / agenda lines */
  table: 18,          /* 9pt    — tables */
  sign: 19            /* 9.5pt  — signature blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export interface MaDirector {
  name: string;  /* संचालकको नाम */
  role: string;  /* संचालकको पद */
}

export interface MaShareholder {
  sn: string;     /* क्र.सं. */
  name: string;   /* शेयरधनीको नाम */
  kitta: string;  /* शेयर संख्या (कित्ता) */
}

export interface MaClauseRow {
  clause_no: string; /* दफा नं. */
  old_text: string;  /* साबिकको व्यवस्था */
  new_text: string;  /* संशोधन गरिएको व्यवस्था */
  reason: string;    /* संशोधन गर्नुपर्नाको कारण */
}

export interface MoaAoaAmendmentPayload {
  /* company, letterhead & filing metadata (चरण १) */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  amendment_scope_label: string;
  overall_amendment_reason: string;
  notice_dispatch_no: string;
  notice_date: string;
  board_meeting_date: string;
  board_meeting_time: string;
  egm_date: string;
  egm_time: string;
  camis_dispatch_no: string;
  camis_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  /* dynamic lists (चरण २ + चरण ३) */
  directors: MaDirector[];
  shareholders: MaShareholder[];
  moa_rows: MaClauseRow[];
  aoa_rows: MaClauseRow[];
  /* amended text sheet + other-office filing (चरण ४) */
  amended_moa_full_clause: string;
  amended_aoa_full_clause: string;
  other_office_head: string;
  other_office_name: string;
  other_office_address: string;
  other_dispatch_no: string;
  other_app_date: string;
}

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

/** inline fallback so half-filled sentences stay grammatical */
const orDots = (v: string | undefined | null): string => s(v) || '………';

/** split a textarea's multi-line clause text into paragraphs */
const clauseParagraphLines = (v: string | undefined | null): string[] =>
  s(v)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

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

/** left bold caption (संचालकहरुको उपस्थितिः …) */
const labelPara = (text: string, pageBreakBefore = false): Paragraph =>
  para([run(text, SZ.sectionLabel, true)], { before: 120, after: 40, line: 300, pageBreakBefore });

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
function letterhead(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): Paragraph[] {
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

/* ═══════════════════════════════════════════════════════════════
   Page builder १ — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
   ═══════════════════════════════════════════════════════════════ */
function boardCallChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.notice_dispatch_no)}  |  मितिः ${orDots(p.notice_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 60, line: 300 }
    )
  );
  arr.push(para([run('संचालक समितिको बैठक आह्वान सम्बन्धी सूचना', SZ.heading, true, true)], { align: AlignmentType.CENTER, after: 100, line: 340 }));
  arr.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.addressee, true)], { after: 80, line: 320 }));
  arr.push(
    bodyPara(
      'कम्पनी ऐन, २०६३ को दफा २१ तथा यस कम्पनीको नियमावलीको व्यवस्था बमोजिम कम्पनीको प्रबन्धपत्र (MOA), नियमावली (AOA) तथा अन्य अभिलेख विवरण संशोधन गर्ने सम्बन्धी प्रस्ताव तयार गरी विशेष साधारण सभा (Extraordinary General Meeting - EGM) आह्वान गर्ने लगायतका विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।'
    )
  );
  arr.push(labelPara('बैठक बस्ने विवरणः'));
  arr.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.clause)], { after: 20, line: 300 }));
  arr.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.clause)], { after: 20, line: 300 }));
  arr.push(para([run(`• स्थानः कम्पनीको रजिष्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.clause)], { after: 60, line: 300 }));
  arr.push(labelPara('छलफलका विषयहरु (Agenda):'));
  arr.push(para([run(`१. कम्पनीको ${orDots(p.amendment_scope_label)} संशोधन गर्ने प्रस्ताव तयार गरी स्वीकृत गर्ने सम्बन्धमा ।`, SZ.clause)], { after: 20, line: 300 }));
  arr.push(para([run('२. संशोधित प्रबन्धपत्र / नियमावली विशेष प्रस्ताव मार्फत पारित गर्न विशेष साधारण सभा (EGM) आह्वान गर्ने सम्बन्धमा ।', SZ.clause)], { after: 20, line: 300 }));
  arr.push(para([run('३. कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा अभिलेखन एवं स्वीकृतिको लागि पेश गर्ने अख्तियारी सम्बन्धमा ।', SZ.clause)], { after: 20, line: 300 }));
  arr.push(para([run('४. विविध ।', SZ.clause)], { after: 120, line: 300 }));
  arr.push(emptyLine(120));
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
   Page builder २ — संचालक समितिको बैठकको निर्णय (माइन्युट)
   संचालकहरुको उपस्थिति table carries ONLY संचालकको नाम and
   संचालकको पद — exactly as the CAMIS template prints it.
   ═══════════════════════════════════════════════════════════════ */
function boardMinuteChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(...centeredHeading(
    'संचालक समितिको बैठकको निर्णय (माइन्युट)',
    '(प्रबन्धपत्र / नियमावली संशोधन प्रस्ताव स्वीकृति तथा विशेष साधारण सभा आह्वान सम्बन्धी)',
    false
  ));
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.board_meeting_date)} गते समय ${orDots(p.board_meeting_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`
    )
  );

  /* संचालकहरुको उपस्थिति — नाम + पद ONLY */
  arr.push(labelPara('संचालकहरुको उपस्थितिः'));
  const dirRows = p.directors.filter((d) => s(d.name) || s(d.role));
  const dirData = (dirRows.length > 0 ? dirRows : [null, null]).map((d) =>
    new TableRow({
      cantSplit: true,
      children: [
        cellText(d ? orDots(d.name) : '………', SZ.table, { width: 50 }),
        cellText(d ? orDots(d.role) : '………', SZ.table, { width: 50 })
      ]
    })
  );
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
        ...dirData
      ]
    })
  );
  arr.push(emptyLine(60));

  /* निर्णयहरु — प्रस्ताव १–३ */
  arr.push(labelPara('निर्णयहरुः'));
  arr.push(
    bodyPara(
      `प्रस्ताव नं. १ (प्रबन्धपत्र / नियमावली संशोधन प्रस्ताव सम्बन्धी): यस ${orDots(p.company_name)} को ${orDots(p.overall_amendment_reason)} भएकोले कम्पनी ऐन, २०६३ को दफा २१ बमोजिम कम्पनीको ${orDots(p.amendment_scope_label)} को सम्बन्धित दफाहरु संशोधन गर्ने मस्यौदा प्रस्ताव स्वीकृत गरियो ।`,
      SZ.body,
      100
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. २ (विशेष साधारण सभा आह्वान गर्ने सम्बन्धी): उपर्युक्त बमोजिमको प्रबन्धपत्र / नियमावली संशोधन सम्बन्धी विशेष प्रस्ताव पारित गर्न मिति ${orDots(p.egm_date)} गते समय ${orDots(p.egm_time)} बजे कम्पनीको रजिष्टर्ड कार्यालयमा विशेष साधारण सभा (EGM) बोलाउने र सोको सूचना शेयरधनीहरुलाई पठाउने निर्णय पारित गरियो ।`,
      SZ.body,
      100
    )
  );
  arr.push(
    bodyPara(
      `प्रस्ताव नं. ३ (CAMIS अभिलेखन अख्तियारी): विशेष साधारण सभाबाट विशेष प्रस्ताव पारित भएपश्चात् संशोधित प्रबन्धपत्र, संशोधित नियमावली र अन्य आवश्यक कागजातहरु कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(emptyLine(120));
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
   Page builder ३ — विशेष साधारण सभाको निर्णय (माइन्युट)
   उपस्थित शेयरधनीहरुको विवरण table: क्र.सं. / नाम / कित्ता /
   दस्तखत (the दस्तखत column prints blank — signature space).
   ═══════════════════════════════════════════════════════════════ */
function egmMinuteChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(...centeredHeading(
    'विशेष साधारण सभाको निर्णय (माइन्युट)',
    '(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम प्रबन्धपत्र / नियमावली संशोधन सम्बन्धी विशेष प्रस्ताव)',
    false
  ));
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.egm_date)} गते समय ${orDots(p.egm_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिष्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा बसेको विशेष साधारण सभामा कम्पनीका सम्पूर्ण शेयरधनीहरुको उपस्थितिमा देहाय बमोजिमका विशेष प्रस्तावहरु सर्वसम्मत रुपमा पारित गरियोः`
    )
  );

  /* उपस्थित शेयरधनीहरुको विवरण */
  arr.push(labelPara('उपस्थित शेयरधनीहरुको विवरणः'));
  const W = [10, 40, 25, 25]; /* = 100 */
  const shRows = p.shareholders.filter((sh) => s(sh.sn) || s(sh.name) || s(sh.kitta));
  const shData = (shRows.length > 0 ? shRows : [null]).map(
    (sh, i) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(sh ? orDots(sh.sn) || formatIndianNumber(i + 1, true) : '………', SZ.table, { align: AlignmentType.CENTER, width: W[0] }),
          cellText(sh ? orDots(sh.name) : '………', SZ.table, { width: W[1] }),
          cellText(sh ? orDots(sh.kitta) : '………', SZ.table, { align: AlignmentType.CENTER, width: W[2] }),
          cellText('', SZ.table, { width: W[3] }) /* दस्तखत — always blank */
        ]
      })
  );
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
            cellText('क्र.सं.', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[0], shade: true }),
            cellText('शेयरधनीको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[1], shade: true }),
            cellText('शेयर संख्या (कित्ता)', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[2], shade: true }),
            cellText('दस्तखत', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[3], shade: true })
          ]
        }),
        ...shData
      ]
    })
  );
  arr.push(emptyLine(60));

  /* पारित विशेष प्रस्तावहरु — १–३ */
  arr.push(labelPara('पारित विशेष प्रस्तावहरुः'));
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. १ (प्रबन्धपत्र तथा नियमावली संशोधन गर्ने): यस ${orDots(p.company_name)} को ${orDots(p.overall_amendment_reason)} भएकोले संलग्न महलवारी संशोधन विवरण तालिकामा उल्लेख भए बमोजिम कम्पनीको ${orDots(p.amendment_scope_label)} का दफाहरु संशोधन गर्ने विशेष प्रस्ताव कम्पनी ऐन, २०६३ को दफा २१ बमोजिम सर्वसम्मत रुपमा पारित गरियो ।`,
      SZ.body,
      100
    )
  );
  arr.push(
    bodyPara(
      'विशेष प्रस्ताव नं. २ (संशोधित प्रबन्धपत्र एवं नियमावलीको एकीकृत प्रति स्वीकृति): पारित संशोधनहरु समावेश गरी अद्यावधिक गरिएको संशोधित प्रबन्धपत्र (Amended MOA) तथा संशोधित नियमावली (Amended AOA) को एकीकृत पाठ स्वीकृत गरियो ।',
      SZ.body,
      100
    )
  );
  arr.push(
    bodyPara(
      `विशेष प्रस्ताव नं. ३ (अभिलेखन एवं स्वीकृतिको अख्तियारी): पारित विशेष प्रस्ताव अनुसार संशोधित प्रबन्धपत्र, नियमावली तथा अन्य आवश्यक कागजातहरु कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गरी अभिलेखन एवं स्वीकृत गराउन र आवश्यक परेमा रजिष्ट्रारको निर्देशन बमोजिम सामान्य भाषिक परिमार्जन गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गरियो ।`,
      SZ.body,
      120
    )
  );
  arr.push(emptyLine(120));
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
   Page builders ४ + ५ — the महलवारी तुलनात्मक तालिका pages
   (MOA first, then AOA / other records). Both share the four
   comparative columns; only the heading and the first column's
   label differ, exactly like the template.
   ═══════════════════════════════════════════════════════════════ */
function comparativeTableChildren(
  p: MoaAoaAmendmentPayload,
  opts: {
    pageBreakBefore: boolean;
    mainHeading: string;
    firstColLabel: string;
    rows: MaClauseRow[];
  }
): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, opts.pageBreakBefore));
  arr.push(...centeredHeading(opts.mainHeading, '(कम्पनी ऐन, २०६३ को दफा २१ बमोजिम महलवारी तुलनात्मक तालिका)', false));

  const W = [14, 30, 30, 26]; /* = 100 */
  const filled = opts.rows.filter(
    (r) => s(r.clause_no) || s(r.old_text) || s(r.new_text) || s(r.reason)
  );
  const dataRows: TableRow[] = (filled.length > 0 ? filled : [null]).map((r) =>
    new TableRow({
      cantSplit: true,
      children: [
        cellText(r ? (s(r.clause_no) ? `दफा ${s(r.clause_no)}` : '………') : '………', SZ.table, { align: AlignmentType.CENTER, width: W[0] }),
        cellText(r ? orDots(r.old_text) : '………', SZ.table, { width: W[1] }),
        cellText(r ? orDots(r.new_text) : '………', SZ.table, { width: W[2] }),
        cellText(r ? orDots(r.reason) : '………', SZ.table, { width: W[3] })
      ]
    })
  );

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
            cellText(opts.firstColLabel, SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[0], shade: true }),
            cellText('साबिकको व्यवस्था', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[1], shade: true }),
            cellText('संशोधन गरिएको व्यवस्था', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[2], shade: true }),
            cellText('संशोधन गर्नुपर्नाको कारण', SZ.table, { bold: true, align: AlignmentType.CENTER, width: W[3], shade: true })
          ]
        }),
        ...dataRows
      ]
    })
  );
  arr.push(emptyLine(200));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, `मितिः ${orDots(p.egm_date)}`]
      }
    )
  );
  return arr;
}

function moaTableChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  return comparativeTableChildren(p, {
    pageBreakBefore,
    mainHeading: 'प्रबन्धपत्र (Memorandum of Association - MOA) संशोधन विवरण',
    firstColLabel: 'प्रबन्धपत्र दफा',
    rows: p.moa_rows
  });
}

function aoaTableChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  return comparativeTableChildren(p, {
    pageBreakBefore,
    mainHeading: 'नियमावली (Articles of Association - AOA) तथा अन्य विवरण संशोधन',
    firstColLabel: 'नियमावली / अभिलेख दफा',
    rows: p.aoa_rows
  });
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ६ — संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक
   पाठ (Amended Text Sheet) — क) MOA + ख) AOA, one paragraph/line
   ═══════════════════════════════════════════════════════════════ */
function textSheetChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para([run('संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ (Amended Text Sheet)', SZ.heading, true, true)],
      { align: AlignmentType.CENTER, after: 20, line: 340 })
  );
  arr.push(
    para([run(`(विशेष साधारण सभा मिति ${orDots(p.egm_date)} बाट पारित भई लागू भएको)`, SZ.headingSub, true)],
      { align: AlignmentType.CENTER, after: 120, line: 280 })
  );

  arr.push(para([run('क) संशोधित प्रबन्धपत्र (Amended MOA) को अद्यावधिक दफाः', SZ.sectionLabel, true)], { after: 40, line: 300 }));
  const moaLines = clauseParagraphLines(p.amended_moa_full_clause);
  if (moaLines.length > 0) {
    for (const l of moaLines) arr.push(bodyPara(l, SZ.body, 60));
  } else {
    arr.push(bodyPara('………', SZ.body, 60));
  }

  arr.push(para([run('ख) संशोधित नियमावली (Amended AOA) को अद्यावधिक दफाः', SZ.sectionLabel, true)], { before: 120, after: 40, line: 300 }));
  const aoaLines = clauseParagraphLines(p.amended_aoa_full_clause);
  if (aoaLines.length > 0) {
    for (const l of aoaLines) arr.push(bodyPara(l, SZ.body, 60));
  } else {
    arr.push(bodyPara('………', SZ.body, 60));
  }

  arr.push(
    bodyPara(
      'उपर्युक्त संशोधित दफाहरु मूल प्रबन्धपत्र तथा नियमावलीको अभिन्न अंग मानिनेछ भनी कम्पनीको छाप सहित प्रमाणित गर्दछौं ।',
      SZ.body,
      160
    )
  );
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'प्रमाणित गर्ने,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, `मितिः ${orDots(p.egm_date)}`]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ७ — कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश
   गर्ने निवेदन पत्र (संलग्न १–५)
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.camis_dispatch_no)}  |  मितिः ${orDots(p.camis_app_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 60, line: 300 }
    )
  );
  arr.push(para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run('कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली),', SZ.addressee)], { after: 20, line: 320 }));
  arr.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.addressee)], { after: 80, line: 320 }));
  arr.push(
    para(
      [run(`विषयः कम्पनीको ${orDots(p.amendment_scope_label)} संशोधन अभिलेखन एवं स्वीकृत गरिपाउँ भन्ने बारे ।`, SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 80, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} (ठेगानाः ${orDots(p.registered_address)}) को ${orDots(p.overall_amendment_reason)} भएकोले मिति ${orDots(p.egm_date)} को विशेष साधारण सभाबाट कम्पनी ऐन, २०६३ को दफा २१ बमोजिम कम्पनीको ${orDots(p.amendment_scope_label)} संशोधन गर्ने विशेष प्रस्ताव सर्वसम्मत रुपमा पारित गरिएको छ । नियमावली/प्रबन्धपत्र संशोधन बापत लाग्ने दस्तुर बुझाउन तयार रहेकोले संलग्न कागजातहरु सहित CAMIS अनलाइन प्रणाली मार्फत पेश गरिएको छ; अभिलेखमा जनाई संशोधित विवरण स्वीकृत/प्रमाणित गरिदिनुहुन सादर अनुरोध गर्दछु ।`
    )
  );
  arr.push(labelPara('संलग्न कागजातहरुः'));
  arr.push(para([run('१. संचालक समितिको बैठक आह्वान तथा संशोधन प्रस्ताव स्वीकृति सम्बन्धी संचालक समितिको माइन्युट – १/१ थान ।', SZ.body10)], { after: 20, line: 300 }));
  arr.push(para([run('२. प्रबन्धपत्र / नियमावली संशोधन पारित गरिएको विशेष साधारण सभाको निर्णय (माइन्युट) – १ थान ।', SZ.body10)], { after: 20, line: 300 }));
  arr.push(para([run('३. साबिकको व्यवस्था, संशोधित व्यवस्था र कारण खुल्ने महलवारी संशोधन विवरण तालिका – १/१ थान ।', SZ.body10)], { after: 20, line: 300 }));
  arr.push(para([run('४. संशोधित प्रबन्धपत्र (Amended MOA) तथा संशोधित नियमावली (Amended AOA) को प्रति – १/१ थान ।', SZ.body10)], { after: 20, line: 300 }));
  arr.push(para([run('५. अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक अभिलेख र निवेदकको नागरिकता प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 120, line: 300 }));
  arr.push(emptyLine(120));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निवेदक / अधिकृत हस्ताक्षरकर्ता,',
        lines: [
          `नामः ${orDots(p.chairperson_name)}`,
          `पदः ${orDots(p.chairperson_role)}`,
          orDots(p.company_name),
          `सम्पर्क नं.ः ${orDots(p.contact_no)}`
        ]
      }
    )
  );
  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page builder ८ — अन्य निकायमा अभिलेख अद्यावधिक निवेदन
   (addressed to the other office; संलग्न १–३)
   ═══════════════════════════════════════════════════════════════ */
function otherOfficeChildren(p: MoaAoaAmendmentPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];
  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    para(
      [run(`पत्र संख्याः ${orDots(p.fiscal_year)}  |  चलानी नं.ः ${orDots(p.other_dispatch_no)}  |  मितिः ${orDots(p.other_app_date)}`, SZ.refLine, true)],
      { align: AlignmentType.RIGHT, after: 60, line: 300 }
    )
  );
  arr.push(para([run(`श्री ${orDots(p.other_office_head)},`, SZ.addressee, true)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.other_office_name)},`, SZ.addressee)], { after: 20, line: 320 }));
  arr.push(para([run(`${orDots(p.other_office_address)} ।`, SZ.addressee)], { after: 80, line: 320 }));
  arr.push(
    para(
      [run(`विषयः कम्पनीको संशोधित विवरण (${orDots(p.amendment_scope_label)}) अभिलेखमा अद्यावधिक गरिपाउँ भन्ने बारे ।`, SZ.subject, true, true)],
      { align: AlignmentType.CENTER, after: 80, line: 320 }
    )
  );
  arr.push(para([run('महोदय,', SZ.addressee, true)], { after: 60, line: 320 }));
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} को मिति ${orDots(p.egm_date)} को विशेष साधारण सभाको निर्णय तथा कम्पनी रजिष्ट्रारको कार्यालयको स्वीकृति बमोजिम कम्पनीको ${orDots(p.amendment_scope_label)} संशोधन भई अद्यावधिक भएकोले तहाँ कार्यालय/निकायको अभिलेखमा समेत सोही बमोजिम संशोधित विवरण अद्यावधिक गरिदिनुहुन संलग्न प्रमाणित कागजातहरु सहित सादर अनुरोध गर्दछु ।`
    )
  );
  arr.push(labelPara('संलग्न कागजातहरुः'));
  arr.push(para([run('१. कम्पनी रजिष्ट्रारको कार्यालयबाट स्वीकृत पत्र तथा अभिलेख प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 20, line: 300 }));
  arr.push(para([run('२. संशोधित प्रबन्धपत्र / नियमावली तथा विशेष साधारण सभाको माइन्युटको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 20, line: 300 }));
  arr.push(para([run('३. कम्पनीको दर्ता प्रमाणपत्र तथा PAN प्रमाणपत्रको प्रतिलिपि – १/१ थान ।', SZ.body10)], { after: 120, line: 300 }));
  arr.push(emptyLine(120));
  arr.push(
    signPair(
      { head: '', lines: ['(कम्पनीको छाप)'] },
      {
        head: 'निवेदक,',
        lines: [`नामः ${orDots(p.chairperson_name)}`, `पदः ${orDots(p.chairperson_role)}`, orDots(p.company_name)]
      }
    )
  );
  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function moaAoaAmendmentFileName(p: MoaAoaAmendmentPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.company_name) || 'Company';
  return `MOA_AOA_Amendment_Pack_${who}.docx`;
}

/* ── payload → .docx bytes — the eight-document suite, page for
     page in the template's order ──────────────────────────────── */
export async function buildMoaAoaAmendmentDocx(payload: MoaAoaAmendmentPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* १. संचालक समितिको बैठक आह्वान (page 1 has no break) */
  children.push(...boardCallChildren(payload, false));

  /* २. संचालक समितिको बैठकको निर्णय (माइन्युट) */
  children.push(...boardMinuteChildren(payload, true));

  /* ३. विशेष साधारण सभाको निर्णय (माइन्युट) */
  children.push(...egmMinuteChildren(payload, true));

  /* ४. प्रबन्धपत्र (MOA) संशोधन विवरण */
  children.push(...moaTableChildren(payload, true));

  /* ५. नियमावली (AOA) तथा अन्य विवरण संशोधन */
  children.push(...aoaTableChildren(payload, true));

  /* ६. संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ */
  children.push(...textSheetChildren(payload, true));

  /* ७. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) निवेदन पत्र */
  children.push(...camisApplicationChildren(payload, true));

  /* ८. अन्य निकायमा अभिलेख अद्यावधिक निवेदन */
  children.push(...otherOfficeChildren(payload, true));

  const docTitle = `प्रवन्धपत्र / नियमावली संशोधन प्याक — ${s(payload.company_name) || 'कम्पनी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description:
      'eKagajSetu — MOA / AOA Amendment pack (संचालक समितिको बैठक आह्वान + संचालक समितिको बैठकको निर्णय (माइन्युट) + विशेष साधारण सभाको निर्णय (माइन्युट) + प्रबन्धपत्र (MOA) संशोधन विवरण + नियमावली (AOA) तथा अन्य विवरण संशोधन + संशोधित प्रबन्धपत्र तथा नियमावलीको अद्यावधिक पाठ (Amended Text Sheet) + कम्पनी रजिष्ट्रारको कार्यालय (CAMIS) मा पेश गर्ने निवेदन पत्र + अन्य निकायमा अभिलेख अद्यावधिक निवेदन) auto-generated document pack',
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
