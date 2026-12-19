/* ═══════════════════════════════════════════════════════════════
   Power of Attorney (अख्तियारनामा) — dedicated DOCX renderer

   Builds the official Power of Attorney pack exactly per the
   uploaded dynamic template (Power_of_Attorney_All_Formats_
   Dynamic_Template.docx):

   Page A — विशेष अख्तियारनामा (Special Power of Attorney):
                letterhead, centered underlined heading + purpose
                sub-line, right-aligned पत्र संख्या / चलानी नं. /
                मिति line, १. अख्तियारी दिने पक्ष party table, २.
                अख्तियारी पाउने वारिस / प्रतिनिधि party table, the
                authority-granting paragraph, क)–घ) specific-work
                clauses and the dual signature block.

   Page B — सामान्य अख्तियारनामा (General Power of Attorney):
                letterhead, heading + purpose sub-line, पत्र संख्या
                line, the board-meeting certification paragraph,
                अख्तियारी पाउने सामान्य वारिसको विवरण table, the
                १–५ general-authority clauses and the dual
                signature block.

   Page C — मञ्जुरीनामा तथा अख्तियारनामा पत्र (Consent Letter &
                Authorization for Specific Submission /
                Representation): letterhead, heading + sub-line,
                मिति, the श्रीमान् recipient block, centered
                underlined विषय, महोदय salutation, the consent &
                authorization paragraphs and the dual signature
                block.

   Page D — अख्तियारनामा खारेजीको सूचना / पत्र (Revocation of
                Power of Attorney): letterhead, heading + sub-line,
                पत्र संख्या line with the revocation date, the
                श्रीमान् recipient block, centered underlined विषय,
                महोदय salutation, the revocation & auto-invalidation
                paragraphs and the बोधार्थ / खारेज गर्ने अधिकारी
                block.

   Conditional page assembly strictly follows the visitor's chosen
   action: 'create' assembles ONLY the selected creation pages
   (Special POA / General POA / Consent & Authorization Letter —
   never the revocation page), 'revoke' assembles ONLY the
   revocation page.

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold, underlined headings; right-aligned पत्र संख्या
   • A4 with clean legal margins, each document on its own page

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

/* half-point sizes lifted from the uploaded template */
const SZ = {
  company: 32,     /* 16pt   — centered company name */
  ministry: 20,    /* 10pt   — ministry / registrar line */
  office: 21,      /* 10.5pt — registered office line */
  meta: 20,        /* 10pt   — reg no | PAN | contact line */
  letterNo: 20,    /* 10pt   — right-aligned पत्र संख्या line */
  heading: 27,     /* 13.5pt — centered underlined document heading */
  headingSub: 20,  /* 10pt   — centered purpose sub-line */
  body: 22,        /* 11pt   — justified paragraphs */
  clause: 22,      /* 11pt   — क)–घ) / १–५ clauses */
  table: 20,       /* 10pt   — party-table text */
  sign: 20         /* 10pt   — signature blocks */
} as const;

/* the template's light label-cell shading (F1F5F9) */
const SHADE = 'F1F5F9';

/* ── Payload contract (mirrors every template placeholder) ────── */
export type PoaAction = 'create' | 'revoke';

export interface PoaPayload {
  /* primary action — Create (creation pages only) vs Revoke (revocation page only) */
  action: PoaAction;
  /* creation sub-types — honoured only when action = 'create' */
  include_special_poa: boolean;
  include_general_poa: boolean;
  include_consent_letter: boolean;
  /* company / organization & registration metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  /* letter numbers & dates */
  fiscal_year: string;
  dispatch_no: string;
  issue_date: string;
  board_meeting_date: string;
  validity_period: string;
  previous_poa_date: string;
  revocation_date: string;
  /* grantor / principal (अख्तियारी दिने पक्ष) */
  grantor_name: string;
  grantor_role: string;
  grantor_cit_no: string;
  /* agent / attorney-in-fact (अख्तियारी पाउने वारिस / प्रतिनिधि) */
  agent_name: string;
  agent_role: string;
  agent_address: string;
  agent_cit_no: string;
  agent_phone: string;
  /* scope & target authority */
  target_office_or_entity: string;
  special_purpose_scope: string;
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
  opts: { align?: Align; before?: number; after?: number; line?: number } = {}
): Paragraph =>
  new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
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

const CELL_MARGINS = { top: 42, bottom: 42, left: 60, right: 60 };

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
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; shade?: boolean; after?: number } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: opts.after ?? 0, line: 300 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span, shade: opts.shade }
  );

/* the template's two-column party table — shaded bold labels on the
   left (50%), values on the right (50%) */
function partyTable(rows: { label: string; value: string; boldValue?: boolean }[]): Table {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(r.label, SZ.table, { bold: true, width: 50, shade: true }),
            cellText(r.value, SZ.table, { bold: r.boldValue ?? false, width: 50 })
          ]
        })
    )
  });
}

/* ── the letterhead every document carries (double rule, like the
     template) ─────────────────────────────────────────────────── */
function letterhead(p: PoaPayload, pageBreakBefore = false): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(
    pageBreakBefore
      ? new Paragraph({
          pageBreakBefore: true,
          alignment: AlignmentType.CENTER,
          spacing: { after: 30, line: 300 },
          children: [run(orDots(p.company_name), SZ.company, true)]
        })
      : para([run(orDots(p.company_name), SZ.company, true)], { align: AlignmentType.CENTER, after: 30, line: 300 })
  );
  out.push(
    para([run('(नेपाल सरकार, उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय, कम्पनी रजिष्ट्रारको कार्यालयमा दर्ता भएको)', SZ.ministry)],
      { align: AlignmentType.CENTER, after: 20, line: 280 })
  );
  out.push(para([run(`रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}`, SZ.office, true)], { align: AlignmentType.CENTER, after: 16, line: 280 }));
  out.push(
    para(
      [run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)} | स्थायी लेखा नं. (PAN): ${orDots(p.pan_number)} | सम्पर्कः ${orDots(p.contact_no)}`, SZ.meta)],
      { align: AlignmentType.CENTER, after: 30, line: 280 }
    )
  );
  /* the letterhead double rule */
  out.push(
    new Paragraph({
      spacing: { after: 140, line: 240 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── centered document heading (bold + underlined, like the template) */
function centeredHeading(lines: { text: string; size: number; underline?: boolean }[]): Paragraph[] {
  return lines.map((l, i) =>
    para([run(l.text, l.size, true, l.underline ?? false)], {
      align: AlignmentType.CENTER,
      before: i === 0 ? 40 : 0,
      after: i === lines.length - 1 ? 160 : 30,
      line: 320
    })
  );
}

/* ── the right-aligned पत्र संख्या / चलानी नं. / मिति line ──────── */
function letterNoLine(p: PoaPayload, dateField: 'issue_date' | 'revocation_date'): Paragraph {
  const date = dateField === 'issue_date' ? p.issue_date : p.revocation_date;
  return para(
    [run(`पत्र संख्याः ${s(p.fiscal_year) || '………'} | चलानी नं.ः ${s(p.dispatch_no) || '………'} | मितिः ${s(date) || '………'}`, SZ.letterNo)],
    { align: AlignmentType.RIGHT, before: 20, after: 160, line: 300 }
  );
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 120): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 360 });

/* ── signature blocks (two-column, borderless — dots under the
     label, then the नाम / पद lines, exactly like the template) ── */
function signBlock(leftParas: Paragraph[], rightParas: Paragraph[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_NONE,
    rows: [
      new TableRow({
        children: [
          cell(leftParas, { width: 50, vAlign: VerticalAlignTable.BOTTOM }),
          cell(rightParas, { width: 50, vAlign: VerticalAlignTable.BOTTOM })
        ]
      })
    ]
  });
}

const dotted = (): Paragraph =>
  para([run('..............................................', SZ.sign, true)], { after: 30, line: 300 });

const signLine = (text: string, align: Align = AlignmentType.LEFT): Paragraph =>
  para([run(text, SZ.sign, true)], { align, after: 20, line: 300 });

/* ═══════════════════════════════════════════════════════════════
   Page A — विशेष अख्तियारनामा (Special Power of Attorney)
   ═══════════════════════════════════════════════════════════════ */
function specialChildren(p: PoaPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];

  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading([
      { text: 'विशेष अख्तियारनामा (Special Power of Attorney)', size: SZ.heading, underline: true },
      { text: '(तोकिएको विशेष कार्य, कार्यालय, बैंक वा निकायको कामकारबाही सम्पादन गर्ने प्रयोजनको लागि)', size: SZ.headingSub }
    ])
  );

  /* the right-aligned पत्र संख्या / चलानी नं. / मिति line */
  arr.push(letterNoLine(p, 'issue_date'));

  /* १. अख्तियारी दिने पक्ष (Principal / Grantor) */
  arr.push(para([run('१. अख्तियारी दिने पक्ष (Principal / Grantor):', SZ.body, true)], { after: 60 }));
  arr.push(
    partyTable([
      { label: 'संस्था / व्यक्तिको नाम', value: `${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)})`, boldValue: true },
      { label: 'ठेगाना', value: orDots(p.registered_address) },
      { label: 'प्रतिनिधि / संचालकको नाम र पद', value: `${orDots(p.grantor_name)} (${orDots(p.grantor_role)})`, boldValue: true },
      { label: 'नागरिकता / परिचयपत्र नं.', value: orDots(p.grantor_cit_no) }
    ])
  );
  arr.push(emptyLine(80));

  /* २. अख्तियारी पाउने वारिस / प्रतिनिधि (Attorney-in-Fact / Agent) */
  arr.push(para([run('२. अख्तियारी पाउने वारिस / प्रतिनिधि (Attorney-in-Fact / Agent):', SZ.body, true)], { after: 60 }));
  arr.push(
    partyTable([
      { label: 'वारिस / प्रतिनिधिको पूरा नाम', value: orDots(p.agent_name), boldValue: true },
      { label: 'पद / नाता / विवरण', value: orDots(p.agent_role) },
      { label: 'स्थायी / अस्थायी ठेगाना', value: orDots(p.agent_address) },
      { label: 'नागरिकता नं. तथा सम्पर्क नं.', value: `${orDots(p.agent_cit_no)} | सम्पर्कः ${orDots(p.agent_phone)}` }
    ])
  );
  arr.push(emptyLine(120));

  /* the authority-granting paragraph */
  arr.push(
    bodyPara(
      `उपर्युक्त अख्तियारी दिने पक्षको तर्फबाट ${orDots(p.target_office_or_entity)} मा ${orDots(p.special_purpose_scope)} सम्बन्धी देहायका विशिष्ट कार्यहरु सम्पादन गर्नका लागि प्रचलित नेपाल कानून बमोजिम यो विशेष अख्तियारनामा प्रदान गरिएको छः`,
      80
    )
  );

  /* क)–घ) specific-work clauses */
  arr.push(
    para(
      [run(`क) ${orDots(p.target_office_or_entity)} मा आवश्यक निवेदन, विवरण, फाराम तथा प्रमाण कागजातहरु पेश गर्ने ।`, SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run('ख) तोकिएको कामकारबाही सिलसिलामा आवश्यक कागजातहरुमा सहीछाप गर्ने, सनाखत गर्ने तथा स्पष्टीकरण वा थप विवरण बुझाउने ।', SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run('ग) सम्बन्धित निकायबाट जारी हुने प्रमाणपत्र, निर्णयको प्रतिलिपि, रसिद वा अन्य कागजातहरु बुझिलिने ।', SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run(`घ) यो विशेष अख्तियारनामाको अवधि मिति ${orDots(p.validity_period)} सम्म (वा तोकिएको कार्य सम्पन्न नभएसम्म) कायम रहनेछ ।`, SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 200, line: 360 }
    )
  );

  /* dual signature block */
  arr.push(
    signBlock(
      [
        signLine('वारिस / अख्तियार पाउनेको दस्तखतः'),
        dotted(),
        signLine(`नामः ${orDots(p.agent_name)}`),
        signLine(`ना.प्र.नं.ः ${orDots(p.agent_cit_no)}`)
      ],
      [
        signLine('अख्तियारी दिनेको दस्तखतः'),
        dotted(),
        signLine(`नामः ${orDots(p.grantor_name)}`),
        signLine(`पदः ${orDots(p.grantor_role)}`),
        signLine(`${orDots(p.company_name)} (छाप)`)
      ]
    )
  );

  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page B — सामान्य अख्तियारनामा (General Power of Attorney)
   ═══════════════════════════════════════════════════════════════ */
function generalChildren(p: PoaPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];

  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading([
      { text: 'सामान्य अख्तियारनामा (General Power of Attorney)', size: SZ.heading, underline: true },
      { text: '(दैनिक प्रशासन, सरकारी/गैरसरकारी निकाय, बैंक खाता तथा कानुनी कामकारबाही सम्पादन गर्ने प्रयोजनको लागि)', size: SZ.headingSub }
    ])
  );

  /* the right-aligned पत्र संख्या / चलानी नं. / मिति line */
  arr.push(letterNoLine(p, 'issue_date'));

  /* the board-meeting certification paragraph */
  arr.push(
    bodyPara(
      `यस ${orDots(p.company_name)} (कम्पनी दर्ता नं. ${orDots(p.reg_number)}, रजिष्टर्ड कार्यालयः ${orDots(p.registered_address)}) को मिति ${orDots(p.board_meeting_date)} को बैठकको निर्णयानुसार / ${orDots(p.grantor_role)} ${orDots(p.grantor_name)} (ना.प्र.नं. ${orDots(p.grantor_cit_no)}) को हैसियतले देहाय बमोजिमका व्यक्तिलाई सामान्य अख्तियारनामा (General Power of Attorney) प्रदान गरिएको व्यहोरा प्रमाणित गर्दछुः`,
      100
    )
  );

  /* अख्तियारी पाउने सामान्य वारिसको विवरण table */
  arr.push(para([run('अख्तियारी पाउने सामान्य वारिसको विवरण:', SZ.body, true)], { after: 60 }));
  arr.push(
    partyTable([
      { label: 'वारिसको पूरा नाम', value: orDots(p.agent_name), boldValue: true },
      { label: 'पद / हैसियत', value: orDots(p.agent_role) },
      { label: 'ठेगाना', value: orDots(p.agent_address) },
      { label: 'नागरिकता नं. तथा सम्पर्क नं.', value: `${orDots(p.agent_cit_no)} | सम्पर्कः ${orDots(p.agent_phone)}` }
    ])
  );
  arr.push(emptyLine(120));

  /* १–५ general-authority clauses */
  arr.push(
    para(
      [run('१. प्रशासनिक तथा कार्यालय सञ्चालनः संस्था/कम्पनीको दैनिक प्रशासनिक कार्य सञ्चालन गर्ने, पत्राचार गर्ने, चलानी/दर्ता गर्ने तथा कार्यालयको तर्फबाट आवश्यक कागजातमा सहीछाप गर्ने ।', SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run('२. सरकारी तथा नियामक निकायः कम्पनी रजिष्ट्रारको कार्यालय (OCR/CAMIS), आन्तरिक राजस्व कार्यालय (IRD), उद्योग विभाग, स्थानीय तह तथा अन्य सरकारी/गैरसरकारी निकायमा निवेदन, विवरण तथा कागजात पेश गर्ने र प्रमाणपत्र बुझिलिने ।', SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run('३. बैंकिङ तथा आर्थिक कारोबारः संस्थाको नाममा बैंक खाता सञ्चालन गर्ने, चेक/रकम दाखिला वा भुक्तानी सम्बन्धी तोकिए बमोजिमको अख्तियारी प्रयोग गर्ने तथा राजस्व/कर दस्तुर बुझाउने ।', SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run('४. कानुनी तथा करार सम्बन्धी कार्यः प्रचलित कानूनको अधीनमा रही सम्झौता/करारमा सहीछाप गर्ने तथा कानुनी प्रक्रियामा प्रतिनिधि भई कामकारबाही गर्ने ।', SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 40, line: 360 }
    )
  );
  arr.push(
    para(
      [run(`५. वैधता तथा खारेजीः यो सामान्य अख्तियारनामा मिति ${orDots(p.validity_period)} सम्म वा लिखित रुपमा खारेज नगरिएसम्म बहाल रहनेछ । वारिसले यस अख्तियारनामाको सीमाभित्र रही गरेका कामकारबाही अख्तियारी दिने संस्थालाई मान्य हुनेछ ।`, SZ.clause)],
      { align: AlignmentType.JUSTIFIED, after: 200, line: 360 }
    )
  );

  /* dual signature block */
  arr.push(
    signBlock(
      [
        signLine('वारिसको दस्तखतः'),
        dotted(),
        signLine(`नामः ${orDots(p.agent_name)}`),
        signLine(`ना.प्र.नं.ः ${orDots(p.agent_cit_no)}`)
      ],
      [
        signLine('अख्तियारी दिने / प्रमाणित गर्ने,'),
        dotted(),
        signLine(`नामः ${orDots(p.grantor_name)}`),
        signLine(`पदः ${orDots(p.grantor_role)}`),
        signLine(`${orDots(p.company_name)} (छाप)`)
      ]
    )
  );

  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page C — मञ्जुरीनामा तथा अख्तियारनामा पत्र
   ═══════════════════════════════════════════════════════════════ */
function consentChildren(p: PoaPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];

  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading([
      { text: 'मञ्जुरीनामा तथा अख्तियारनामा पत्र', size: SZ.heading, underline: true },
      { text: '(Consent Letter & Authorization for Specific Submission / Representation)', size: SZ.headingSub }
    ])
  );

  /* मिति — right-aligned, per the template */
  arr.push(para([run(`मितिः ${s(p.issue_date) || '………'}`, SZ.letterNo)], { align: AlignmentType.RIGHT, before: 20, after: 120, line: 300 }));

  /* श्रीमान् recipient block */
  arr.push(para([run(`श्रीमान् ${orDots(p.target_office_or_entity)},`, SZ.body)], { after: 80 }));

  /* centered underlined विषय */
  arr.push(
    para([run('विषयः मञ्जुरीनामा तथा अख्तियारनामा प्रदान गरिएको बारे ।', SZ.body, true, true)],
      { align: AlignmentType.CENTER, before: 20, after: 100, line: 340 })
  );
  arr.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* consent paragraph */
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}, ठेगानाः ${orDots(p.registered_address)}) को तर्फबाट ${orDots(p.special_purpose_scope)} सम्बन्धी कार्यको लागि हाम्रो पूर्ण मञ्जुरी एवं सहमति रहेको छ ।`,
      80
    )
  );

  /* authorization paragraph */
  arr.push(
    bodyPara(
      `उक्त कार्यको सिलसिलामा यस संस्थाका तर्फबाट ${orDots(p.agent_role)} श्री ${orDots(p.agent_name)} (नागरिकता नं. ${orDots(p.agent_cit_no)}, ठेगानाः ${orDots(p.agent_address)}, सम्पर्क नं. ${orDots(p.agent_phone)}) लाई आवश्यक कागजात बुझाउन, सनाखत गर्न, मञ्जुरी जनाउन तथा सम्बन्धित कागजात/प्रमाणपत्र बुझिलिन अख्तियारी प्रदान गरिएको व्यहोरा अनुरोध छ । निजले गर्नुभएको कामकारबाही यस संस्थालाई पूर्ण रुपमा मान्य हुनेछ ।`,
      200
    )
  );

  /* dual signature block */
  arr.push(
    signBlock(
      [
        signLine('अख्तियारप्राप्त व्यक्तिको दस्तखतः'),
        dotted(),
        signLine(`नामः ${orDots(p.agent_name)}`),
        signLine(`ना.प्र.नं.ः ${orDots(p.agent_cit_no)}`)
      ],
      [
        signLine('मञ्जुरी दिने / अख्तियारी प्रदान गर्ने,'),
        dotted(),
        signLine(`नामः ${orDots(p.grantor_name)}`),
        signLine(`पदः ${orDots(p.grantor_role)}`),
        signLine(orDots(p.company_name)),
        signLine('(कम्पनीको छाप)')
      ]
    )
  );

  return arr;
}

/* ═══════════════════════════════════════════════════════════════
   Page D — अख्तियारनामा खारेजीको सूचना / पत्र (Revocation)
   ═══════════════════════════════════════════════════════════════ */
function revocationChildren(p: PoaPayload, pageBreakBefore: boolean): (Paragraph | Table)[] {
  const arr: (Paragraph | Table)[] = [];

  arr.push(...letterhead(p, pageBreakBefore));
  arr.push(
    ...centeredHeading([
      { text: 'अख्तियारनामा खारेजीको सूचना / पत्र', size: SZ.heading, underline: true },
      { text: '(Revocation of Power of Attorney)', size: SZ.headingSub }
    ])
  );

  /* the right-aligned पत्र संख्या / चलानी नं. / मिति line — carries
     the revocation date, exactly like the template */
  arr.push(letterNoLine(p, 'revocation_date'));

  /* श्रीमान् recipient block */
  arr.push(para([run(`श्रीमान् ${orDots(p.target_office_or_entity)},`, SZ.body)], { after: 80 }));

  /* centered underlined विषय */
  arr.push(
    para([run('विषयः अख्तियारनामा खारेज गरिएको बारे ।', SZ.body, true, true)],
      { align: AlignmentType.CENTER, before: 20, after: 100, line: 340 })
  );
  arr.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* revocation paragraph */
  arr.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}, ठेगानाः ${orDots(p.registered_address)}) को तर्फबाट विगतमा मिति ${orDots(p.previous_poa_date)} मा श्री ${orDots(p.agent_name)} (नागरिकता नं. ${orDots(p.agent_cit_no)}, ठेगानाः ${orDots(p.agent_address)}) लाई प्रदान गरिएको अख्तियारनामा आज मिति ${orDots(p.revocation_date)} देखि लागू हुने गरी पूर्ण रुपमा खारेज गरिएको व्यहोरा जानकारी गराइन्छ ।`,
      80
    )
  );

  /* auto-invalidation paragraph */
  arr.push(
    bodyPara(
      `आज मिति ${orDots(p.revocation_date)} पछि निज ${orDots(p.agent_name)} ले यस संस्थाको नाममा कुनै पनि निवेदन, कागजात पेश गर्ने, सहीछाप गर्ने, रकम/कागजात बुझिलिने वा अन्य कुनै कामकारबाही गरेमा सो स्वतः अमान्य हुने व्यहोरा समेत सम्बन्धित सबैको जानकारीको लागि अनुरोध गर्दछु ।`,
      240
    )
  );

  /* बोधार्थ / खारेज गर्ने अधिकारी block */
  arr.push(
    signBlock(
      [
        signLine('बोधार्थ / जानकारीः'),
        signLine(`श्री ${orDots(p.agent_name)}`),
        signLine(orDots(p.agent_address)),
        signLine('(अख्तियारनामा खारेज भएको जानकारी सहित)')
      ],
      [
        signLine('खारेज गर्ने अधिकारी,'),
        dotted(),
        signLine(`नामः ${orDots(p.grantor_name)}`),
        signLine(`पदः ${orDots(p.grantor_role)}`),
        signLine(orDots(p.company_name)),
        signLine('(कम्पनीको छाप)')
      ]
    )
  );

  return arr;
}

/* ── suggested download filename ─────────────────────────────── */
export function poaFileName(p: PoaPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  return p.action === 'revoke'
    ? `POA_Revocation_${company}.docx`
    : `Power_of_Attorney_Pack_${company}.docx`;
}

/* ── payload → .docx bytes (conditional page assembly) ──────────
   'create'  → ONLY the selected creation pages, in template order
               (Special POA → General POA → Consent & Authorization);
               the revocation page is NEVER included.
   'revoke'  → ONLY the revocation page; the Special POA, General
               POA and Consent & Authorization pages are NEVER
               included. */
export async function buildPoaDocx(payload: PoaPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];
  let firstPage = true;

  const pushPage = (kids: (Paragraph | Table)[]) => {
    /* every page after the first opens with its own page break —
       the first page's letterhead starts the document */
    children.push(...kids);
    firstPage = false;
  };

  if (payload.action === 'create') {
    if (payload.include_special_poa) pushPage(specialChildren(payload, !firstPage));
    if (payload.include_general_poa) pushPage(generalChildren(payload, !firstPage));
    if (payload.include_consent_letter) pushPage(consentChildren(payload, !firstPage));
  } else {
    pushPage(revocationChildren(payload, true));
  }

  const docTitle =
    payload.action === 'revoke'
      ? `अख्तियारनामा खारेजीको सूचना / पत्र — ${s(payload.company_name) || 'कम्पनी'}`
      : `अख्तियारनामा प्याक — ${s(payload.company_name) || 'कम्पनी'}`;

  const document = new Document({
    creator: 'eKagajSetu',
    title: docTitle,
    description: 'eKagajSetu — Power of Attorney (अख्तियारनामा) auto-generated document pack',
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
