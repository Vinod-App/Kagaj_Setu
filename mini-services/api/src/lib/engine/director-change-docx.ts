/* ═══════════════════════════════════════════════════════════════
   Company director Appointment / Removable (कम्पनी सचिव /
   संचालक नियुक्ति–खारेज) — dedicated DOCX renderer

   Builds the official Companies Act, 2063 (Section 185 & 186)
   Company Secretary / Director Appointment & Removal pack exactly
   per the uploaded dynamic template
   (Company_Secretary_Appointment_Removal_Template.docx), with the
   MODE STRICTLY driving which documents are generated:

   mode = 'appointment' (५ कागजात — appointment documents ONLY):
   Document 1 — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना:
   letterhead (double rule), पत्र संख्या line, centered heading,
   salutation, the Companies Act 2063 S.185 appointment convocation
   body, बैठक बस्ने विवरण bullets, छलफलका विषयहरु appointment
   agenda १–४ and the chairperson signature block.
   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट):
   letterhead, centered heading + sub, opening paragraph, the
   संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
   संचालकको पद (dynamic rows), नियुक्ति प्रस्ताव नं. १–३ and the
   certification block.
   Document 3 — नयाँ नियुक्ति पत्र (Appointment Letter):
   letterhead, पत्र संख्या line (appt dispatch), the appointee
   address block, centered विषय, the appointment + remuneration /
   S.186 duties paragraphs and the granting signature block.
   Document 4 — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र:
   centered heading (no letterhead — addressed to the board), the
   consent body, स्वघोषणाः points १–३, the नवनियुक्त कम्पनी सचिवको
   विवरण table and the declaring signature block.
   Document 5 — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश
   गर्ने निवेदन पत्र (CAMIS अभिलेख — नियुक्ति): letterhead,
   पत्र संख्या line (OCR dispatch), श्रीमान् रजिष्ट्रारज्यू
   recipient block, centered विषय, body paragraphs, appointment
   संलग्न कागजातहरु १–५ and the applicant signature block.
   (The Removal / Relieving letter is NEVER generated in this mode.)

   mode = 'removal' (४ कागजात — removal documents ONLY):
   Document 1 — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना with the
   removal convocation body and खारेज agenda १–३.
   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट) with the
   संचालकहरुको उपस्थिति table (संचालकको नाम + संचालकको पद ONLY)
   and खारेज प्रस्ताव नं. १–२.
   Document 3 — पदबाट खारेज / पदमुक्त गरिएको पत्र (Removal /
   Relieving Letter): letterhead, पत्र संख्या line (removal
   dispatch), the outgoing address block, centered विषय, the
   removal notification + handover paragraphs and the DUAL
   पत्र बुझिलिने / भवदीय signature blocks.
   Document 4 — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश
   गर्ने निवेदन पत्र (CAMIS अभिलेख — खारेजी) with the removal
   संलग्न कागजातहरु १–३.
   (The Appointment letter and the new appointee consent /
   declaration are NEVER generated in this mode.)

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold headings on all documents
   • Letterheads carry the double horizontal rule (per template)
   • विषय lines centered + bold (per template)

   Fully self-contained: no database rows, no template engine
   state, no other document format is involved.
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
  company: 28,     /* 14pt   — centered company name */
  ministry: 20,    /* 10pt   — ministry / registrar line */
  office: 22,      /* 11pt   — registered office line */
  meta: 20,        /* 10pt   — reg no | PAN | contact line */
  heading: 26,     /* 13pt   — centered document heading */
  headingSub: 22,  /* 11pt   — centered heading subtitle line */
  body: 23,        /* 11.5pt — justified paragraphs */
  table: 21,       /* 10.5pt — table text */
  annex: 21,       /* 10.5pt — संलग्न कागजात items */
  small: 20,       /* 10pt   — closing / notes */
  sign: 21         /* 10.5pt — signature blocks */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export type DirectorChangeMode = 'appointment' | 'removal';

export interface DirectorChangeDirector {
  name: string;
  role: string;
}

export interface DirectorChangePayload {
  mode: DirectorChangeMode;
  /* step १ — company, meeting & filing metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  notice_dispatch_no: string;
  notice_date: string;
  board_meeting_date: string;
  board_meeting_time: string;
  effective_date: string;
  ocr_dispatch_no: string;
  ocr_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  /* step २ — संचालकहरुको उपस्थिति (dynamic directors list) */
  directors: DirectorChangeDirector[];
  /* step ३ (नियुक्ति) — incoming person / appointee */
  incoming_secretary_name: string;
  incoming_secretary_citizenship: string;
  incoming_secretary_qualification: string;
  incoming_secretary_address: string;
  incoming_secretary_contact: string;
  secretary_remuneration: string;
  appt_dispatch_no: string;
  /* step ३ (खारेज) — outgoing person */
  outgoing_secretary_name: string;
  outgoing_secretary_citizenship: string;
  outgoing_secretary_address: string;
  removal_reason: string;
  removal_dispatch_no: string;
}

/* the official annexes of the CAMIS application letter — mode-specific */
export const DIRECTOR_CHANGE_APPOINTMENT_ENCLOSURES: string[] = [
  'कम्पनी सचिव नियुक्तिको निर्णय भएको संचालक समितिको बैठक आह्वान तथा माइन्युटको प्रतिलिपि – १/१ थान ।',
  'नवनियुक्त कम्पनी सचिवको नियुक्ति पत्रको प्रतिलिपि – १/१ थान ।',
  'नवनियुक्त कम्पनी सचिवको मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र – १ थान ।',
  'नवनियुक्त कम्पनी सचिवको नागरिकता प्रमाणपत्र र शैक्षिक / पेशागत योग्यता प्रमाणपत्रको प्रतिलिपि – १/१ थान ।',
  'अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक विवरणको प्रतिलिपि – १ थान ।'
];

export const DIRECTOR_CHANGE_REMOVAL_ENCLOSURES: string[] = [
  'कम्पनी सचिव खारेजीको निर्णय भएको संचालक समितिको बैठक आह्वान तथा माइन्युटको प्रतिलिपि – १/१ थान ।',
  'साविक कम्पनी सचिवलाई पदमुक्त / खारेज गरिएको पत्रको प्रतिलिपि – १/१ थान ।',
  'अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक विवरणको प्रतिलिपि – १ थान ।'
];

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
  opts: { align?: Align; before?: number; after?: number; line?: number } = {}
): Paragraph =>
  new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 100, line: opts.line ?? 340 },
    children
  });

const emptyLine = (after = 60): Paragraph =>
  new Paragraph({ spacing: { after }, children: [run('', SZ.body)] });

/** Devanagari digit conversion (agenda / annex / row numbering). */
const devDigit = (n: number): string => '०१२३४५६७८९'[n] ?? String(n);

/* ── table plumbing ───────────────────────────────────────────── */
const thin = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_THIN = { top: thin, bottom: thin, left: thin, right: thin };
const ALL_NONE = { top: none, bottom: none, left: none, right: none };

const CELL_MARGINS = { top: 60, bottom: 60, left: 100, right: 100 };

const cell = (
  children: Paragraph[],
  opts: { width?: number; vAlign?: TableVerticalAlign; span?: number } = {}
): TableCell =>
  new TableCell({
    children,
    margins: CELL_MARGINS,
    verticalAlign: opts.vAlign ?? VerticalAlignTable.CENTER,
    columnSpan: opts.span,
    ...(opts.width !== undefined ? { width: { size: opts.width, type: WidthType.PERCENTAGE } } : {})
  });

const cellText = (
  text: string,
  size: number,
  opts: { bold?: boolean; align?: Align; width?: number; vAlign?: TableVerticalAlign; span?: number; after?: number } = {}
): TableCell =>
  cell(
    [para([run(text, size, opts.bold ?? false)], { align: opts.align ?? AlignmentType.LEFT, after: opts.after ?? 0, line: 300 })],
    { width: opts.width, vAlign: opts.vAlign, span: opts.span }
  );

/* ── the letterhead every company document carries ─────────────
   Per the uploaded template: centered company name, ministry line,
   ठेगानाः line, the कम्पनी दर्ता नं. | PAN | सम्पर्क line and the
   DOUBLE horizontal rule below (w:val="double" in the template). */
function letterhead(p: DirectorChangePayload, pageBreakBefore = false): Paragraph[] {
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
  out.push(para([run(`ठेगानाः ${orDots(p.registered_address)}`, SZ.office, true)], { align: AlignmentType.CENTER, after: 16, line: 280 }));
  const pan = s(p.pan_number) ? ` | स्थायी लेखा नं. (PAN): ${s(p.pan_number)}` : '';
  const contact = s(p.contact_no) ? ` | सम्पर्कः ${s(p.contact_no)}` : '';
  out.push(para([run(`कम्पनी दर्ता नं. ${orDots(p.reg_number)}${pan}${contact}`, SZ.meta)], { align: AlignmentType.CENTER, after: 30, line: 280 }));
  /* the letterhead rule — DOUBLE line per the official template */
  out.push(
    new Paragraph({
      spacing: { after: 140, line: 240 },
      border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 1 } },
      children: [run('', SZ.meta)]
    })
  );
  return out;
}

/* ── पत्र संख्या / चलानी नं. / मिति single line (per template) ── */
function dispatchLine(fiscalYear: string, dispatchNo: string, date: string): Paragraph {
  return para(
    [run(`पत्र संख्याः ${orDots(fiscalYear)}  |  चलानी नं.ः ${orDots(dispatchNo)}  |  मितिः ${orDots(date)}`, SZ.body, true)],
    { after: 140, line: 320 }
  );
}

/* ── centered document heading ────────────────────────────────── */
function centeredHeading(lines: { text: string; size: number }[], pageBreakBefore = false): Paragraph[] {
  return lines.map((l, i) =>
    new Paragraph({
      pageBreakBefore: pageBreakBefore && i === 0,
      alignment: AlignmentType.CENTER,
      spacing: { before: i === 0 ? 40 : 0, after: i === lines.length - 1 ? 160 : 30, line: 320 },
      children: [run(l.text, l.size, true)]
    })
  );
}

/* ── centered विषय line (bold, per the template) ─────────────── */
function subjectLine(text: string): Paragraph {
  return para([run(text, SZ.body, true)], { align: AlignmentType.CENTER, before: 40, after: 120, line: 340 });
}

/* ── justified body paragraph ─────────────────────────────────── */
const bodyPara = (text: string, after = 120): Paragraph =>
  para([run(text, SZ.body)], { align: AlignmentType.JUSTIFIED, after, line: 360 });

/* ═══════════════════════════════════════════════════════════════
   Document 1 — संचालक समितिको बैठक आह्वान सम्बन्धी सूचना
   (the convocation body + agenda STRICTLY follow the chosen mode)
   ═══════════════════════════════════════════════════════════════ */
function noticeChildren(p: DirectorChangePayload): Paragraph[] {
  const isAppt = p.mode === 'appointment';
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(dispatchLine(p.fiscal_year, p.notice_dispatch_no, p.notice_date));
  out.push(...centeredHeading([{ text: 'संचालक समितिको बैठक आह्वान सम्बन्धी सूचना', size: SZ.heading }]));

  out.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.body, true)], { after: 40 }));
  out.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.body)], { after: 100 }));

  out.push(
    bodyPara(
      isAppt
        ? `कम्पनी ऐन, २०६३ को दफा १८५ तथा यस कम्पनीको नियमावली बमोजिम श्री ${orDots(p.incoming_secretary_name)} लाई यस कम्पनीको 'कम्पनी सचिव (Company Secretary)' पदमा नियुक्ति गर्ने तथा कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मा अभिलेख अद्यावधिक राख्ने विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
        : `कम्पनी ऐन, २०६३ को दफा १८५ तथा यस कम्पनीको नियमावली बमोजिम कम्पनी सचिव (Company Secretary) को पदबाट साविक कम्पनी सचिव श्री ${orDots(p.outgoing_secretary_name)} लाई पदमुक्त / खारेज (Removal / Relieve) गर्ने तथा कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मा अभिलेख अद्यावधिक राख्ने विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा संचालक समितिको बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
    )
  );

  out.push(para([run('बैठक बस्ने विवरणः', SZ.body, true)], { before: 80, after: 40 }));
  out.push(para([run(`• बैठक मितिः ${orDots(p.board_meeting_date)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• समयः ${orDots(p.board_meeting_time)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• स्थानः कम्पनीको रजिस्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body)], { after: 100, line: 320 }));

  out.push(para([run('छलफलका विषयहरु (Agenda):', SZ.body, true)], { before: 60, after: 40 }));
  if (isAppt) {
    out.push(
      para(
        [run(`१. कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम योग्यता पुगेका श्री ${orDots(p.incoming_secretary_name)} लाई कम्पनी सचिव पदमा नियुक्ति गर्ने सम्बन्धमा ।`, SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(
      para(
        [run('२. नवनियुक्त कम्पनी सचिवको पारिश्रमिक / सुविधा तोक्ने सम्बन्धमा ।', SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(
      para(
        [run('३. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा कम्पनी सचिव नियुक्तिको विवरण अद्यावधिक गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(para([run('४. विविध ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }));
  } else {
    out.push(
      para(
        [run(`१. साविक कम्पनी सचिव श्री ${orDots(p.outgoing_secretary_name)} लाई कम्पनी सचिव पदबाट खारेज / पदमुक्त गर्ने सम्बन्धमा ।`, SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(
      para(
        [run('२. कम्पनी रजिष्ट्रारको कार्यालय (CAMIS प्रणाली) मा कम्पनी सचिव खारेजीको विवरण अद्यावधिक गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(para([run('३. विविध ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }));
  }

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — संचालक समितिको बैठकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function minuteChildren(p: DirectorChangePayload): Paragraph[] {
  const isAppt = p.mode === 'appointment';
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'संचालक समितिको बैठकको निर्णय (माइन्युट)', size: SZ.heading },
      {
        text: isAppt
          ? '(कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम कम्पनी सचिव नियुक्ति सम्बन्धी)'
          : '(कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम कम्पनी सचिव खारेजी सम्बन्धी)',
        size: SZ.headingSub
      }
    ])
  );

  out.push(
    bodyPara(
      `आज मिति ${orDots(p.board_meeting_date)} गते समय ${orDots(p.board_meeting_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिस्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा संचालक समितिको बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`
    )
  );
  return out;
}

/* संचालकहरुको उपस्थिति table — ONLY संचालकको नाम + संचालकको पद */
function attendanceTable(p: DirectorChangePayload): Table {
  const widths = [50, 50];
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      cellText('संचालकको नाम', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[0] }),
      cellText('संचालकको पद', SZ.table, { bold: true, align: AlignmentType.CENTER, width: widths[1] })
    ]
  });

  const rows = (p.directors ?? []).map(
    (d) =>
      new TableRow({
        cantSplit: true,
        children: [
          cellText(s(d.name), SZ.table, { width: widths[0] }),
          cellText(s(d.role), SZ.table, { width: widths[1] })
        ]
      })
  );

  /* always keep at least one blank row */
  const bodyRows = rows.length > 0 ? rows : [
    new TableRow({
      children: widths.map((w) => cellText('', SZ.table, { width: w }))
    })
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: [headerRow, ...bodyRows]
  });
}

/* प्रस्ताव / निर्णय of the minute — mode-specific */
function minuteResolutions(p: DirectorChangePayload): Paragraph[] {
  const isAppt = p.mode === 'appointment';
  const out: Paragraph[] = [];
  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 140, after: 60 }));
  if (isAppt) {
    out.push(
      bodyPara(
        `प्रस्ताव नं. १ (नयाँ कम्पनी सचिव नियुक्ति सम्बन्धमा): कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम आवश्यक योग्यता पुगेका श्री ${orDots(p.incoming_secretary_name)} (नागरिकता नं. ${orDots(p.incoming_secretary_citizenship)}, योग्यता/दर्ता नं. ${orDots(p.incoming_secretary_qualification)}, ठेगानाः ${orDots(p.incoming_secretary_address)}) लाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी यस कम्पनीको 'कम्पनी सचिव (Company Secretary)' पदमा नियुक्ति गर्ने सर्वसम्मत निर्णय पारित गरियो ।`,
        80
      )
    );
    out.push(
      bodyPara(
        `प्रस्ताव नं. २ (पारिश्रमिक / सुविधा सम्बन्धमा): नवनियुक्त कम्पनी सचिवको पारिश्रमिक / सुविधा ${orDots(p.secretary_remuneration)} रहने व्यवस्था गर्ने निर्णय गरियो ।`,
        80
      )
    );
    out.push(
      bodyPara(
        `प्रस्ताव नं. ३ (कम्पनी रजिष्ट्रारको कार्यालयमा अभिलेख अद्यावधिक अख्तियारी): कम्पनी ऐन, २०६३ बमोजिम कम्पनी सचिव नियुक्तिको विवरण कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर (CAMIS अनलाइन प्रणाली) मा अद्यावधिक अभिलेख राख्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
        200
      )
    );
  } else {
    out.push(
      bodyPara(
        `प्रस्ताव नं. १ (साविक कम्पनी सचिव खारेजी / पदमुक्ति सम्बन्धमा): यस कम्पनीको कम्पनी सचिव पदमा कार्यरत श्री ${orDots(p.outgoing_secretary_name)} (नागरिकता नं. ${orDots(p.outgoing_secretary_citizenship)}, ठेगानाः ${orDots(p.outgoing_secretary_address)}) लाई ${orDots(p.removal_reason)} कारणले मिति ${orDots(p.effective_date)} देखि लागू हुने गरी कम्पनी सचिव पदबाट खारेज / पदमुक्त गर्ने निर्णय सर्वसम्मत रुपमा पारित गरियो । निजले हालसम्म पुर्‍याउनु भएको योगदानका लागि धन्यवाद व्यक्त गरियो ।`,
        80
      )
    );
    out.push(
      bodyPara(
        `प्रस्ताव नं. २ (कम्पनी रजिष्ट्रारको कार्यालयमा अभिलेख अद्यावधिक अख्तियारी): कम्पनी ऐन, २०६३ बमोजिम कम्पनी सचिव खारेजीको विवरण कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर (CAMIS अनलाइन प्रणाली) मा अद्यावधिक अभिलेख राख्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
        200
      )
    );
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document ३ (नियुक्ति मोड) — नयाँ नियुक्ति पत्र
   (Appointment Letter)
   ═══════════════════════════════════════════════════════════════ */
function appointmentLetterChildren(p: DirectorChangePayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.appt_dispatch_no, p.board_meeting_date));
  out.push(emptyLine(20));

  /* the appointee address block */
  out.push(para([run(`श्री ${orDots(p.incoming_secretary_name)},`, SZ.body, true)], { after: 20 }));
  out.push(para([run(`ठेगानाः ${orDots(p.incoming_secretary_address)},`, SZ.body)], { after: 20 }));
  out.push(para([run(`नागरिकता नं.ः ${orDots(p.incoming_secretary_citizenship)} | योग्यताः ${orDots(p.incoming_secretary_qualification)} ।`, SZ.body)], { after: 100 }));

  out.push(subjectLine('विषयः कम्पनी सचिव (Company Secretary) पदमा नियुक्ति गरिएको बारे ।'));
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} को मिति ${orDots(p.board_meeting_date)} मा बसेको संचालक समितिको बैठकको निर्णय अनुसार कम्पनी ऐन, २०६३ को दफा १८५ तथा कम्पनीको नियमावली बमोजिम तपाईंलाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी यस कम्पनीको 'कम्पनी सचिव (Company Secretary)' पदमा नियुक्ति गरिएको व्यहोरा सहर्ष जानकारी गराइन्छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      `तपाईंको पारिश्रमिक / सुविधा ${orDots(p.secretary_remuneration)} रहनेछ र कम्पनी ऐन, २०६३ को दफा १८६ बमोजिम संचालक समिति तथा साधारण सभाको बैठक बोलाउने, निर्णय अभिलेख राख्ने, शेयरधनी तथा संचालकको लगत राख्ने र कम्पनी रजिष्ट्रारको कार्यालयमा पेश गर्नुपर्ने विवरणहरु समयमै पेश गर्ने लगायतका कानूनी कर्तव्यहरु इमान्दारीपूर्वक निर्वाह गर्नुहुनेछ भन्ने विश्वास लिएका छौं ।`,
      160
    )
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document ४ (नियुक्ति मोड) — मञ्जुरीनामा तथा अयोग्य नरहेको
   स्वघोषणा पत्र (no letterhead — addressed to the board)
   ═══════════════════════════════════════════════════════════════ */
function consentChildren(p: DirectorChangePayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(
    ...centeredHeading(
      [
        { text: 'मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र', size: SZ.heading },
        { text: '(कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम कम्पनी सचिव पदमा नियुक्तिको लागि)', size: SZ.headingSub }
      ],
      true
    )
  );

  out.push(para([run('श्रीमान् संचालक समिति,', SZ.body, true)], { before: 60, after: 20 }));
  out.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.body)], { after: 100 }));

  out.push(
    bodyPara(
      `म तपसिलमा दस्तखत गर्ने ${orDots(p.incoming_secretary_address)} बस्ने नागरिकता नं. ${orDots(p.incoming_secretary_citizenship)} (योग्यता / प्रमाणपत्र नं. ${orDots(p.incoming_secretary_qualification)}) भएको श्री ${orDots(p.incoming_secretary_name)} ले यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को मिति ${orDots(p.board_meeting_date)} को संचालक समितिको निर्णय अनुसार मिति ${orDots(p.effective_date)} देखि लागू हुने गरी मलाई 'कम्पनी सचिव (Company Secretary)' पदमा नियुक्त गरिएकोमा सो पद स्वीकार गरी कामकाज गर्न मेरो पूर्ण मञ्जुरी रहेको व्यहोरा अनुरोध गर्दछु ।`
    )
  );

  out.push(para([run('स्वघोषणाः', SZ.body, true)], { before: 80, after: 40 }));
  out.push(
    bodyPara(
      '१. म कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम कम्पनी सचिव पदमा नियुक्त हुन आवश्यक शैक्षिक / पेशागत योग्यता प्राप्त गरेको व्यक्ति हुँ र प्रचलित कानून बमोजिम अयोग्य ठहरिएको छैन ।',
      60
    )
  );
  out.push(
    bodyPara(
      '२. म यस कम्पनीको संचालक वा लेखापरीक्षकको पदमा बहाल नरहेको तथा कानूनले तोकेको सीमाभन्दा बढी कम्पनीमा सचिव नरहेको व्यहोरा सत्य–तथ्य छ ।',
      60
    )
  );
  out.push(
    bodyPara(
      '३. कम्पनी ऐन, २०६३ को दफा १८६ बमोजिम कम्पनी सचिवको कर्तव्य, अधिकार तथा जिम्मेवारी इमान्दारीपूर्वक पालना गर्नेछु । उल्लिखित व्यहोरा झुठा ठहरिएमा प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गर्दछु ।',
      120
    )
  );

  return out;
}

/* नवनियुक्त कम्पनी सचिवको विवरण table (name / citizenship / contact) */
function consentDetailTable(p: DirectorChangePayload): Table {
  const rows: [string, string][] = [
    ['नाम', orDots(p.incoming_secretary_name)],
    ['नागरिकता नं.', orDots(p.incoming_secretary_citizenship)],
    ['सम्पर्क नं.', orDots(p.incoming_secretary_contact)]
  ];
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_THIN,
    rows: rows.map(
      ([label, value]) =>
        new TableRow({
          cantSplit: true,
          children: [
            cellText(label, SZ.table, { bold: true, width: 38 }),
            cellText(value, SZ.table, { width: 62 })
          ]
        })
    )
  });
}

/* ═══════════════════════════════════════════════════════════════
   Document ३ (खारेज मोड) — पदबाट खारेज / पदमुक्त गरिएको पत्र
   (Removal / Relieving Letter)
   ═══════════════════════════════════════════════════════════════ */
function removalLetterChildren(p: DirectorChangePayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.removal_dispatch_no, p.board_meeting_date));
  out.push(emptyLine(20));

  /* the outgoing person address block */
  out.push(para([run(`श्री ${orDots(p.outgoing_secretary_name)},`, SZ.body, true)], { after: 20 }));
  out.push(para([run(`ठेगानाः ${orDots(p.outgoing_secretary_address)},`, SZ.body)], { after: 20 }));
  out.push(para([run(`नागरिकता नं.ः ${orDots(p.outgoing_secretary_citizenship)} ।`, SZ.body)], { after: 100 }));

  out.push(subjectLine('विषयः कम्पनी सचिव (Company Secretary) पदबाट खारेज / पदमुक्त गरिएको बारे ।'));
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} को मिति ${orDots(p.board_meeting_date)} मा बसेको संचालक समितिको बैठकको निर्णय अनुसार ${orDots(p.removal_reason)} कारणले तपाईंलाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी यस कम्पनीको 'कम्पनी सचिव (Company Secretary)' पदबाट खारेज / पदमुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      'तपाईंको जिम्मामा रहेका कम्पनीका माइन्युट पुस्तिका, शेयर दर्ता किताब, छाप तथा अन्य अभिलेख एवं कागजातहरु तत्काल कम्पनीको रजिस्टर्ड कार्यालयमा बुझाई बरबुझारथ गरिदिनुहुन अनुरोध छ । तपाईंले हालसम्म पुर्‍याउनु भएको सेवाका लागि कम्पनीको तर्फबाट हार्दिक धन्यवाद ज्ञापन गर्दछौं ।',
      160
    )
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   अन्तिम कागजात — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा
   पेश गर्ने निवेदन पत्र (CAMIS अभिलेख) — the विषय, body and
   संलग्न कागजात list all STRICTLY follow the chosen mode
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: DirectorChangePayload): Paragraph[] {
  const isAppt = p.mode === 'appointment';
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.ocr_dispatch_no, p.ocr_app_date));
  out.push(emptyLine(20));

  /* श्रीमान् रजिष्ट्रारज्यू recipient block */
  out.push(para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.body, true)], { after: 20 }));
  out.push(para([run('कम्पनी रजिष्ट्रारको कार्यालय,', SZ.body)], { after: 20 }));
  out.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.body)], { after: 100 }));

  /* centered subject */
  out.push(
    subjectLine(
      isAppt
        ? 'विषयः कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम कम्पनी सचिव नियुक्तिको अभिलेख अद्यावधिक गरिपाउँ ।'
        : 'विषयः कम्पनी ऐन, २०६३ को दफा १८५ बमोजिम कम्पनी सचिव खारेजीको अभिलेख अद्यावधिक गरिपाउँ ।'
    )
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraphs */
  out.push(
    bodyPara(
      isAppt
        ? `उपर्युक्त सम्बन्धमा तहाँ कार्यालयमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} को मिति ${orDots(p.board_meeting_date)} मा बसेको संचालक समितिको बैठकको निर्णय अनुसार श्री ${orDots(p.incoming_secretary_name)} (ना.प्र.नं. ${orDots(p.incoming_secretary_citizenship)}, योग्यताः ${orDots(p.incoming_secretary_qualification)}) लाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी कम्पनी सचिव पदमा नियुक्त गरिएको छ ।`
        : `उपर्युक्त सम्बन्धमा तहाँ कार्यालयमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} को मिति ${orDots(p.board_meeting_date)} मा बसेको संचालक समितिको बैठकको निर्णय अनुसार साविक कम्पनी सचिव श्री ${orDots(p.outgoing_secretary_name)} (ना.प्र.नं. ${orDots(p.outgoing_secretary_citizenship)}) लाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी कम्पनी सचिव पदबाट पदमुक्त / खारेज गरिएको छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      isAppt
        ? 'तसर्थ, कम्पनी ऐन, २०६३ तथा कम्पनी निर्देशिका बमोजिम आवश्यक कागजातहरु संलग्न गरी CAMIS प्रणाली मार्फत यो निवेदन पेश गरेको छु । नियमानुसार दस्तुर बुझी नवनियुक्त कम्पनी सचिवको अभिलेख अद्यावधिक गरिदिनुहुन सादर अनुरोध गर्दछु ।'
        : 'तसर्थ, कम्पनी ऐन, २०६३ तथा कम्पनी निर्देशिका बमोजिम आवश्यक कागजातहरु संलग्न गरी CAMIS प्रणाली मार्फत यो निवेदन पेश गरेको छु । नियमानुसार दस्तुर बुझी साविक कम्पनी सचिवको लगत कट्टा गरिदिनुहुन सादर अनुरोध गर्दछु ।',
      120
    )
  );

  /* संलग्न कागजातहरु — mode-specific */
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 40, after: 40 }));
  const enclosures = isAppt
    ? DIRECTOR_CHANGE_APPOINTMENT_ENCLOSURES
    : DIRECTOR_CHANGE_REMOVAL_ENCLOSURES;
  enclosures.forEach((item, i) => {
    out.push(para([run(`${devDigit(i + 1)}. ${item}`, SZ.annex)], { after: 30, line: 320 }));
  });

  return out;
}

/* ── signature blocks (two-column, borderless) ─────────────────── */
function signBlock(leftParas: Paragraph[], rightParas: Paragraph[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: ALL_NONE,
    rows: [
      new TableRow({
        children: [
          cell(leftParas, { width: 46, vAlign: VerticalAlignTable.BOTTOM }),
          cell(rightParas, { width: 54, vAlign: VerticalAlignTable.BOTTOM })
        ]
      })
    ]
  });
}

const dotted = (): Paragraph =>
  para([run('..............................................', SZ.sign, true)], { after: 30, line: 300 });

const signLine = (text: string, align: Align = AlignmentType.RIGHT): Paragraph =>
  para([run(text, SZ.sign, true)], { align, after: 20, line: 300 });

/* doc १ — बैठक आह्वान block */
function noticeSign(p: DirectorChangePayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('बैठक आह्वान गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`)
    ]
  );
}

/* doc २ — निर्णय प्रमाणित गर्ने block */
function minuteSign(p: DirectorChangePayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निर्णय प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(`मितिः ${orDots(p.board_meeting_date)}`)
    ]
  );
}

/* doc ३ (नियुक्ति) — नियुक्ति प्रदान गर्ने block */
function appointmentSign(p: DirectorChangePayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('नियुक्ति प्रदान गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………')
    ]
  );
}

/* doc ४ (नियुक्ति) — मञ्जुरीनामा तथा स्वघोषणा गर्ने block (right-only) */
function consentSign(p: DirectorChangePayload): Table {
  return signBlock(
    [para([run('', SZ.sign)], { after: 0, line: 300 })],
    [
      signLine('मञ्जुरीनामा तथा स्वघोषणा गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.incoming_secretary_name)}`),
      signLine(`मितिः ${orDots(p.effective_date)}`)
    ]
  );
}

/* doc ३ (खारेज) — DUAL signature block: पत्र बुझिलिने (the outgoing
   person, left) / भवदीय (the company side, right) — per template */
function removalSign(p: DirectorChangePayload): Table {
  return signBlock(
    [
      signLine('पत्र बुझिलिने,', AlignmentType.LEFT),
      dotted(),
      signLine(`नामः ${orDots(p.outgoing_secretary_name)}`, AlignmentType.LEFT),
      signLine(`मितिः ${orDots(p.effective_date)}`, AlignmentType.LEFT)
    ],
    [
      signLine('भवदीय,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………')
    ]
  );
}

/* अन्तिम कागजात — निवेदक / अधिकृत हस्ताक्षरकर्ता block */
function applicationSign(p: DirectorChangePayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निवेदक / अधिकृत हस्ताक्षरकर्ता,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(s(p.company_name) || '………'),
      signLine(`सम्पर्क नं.ः ${orDots(p.contact_no)}`)
    ]
  );
}

/* ── suggested download filename ─────────────────────────────── */
export function directorChangeFileName(p: DirectorChangePayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const date = ascii(p.ocr_app_date).replace(/_/g, '-').slice(0, 12);
  const modeTag = p.mode === 'appointment' ? 'Appointment' : 'Removal';
  return `Company_Secretary_${modeTag}_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildDirectorChangeDocx(payload: DirectorChangePayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* document १ — बैठक आह्वान सूचना (opens the pack; the agenda
     follows the chosen mode) */
  children.push(...noticeChildren(payload));
  children.push(emptyLine(120));
  children.push(noticeSign(payload));

  /* document २ — माइन्युट with the संचालकहरुको उपस्थिति table */
  children.push(...minuteChildren(payload));
  children.push(para([run('संचालकहरुको उपस्थितिः', SZ.body, true)], { before: 60, after: 60 }));
  children.push(attendanceTable(payload));
  children.push(...minuteResolutions(payload));
  children.push(emptyLine(120));
  children.push(minuteSign(payload));

  if (payload.mode === 'appointment') {
    /* document ३ — नयाँ नियुक्ति पत्र (new page) */
    children.push(...appointmentLetterChildren(payload));
    children.push(emptyLine(120));
    children.push(appointmentSign(payload));

    /* document ४ — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र (new page,
       no letterhead) */
    children.push(...consentChildren(payload));
    children.push(para([run('नवनियुक्त कम्पनी सचिवको विवरणः', SZ.body, true)], { before: 80, after: 40 }));
    children.push(consentDetailTable(payload));
    children.push(emptyLine(120));
    children.push(consentSign(payload));
  } else {
    /* document ३ — पदबाट खारेज / पदमुक्त गरिएको पत्र (new page) */
    children.push(...removalLetterChildren(payload));
    children.push(emptyLine(120));
    children.push(removalSign(payload));
  }

  /* the mode-filtered final document — कम्पनी रजिष्ट्रारको कार्यालय,
     त्रिपुरेश्वर निवेदन पत्र (new page) */
  children.push(...camisApplicationChildren(payload));
  children.push(emptyLine(120));
  children.push(applicationSign(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `कम्पनी सचिव / संचालक नियुक्ति–खारेज — ${s(payload.company_name) || 'कम्पनी'}`,
    description:
      'eKagajSetu — Company director Appointment / Removable (कम्पनी सचिव / संचालक नियुक्ति–खारेज — Companies Act, 2063 S.185 & 186) auto-generated document pack',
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
