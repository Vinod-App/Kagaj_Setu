/* ═══════════════════════════════════════════════════════════════
   संचालक नियुक्ति (Director Appointment & Change — CAMIS) —
   dedicated DOCX renderer

   Builds the official Companies Act, 2063 (दफा ८६ तथा ८९) Director
   Appointment & Change (संचालक नियुक्ति हेरफेर — CAMIS) pack exactly
   per the uploaded dynamic template
   (Director_Appointment_Change_CAMIS_Template.docx), with the MODE
   STRICTLY driving which documents are generated:

   mode = 'formation' (संचालक गठन — ५ कागजात, appointment documents
   ONLY — never the outgoing removal / relieving letter):
   Document 1 — बैठक आह्वान सम्बन्धी सूचना:
     letterhead (double rule), पत्र संख्या line, centered heading,
     salutation, the Companies Act 2063 board-formation appointment
     convocation body, बैठक बस्ने विवरण bullets, छलफलका विषयहरु
     (गठन agenda) and the chairperson signature block.
   Document 2 — बैठकको निर्णय (माइन्युट):
     letterhead, centered heading + sub, opening paragraph, the
     संचालकहरुको उपस्थिति table carrying ONLY संचालकको नाम and
     संचालकको पद (dynamic rows), गठन प्रस्ताव नं. १–२ and the
     certification block.
   Document 3 — नयाँ संचालक नियुक्ति पत्र (Appointment Letter):
     letterhead, पत्र संख्या line (appt dispatch), the appointee
     address block, centered विषय, the appointment body paragraphs
     and the granting signature block.
   Document 4 — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र:
     centered heading (no letterhead — addressed to the board), the
     consent body, स्वघोषणाः points १–३, the नवनियुक्त संचालकको
     विवरण table and the declaring signature block.
   Document 5 — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश
     गर्ने निवेदन पत्र (CAMIS — गठन): letterhead, पत्र संख्या line
     (CAMIS dispatch), श्रीमान् रजिष्ट्रारज्यू block, the
     formation-specific body, संलग्न कागजात १–५ and the applicant
     signature block.

   mode = 'change' (संचालक हेरफेर — ६ कागजात, the full change /
   replacement suite — never omits the new appointee's appointment
   letter or consent / declaration):
   Document 1 — बैठक आह्वान सम्बन्धी सूचना (हेरफेर agenda १–४).
   Document 2 — बैठकको निर्णय (माइन्युट) with the SAME attendance
     table + हेरफेर प्रस्ताव नं. १–३ (outgoing removal, incoming
     appointment, CAMIS authority).
   Document 3 — संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको पत्र:
     letterhead, पत्र संख्या line (removal dispatch), the outgoing
     address block, centered विषय, the removal body paragraphs and
     the DUAL बुझिलिने / भवदीय signature block.
   Document 4 — नयाँ संचालक नियुक्ति पत्र (as in formation).
   Document 5 — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र (as in
     formation).
   Document 6 — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश
     गर्ने निवेदन पत्र (CAMIS — हेरफेर): outgoing + incoming body
     and हेरफेर संलग्न कागजात १–५.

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
export type DirectorAppointmentMode = 'formation' | 'change';

export interface DirectorAppointmentDirector {
  name: string;
  role: string;
}

export interface DirectorAppointmentPayload {
  mode: DirectorAppointmentMode;
  /* step १ — company, meeting & CAMIS metadata */
  company_name: string;
  registered_address: string;
  reg_number: string;
  pan_number: string;
  contact_no: string;
  fiscal_year: string;
  notice_dispatch_no: string;
  notice_date: string;
  meeting_date: string;
  meeting_time: string;
  effective_date: string;
  camis_dispatch_no: string;
  camis_app_date: string;
  chairperson_name: string;
  chairperson_role: string;
  /* step २ — संचालकहरुको उपस्थिति (dynamic directors list) */
  directors: DirectorAppointmentDirector[];
  /* step ३ — नवनियुक्त (incoming) director */
  incoming_director_name: string;
  incoming_director_role: string;
  incoming_director_citizenship: string;
  incoming_director_address: string;
  incoming_director_contact: string;
  appt_dispatch_no: string;
  /* step ३ (हेरफेर) — साविक (outgoing) director */
  outgoing_director_name: string;
  outgoing_director_role: string;
  outgoing_director_citizenship: string;
  outgoing_director_address: string;
  director_change_reason: string;
  removal_dispatch_no: string;
}

/* the official annexes of the CAMIS application letter — mode-specific */
export const DIRECTOR_APPOINTMENT_FORMATION_ENCLOSURES: string[] = [
  'संचालक नियुक्तिको निर्णय भएको बैठक आह्वान तथा माइन्युटको प्रतिलिपि – १/१ थान ।',
  'नवनियुक्त संचालकको नियुक्ति पत्रको प्रतिलिपि – १/१ थान ।',
  'नवनियुक्त संचालकको मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र – १ थान ।',
  'नवनियुक्त संचालकको नागरिकता प्रमाणपत्रको प्रतिलिपि – १ थान ।',
  'अद्यावधिक कर चुक्ता प्रमाणपत्र / अध्यावधिक विवरणको प्रतिलिपि – १ थान ।'
];

export const DIRECTOR_APPOINTMENT_CHANGE_ENCLOSURES: string[] = [
  'संचालक नियुक्ति हेरफेरको निर्णय भएको बैठक आह्वान तथा माइन्युटको प्रतिलिपि – १/१ थान ।',
  'साविक संचालक पदमुक्त/हटेको पत्र तथा नवनियुक्त संचालकको नियुक्ति पत्रको प्रतिलिपि – १/१ थान ।',
  'नवनियुक्त संचालकको मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र – १ थान ।',
  'नवनियुक्त संचालकको नागरिकता प्रमाणपत्रको प्रतिलिपि – १ थान ।',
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
function letterhead(p: DirectorAppointmentPayload, pageBreakBefore = false): Paragraph[] {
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
   Document 1 — बैठक आह्वान सम्बन्धी सूचना
   (the convocation body + agenda STRICTLY follow the chosen mode)
   ═══════════════════════════════════════════════════════════════ */
function noticeChildren(p: DirectorAppointmentPayload): Paragraph[] {
  const isFormation = p.mode === 'formation';
  const out: Paragraph[] = [];
  out.push(...letterhead(p));
  out.push(dispatchLine(p.fiscal_year, p.notice_dispatch_no, p.notice_date));
  out.push(...centeredHeading([{ text: 'बैठक आह्वान सम्बन्धी सूचना', size: SZ.heading }]));

  out.push(para([run('श्रीमान् संचालकज्यूहरु,', SZ.body, true)], { after: 40 }));
  out.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.body)], { after: 100 }));

  /* the convocation body — संचालक गठन carries the pure-appointment
     wording; संचालक हेरफेर carries the replacement wording */
  out.push(
    bodyPara(
      isFormation
        ? `कम्पनी ऐन, २०६३ तथा यस कम्पनीको प्रबन्धपत्र र नियमावली बमोजिम यस कम्पनीको संचालक समितिमा नयाँ संचालक पदमा श्री ${orDots(p.incoming_director_name)} लाई नियुक्ति गर्ने लगायत संचालक गठन सम्बन्धी विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
        : `कम्पनी ऐन, २०६३ तथा यस कम्पनीको प्रबन्धपत्र र नियमावली बमोजिम यस कम्पनीको संचालक समितिमा साविक संचालक श्री ${orDots(p.outgoing_director_name)} को पदबाट हट्ने/हेरफेर हुने तथा नयाँ संचालक पदमा श्री ${orDots(p.incoming_director_name)} लाई नियुक्ति गर्ने लगायत संचालक हेरफेर सम्बन्धी विषयमा छलफल गरी निर्णय गर्न देहायको मिति, समय र स्थानमा बैठक आह्वान गरिएकोले उपस्थितिको लागि अनुरोध गर्दछु ।`
    )
  );

  out.push(para([run('बैठक बस्ने विवरणः', SZ.body, true)], { before: 80, after: 40 }));
  out.push(para([run(`• बैठक मितिः ${orDots(p.meeting_date)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• समयः ${orDots(p.meeting_time)}`, SZ.body)], { after: 20, line: 320 }));
  out.push(para([run(`• स्थानः कम्पनीको रजिस्टर्ड कार्यालय, ${orDots(p.registered_address)}`, SZ.body)], { after: 100, line: 320 }));

  /* छलफलका विषयहरु — the agenda STRICTLY follows the chosen mode */
  out.push(para([run('छलफलका विषयहरु (Agenda):', SZ.body, true)], { before: 60, after: 40 }));
  if (isFormation) {
    out.push(
      para(
        [run(`१. कम्पनी ऐन, २०६३ बमोजिम योग्यता पुगेका श्री ${orDots(p.incoming_director_name)} लाई नयाँ संचालक पदमा नियुक्ति गर्ने सम्बन्धमा ।`, SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(
      para(
        [run('२. कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मा संचालक नियुक्तिको विवरण अद्यावधिक गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(para([run('३. विविध ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }));
  } else {
    out.push(
      para(
        [run(`१. साविक संचालक श्री ${orDots(p.outgoing_director_name)} को संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त / हेरफेर गर्ने सम्बन्धमा ।`, SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(
      para(
        [run(`२. कम्पनी ऐन, २०६३ बमोजिम योग्यता पुगेका श्री ${orDots(p.incoming_director_name)} लाई नयाँ संचालक पदमा नियुक्ति गर्ने सम्बन्धमा ।`, SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(
      para(
        [run('३. कम्पनी रजिष्ट्रारको कार्यालयको अनलाइन प्रणाली (CAMIS) मा संचालक नियुक्ति हेरफेरको विवरण अद्यावधिक गर्न अख्तियारी प्रदान गर्ने सम्बन्धमा ।', SZ.body)],
        { align: AlignmentType.JUSTIFIED, after: 20, line: 340 }
      )
    );
    out.push(para([run('४. विविध ।', SZ.body)], { align: AlignmentType.JUSTIFIED, after: 200, line: 340 }));
  }

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document 2 — बैठकको निर्णय (माइन्युट)
   ═══════════════════════════════════════════════════════════════ */
function minuteChildren(p: DirectorAppointmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(
    ...centeredHeading([
      { text: 'बैठकको निर्णय (माइन्युट)', size: SZ.heading },
      { text: '(कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्ति हेरफेर सम्बन्धी)', size: SZ.headingSub }
    ])
  );

  out.push(
    bodyPara(
      `आज मिति ${orDots(p.meeting_date)} गते समय ${orDots(p.meeting_time)} बजे यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को रजिस्टर्ड कार्यालय ${orDots(p.registered_address)} मा ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} को अध्यक्षतामा देहाय बमोजिमका संचालकहरुको उपस्थितिमा बैठक बसी निम्न प्रस्तावहरुमाथि छलफल गरी सर्वसम्मत निर्णय पारित गरियोः`
    )
  );
  return out;
}

/* संचालकहरुको उपस्थिति table — ONLY संचालकको नाम + संचालकको पद */
function attendanceTable(p: DirectorAppointmentPayload): Table {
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
function minuteResolutions(p: DirectorAppointmentPayload): Paragraph[] {
  const isFormation = p.mode === 'formation';
  const out: Paragraph[] = [];
  out.push(para([run('निर्णयहरुः', SZ.body, true)], { before: 140, after: 60 }));
  if (isFormation) {
    out.push(
      bodyPara(
        `प्रस्ताव नं. १ (नयाँ संचालक नियुक्ति गर्ने निर्णय): कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम अयोग्य नरहेको र आवश्यक योग्यता पुगेको श्री ${orDots(p.incoming_director_name)} (नागरिकता नं. ${orDots(p.incoming_director_citizenship)}, ठेगानाः ${orDots(p.incoming_director_address)}) लाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी यस कम्पनीको '${orDots(p.incoming_director_role)}' पदमा नियुक्ति गर्ने सर्वसम्मत निर्णय पारित गरियो ।`,
        80
      )
    );
    out.push(
      bodyPara(
        `प्रस्ताव नं. २ (CAMIS अनलाइन प्रणालीमा अभिलेख अद्यावधिक अख्तियारी): कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्तिको विवरण कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गरी अभिलेख अद्यावधिक गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
        200
      )
    );
  } else {
    out.push(
      bodyPara(
        `प्रस्ताव नं. १ (साविक संचालक पदबाट हट्ने / हेरफेर गर्ने निर्णय): यस कम्पनीको ${orDots(p.outgoing_director_role)} पदमा कार्यरत श्री ${orDots(p.outgoing_director_name)} (नागरिकता नं. ${orDots(p.outgoing_director_citizenship)}, ठेगानाः ${orDots(p.outgoing_director_address)}) को ${orDots(p.director_change_reason)} मिति ${orDots(p.effective_date)} देखि लागू हुने गरी संचालक पदबाट हटाई/हेरफेर गरी सो पद रिक्त गर्ने सर्वसम्मत निर्णय पारित गरियो ।`,
        80
      )
    );
    out.push(
      bodyPara(
        `प्रस्ताव नं. २ (नयाँ संचालक नियुक्ति गर्ने निर्णय): कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम अयोग्य नरहेको र आवश्यक योग्यता पुगेको श्री ${orDots(p.incoming_director_name)} (नागरिकता नं. ${orDots(p.incoming_director_citizenship)}, ठेगानाः ${orDots(p.incoming_director_address)}) लाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी यस कम्पनीको '${orDots(p.incoming_director_role)}' पदमा नियुक्ति गर्ने सर्वसम्मत निर्णय पारित गरियो ।`,
        80
      )
    );
    out.push(
      bodyPara(
        `प्रस्ताव नं. ३ (CAMIS अनलाइन प्रणालीमा अभिलेख अद्यावधिक अख्तियारी): कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्ति हेरफेरको विवरण कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरको CAMIS अनलाइन प्रणालीमा पेश गरी अभिलेख अद्यावधिक गर्न ${orDots(p.chairperson_role)} श्री ${orDots(p.chairperson_name)} लाई पूर्ण अख्तियारी प्रदान गर्ने निर्णय गरियो ।`,
        200
      )
    );
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document (हेरफेर only) — संचालक पदबाट राजीनामा स्वीकृत /
   पदमुक्त गरिएको पत्र (Removal / Relieving Letter)
   ═══════════════════════════════════════════════════════════════ */
function removalLetterChildren(p: DirectorAppointmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.removal_dispatch_no, p.meeting_date));
  out.push(emptyLine(20));

  /* the outgoing person address block */
  out.push(para([run(`श्री ${orDots(p.outgoing_director_name)},`, SZ.body, true)], { after: 20 }));
  out.push(para([run(`ठेगानाः ${orDots(p.outgoing_director_address)},`, SZ.body)], { after: 20 }));
  out.push(para([run(`नागरिकता नं.ः ${orDots(p.outgoing_director_citizenship)} ।`, SZ.body)], { after: 100 }));

  out.push(subjectLine('विषयः संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त गरिएको बारे ।'));
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} को मिति ${orDots(p.meeting_date)} मा बसेको बैठकको निर्णय अनुसार ${orDots(p.director_change_reason)} मिति ${orDots(p.effective_date)} देखि लागू हुने गरी तपाईंलाई यस कम्पनीको '${orDots(p.outgoing_director_role)}' पदबाट हटाइएको / पदमुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      'तपाईंको जिम्मामा रहेका कम्पनीका कागजात, अभिलेख वा जिन्सी सामानहरु भए कम्पनीको रजिस्टर्ड कार्यालयमा बुझाइदिनुहुन अनुरोध छ । तपाईंले हालसम्म संचालकको रुपमा पुर्‍याउनु भएको योगदानका लागि कम्पनी परिवारको तर्फबाट हार्दिक धन्यवाद ज्ञापन गर्दछौं ।',
      160
    )
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document — नयाँ संचालक नियुक्ति पत्र (Appointment Letter)
   ═══════════════════════════════════════════════════════════════ */
function appointmentLetterChildren(p: DirectorAppointmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.appt_dispatch_no, p.meeting_date));
  out.push(emptyLine(20));

  /* the appointee address block */
  out.push(para([run(`श्री ${orDots(p.incoming_director_name)},`, SZ.body, true)], { after: 20 }));
  out.push(para([run(`ठेगानाः ${orDots(p.incoming_director_address)},`, SZ.body)], { after: 20 }));
  out.push(para([run(`नागरिकता नं.ः ${orDots(p.incoming_director_citizenship)} ।`, SZ.body)], { after: 100 }));

  out.push(subjectLine('विषयः संचालक पदमा नियुक्ति गरिएको बारे ।'));
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  out.push(
    bodyPara(
      `उपर्युक्त सम्बन्धमा यस ${orDots(p.company_name)} को मिति ${orDots(p.meeting_date)} मा बसेको बैठकको निर्णय अनुसार कम्पनी ऐन, २०६३ तथा कम्पनीको प्रबन्धपत्र र नियमावली बमोजिम तपाईंलाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी यस कम्पनीको '${orDots(p.incoming_director_role)}' पदमा नियुक्ति गरिएको व्यहोरा सहर्ष जानकारी गराइन्छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      'कम्पनी ऐन, २०६३, प्रबन्धपत्र तथा नियमावली बमोजिम संचालकको हैसियतले कम्पनीको हित, सुशासन र विकासका लागि सक्रिय भूमिका निर्वाह गर्नुहुनेछ भन्ने विश्वास लिएका छौं ।',
      160
    )
  );

  return out;
}

/* ═══════════════════════════════════════════════════════════════
   Document — मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र
   (no letterhead — addressed to the board)
   ═══════════════════════════════════════════════════════════════ */
function consentChildren(p: DirectorAppointmentPayload): Paragraph[] {
  const out: Paragraph[] = [];
  out.push(
    ...centeredHeading(
      [
        { text: 'मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र', size: SZ.heading },
        { text: '(कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम संचालक पदमा नियुक्तिको लागि)', size: SZ.headingSub }
      ],
      true
    )
  );

  out.push(para([run('श्रीमान् संचालक समिति,', SZ.body, true)], { before: 60, after: 20 }));
  out.push(para([run(`${orDots(p.company_name)}, ${orDots(p.registered_address)} ।`, SZ.body)], { after: 100 }));

  out.push(
    bodyPara(
      `म तपसिलमा दस्तखत गर्ने ${orDots(p.incoming_director_address)} बस्ने नागरिकता नं. ${orDots(p.incoming_director_citizenship)} भएको श्री ${orDots(p.incoming_director_name)} ले यस ${orDots(p.company_name)} (दर्ता नं. ${orDots(p.reg_number)}) को मिति ${orDots(p.meeting_date)} को बैठकको निर्णय अनुसार मिति ${orDots(p.effective_date)} देखि लागू हुने गरी मलाई '${orDots(p.incoming_director_role)}' पदमा नियुक्त गरिएकोमा सो पद स्वीकार गरी कामकाज गर्न मेरो पूर्ण मञ्जुरी रहेको व्यहोरा अनुरोध गर्दछु ।`
    )
  );

  out.push(para([run('स्वघोषणाः', SZ.body, true)], { before: 80, after: 40 }));
  out.push(
    bodyPara(
      '१. म कम्पनी ऐन, २०६३ को दफा ८९ बमोजिम संचालक पदमा नियुक्त हुन अयोग्य ठहरिएको छैन ।',
      60
    )
  );
  out.push(
    bodyPara(
      '२. म यस कम्पनीको प्रबन्धपत्र, नियमावली तथा प्रचलित नेपाली कानून बमोजिम संचालकको कर्तव्य, अधिकार तथा जिम्मेवारी इमान्दारीपूर्वक पालना गर्नेछु ।',
      60
    )
  );
  out.push(
    bodyPara(
      '३. उल्लिखित व्यहोरा साँचो र सही छ; कुनै व्यहोरा झुठा वा गलत ठहरिएमा प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गर्दछु ।',
      120
    )
  );

  return out;
}

/* नवनियुक्त संचालकको विवरण table (name / citizenship / contact) */
function consentDetailTable(p: DirectorAppointmentPayload): Table {
  const rows: [string, string][] = [
    ['नाम', orDots(p.incoming_director_name)],
    ['नागरिकता नं.', orDots(p.incoming_director_citizenship)],
    ['सम्पर्क नं.', orDots(p.incoming_director_contact)]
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
   अन्तिम कागजात — कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा
   पेश गर्ने निवेदन पत्र (CAMIS अभिलेख) — the विषय, body and
   संलग्न कागजात list all STRICTLY follow the chosen mode
   ═══════════════════════════════════════════════════════════════ */
function camisApplicationChildren(p: DirectorAppointmentPayload): Paragraph[] {
  const isFormation = p.mode === 'formation';
  const out: Paragraph[] = [];
  out.push(...letterhead(p, true));
  out.push(dispatchLine(p.fiscal_year, p.camis_dispatch_no, p.camis_app_date));
  out.push(emptyLine(20));

  /* श्रीमान् रजिष्ट्रारज्यू recipient block */
  out.push(para([run('श्रीमान् रजिष्ट्रारज्यू,', SZ.body, true)], { after: 20 }));
  out.push(para([run('कम्पनी रजिष्ट्रारको कार्यालय,', SZ.body)], { after: 20 }));
  out.push(para([run('त्रिपुरेश्वर, काठमाडौं ।', SZ.body)], { after: 100 }));

  /* centered subject */
  out.push(
    subjectLine('विषयः कम्पनी ऐन, २०६३ बमोजिम संचालक नियुक्ति हेरफेरको विवरण अद्यावधिक (CAMIS) गरिपाउँ ।')
  );
  out.push(para([run('महोदय,', SZ.body)], { after: 80 }));

  /* body paragraphs — mode-specific */
  out.push(
    bodyPara(
      isFormation
        ? `उपर्युक्त सम्बन्धमा तहाँ कार्यालयमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} को मिति ${orDots(p.meeting_date)} मा बसेको बैठकको निर्णय अनुसार कम्पनी ऐन, २०६३ को दफा ८६ तथा ८९ बमोजिम अयोग्य नरहेका श्री ${orDots(p.incoming_director_name)} (ना.प्र.नं. ${orDots(p.incoming_director_citizenship)}, ठेगानाः ${orDots(p.incoming_director_address)}) लाई मिति ${orDots(p.effective_date)} देखि लागू हुने गरी नयाँ ${orDots(p.incoming_director_role)} पदमा नियुक्ति गरिएको छ ।`
        : `उपर्युक्त सम्बन्धमा तहाँ कार्यालयमा दर्ता नं. ${orDots(p.reg_number)} (PAN नं. ${orDots(p.pan_number)}) मा दर्ता रहेको यस ${orDots(p.company_name)} को मिति ${orDots(p.meeting_date)} मा बसेको बैठकको निर्णय अनुसार साविक ${orDots(p.outgoing_director_role)} श्री ${orDots(p.outgoing_director_name)} (ना.प्र.नं. ${orDots(p.outgoing_director_citizenship)}) लाई मिति ${orDots(p.effective_date)} देखि पदबाट हटाइ/हेरफेर गरी नयाँ ${orDots(p.incoming_director_role)} पदमा श्री ${orDots(p.incoming_director_name)} (ना.प्र.नं. ${orDots(p.incoming_director_citizenship)}, ठेगानाः ${orDots(p.incoming_director_address)}) लाई नियुक्ति गरिएको छ ।`,
      100
    )
  );
  out.push(
    bodyPara(
      'तसर्थ, कम्पनी ऐन, २०६३ तथा कम्पनी निर्देशिका बमोजिम आवश्यक कागजातहरु संलग्न गरी CAMIS अनलाइन प्रणाली मार्फत यो निवेदन पेश गरेको छु । नियमानुसार दस्तुर बुझी संचालक नियुक्ति हेरफेरको अभिलेख अद्यावधिक गरिदिनुहुन सादर अनुरोध गर्दछु ।',
      120
    )
  );

  /* संलग्न कागजातहरु — mode-specific */
  out.push(para([run('संलग्न कागजातहरुः', SZ.body, true)], { before: 40, after: 40 }));
  const enclosures = isFormation
    ? DIRECTOR_APPOINTMENT_FORMATION_ENCLOSURES
    : DIRECTOR_APPOINTMENT_CHANGE_ENCLOSURES;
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
function noticeSign(p: DirectorAppointmentPayload): Table {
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
function minuteSign(p: DirectorAppointmentPayload): Table {
  return signBlock(
    [para([run('(कम्पनीको छाप)', SZ.sign, true)], { after: 0, line: 300 })],
    [
      signLine('निर्णय प्रमाणित गर्ने,'),
      dotted(),
      signLine(`नामः ${orDots(p.chairperson_name)}`),
      signLine(`पदः ${orDots(p.chairperson_role)}`),
      signLine(`मितिः ${orDots(p.meeting_date)}`)
    ]
  );
}

/* नयाँ संचालक नियुक्ति पत्र — नियुक्ति प्रदान गर्ने block */
function appointmentSign(p: DirectorAppointmentPayload): Table {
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

/* मञ्जुरीनामा — स्वघोषणा गर्ने block (right-only) */
function consentSign(p: DirectorAppointmentPayload): Table {
  return signBlock(
    [para([run('', SZ.sign)], { after: 0, line: 300 })],
    [
      signLine('मञ्जुरीनामा तथा स्वघोषणा गर्ने,'),
      dotted(),
      signLine(`दस्तखतः`),
      signLine(`नामः ${orDots(p.incoming_director_name)}`),
      signLine(`मितिः ${orDots(p.effective_date)}`)
    ]
  );
}

/* संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त पत्र — DUAL signature
   block: बुझिलिने (the outgoing person, left) / भवदीय (the
   company side, right) — per template */
function removalSign(p: DirectorAppointmentPayload): Table {
  return signBlock(
    [
      signLine('बुझिलिने,', AlignmentType.LEFT),
      dotted(),
      signLine(`नामः ${orDots(p.outgoing_director_name)}`, AlignmentType.LEFT),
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
function applicationSign(p: DirectorAppointmentPayload): Table {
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
export function directorAppointmentFileName(p: DirectorAppointmentPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const company = ascii(p.company_name) || 'Company';
  const date = ascii(p.camis_app_date).replace(/_/g, '-').slice(0, 12);
  const modeTag = p.mode === 'formation' ? 'Gathan' : 'Herpher';
  return `Sanchalak_Niyukti_${modeTag}_${company}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildDirectorAppointmentDocx(payload: DirectorAppointmentPayload): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  /* document १ — बैठक आह्वान सम्बन्धी सूचना (opens the pack; the
     agenda follows the chosen mode) */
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

  if (payload.mode === 'change') {
    /* document ३ (हेरफेर) — संचालक पदबाट राजीनामा स्वीकृत / पदमुक्त
       गरिएको पत्र (new page, DUAL signature block) */
    children.push(...removalLetterChildren(payload));
    children.push(emptyLine(120));
    children.push(removalSign(payload));
  }

  /* नयाँ संचालक नियुक्ति पत्र (new page) */
  children.push(...appointmentLetterChildren(payload));
  children.push(emptyLine(120));
  children.push(appointmentSign(payload));

  /* मञ्जुरीनामा तथा अयोग्य नरहेको स्वघोषणा पत्र (new page, no
     letterhead — addressed to the board) */
  children.push(...consentChildren(payload));
  children.push(para([run('नवनियुक्त संचालकको विवरणः', SZ.body, true)], { before: 80, after: 40 }));
  children.push(consentDetailTable(payload));
  children.push(emptyLine(120));
  children.push(consentSign(payload));

  /* the mode-filtered final document — कम्पनी रजिष्ट्रारको कार्यालय,
     त्रिपुरेश्वर निवेदन पत्र (new page) */
  children.push(...camisApplicationChildren(payload));
  children.push(emptyLine(120));
  children.push(applicationSign(payload));

  const document = new Document({
    creator: 'eKagajSetu',
    title: `संचालक नियुक्ति हेरफेर (CAMIS) — ${s(payload.company_name) || 'कम्पनी'}`,
    description:
      'eKagajSetu — Director Appointment & Change (संचालक नियुक्ति हेरफेर — Companies Act, 2063 दफा ८६ तथा ८९) auto-generated document pack',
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
