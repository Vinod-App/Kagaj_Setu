/* ═══════════════════════════════════════════════════════════════
   General Application (सामान्य निवेदन) — dedicated DOCX renderer

   Builds the Universal All-Rounder Application format
   (निवेदन पत्र) and the Job Application format
   (पदपूर्ति / रोजगारीको लागि औपचारिक आवेदन पत्र) exactly per the
   official dynamic template:

   • Kalimati Unicode font on EVERY run (ascii/hAnsi/cs/eastAsia)
   • Centered, bold headings (doc title + विषय line)
   • A4 with the template's own margins
   • Justified Devanagari body, Devanagari enclosure numerals
   • Dotted signature block with नाम / पद / ठेगाना / सम्पर्क / इमेल

   Self-contained on purpose: this module never touches the
   shared template engine, the database or any other document
   format — it only reads the visitor's form payload.
   ═══════════════════════════════════════════════════════════════ */
import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  TextRun
} from 'docx';

/* ── The format's own typography ──────────────────────────────── */
const KALIMATI = { ascii: 'Kalimati', hAnsi: 'Kalimati', cs: 'Kalimati', eastAsia: 'Kalimati' };

/* half-point sizes lifted from the official template XML */
const SZ = {
  title: 29,       /* 14.5pt — centered heading */
  subject: 24,     /* 12pt   — centered विषय line */
  body: 23,        /* 11.5pt — recipient / paragraphs / date */
  enclosure: 22,   /* 11pt   — numbered annexes + signature block */
  small: 21       /* 10.5pt — ref/dispatch, मार्फत, footer note */
} as const;

/* ── Payload contract (mirrors every template placeholder) ──── */
export type GeneralApplicationMode = 'all-rounder' | 'job';

export interface GeneralApplicationPayload {
  mode: GeneralApplicationMode;
  sector?: string;
  /* header & metadata */
  doc_header_title: string;
  ref_no: string;
  dispatch_no: string;
  application_date: string;
  through_or_cc: string;
  /* recipient & subject */
  recipient_designation: string;
  recipient_organization: string;
  recipient_address: string;
  opening_salutation: string;
  subject_line: string;
  /* all-rounder body & enclosures */
  body_paragraph_1: string;
  body_paragraph_2: string;
  body_paragraph_3: string;
  enclosure_1: string;
  enclosure_2: string;
  enclosure_3: string;
  /* job application fields */
  job_recipient_designation: string;
  applied_post: string;
  post_level: string;
  vacancy_notice_date: string;
  vacancy_source: string;
  advertisement_no: string;
  academic_qualification: string;
  work_experience: string;
  skills_and_training: string;
  job_enclosure_1: string;
  job_enclosure_2: string;
  job_enclosure_3: string;
  job_enclosure_4: string;
  /* applicant & signatory block */
  closing_salutation: string;
  left_footer_note: string;
  applicant_name: string;
  applicant_role_or_id: string;
  applicant_address: string;
  applicant_phone: string;
  applicant_email: string;
}

/* ── tiny helpers ────────────────────────────────────────────── */
const s = (v: string | undefined | null): string =>
  v === undefined || v === null ? '' : String(v).trim();

const run = (text: string, size: number, bold = false): TextRun =>
  new TextRun({ text, font: KALIMATI, size, bold });

const para = (
  children: TextRun[],
  opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; line?: number } = {}
): Paragraph =>
  new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 100,
      line: opts.line ?? 340
    },
    children
  });

const emptyLine = (): Paragraph =>
  new Paragraph({ spacing: { after: 60 }, children: [run('', SZ.body)] });

/** Devanagari digit conversion for the enclosure numbering (१. २. ३.). */
const devDigit = (n: number): string => '०१२३४५६७८९'[n] ?? String(n);

/** Ending-comma joiner for salutation lines (no double commas). */
const withComma = (v: string): string => {
  const t = s(v).replace(/[,\s]+$/, '');
  return t ? `${t},` : '';
};

/* ── shared blocks ───────────────────────────────────────────── */

/** दर्ता / पत्र संख्या + चलानी नं. lines (institutional letters only). */
function metaLines(p: GeneralApplicationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  if (s(p.ref_no)) {
    out.push(para([run(`दर्ता / पत्र संख्या (संस्थागत भएमा)ः ${s(p.ref_no)}`, SZ.small, false)], { after: 20 }));
  }
  if (s(p.dispatch_no)) {
    out.push(para([run(`चलानी नं. (संस्थागत भएमा)ः ${s(p.dispatch_no)}`, SZ.small, false)], { after: 40 }));
  }
  return out;
}

/** Right-aligned bold मितिः line. */
function dateLine(p: GeneralApplicationPayload): Paragraph {
  return para([run(`मितिः ${s(p.application_date)}`, SZ.body, true)], { align: AlignmentType.RIGHT, after: 60 });
}

/** श्रीमान् … recipient block (designation / organization / address ।). */
function recipientBlock(designation: string, organization: string, address: string): Paragraph[] {
  const out: Paragraph[] = [];
  const desig = s(designation).replace(/[,\s]+$/, '');
  if (desig) out.push(para([run(`श्रीमान् ${desig},`, SZ.body)], { after: 20 }));
  if (s(organization)) out.push(para([run(`${s(organization)},`, SZ.body)], { after: 20 }));
  if (s(address)) out.push(para([run(`${s(address)} ।`, SZ.body)], { after: 80 }));
  return out;
}

/** मार्फत / बोधार्थ routing line (only when the visitor filled it). */
function throughLine(p: GeneralApplicationPayload): Paragraph[] {
  return s(p.through_or_cc)
    ? [para([run(`मार्फत / बोधार्थ (आवश्यक भएमा)ः ${s(p.through_or_cc)}`, SZ.small)], { after: 80 })]
    : [];
}

/** Centered bold विषय line. */
function subjectLine(text: string): Paragraph {
  return para([run(`विषयः ${s(text)}`, SZ.subject, true)], { align: AlignmentType.CENTER, before: 60, after: 120 });
}

/** Opening salutation with the template's literal comma. */
function salutationLine(v: string): Paragraph | null {
  const withC = withComma(v);
  return withC ? para([run(withC, SZ.body)], { after: 60 }) : null;
}

/** निवेदकको हस्ताक्षर खण्ड — dotted line + stacked details, bold. */
function signatureBlock(p: GeneralApplicationPayload): Paragraph[] {
  const closing = s(p.closing_salutation) || 'भवदीय,';
  const children: TextRun[] = [
    run(closing, SZ.enclosure, true),
    new TextRun({ text: '', break: 1 }),
    new TextRun({ text: '', break: 1 }),
    run('..............................................', SZ.enclosure, true),
    new TextRun({ text: '', break: 1 }),
    run(`नामः ${s(p.applicant_name)}`, SZ.enclosure, true),
    new TextRun({ text: '', break: 1 })
  ];
  if (s(p.applicant_role_or_id)) {
    children.push(run(`पद / हैसियत (भएमा)ः ${s(p.applicant_role_or_id)}`, SZ.enclosure, true), new TextRun({ text: '', break: 1 }));
  }
  if (s(p.applicant_address)) {
    children.push(run(`ठेगानाः ${s(p.applicant_address)}`, SZ.enclosure, true), new TextRun({ text: '', break: 1 }));
  }
  if (s(p.applicant_phone)) {
    children.push(run(`सम्पर्क नं.ः ${s(p.applicant_phone)}`, SZ.enclosure, true), new TextRun({ text: '', break: 1 }));
  }
  if (s(p.applicant_email)) {
    children.push(run(`इमेलः ${s(p.applicant_email)}`, SZ.enclosure, true));
  }
  return [para(children, { before: 200, after: 40, line: 320 })];
}

/* ── layout 1 — निवेदन पत्र (All-Rounder Application) ───────── */
function allRounderChildren(p: GeneralApplicationPayload): Paragraph[] {
  const out: Paragraph[] = [];

  /* centered heading */
  out.push(para([run(s(p.doc_header_title) || 'निवेदन पत्र', SZ.title, true)], { align: AlignmentType.CENTER, before: 40, after: 120, line: 360 }));
  out.push(...metaLines(p));
  out.push(dateLine(p));
  out.push(emptyLine());

  /* recipient block + मार्फत routing */
  out.push(...recipientBlock(p.recipient_designation, p.recipient_organization, p.recipient_address));
  out.push(...throughLine(p));

  /* centered subject + opening salutation */
  out.push(subjectLine(p.subject_line));
  const sal = salutationLine(p.opening_salutation);
  if (sal) out.push(sal);

  /* justified body paragraphs (skips empty ones) */
  for (const body of [p.body_paragraph_1, p.body_paragraph_2, p.body_paragraph_3]) {
    if (s(body)) {
      out.push(para([run(s(body), SZ.body)], { align: AlignmentType.JUSTIFIED, after: 100, line: 360 }));
    }
  }

  /* संलग्न कागजात — renumbered with Devanagari digits, empty slots skipped */
  const enclosures = [p.enclosure_1, p.enclosure_2, p.enclosure_3].map(s).filter(Boolean);
  if (enclosures.length > 0) {
    out.push(para([run('संलग्न कागजात / प्रमाणहरुः', SZ.body, true)], { before: 80, after: 40 }));
    enclosures.forEach((item, i) => {
      out.push(para([run(`${devDigit(i + 1)}. ${item}`, SZ.enclosure)], { after: 30, line: 320 }));
    });
  }

  out.push(emptyLine());
  if (s(p.left_footer_note)) {
    out.push(para([run(s(p.left_footer_note), SZ.small)], { after: 60 }));
  }
  out.push(...signatureBlock(p));
  return out;
}

/* ── layout 2 — पदपूर्ति / रोजगारीको लागि औपचारिक आवेदन पत्र ─── */
function jobChildren(p: GeneralApplicationPayload): Paragraph[] {
  const out: Paragraph[] = [];
  const post = s(p.applied_post);

  /* centered heading */
  out.push(para([run(s(p.doc_header_title) || 'पदपूर्ति / रोजगारीको लागि औपचारिक आवेदन पत्र', SZ.title, true)], { align: AlignmentType.CENTER, before: 40, after: 120, line: 360 }));
  out.push(...metaLines(p));
  out.push(dateLine(p));
  out.push(emptyLine());

  /* recipient block (job designation drives the सम्बोधन) */
  out.push(...recipientBlock(p.job_recipient_designation || p.recipient_designation, p.recipient_organization, p.recipient_address));

  /* centered subject composed around the applied post */
  out.push(subjectLine(`${post} पदमा नियुक्ति / रोजगारीका लागि आवेदन पेश गरिएको बारे ।`));
  const sal = salutationLine(s(p.opening_salutation) || 'महोदय');
  if (sal) out.push(sal);

  /* fixed legal sentences of the official job format */
  out.push(para(
    [run(`उपर्युक्त सम्बन्धमा तहाँ ${s(p.recipient_organization)} द्वारा मिति ${s(p.vacancy_notice_date)} मा ${s(p.vacancy_source)} मार्फत प्रकाशित विज्ञापन (विज्ञापन नं. ${s(p.advertisement_no)}) अनुसार रिक्त रहेको ${post} (तह / श्रेणीः ${s(p.post_level)}) पदको लागि म तपसिल बमोजिमको शैक्षिक योग्यता, अनुभव तथा सीप भएको योग्य नेपाली नागरिक भएको हुँदा उक्त पदमा रही इमान्दारीपूर्वक सेवा गर्ने अभिलाषा सहित यो आवेदन पत्र पेश गर्दछु ।`, SZ.body)],
    { align: AlignmentType.JUSTIFIED, after: 100, line: 360 }
  ));
  out.push(para(
    [run(`मेरो शैक्षिक योग्यता ${s(p.academic_qualification)}, कार्य अनुभव ${s(p.work_experience)} तथा विशेष सीप/तालिम ${s(p.skills_and_training)} रहेको व्यहोरा अनुरोध गर्दछु । मैले पेश गरेका सम्पूर्ण शैक्षिक तथा व्यक्तिगत विवरणहरु ठीक साँचो छन्; कुनै व्यहोरा झुट्टा ठहरेमा प्रचलित कानून बमोजिम सहुँला बुझाउँला ।`, SZ.body)],
    { align: AlignmentType.JUSTIFIED, after: 100, line: 360 }
  ));
  out.push(para(
    [run(`अतः मेरो योग्यता, अनुभव र कार्यदक्षताको उचित मूल्याङ्कन गरी उक्त ${post} पदमा छनोट तथा नियुक्त गरिदिनुहुन हार्दिक अनुरोध गर्दछु ।`, SZ.body)],
    { align: AlignmentType.JUSTIFIED, after: 120, line: 360 }
  ));

  /* संलग्न कागजात — the official job annex list (visitor-editable) */
  const enclosures = [p.job_enclosure_1, p.job_enclosure_2, p.job_enclosure_3, p.job_enclosure_4].map(s).filter(Boolean);
  if (enclosures.length > 0) {
    out.push(para([run('आवेदन साथ संलग्न कागजातहरुः', SZ.body, true)], { before: 80, after: 40 }));
    enclosures.forEach((item, i) => {
      out.push(para([run(`${devDigit(i + 1)}. ${item}`, SZ.enclosure)], { after: 30, line: 320 }));
    });
  }

  out.push(emptyLine());
  if (s(p.left_footer_note)) {
    out.push(para([run(s(p.left_footer_note), SZ.small)], { after: 60 }));
  }
  out.push(...signatureBlock(p));
  return out;
}

/* ── suggested download filename ─────────────────────────────── */
export function generalApplicationFileName(p: GeneralApplicationPayload): string {
  const ascii = (v: string) =>
    s(v)
      .normalize('NFKD')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const who = ascii(p.applicant_name) || 'Applicant';
  const date = ascii(p.application_date).replace(/_/g, '-').slice(0, 12);
  if (p.mode === 'job') {
    const post = ascii(p.applied_post) || 'Post';
    return `Rozgari_Aavedan_${post}_${who}${date ? `_${date}` : ''}.docx`;
  }
  return `Nivedan_Patra_${who}${date ? `_${date}` : ''}.docx`;
}

/* ── payload → .docx bytes ───────────────────────────────────── */
export async function buildGeneralApplicationDocx(
  payload: GeneralApplicationPayload
): Promise<Uint8Array> {
  const children = payload.mode === 'job' ? jobChildren(payload) : allRounderChildren(payload);

  const document = new Document({
    creator: 'eKagajSetu',
    title: s(payload.doc_header_title) || (payload.mode === 'job' ? 'औपचारिक आवेदन पत्र' : 'निवेदन पत्र'),
    description: 'eKagajSetu — General Application (सामान्य निवेदन) auto-generated document',
    sections: [
      {
        properties: {
          page: {
            /* A4 with the official template's own margins */
            size: { width: 11909, height: 16834 },
            margin: { top: 1152, right: 1224, bottom: 1152, left: 1440, header: 720, footer: 720, gutter: 0 }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
