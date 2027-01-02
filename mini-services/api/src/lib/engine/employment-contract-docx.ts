/* ═══════════════════════════════════════════════════════════════
   Employment Service Contract Pack — Complete 6-Page Reconstruction
   Strictly preserves every original page, table, letterhead, border,
   shading, and Kalimati Unicode run:
     • Page 1: नियुक्ति पत्र (Appointment Letter)
     • Page 2: रोजगार करारनामा (Employment Contract — दफा ११, श्रम ऐन २०७४)
     • Page 3: कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA)
     • Page 4: खण्ड (क) परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र +
               खण्ड (ख) अनुभव तथा कार्यमुक्ति प्रमाणपत्र
     • Pages 5–6: रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र (Navy #1E3A8A,
                  #EFF6FF labels, Clauses 1–12, Signatures & Witnesses)

   Uses Packer.toBlob() so it runs cleanly on both Bun and
   Cloudflare Workers with zero node:* imports.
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

const FONT = 'Kalimati';
const NAVY = '1E3A8A';
const SOFT_BLUE = 'EFF6FF';
const GRAY_HEAD = 'F3F4F6';
const BORDER_HEX = 'CBD5E1';
const BLACK = '000000';

export interface EmploymentContractPayload {
  // Common / Page 5–6 Metadata & Employer (पहिलो पक्ष)
  contract_date: string;
  contract_place: string;
  company_name_np: string;
  company_reg_no: string;
  company_pan: string;
  company_address: string;
  company_phone?: string;
  company_rep_name: string;
  company_rep_designation: string;

  // Common / Page 5–6 Employee (दोस्रो पक्ष)
  employee_name: string;
  employee_father_name: string;
  employee_citizenship_no: string;
  employee_citizenship_district: string;
  employee_address: string;
  employee_phone: string;
  employee_email: string;

  // Common Role, Tenure, Working Hours & Duties
  department: string;
  job_title: string;
  job_level?: string;
  employment_type: string;
  work_location: string;
  start_date: string;
  probation_months: string;
  working_hours: string;
  duties_note: string;

  // Compensation, Termination & Witnesses
  basic_salary: string;
  allowances: string;
  gross_salary: string;
  pay_day: string;
  notice_days: string;
  witness_1_name: string;
  witness_1_addr: string;
  witness_2_name: string;
  witness_2_addr: string;

  // Pages 1–4 additional fields (all optional — gracefully fall back to shared fields)
  fiscal_year?: string;
  dispatch_no?: string;
  issue_date?: string;
  contract_no?: string;
  contract_duration?: string;
  daily_hours?: string;
  weekly_hours?: string;
  weekly_off?: string;
  benefits_summary?: string;
  employee_pan?: string;
  employee_ssf?: string;
  employee_dob?: string;
  employee_temp_address?: string;
  employee_spouse?: string;
  employee_education?: string;
  employee_experience?: string;
  bank_name?: string;
  bank_account_no?: string;
  emergency_contact_name?: string;
  emergency_relation?: string;
  emergency_phone?: string;
  confirmation_date?: string;
  relieving_date?: string;
  conduct_remark?: string;
}

function v(val: string | undefined | null, fallback = '............'): string {
  const s = (val ?? '').trim();
  return s.length > 0 ? s : fallback;
}

function run(text: string, opts: { bold?: boolean; italic?: boolean; size?: number; color?: string; underline?: boolean } = {}): TextRun {
  return new TextRun({
    text,
    bold: opts.bold ?? false,
    italics: opts.italic ?? false,
    size: opts.size ?? 20,
    color: opts.color ?? '111827',
    underline: opts.underline ? {} : undefined,
    font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }
  });
}

function p(
  children: TextRun[] | string,
  opts: {
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    before?: number;
    after?: number;
    pageBreakBefore?: boolean;
    bottomBorder?: { style: (typeof BorderStyle)[keyof typeof BorderStyle]; size: number; color: string; space?: number };
    line?: number;
  } = {}
): Paragraph {
  const runs = typeof children === 'string' ? [run(children)] : children;
  return new Paragraph({
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 70, line: opts.line ?? 265 },
    border: opts.bottomBorder ? { bottom: opts.bottomBorder } : undefined,
    children: runs
  });
}

function letterhead(d: EmploymentContractPayload, pageBreakBefore = false): Paragraph[] {
  return [
    p([run(v(d.company_name_np), { bold: true, size: 32, color: BLACK })], {
      align: AlignmentType.CENTER,
      pageBreakBefore,
      after: 20
    }),
    p([run(`रजिष्टर्ड कार्यालयः ${v(d.company_address)}`, { size: 20 })], {
      align: AlignmentType.CENTER,
      after: 15
    }),
    p([run(`कम्पनी दर्ता नं. ${v(d.company_reg_no)} | स्थायी लेखा नं. (PAN): ${v(d.company_pan)} | सम्पर्क: ${v(d.company_phone || '')}`, { size: 18 })], {
      align: AlignmentType.CENTER,
      after: 100,
      bottomBorder: { style: BorderStyle.DOUBLE, size: 12, color: BLACK, space: 6 }
    })
  ];
}

const BLK_BORDER = { style: BorderStyle.SINGLE, size: 6, color: BLACK };
const ALL_BLK = { top: BLK_BORDER, bottom: BLK_BORDER, left: BLK_BORDER, right: BLK_BORDER };
const SLATE_BORDER = { style: BorderStyle.SINGLE, size: 6, color: BORDER_HEX };
const ALL_SLATE = { top: SLATE_BORDER, bottom: SLATE_BORDER, left: SLATE_BORDER, right: SLATE_BORDER };
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_NONE = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

type CellBorderSpec = { style: (typeof BorderStyle)[keyof typeof BorderStyle]; size: number; color: string };
type CellBorders = { top: CellBorderSpec; bottom: CellBorderSpec; left: CellBorderSpec; right: CellBorderSpec };

function cell(
  paragraphs: Paragraph[],
  opts: { pct?: number; shade?: string; borders?: CellBorders } = {}
): TableCell {
  return new TableCell({
    width: opts.pct ? { size: opts.pct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.shade ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shade } : undefined,
    borders: opts.borders ?? ALL_BLK,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    children: paragraphs
  });
}

function sectionLabelNavy(text: string): Paragraph {
  return p([run(text, { bold: true, size: 22, color: NAVY })], {
    align: AlignmentType.LEFT,
    before: 120,
    after: 70,
    bottomBorder: { style: BorderStyle.SINGLE, size: 8, color: NAVY, space: 3 }
  });
}

function clauseNavy(num: string, title: string, body: string): Paragraph {
  return p([run(`${num}. ${title} : `, { bold: true, color: NAVY }), run(body)], {
    align: AlignmentType.JUSTIFIED,
    after: 70
  });
}

export function employmentContractFileName(employeeName?: string): string {
  const slug = (employeeName || 'employment-contract')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'employment-contract';
  return `${slug}-employment-service-contract-pack.docx`;
}

export async function buildEmploymentContractDocx(d: EmploymentContractPayload): Promise<Uint8Array> {
  const probationText = d.probation_months ? `${d.probation_months} महिना` : '............';
  const benefits = d.benefits_summary?.trim() || 'श्रम ऐन, २०७४ तथा सामाजिक सुरक्षा कोष (SSF) बमोजिम';
  const issueDate = d.issue_date?.trim() || d.contract_date;
  const joinDate = d.start_date?.trim() || d.contract_date;
  const fiscalYear = d.fiscal_year?.trim() || '२०८३/८४';
  const dispatchNo = d.dispatch_no?.trim() || '............';
  const contractNo = d.contract_no?.trim() || '............';
  const contractDuration = d.contract_duration?.trim() || 'नियमित / अनिश्चितकालीन';
  const dailyHours = d.daily_hours?.trim() || '८';
  const weeklyHours = d.weekly_hours?.trim() || '४८';
  const weeklyOff = d.weekly_off?.trim() || 'शनिबार';
  const empPan = d.employee_pan?.trim() || '............';
  const empSsf = d.employee_ssf?.trim() || '............';
  const confirmDate = d.confirmation_date?.trim() || '............';
  const relievingDate = d.relieving_date?.trim() || '............';
  const conductRemark = d.conduct_remark?.trim() || 'उत्कृष्ट र सन्तोषजनक';

  /* ── PAGE 1: नियुक्ति पत्र (Appointment Letter) ────────────── */
  const page1: Array<Paragraph | Table> = [
    ...letterhead(d, false),
    p([
      run(`पत्र संख्याः ${fiscalYear}  |  चलानी नं.ः ${dispatchNo}  |  मितिः ${v(issueDate)}`, { size: 19, bold: true })
    ], { align: AlignmentType.CENTER, after: 110 }),
    p(`श्री ${v(d.employee_name)},`, { align: AlignmentType.LEFT, after: 15 }),
    p(`ठेगानाः ${v(d.employee_address)}`, { align: AlignmentType.LEFT, after: 15 }),
    p(`ना.प्र.नं.ः ${v(d.employee_citizenship_no)}  |  सम्पर्कः ${v(d.employee_phone)}`, { align: AlignmentType.LEFT, after: 110 }),
    p([run(`विषयः ${v(d.job_title)} पदमा नियुक्ति गरिएको बारे ।`, { bold: true, underline: true, size: 21 })], {
      align: AlignmentType.CENTER,
      after: 100
    }),
    p('महोदय,', { align: AlignmentType.LEFT, after: 50 }),
    p(`उपर्युक्त सम्बन्धमा यस ${v(d.company_name_np)} को रिक्त रहेको ${v(d.job_title)} पदमा (विभागः ${v(d.department)}, रोजगारीको किसिमः ${v(d.employment_type)}) तपाईंलाई श्रम ऐन, 2074 तथा कम्पनीको प्रचलित कर्मचारी सेवा शर्त नियमावलीको अधीनमा रही मिति ${v(joinDate)} गते देखि लागू हुने गरी नियुक्त गरिएको व्यहोरा जानकारी गराइन्छ ।`, { after: 100 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ children: [cell([p([run('पद तथा तह / विभाग', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 38, shade: GRAY_HEAD }), cell([p(`${v(d.job_title)} (${v(d.job_level, '—')}) — ${v(d.department)}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 62 })] }),
        new TableRow({ children: [cell([p([run('नियुक्ति प्रकार तथा परीक्षणकाल', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 38, shade: GRAY_HEAD }), cell([p(`${v(d.employment_type)} | परीक्षणकालः ${probationText}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 62 })] }),
        new TableRow({ children: [cell([p([run('कार्यस्थल (Work Location)', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 38, shade: GRAY_HEAD }), cell([p(v(d.work_location), { align: AlignmentType.LEFT, after: 0 })], { pct: 62 })] }),
        new TableRow({ children: [cell([p([run('मासिक पारिश्रमिक तथा सुविधा', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 38, shade: GRAY_HEAD }), cell([p(`आधारभूत तलब रु. ${v(d.basic_salary)} + भत्ता रु. ${v(d.allowances)} (जम्मा मासिक रु. ${v(d.gross_salary)})`, { align: AlignmentType.LEFT, after: 0 })], { pct: 62 })] }),
        new TableRow({ children: [cell([p([run('दशैं खर्च / संचय कोष / SSF', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 38, shade: GRAY_HEAD }), cell([p(benefits, { align: AlignmentType.LEFT, after: 0 })], { pct: 62 })] })
      ]
    }),
    p(`तपाईंले मिति ${v(joinDate)} गते भित्र आवश्यक शैक्षिक योग्यता, नागरिकता, पान (PAN) प्रमाणपत्र तथा निरोगिताको प्रमाणपत्र सहित उपस्थित भई रोजगार करारनामा (Employment Contract) मा सहीछाप गरी कार्यभार सम्हाल्नुहुन अनुरोध छ । सफल कार्यकालको शुभकामना व्यक्त गर्दछौं ।`, { before: 110, after: 160 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell([
              p([run('नियुक्ति बुझिलिने कर्मचारीः', { bold: true })], { align: AlignmentType.LEFT, after: 160 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.employee_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`मितिः ${v(joinDate)}`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE }),
            cell([
              p([run('कम्पनीको तर्फबाट (रोजगारदाता):', { bold: true })], { align: AlignmentType.LEFT, after: 160 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.company_rep_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`पदः ${v(d.company_rep_designation)} (छाप)`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE })
          ]
        })
      ]
    })
  ];

  /* ── PAGE 2: रोजगार करारनामा (दफा ११, श्रम ऐन २०७४) ──────────── */
  const page2: Array<Paragraph | Table> = [
    p([run('रोजगार करारनामा (Employment Contract)', { bold: true, underline: true, size: 24 })], {
      align: AlignmentType.CENTER,
      pageBreakBefore: true,
      after: 25
    }),
    p([run('(नेपालको श्रम ऐन, 2074 को दफा 11 तथा श्रम नियमावली, 2075 बमोजिम तयार गरिएको)', { bold: true, size: 19 })], {
      align: AlignmentType.CENTER,
      after: 25
    }),
    p([run(`करार नं.ः ${contractNo}  |  मितिः ${v(d.contract_date)}  |  स्थानः ${v(d.contract_place)}`, { bold: true, size: 19 })], {
      align: AlignmentType.CENTER,
      after: 100
    }),
    p(`आज मिति ${v(d.contract_date)} गते का दिन ${v(d.contract_place)} मा देहायका रोजगारदाता र श्रमिक/कर्मचारीबीच श्रम ऐन, 2074 बमोजिम सेवा शर्त, पारिश्रमिक, कामको समय तथा दायित्व निर्धारण गर्न यो रोजगार करारनामा गरिएको छः`, { after: 90 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell([p([run('प्रथम पक्ष (रोजगारदाता)', { bold: true })], { align: AlignmentType.CENTER, after: 0 })], { pct: 38, shade: GRAY_HEAD }),
            cell([
              p(`संस्था/कम्पनीः ${v(d.company_name_np)} | ठेगानाः ${v(d.company_address)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`दर्ता नं.ः ${v(d.company_reg_no)} | PAN: ${v(d.company_pan)} | प्रतिनिधिः ${v(d.company_rep_name)} (${v(d.company_rep_designation)})`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 62 })
          ]
        }),
        new TableRow({
          children: [
            cell([p([run('दोस्रो पक्ष (कर्मचारी)', { bold: true })], { align: AlignmentType.CENTER, after: 0 })], { pct: 38, shade: GRAY_HEAD }),
            cell([
              p(`नामः ${v(d.employee_name)} | बाबु/पतिको नामः ${v(d.employee_father_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`ठेगानाः ${v(d.employee_address)} | ना.प्र.नं.ः ${v(d.employee_citizenship_no)} | PAN: ${empPan} | फोनः ${v(d.employee_phone)}`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 62 })
          ]
        })
      ]
    }),
    p([run('करारका शर्त तथा व्यवस्थाहरूः', { bold: true, underline: true })], { align: AlignmentType.LEFT, before: 110, after: 55 }),
    p(`1. पद, कार्यविवरण र कार्यस्थलः दोस्रो पक्षले ${v(d.job_title)} पदमा रही ${v(d.work_location)} मा कार्य सम्पादन गर्नेछ । पद अनुसारको मुख्य जिम्मेवारीः ${v(d.duties_note)} ।`, { after: 55 }),
    p(`2. करार अवधि र परीक्षणकालः यो करार मिति ${v(joinDate)} देखि लागू हुनेछ (${v(d.employment_type)} — अवधिः ${contractDuration}) । सुरुको ${probationText} परीक्षणकाल रहनेछ ।`, { after: 55 }),
    p(`3. काम गर्ने समय र बिदाः दैनिक ${dailyHours} घण्टा (साप्ताहिक ${weeklyHours} घण्टा) काम गर्नुपर्नेछ । साप्ताहिक बिदा ${weeklyOff} रहनेछ र घरबिदा, बिरामी बिदा तथा सार्वजनिक बिदा श्रम ऐन, 2074 बमोजिम हुनेछ ।`, { after: 55 }),
    p(`4. पारिश्रमिक, भत्ता र सामाजिक सुरक्षाः मासिक आधारभूत तलब रु. ${v(d.basic_salary)}, भत्ता रु. ${v(d.allowances)} (जम्मा रु. ${v(d.gross_salary)}) प्रत्येक महिना भुक्तानी गरिनेछ । ${benefits} र आयकर कानून बमोजिम कट्टी हुनेछ ।`, { after: 55 }),
    p('5. आचरण, गोपनीयता र नन-कम्पिटः दोस्रो पक्षले कम्पनीको व्यावसायिक सूचना, ग्राहक विवरण र सफ्टवेयर/डाटा गोप्य राख्नेछ । अन्यत्र दोहोरो रोजगारी वा प्रतिस्पर्धी कार्य गर्न पाइने छैन ।', { after: 55 }),
    p(`6. करार अन्त्य र सूचना अवधिः राजीनामा दिन वा सेवा अन्त्य गर्न श्रम ऐन, 2074 को दफा 144 बमोजिम ${v(d.notice_days)} दिनको अग्रिम लिखित सूचना दिनुपर्नेछ ।`, { after: 55 }),
    p('7. विवाद समाधानः आपसी छलफलबाट विवाद समाधान नभए प्रचलित श्रम ऐन, 2074 तथा नेपाल कानून बमोजिम हुनेछ ।', { after: 110 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell([
              p([run('प्रथम पक्ष (रोजगारदाता) को सहीछापः', { bold: true })], { align: AlignmentType.LEFT, after: 150 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.company_rep_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`(${v(d.company_name_np)} - छाप)`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE }),
            cell([
              p([run('दोस्रो पक्ष (कर्मचारी) को सहीछापः', { bold: true })], { align: AlignmentType.LEFT, after: 150 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.employee_name)} | मितिः ${v(d.contract_date)}`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE })
          ]
        })
      ]
    }),
    p(`साक्षीहरूः (1) ${v(d.witness_1_name)} (${v(d.witness_1_addr)})   |   (2) ${v(d.witness_2_name)} (${v(d.witness_2_addr)})`, { before: 120, after: 0, align: AlignmentType.LEFT })
  ];

  /* ── PAGE 3: Joining KYC तथा गोपनीयता कबुलियतनामा (NDA) ─────── */
  const page3: Array<Paragraph | Table> = [
    ...letterhead(d, true),
    p([run('कर्मचारी व्यक्तिगत विवरण (Joining KYC) तथा गोपनीयता कबुलियतनामा (NDA)', { bold: true, underline: true, size: 22 })], {
      align: AlignmentType.CENTER,
      after: 100
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ children: [cell([p([run('कर्मचारीको पूरा नाम / जन्म मिति', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`${v(d.employee_name)} | जन्म मितिः ${v(d.employee_dob)}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('स्थायी तथा हालको ठेगाना', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`स्थायीः ${v(d.employee_address)} | हालः ${v(d.employee_temp_address, d.employee_address)}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('ना.प्र.नं. / PAN नं. / SSF नं.', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`ना.प्र.नं.ः ${v(d.employee_citizenship_no)} | PAN: ${empPan} | SSF: ${empSsf}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('बाबु/आमा तथा पति/पत्नीको नाम', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`बाबुः ${v(d.employee_father_name)} | अन्यः ${v(d.employee_spouse, '—')}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('शैक्षिक योग्यता तथा अनुभव', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`${v(d.employee_education)} | अनुभवः ${v(d.employee_experience)}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('बैंक खाता विवरण (तलब भुक्तानी)', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`बैंकः ${v(d.bank_name)} | खाता नं.ः ${v(d.bank_account_no)}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('आपतकालीन सम्पर्क व्यक्ति', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`${v(d.emergency_contact_name)} (${v(d.emergency_relation, '—')}) — फोनः ${v(d.emergency_phone)}`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] }),
        new TableRow({ children: [cell([p([run('कार्यभार सम्हालेको मिति र समय', { bold: true })], { align: AlignmentType.LEFT, after: 0 })], { pct: 40, shade: GRAY_HEAD }), cell([p(`मितिः ${v(joinDate)} | समयः बिहान 10:00 बजे`, { align: AlignmentType.LEFT, after: 0 })], { pct: 60 })] })
      ]
    }),
    p([run('गोपनीयता तथा आचारसंहिता कबुलियतनामा (Non-Disclosure & Code of Conduct):', { bold: true, underline: true })], {
      align: AlignmentType.LEFT,
      before: 120,
      after: 50
    }),
    p(`म ${v(d.employee_name)} यस ${v(d.company_name_np)} मा ${v(d.job_title)} पदमा कार्यरत रहँदा तथा सेवाबाट अलग भएपछि समेत कम्पनीको गोप्य सूचना, ग्राहक सूची, वित्तीय विवरण, पासवर्ड, सफ्टवेयर कोड तथा बौद्धिक सम्पत्ति तेस्रो पक्षलाई नदिने र दुरुपयोग नगर्ने कबुल गर्दछु । माथि उल्लिखित व्यक्तिगत विवरण सत्य र दुरुस्त छन्; झुटो ठहरे प्रचलित कानून बमोजिम सहुँला बुझाउँला भनी सहीछाप गरिदिएँ ।`, { after: 160 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell([
              p([run('कर्मचारीको सहीछाप (दायाँ/बायाँ औंठा छाप सहित):', { bold: true })], { align: AlignmentType.LEFT, after: 160 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.employee_name)} | मितिः ${v(joinDate)}`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE }),
            cell([
              p([run('प्रमाणित गर्ने (HR / प्रशासन प्रमुख):', { bold: true })], { align: AlignmentType.LEFT, after: 160 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.company_rep_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`(${v(d.company_name_np)} - छाप)`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE })
          ]
        })
      ]
    })
  ];

  /* ── PAGE 4: Confirmation Letter + Experience & Relieving ───── */
  const page4: Array<Paragraph | Table> = [
    ...letterhead(d, true),
    p([run('खण्ड (क): परीक्षणकाल सम्पन्न / सेवा निरन्तरता पत्र (Confirmation Letter)', { bold: true, underline: true, size: 21 })], {
      align: AlignmentType.CENTER,
      after: 80
    }),
    p(`मिति ${confirmDate} — श्री ${v(d.employee_name)} (${v(d.job_title)}, ${v(d.department)}) ले मिति ${v(joinDate)} देखि ${probationText} को परीक्षणकाल सन्तोषजनक रूपमा सम्पन्न गर्नुभएकोले मिति ${confirmDate} देखि लागू हुने गरी सेवा निरन्तरता (Confirmation) प्रदान गरिएको व्यहोरा जानकारी गराइन्छ । करारका अन्य शर्त तथा सुविधा यथावत् रहनेछन् ।`, { after: 130 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell([
              p([run('बुझिलिने कर्मचारीः', { bold: true })], { align: AlignmentType.LEFT, after: 130 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.employee_name)}`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE }),
            cell([
              p([run('अधिकृत हस्ताक्षरकर्ताः', { bold: true })], { align: AlignmentType.LEFT, after: 130 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.company_rep_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`(${v(d.company_rep_designation)})`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE })
          ]
        })
      ]
    }),
    p('', { after: 100, bottomBorder: { style: BorderStyle.SINGLE, size: 6, color: BLACK, space: 4 } }),
    p([run('खण्ड (ख): अनुभव तथा कार्यमुक्ति प्रमाणपत्र (Experience & Relieving Letter)', { bold: true, underline: true, size: 21 })], {
      align: AlignmentType.CENTER,
      before: 110,
      after: 30
    }),
    p('विषयः अनुभव तथा कार्यमुक्ति प्रमाणपत्र ।', { align: AlignmentType.CENTER, after: 80 }),
    p(`प्रमाणित गरिन्छ कि श्री ${v(d.employee_name)} (ठेगानाः ${v(d.employee_address)}, ना.प्र.नं.ः ${v(d.employee_citizenship_no)}) यस ${v(d.company_name_np)} मा मिति ${v(joinDate)} देखि मिति ${relievingDate} सम्म ${v(d.job_title)} पदमा कार्यरत रहनुभएको थियो । कार्यरत रहँदा उहाँको कार्यसम्पादन, इमान्दारिता र आचरण ${conductRemark} रहेको र कम्पनीसँगको सम्पूर्ण हिसाब तथा जिन्सी सामान फर्स्यौट भइसकेकोले यो अनुभव तथा कार्यमुक्ति प्रमाणपत्र प्रदान गरिएको छ । उहाँको उज्ज्वल भविष्यको कामना गर्दछौं ।`, { after: 150 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell([p([run('(कम्पनीको छाप)', { bold: true })], { align: AlignmentType.LEFT, before: 100, after: 0 })], { pct: 50, borders: ALL_NONE }),
            cell([
              p([run('प्रमाणित गर्ने,', { bold: true })], { align: AlignmentType.LEFT, after: 140 }),
              p('........................................', { align: AlignmentType.LEFT, after: 15 }),
              p(`नामः ${v(d.company_rep_name)}`, { align: AlignmentType.LEFT, after: 15 }),
              p(`पदः ${v(d.company_rep_designation)} | मितिः ${relievingDate}`, { align: AlignmentType.LEFT, after: 0 })
            ], { pct: 50, borders: ALL_NONE })
          ]
        })
      ]
    })
  ];

  /* ── PAGES 5–6: Navy #1E3A8A Employment Service Contract ────── */
  const banner = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY },
            borders: { top: { style: BorderStyle.NONE, size: 0, color: NAVY }, bottom: { style: BorderStyle.NONE, size: 0, color: NAVY }, left: { style: BorderStyle.NONE, size: 0, color: NAVY }, right: { style: BorderStyle.NONE, size: 0, color: NAVY } },
            margins: { top: 180, bottom: 180, left: 220, right: 220 },
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [run('रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र', { bold: true, size: 28, color: 'FFFFFF' })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [run('(श्रम ऐन, २०७४ तथा प्रचलित नेपाल कानून बमोजिम)', { italic: true, size: 20, color: 'E2E8F0' })] })
            ]
          })
        ]
      })
    ]
  });

  const partiesTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cell([p([run('पहिलो पक्ष (रोजगारदाता / कम्पनी)', { bold: true, color: NAVY })], { align: AlignmentType.LEFT, after: 0 })], { pct: 34, shade: SOFT_BLUE, borders: ALL_SLATE }),
          cell([
            p(`कम्पनीको नाम : ${v(d.company_name_np)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`दर्ता नं. : ${v(d.company_reg_no)}  |  प्यान/भ्याट नं. : ${v(d.company_pan)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`ठेगाना : ${v(d.company_address)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`प्रतिनिधि : ${v(d.company_rep_name)} (${v(d.company_rep_designation)})`, { align: AlignmentType.LEFT, after: 0 })
          ], { pct: 66, borders: ALL_SLATE })
        ]
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell([p([run('दोस्रो पक्ष (कर्मचारी)', { bold: true, color: NAVY })], { align: AlignmentType.LEFT, after: 0 })], { pct: 34, shade: SOFT_BLUE, borders: ALL_SLATE }),
          cell([
            p(`पूरा नाम, थर : ${v(d.employee_name)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`बाबु/बाजेको नाम : ${v(d.employee_father_name)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`नागरिकता नं. र जिल्ला : ${v(d.employee_citizenship_no)} (${v(d.employee_citizenship_district)})`, { align: AlignmentType.LEFT, after: 20 }),
            p(`ठेगाना : ${v(d.employee_address)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`सम्पर्क फोन / इमेल : ${v(d.employee_phone)} / ${v(d.employee_email)}`, { align: AlignmentType.LEFT, after: 0 })
          ], { pct: 66, borders: ALL_SLATE })
        ]
      })
    ]
  });

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          cell([p([run('पहिलो पक्ष (कम्पनी / रोजगारदाताको तर्फबाट)', { bold: true, color: NAVY })], { align: AlignmentType.CENTER, after: 0 })], { pct: 50, shade: SOFT_BLUE, borders: ALL_SLATE }),
          cell([p([run('दोस्रो पक्ष (कर्मचारी)', { bold: true, color: NAVY })], { align: AlignmentType.CENTER, after: 0 })], { pct: 50, shade: SOFT_BLUE, borders: ALL_SLATE })
        ]
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell([
            p(`नाम : ${v(d.company_rep_name)}`, { align: AlignmentType.LEFT, after: 25 }),
            p(`पद : ${v(d.company_rep_designation)}`, { align: AlignmentType.LEFT, after: 25 }),
            p('दस्तखत : ............................', { align: AlignmentType.LEFT, after: 25 }),
            p('कम्पनीको छाप :', { align: AlignmentType.LEFT, after: 0 })
          ], { pct: 50, borders: ALL_SLATE }),
          cell([
            p(`नाम : ${v(d.employee_name)}`, { align: AlignmentType.LEFT, after: 25 }),
            p(`पद : ${v(d.job_title)}`, { align: AlignmentType.LEFT, after: 25 }),
            p('दस्तखत : ............................', { align: AlignmentType.LEFT, after: 25 }),
            p(`मिति : ${v(d.contract_date)}`, { align: AlignmentType.LEFT, after: 0 })
          ], { pct: 50, borders: ALL_SLATE })
        ]
      })
    ]
  });

  const witnessTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cell([
            p(`1. नाम, थर : ${v(d.witness_1_name)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`ठेगाना : ${v(d.witness_1_addr)}`, { align: AlignmentType.LEFT, after: 20 }),
            p('दस्तखत : ............................', { align: AlignmentType.LEFT, after: 0 })
          ], { pct: 50, borders: ALL_SLATE }),
          cell([
            p(`2. नाम, थर : ${v(d.witness_2_name)}`, { align: AlignmentType.LEFT, after: 20 }),
            p(`ठेगाना : ${v(d.witness_2_addr)}`, { align: AlignmentType.LEFT, after: 20 }),
            p('दस्तखत : ............................', { align: AlignmentType.LEFT, after: 0 })
          ], { pct: 50, borders: ALL_SLATE })
        ]
      })
    ]
  });

  const page5and6: Array<Paragraph | Table> = [
    p('', { pageBreakBefore: true, after: 0 }),
    banner,
    p([
      run('मिति : ', { bold: true }), run(v(d.contract_date)),
      run('   |   ', { color: '64748B' }),
      run('स्थान : ', { bold: true }), run(v(d.contract_place))
    ], { align: AlignmentType.RIGHT, before: 120, after: 60 }),
    sectionLabelNavy('पक्षहरूको विवरण'),
    partiesTable,
    p(`माथि उल्लिखित पहिलो पक्ष (${v(d.company_name_np)}), यसपछि "कम्पनी" भनिने) र दोस्रो पक्ष (${v(d.employee_name)}, यसपछि "कर्मचारी" भनिने) बीच आपसी सहमति तथा श्रम ऐन, २०७४ र श्रम नियमावली, २०७५ को अधीनमा रही देहायका सेवा शर्तहरूमा यो सम्झौता गरिएको छ :`, { before: 110, after: 80 }),
    clauseNavy('1', 'पद, विभाग र कार्यस्थल', `कर्मचारीलाई ${v(d.department)} विभाग अन्तर्गत ${v(d.job_title)} पदमा नियुक्त गरिएको छ । रोजगारीको प्रकृति ${v(d.employment_type)} हुनेछ । कर्मचारीको मुख्य कार्यस्थल ${v(d.work_location)} रहनेछ; तर कम्पनीको आवश्यकता अनुसार नेपालभित्र वा प्रचलित कानून बमोजिम अन्य शाखा/स्थानमा सरुवा वा काजमा खटाउन सकिनेछ ।`),
    clauseNavy('2', 'नियुक्ति मिति र परीक्षणकाल', `यो सम्झौता मिति ${v(d.start_date)} देखि लागू हुनेछ । कर्मचारीको नियुक्ति ${v(d.probation_months)} महिनाको परीक्षणकालको अधीनमा रहनेछ । परीक्षणकालमा कार्यसम्पादन सन्तोषजनक नभएमा कम्पनीले सूचना दिई सेवा समाप्त गर्न सक्नेछ । परीक्षणकाल सफलतापूर्वक पूरा भएपछि सेवा स्थायी/नियमित मानिनेछ ।`),
    clauseNavy('3', 'कामको समय, हाजिरी र अतिरिक्त समय (ओभरटाइम)', `कर्मचारीको नियमित कामको समय ${v(d.working_hours)} हुनेछ । कम्पनीको हाजिरी प्रणाली अनुसार समयमै उपस्थित हुनु पर्नेछ । तोकिएको समयभन्दा बढी काम गर्नु परेमा श्रम ऐन, २०७४ बमोजिम अतिरिक्त समयको पारिश्रमिक वा सट्टा बिदा प्रदान गरिनेछ ।`),
    clauseNavy('4', 'पारिश्रमिक, भत्ता र भुक्तानी', `कर्मचारीको मासिक आधारभूत पारिश्रमिक ${v(d.basic_salary)}, भत्ता/सुविधा ${v(d.allowances)} गरी जम्मा मासिक पारिश्रमिक ${v(d.gross_salary)} हुनेछ । पारिश्रमिक ${v(d.pay_day)} कर्मचारीको बैंक खातामा जम्मा गरिनेछ । प्रचलित कानून बमोजिम लाग्ने आयकर, सामाजिक सुरक्षा कोष (SSF) वा अन्य कट्टाहरू नियमानुसार कट्टा गरिनेछन् ।`),
    clauseNavy('5', 'बिदा तथा अन्य सुविधा', 'कर्मचारीले श्रम ऐन, २०७४ तथा कम्पनीको कर्मचारी विनियमावली बमोजिम घर बिदा, बिरामी बिदा, प्रसूति/पितृत्व बिदा, किरिया बिदा र सार्वजनिक बिदाहरू पाउनेछन् । चाडपर्व खर्च, सञ्चय कोष/सामाजिक सुरक्षा योजना तथा उपदान सम्बन्धी व्यवस्था प्रचलित कानून बमोजिम लागू हुनेछ ।'),
    clauseNavy('6', 'काम, कर्तव्य र जिम्मेवारी', `कर्मचारीले आफ्नो पदको विवरण, कम्पनीको नीति, निर्देशन तथा कार्यविवरण बमोजिम इमान्दारी, निष्ठा र व्यावसायिक दक्षताका साथ काम गर्नु पर्नेछ । कम्पनीको हित विपरीत हुने कुनै पनि कार्य गर्न पाइने छैन । विवरण : ${v(d.duties_note)}`),
    clauseNavy('7', 'गोपनीयता तथा बौद्धिक सम्पत्ति', 'सेवा अवधिमा वा सेवा समाप्त भएपछि समेत कर्मचारीले कम्पनीका व्यापारिक रहस्य, ग्राहक/सेवाग्राही विवरण, वित्तीय तथ्याङ्क, सफ्टवेयर, कागजात र गोप्य सूचना तेस्रो पक्षलाई दिन वा दुरुपयोग गर्न पाउने छैनन् । सेवा अवधिमा कर्मचारीले तयार पारेका प्रतिवेदन, दस्तावेज, डिजाइन वा प्रणालीको सर्वाधिकार कम्पनीमा रहनेछ ।'),
    clauseNavy('8', 'स्वार्थको द्वन्द्व र अन्य रोजगारी', 'कम्पनीको पूर्व लिखित स्वीकृति बिना कर्मचारीले प्रत्यक्ष वा अप्रत्यक्ष रूपमा प्रतिस्पर्धी संस्थामा काम गर्न, लगानी गर्न वा अन्य रोजगारी/पेशा व्यवसाय गर्न पाउने छैनन् ।'),
    clauseNavy('9', 'अनुशासन र आचारसंहिता', 'कर्मचारीले कम्पनीको आचारसंहिता, सूचना प्रविधि सुरक्षा नीति तथा अनुशासन पूर्ण रूपमा पालना गर्नु पर्नेछ । अनुशासन उल्लङ्घन भएमा प्रचलित कानून बमोजिम नसिहत, तलब रोक्का, निलम्बन वा सेवाबाट हटाउने कारबाही हुन सक्नेछ ।'),
    clauseNavy('10', 'सम्झौता अन्त्य र पूर्व सूचना', `कुनै पक्षले यो सम्झौता अन्त्य गर्न चाहेमा कम्तीमा ${v(d.notice_days)} दिनको लिखित पूर्व सूचना दिनु पर्नेछ । सूचना अवधि नदिएमा सो अवधिको पारिश्रमिक बराबरको रकम भुक्तानी वा कट्टा गर्न सकिनेछ । तर गम्भीर कसूर वा कानून विपरीतको कार्य प्रमाणित भएमा पूर्व सूचना बिना नै सेवा समाप्त गर्न सकिनेछ ।`),
    clauseNavy('11', 'विवाद समाधान र लागू हुने कानून', 'यो सम्झौताको व्याख्या वा कार्यान्वयनमा कुनै विवाद उत्पन्न भएमा आपसी छलफलबाट समाधान गरिनेछ । समाधान नभएमा श्रम ऐन, २०७४, श्रम नियमावली, २०७५ तथा प्रचलित नेपाल कानून बमोजिम हुनेछ ।'),
    clauseNavy('12', 'संशोधन र पूर्ण सम्झौता', 'यो सम्झौतामा कुनै संशोधन वा थपघट गर्नु परेमा दुवै पक्षको लिखित सहमति आवश्यक हुनेछ । यस सम्झौतामा उल्लेख नभएका विषयमा कम्पनीको विनियमावली र प्रचलित कानून लागू हुनेछ ।'),
    p('हामी दुवै पक्षले माथि उल्लिखित शर्तहरू राम्ररी पढी, बुझी र स्वीकार गरी साक्षीहरूको रोहबरमा यो सम्झौतापत्रमा सहीछाप गरेका छौं ।', { before: 110, after: 90 }),
    sigTable,
    sectionLabelNavy('साक्षीहरू :'),
    witnessTable
  ];

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: 20, color: '111827' }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 820, bottom: 820, left: 960, right: 960 }
          }
        },
        children: [...page1, ...page2, ...page3, ...page4, ...page5and6]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}
