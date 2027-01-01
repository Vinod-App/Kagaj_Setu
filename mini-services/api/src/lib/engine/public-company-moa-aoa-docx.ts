/* ═══════════════════════════════════════════════════════════════
   Public Company MOA & AOA (प्रवन्धपत्र / नियमावली) — Kalimati .docx
   generator.

   Strictly matches Public_Limited_Company_Full_Template.docx /
   Public_Limited_Company_Full_Pack.docx (Companies Act 2063
   Schedule-15 AOA, Schedule-11 MOA, Schedule-1 Application).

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

export interface PublicCompanyFounder {
  name: string;
  addr: string;
  phone: string;
  email: string;
  father: string;
  id: string;
  shares: string;
  witness_name: string;
  witness_addr: string;
  witness_id: string;
}

export interface PublicCompanyPayload {
  // Step 1 — Identity & Office
  company_name_np: string;
  company_name_en: string;
  district: string;
  muni_ward: string;
  nature_of_business: string;
  ocr_address: string;
  app_date: string;
  draft_bs: string;

  // Step 2 — Capital Structure, Shares & Debentures
  authorized_capital: string;
  share_par_value: string;
  auth_ordinary_shares: string;
  auth_preference_shares: string;
  issued_capital: string;
  issued_ordinary_shares: string;
  issued_preference_shares: string;
  paid_up_capital: string;
  public_ordinary_pct: string;
  public_preference_pct: string;
  share_class_a: string;
  share_class_b: string;
  rule_8_variation: string;
  pref_share_details: string;
  min_founder_shares: string;
  share_cert_signers: string;
  buyback_details: string;
  debenture_details: string;
  inspection_notice_days: string;
  restrict_a: string;
  restrict_b: string;
  restrict_c: string;

  // Step 3 — Objectives, General Meetings & Quorum
  obj_a: string;
  obj_b: string;
  obj_c: string;
  obj_d: string;
  moa_12_extra: string;
  agm_first_months: string;
  agm_next_months: string;
  agm_notice_days: string;
  egm_notice_days: string;
  adjourned_agm_days: string;
  adjourned_pub_days: string;
  rule_20_other: string;
  rule_21_special: string;
  quorum_pct: string;
  quorum_count: string;

  // Step 4 — Board of Directors, Audit & Fees
  board_total_count: string;
  board_independent_count: string;
  board_tenure_years: string;
  min_director_shares: string;
  board_members: string[];
  rule_30_reappoint: string;
  rule_31_special: string;
  rule_33_duties: string;
  rule_37_caller: string;
  rule_41_audit_comm: string;
  copy_fee_doc: string;
  copy_fee_agm: string;
  copy_fee_board: string;
  copy_fee_share_cert: string;
  copy_fee_reg: string;
  rule_49_special_biz: string;
  rule_50_other: string;

  // Step 5 — Founders & Witnesses
  founders: PublicCompanyFounder[];
}

export const DEFAULT_PUBLIC_COMPANY_VALUES = {
  ocr_address: 'त्रिपुरेश्वर, काठमाडौं',
  share_par_value: '१००',
  agm_first_months: '१२',
  agm_next_months: '६',
  agm_notice_days: '२१',
  egm_notice_days: '१५',
  adjourned_agm_days: '७',
  adjourned_pub_days: '७',
  quorum_pct: '५१',
  quorum_count: '३',
  board_total_count: '७',
  board_independent_count: '१',
  board_tenure_years: '४',
  min_founder_shares: '१००',
  min_director_shares: '१००',
  inspection_notice_days: '७',
  copy_fee_doc: '५००',
  copy_fee_agm: '५०',
  copy_fee_board: '५०',
  copy_fee_share_cert: '१००',
  copy_fee_reg: '५०'
};

const NEPALI_KHA = ['क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ', 'ट', 'ठ'];

function v(val: string | undefined | null, fallback = '............'): string {
  const s = (val ?? '').trim();
  return s.length > 0 ? s : fallback;
}

function r(text: string, opts: { bold?: boolean; size?: number; underline?: boolean } = {}): TextRun {
  return new TextRun({
    text,
    bold: opts.bold ?? false,
    size: opts.size ?? 21, // 10.5pt
    underline: opts.underline ? {} : undefined,
    font: {
      ascii: FONT,
      hAnsi: FONT,
      cs: FONT,
      eastAsia: FONT
    }
  });
}

function p(
  runs: TextRun[] | string,
  opts: {
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    spaceBefore?: number;
    spaceAfter?: number;
    pageBreakBefore?: boolean;
    bold?: boolean;
    size?: number;
    underline?: boolean;
  } = {}
): Paragraph {
  const children = typeof runs === 'string' ? [r(runs, { bold: opts.bold, size: opts.size, underline: opts.underline })] : runs;
  return new Paragraph({
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    spacing: {
      before: opts.spaceBefore ?? 0,
      after: opts.spaceAfter ?? 90,
      line: 276
    },
    children
  });
}

function centerTitle(text: string, opts: { bold?: boolean; size?: number; spaceAfter?: number; pageBreakBefore?: boolean; underline?: boolean } = {}): Paragraph {
  return p(text, {
    align: AlignmentType.CENTER,
    bold: opts.bold ?? true,
    size: opts.size ?? 22,
    spaceAfter: opts.spaceAfter ?? 60,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    underline: opts.underline ?? false
  });
}

function chapterHeading(text: string): Paragraph {
  return p(text, {
    align: AlignmentType.CENTER,
    bold: true,
    size: 22,
    spaceBefore: 140,
    spaceAfter: 90
  });
}

function clause(num: string, title: string, body: string): Paragraph {
  return p([r(`${num}. ${title} : `, { bold: true }), r(body)], {
    align: AlignmentType.JUSTIFIED,
    spaceAfter: 80
  });
}

const BORDER_LINE = {
  style: BorderStyle.SINGLE,
  size: 6,
  color: '000000'
};

const ALL_BORDERS = {
  top: BORDER_LINE,
  bottom: BORDER_LINE,
  left: BORDER_LINE,
  right: BORDER_LINE
};

function cell(
  paragraphs: Paragraph[],
  opts: { pct?: number; shade?: string; alignTop?: boolean } = {}
): TableCell {
  return new TableCell({
    width: opts.pct ? { size: opts.pct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.shade ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shade } : undefined,
    borders: ALL_BORDERS,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: paragraphs
  });
}

function buildFoundersTable(founders: PublicCompanyFounder[]): Table {
  const safeFounders: PublicCompanyFounder[] = founders.length > 0 ? founders : [
    { name: '', addr: '', phone: '', email: '', father: '', id: '', shares: '', witness_name: '', witness_addr: '', witness_id: '' }
  ];

  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      cell([p('संस्थापकको नाम, ठेगाना र सहिछाप', { bold: true, align: AlignmentType.CENTER, spaceAfter: 0, size: 19 })], { pct: 25, shade: 'F0F0F0' }),
      cell([p('बाबु/पतिको नाम', { bold: true, align: AlignmentType.CENTER, spaceAfter: 0, size: 19 })], { pct: 13, shade: 'F0F0F0' }),
      cell([p('नागरिकता नं. र जिल्ला / विदेशी भए राहदानी नं.', { bold: true, align: AlignmentType.CENTER, spaceAfter: 0, size: 19 })], { pct: 16, shade: 'F0F0F0' }),
      cell([p('लिन कबुल गरेको शेयर संख्या', { bold: true, align: AlignmentType.CENTER, spaceAfter: 0, size: 19 })], { pct: 12, shade: 'F0F0F0' }),
      cell([p('साक्षीको नाम, थर, ठेगाना र सहिछाप', { bold: true, align: AlignmentType.CENTER, spaceAfter: 0, size: 19 })], { pct: 21, shade: 'F0F0F0' }),
      cell([p('साक्षीको नागरिकता नं. र जिल्ला', { bold: true, align: AlignmentType.CENTER, spaceAfter: 0, size: 19 })], { pct: 13, shade: 'F0F0F0' })
    ]
  });

  const rows = safeFounders.map((f) => new TableRow({
    cantSplit: true,
    children: [
      cell([
        p('द. ...............', { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p(`नाम : ${v(f.name)}`, { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p(`ठेगाना : ${v(f.addr)}`, { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p(`फोन/फ्याक्स : ${v(f.phone)}`, { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p(`इमेल/पो.ब.नं. : ${v(f.email)}`, { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p('बा. .... दा. ....', { size: 18, spaceAfter: 0, align: AlignmentType.LEFT })
      ], { pct: 25 }),
      cell([p(v(f.father), { size: 18, align: AlignmentType.CENTER, spaceAfter: 0 })], { pct: 13 }),
      cell([p(v(f.id), { size: 18, align: AlignmentType.CENTER, spaceAfter: 0 })], { pct: 16 }),
      cell([p(v(f.shares), { size: 18, align: AlignmentType.CENTER, spaceAfter: 0 })], { pct: 12 }),
      cell([
        p('द. ...............', { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p(`नाम : ${v(f.witness_name)}`, { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p(`ठेगाना : ${v(f.witness_addr)}`, { size: 18, spaceAfter: 20, align: AlignmentType.LEFT }),
        p('बा. .... दा. ....', { size: 18, spaceAfter: 0, align: AlignmentType.LEFT })
      ], { pct: 21 }),
      cell([p(v(f.witness_id), { size: 18, align: AlignmentType.CENTER, spaceAfter: 0 })], { pct: 13 })
    ]
  }));

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...rows]
  });
}

function buildApplicantsGrid(founders: PublicCompanyFounder[]): Table {
  const safeFounders: PublicCompanyFounder[] = founders.length > 0 ? founders : [
    { name: '', addr: '', phone: '', email: '', father: '', id: '', shares: '', witness_name: '', witness_addr: '', witness_id: '' }
  ];

  const rows: TableRow[] = [];
  for (let i = 0; i < safeFounders.length; i += 2) {
    const left = safeFounders[i];
    const right = safeFounders[i + 1];

    const makeBox = (f: PublicCompanyFounder | undefined, idx: number): TableCell => {
      if (!f) {
        return cell([p('', { spaceAfter: 0 })], { pct: 50 });
      }
      return cell([
        p(`${idx}. दस्तखत : ........................`, { size: 19, spaceAfter: 30, align: AlignmentType.LEFT }),
        p(`नाम, थर : ${v(f.name)}`, { size: 19, spaceAfter: 25, align: AlignmentType.LEFT }),
        p(`स्थायी/हाल ठेगाना : ${v(f.addr)}`, { size: 19, spaceAfter: 25, align: AlignmentType.LEFT }),
        p(`टेलिफोन/मोबाइल : ${v(f.phone)}`, { size: 19, spaceAfter: 25, align: AlignmentType.LEFT }),
        p(`फ्याक्स/पो.ब.नं./इमेल : ${v(f.email)}`, { size: 19, spaceAfter: 0, align: AlignmentType.LEFT })
      ], { pct: 50 });
    };

    rows.push(new TableRow({
      cantSplit: true,
      children: [makeBox(left, i + 1), makeBox(right, i + 2)]
    }));
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows
  });
}

export function publicCompanyMoaAoaFileName(companyNameEn?: string): string {
  const slug = (companyNameEn || 'public-company')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'public-company';
  return `${slug}-public-company-moa-aoa.docx`;
}

export async function buildPublicCompanyMoaAoaDocx(payload: PublicCompanyPayload): Promise<Uint8Array> {
  const boardList = (payload.board_members ?? [])
    .map((m) => m.trim())
    .filter(Boolean);
  const boardText = (boardList.length > 0 ? boardList : ['', '', '', ''])
    .map((m, idx) => `(${NEPALI_KHA[idx] ?? String(idx + 1)}) ${v(m)}`)
    .join(' ');

  const children: Array<Paragraph | Table> = [
    /* ════════════════════════════════════════════════════════════
       PART 1 — अनुसूची-15 (दफा 20 को उपदफा (4) सँग सम्बन्धित)
       पब्लिक लिमिटेड कम्पनीको नियमावली (Rules 1–53)
       ════════════════════════════════════════════════════════════ */
    centerTitle('अनुसूची-15', { size: 22, spaceAfter: 20 }),
    centerTitle('(दफा 20 को उपदफा (4) सँग सम्बन्धित)', { size: 21, spaceAfter: 20 }),
    centerTitle('पब्लिक लिमिटेड कम्पनीको नियमावलीको ढाँचा', { bold: false, size: 21, spaceAfter: 20 }),
    centerTitle('कम्पनी ऐन, 2063 अन्तर्गत संस्थापित', { bold: false, size: 21, spaceAfter: 60 }),
    centerTitle(`${v(payload.company_name_np)} पब्लिक लिमिटेड कम्पनीको नियमावली`, { size: 26, spaceAfter: 140 }),

    chapterHeading('परिच्छेद - 1 : प्रारम्भिक'),
    clause('1', 'कम्पनीको नाम', `यस कम्पनीको नाम ${v(payload.company_name_np)} हुनेछ । जसलाई अंग्रेजीमा ${v(payload.company_name_en)} भनिनेछ ।`),
    clause('2', 'कम्पनीको रजिष्टर्ड कार्यालय', `यस कम्पनीको रजिष्टर्ड कार्यालय ${v(payload.district)} जिल्ला ${v(payload.muni_ward)} मा रहनेछ ।`),
    clause('3', 'परिभाषा', `विषय वा प्रसङ्गले अर्को अर्थ नलागेमा यस नियमावलीमा; (क) "ऐन" भन्नाले कम्पनी ऐन, 2063 सम्झनु पर्छ । (ख) "कार्यालय" भन्नाले कम्पनी रजिष्ट्रारको कार्यालय सम्झनु पर्छ । (ग) "कम्पनी" भन्नाले ${v(payload.company_name_np)} लिमिटेड सम्झनु पर्छ । (घ) "पदाधिकारी" भन्नाले कम्पनीको सञ्चालक, कार्यकारी प्रमुख, प्रबन्धक, कम्पनी सचिव, लिक्वीडेटर वा विभागीय जिम्मेवारी लिने कुनै कर्मचारी समेत सम्झनु पर्छ । (ङ) "सभा" भन्नाले कम्पनीको साधारण सभा सम्झनु पर्छ । (आवश्यकतानुसार क्रम संख्या बढाई परिभाषा गर्नु पर्ने शब्दहरूको परिभाषा गर्ने)`),
    clause('4', 'कम्पनीको उद्देश्य', `कम्पनीको उद्देश्य प्रबन्धपत्रको दफा 4 मा उल्लेख भए बमोजिम हुनेछ ।`),

    chapterHeading('परिच्छेद - 2 : शेयर पूँजी तथा ऋण'),
    clause('5', 'शेयरको अंकित मूल्य', `यस कम्पनीको शेयरको अंकित मूल्य रु. ${v(payload.share_par_value, '१००')} हुनेछ ।`),
    clause('6', 'शेयरमा लियन रहने कुरा', `शेयरधनीहरूले कम्पनीलाई तिर्न बाँकी रहेको शेयर वापतको रकम वा कम्पनीलाई कानून बमोजिम बुझाउनु पर्ने बाँकी रकम बापत निजहरुका नाममा दर्ता भएको शेयर र सो बापत बाँडिने लाभांशमा कम्पनीको लियन वा दावी रहनेछ ।`),
    clause('7', 'विभिन्न वर्गका शेयरहरु जारी गर्ने भए त्यस्ता शेयरको वर्ग, त्यसमा निहित शेयरधनीको हक, अधिकार तथा बन्देजहरु', `(क) ${v(payload.share_class_a)} (ख) ${v(payload.share_class_b)} (आवश्यकतानुसार क्रम संख्या बढाई खुलाउने)`),
    clause('8', 'नियम 7 बमोजिम जारी भएको शेयर खरिद गर्ने शेयरधनीको अधिकारमा हेरफेर गर्दा सम्बन्धित वर्गका शेयरधनीहरुको स्वीकृति चाहिने वा नचाहिने हो सो कुरा खुलाउने', v(payload.rule_8_variation)),
    clause('9', 'अग्राधिकार शेयर', `अग्राधिकार शेयर जारी गर्ने भए सो सम्बन्धमा देहायका कुरा खुलाउने :- (क) साधारण शेयर भन्दा अगाडि लाभांश प्राप्त गर्ने कुरा, (ख) अग्राधिकार शेयरधनीले कति प्रतिशत लाभांश प्राप्त गर्ने हो सो कुरा, (ग) प्रत्येक वर्ष मुनाफा जोडिंदै जाने (क्यूमूलेटिभ) हो वा मुनाफा भएको वर्ष मात्र मुनाफा (नन् क्यूमूलेटिभ) वितरण हुने हो सो कुरा, (घ) कम्पनी खारेज भएको अवस्थामा शेयरको रकम फिर्ता गर्दा अग्राधिकार दिने वा नदिने हो सो कुरा, (ङ) मताधिकार हुने वा नहुने र मताधिकार हुने भए अग्राधिकार शेयरको विषयमा मात्र वा अन्य विषयमा पनि हुने हो सो कुरा, (च) खण्ड (ङ) बमोजिम अन्य कुरामा पनि मताधिकार हुने भए कुन अनुपातमा मताधिकार हुने हो सो कुरा, (छ) साधारण शेयरमा परिवर्तन हुन सक्ने वा नसक्ने हो सो कुरा, (ज) अग्राधिकार शेयर रकम निश्चित अवधिपछि फिर्ता गर्न सकिने (रिडिमेवल) वा फिर्ता गर्न नसकिने (इरिडिमेवल) के हुने हो सो कुरा, (झ) अग्राधिकार शेयर फिर्ता गर्दा प्रिमियम सहित वा प्रिमियम बिना फिर्ता हुने हो सो कुरा, (ञ) अन्य आवश्यक कुनै कुरा भए सो कुरा खुलाउने । विवरण : ${v(payload.pref_share_details)}`),
    clause('10', 'संस्थापकले लिनु पर्ने शेयर', `कम्पनीको संस्थापक हुन ${v(payload.min_founder_shares, '१००')} कित्ता शेयर लिएको हुनु पर्नेछ ।`),
    clause('11', 'शेयर वापतको रकमको भुक्तानीको माग तथा शेयर जफत सम्बन्धी व्यवस्था', `कम्पनीले आवश्यकतानुसार शेयर वापतको रकमको भुक्तानी माग गर्नेछ । शेयर वापतको रकमको भुक्तानी तथा शेयर जफत सम्बन्धी अन्य कुरा ऐन बमोजिम हुनेछ ।`),
    clause('12', 'शेयर बिक्री वा धितोबन्धक सम्बन्धी व्यवस्था', `(1) कम्पनीको शेयर चल सम्पत्ति सरह अर्को व्यक्तिलाई बिक्री गर्न वा धितोबन्धक राख्न सक्नेछ । (2) शेयर बिक्री वा धितोबन्धक र दाखिल खारेज सम्बन्धी व्यवस्था ऐन बमोजिम हुनेछ ।`),
    clause('13', 'शेयरको प्रमाण पत्र', `कम्पनीले जारी गर्ने शेयरको प्रमाणपत्रमा सञ्चालक वा कम्पनीको कार्यकारी प्रमुख वा कम्पनी सचिवमध्ये को को दुई जनाले दस्तखत गर्ने हो सो कुरा खुलाउने : ${v(payload.share_cert_signers)}`),
    clause('14', 'शेयर पूँजी हेरफेर गर्ने कुरा', `साधारण सभाबाट प्रस्ताव पारित गरी साधारण सभाको निर्णयबाट ऐन बमोजिम कम्पनीको शेयर पूँजी हेरफेर गर्न सकिनेछ ।`),
    clause('15', 'आफ्नो शेयर आफैले खरिद गर्ने सम्बन्धी व्यवस्था', `(1) कम्पनीले आफ्नो शेयर आफैं खरिद गर्ने भए सो कुरा खुलाउने । (2) आफ्नो शेयर आफै खरिद गर्नसक्ने भए कति प्रतिशतसम्म खरिद गर्न सक्ने हो सो कुरा खुलाउने । (3) आफ्नो शेयर आफै खरिद गर्न कुनै अन्य शर्त पूरा गर्नु पर्ने भए सो कुरा खुलाउने । विवरण : ${v(payload.buyback_details)}`),
    clause('16', 'ऋण वा डिबेञ्चर सम्बन्धी व्यवस्था', `(1) कम्पनीले ऋण वा डिबेञ्चर उठाउने भए सो कुरा खुलाउने । (2) जारी पूँजी पूर्ण रुपमा चुक्ता नभएसम्म कम्पनीले डिबेञ्चर उठाउन सक्ने छैन । (3) कम्पनीले जारी गरेको डिबेञ्चर शेयरमा परिणत हुन सक्ने वा नसक्ने हो सो कुरा खुलाउने । (4) उपनियम (3) बमोजिम डिबेञ्चर शेयरमा परिणत गर्नु पर्दा त्यस सम्बन्धी कुनै शर्त भएमा सो कुरा खुलाउने । (5) कम्पनीको डिबेञ्चर अन्य चल सम्पत्ति सरह धितो बन्धक राख्न सकिनेछ । (6) ऋण वा डिबेञ्चर सम्बन्धी अन्य कुरा ऐनमा व्यवस्था भए बमोजिम हुनेछ । (7) डिबेञ्चर हस्तान्तरण र दाखिल खारेजको सम्बन्धमा ऐनमा उल्लेख भएकोभन्दा थप व्यवस्था गरिने भए सो कुरा खुलाउने । विवरण : ${v(payload.debenture_details)}`),
    clause('17', 'शेयरधनी तथा डिबेञ्चरवालाको दर्ता किताबको निरीक्षण', `शेयरधनी वा डिबेञ्चरवालाले कम्पनीको शेयर वा डिबेञ्चर दर्ता किताब निरीक्षण गर्न चाहेमा कम्पनीले निरीक्षण गर्न दिनु पर्नेछ । तर कम्पनीले आफ्नो सूचना पाटीमा ${v(payload.inspection_notice_days, '७')} दिन अगावै सूचना टाँस गरी एक वर्षमा पैतालीस दिनमा नबढाई एक पटकमा बढीमा तीस दिन सम्म दर्ता किताबको निरीक्षण बन्द गर्न सक्नेछ ।`),

    chapterHeading('परिच्छेद - 3 : साधारण सभा'),
    clause('18', 'कम्पनीको साधारण सभा सम्बन्धी व्यवस्था', `(1) यस कम्पनीको साधारण सभा देहाय बमोजिम हुनेछन् :- (क) वार्षिक साधारण सभा (ख) विशेष साधारण सभा । (2) यस कम्पनीको प्रथम वार्षिक साधारण सभा कम्पनीले कार्यालयबाट कारोबार गर्न स्वीकृति पाएको मितिले ${v(payload.agm_first_months, '१२')} महिनाभित्रमा गरिनेछ र त्यस पछिका वार्षिक साधारण सभाहरु आर्थिक वर्ष समाप्त भएको ${v(payload.agm_next_months, '६')} महिनाभित्र गरिनेछ । (3) यस कम्पनीको वार्षिक साधारण सभा गर्नको लागि कम्तीमा ${v(payload.agm_notice_days, '२१')} दिन अगावै र विशेष साधारण सभा गर्नका लागि कम्तीमा ${v(payload.egm_notice_days, '१५')} दिन अगावै सभा हुने ठाउँ, मिति र छलफल गर्ने विषय खोली सबै शेयरधनीलाई सूचना दिइनेछ । (4) सञ्चालक समितिको अध्यक्ष वा सञ्चालक समितिले तोकेको पदाधिकारीले साधारण सभा बोलाउनेछ । (5) उपनियम (4) मा उल्लेखित पदाधिकारीले साधारण सभा नबोलाएमा वा अन्य कुनै कारणले सञ्चालक समितिको बैठक बस्न नसकेमा सञ्चालक समितिको कुल सञ्चालकहरू मध्ये कम्तीमा एकाउन्न प्रतिशत सञ्चालक उपस्थित भई सोही कारण खुलाई साधारण सभा बोलाउने निर्णय गर्न सक्नेछन् । यसरी साधारण सभा बोलाउन सबै शेयरधनीलाई उपनियम (3) बमोजिमको सूचना दिनुपर्नेछ । यसरी बस्ने सञ्चालक समितिको बैठक र साधारण सभामा अध्यक्ष उपस्थित भएकोमा निजको अध्यक्षतामा र अध्यक्ष अनुपस्थित भएमा उपस्थित सञ्चालकहरूमध्येबाट छानिएको सञ्चालकले सञ्चालक समितिको बैठक तथा साधारण सभाको अध्यक्षता गर्नेछ । (6) उपनियम (3) वा (5) बमोजिम बोलाइएको साधारण सभामा नियम 23 बमोजिमको गणपूरक संख्या नपुगी त्यस्तो सभा हुन नसकेमा कम्तीमा ${v(payload.adjourned_agm_days, '७')} दिनको म्याद दिई पुनः साधारण सभा बोलाइनेछ । यस्तो सूचना कम्तीमा ${v(payload.adjourned_pub_days, '७')} दिन अघि कुनै राष्ट्रिय स्तरको दैनिक पत्रिकामा प्रकाशन गरेमा रीतपूर्वकको सूचना दिएको मानिनेछ ।`),
    clause('19', 'साधारण सभाको कार्यविधि', `(1) साधारण सभाको अध्यक्षता सञ्चालक समितिको अध्यक्षले गर्नेछ । (2) अध्यक्ष अनुपस्थित भएमा उपस्थित सञ्चालकहरुले आफूमध्येबाट छानिएको सञ्चालकले र कोही सञ्चालक उपस्थित नभएमा शेयरधनीहरुले आफूमध्येबाट छानेको शेयरधनीले अध्यक्षता गर्नेछ । (3) गणपूरक संख्या यकिन गरी सभा विधिवत् सञ्चालन हुनेछ । (4) प्रत्येक विषय प्रस्तावको रुपमा प्रस्तुत भई छलफल हुनेछ । (5) निर्णय बहुमतको आधारमा हुनेछ; तर विशेष प्रस्तावको हकमा पचहत्तर प्रतिशत शेयरको प्रतिनिधित्व गर्ने शेयरधनीले पक्षमा मत दिएमा मात्र पारित हुनेछ । (6) मत बराबर भएमा अध्यक्षले निर्णायक मत दिनेछ । (7) सत्तसट्ठी प्रतिशत शेयरको प्रतिनिधित्व गर्ने शेयरधनीहरुले स्वीकृति दिएकोमा बाहेक सूचनामा उल्लेख नगरिएको विषयमा निर्णय गरिने छैन । (8) मत संकलन अध्यक्षले तोकेको प्रक्रिया अनुसार हुनेछ । (9) खास वर्गको शेयरधनीको सभाबाट प्रस्ताव पास गर्न सकिने व्यवस्था । (10) थप कार्यविधि ।`),
    clause('20', 'साधारण सभामा पेश गर्ने अन्य विषय', `ऐनमा उल्लेख भएको विषय बाहेक साधारण सभामा अन्य कुनै विषय पेश गर्नु पर्ने भए सो कुरा खुलाउने : ${v(payload.rule_20_other)}`),
    clause('21', 'विशेष प्रस्ताव', `ऐनमा उल्लेख भएका विषय बाहेक कम्पनीले विशेष प्रस्ताव पारित गरी निर्णय गर्नुपर्ने अन्य कुनै विषय भएमा सो कुरा खुलाउने : ${v(payload.rule_21_special)}`),
    clause('22', 'विशेष साधारण सभा', `ऐन बमोजिम कम्पनीको विशेष साधारण सभा बोलाउन सकिनेछ ।`),
    clause('23', 'गणपूरक संख्या', `बाँडफाँड भएको कुल शेयर संख्याको कम्तीमा ${v(payload.quorum_pct, '५१')} प्रतिशत शेयरको प्रतिनिधित्व हुने गरी कुल शेयरधनीहरुमध्ये कम्तीमा ${v(payload.quorum_count, '३')} जना शेयरधनीहरु स्वयम् वा आफ्नो प्रतिनिधि (प्रोक्सी) द्वारा उपस्थित नभई साधारण सभाको काम कारबाही प्रारम्भ हुनेछैन । तर नियम 18 को उपनियम (6) बमोजिम पुनः बोलाइएको साधारण सभामा कुल शेयर संख्याको कम्तीमा पच्चीस प्रतिशत शेयरको प्रतिनिधित्व हुने गरी कम्तीमा तीन जना शेयरधनीहरू स्वयम् वा आफ्नो प्रतिनिधिद्वारा उपस्थित भएमा सभा सञ्चालन गर्न बाधा पर्नेछैन ।`),
    clause('24', 'प्रोक्सी मत सम्बन्धी व्यवस्था', `(1) प्रचलित कानून बमोजिम करार गर्न योग्य व्यक्तिलाई प्रतिनिधि (प्रोक्सी) नियुक्त गर्न सकिनेछ । (2) शेयरधनी स्वयम् उपस्थित भएमा प्रतिनिधि स्वतः रद्द हुनेछ । (3) प्रतिनिधि मार्फत मतदान गर्न पाउने वा नपाउने व्यवस्था । (4) मतदान गर्न पाउने अधिकतम हद वा सीमा । (5) स्वार्थ वा व्यक्तिगत फाइदाको विषयमा सञ्चालकले प्रतिनिधिको हैसियतले मतदान गर्न पाउने छैन ।`),
    clause('25', 'मतदान', `(1) प्रत्येक शेयरधनीलाई प्रत्येक शेयर वापत एक मत दिने अधिकार हुनेछ । (2) फरक मताधिकार भएका शेयरको अनुपात । (3) मताधिकार नहुने शेयर जारी गर्ने व्यवस्था । (4) सञ्चालक निर्वाचनमा एक शेयर एक मत भन्दा बढी मतदान अनुपात । (5) मतदान नगरी अन्य तरिकाले नियुक्त गर्ने व्यवस्था ।`),
    clause('26', 'साधारण सभाको निर्णय विवरणको अभिलेख', `(1) छुट्टै अभिलेख राखी सभाको अध्यक्ष तथा कम्पनी सचिवले (वा सभाले नियुक्त गरेको एकजना शेयरधनीले) हस्ताक्षर गर्ने । (2) रजिष्टर्ड कार्यालयमा राखी कार्यालय समयमा निरीक्षण गर्न दिनु पर्नेछ ।`),

    chapterHeading('परिच्छेद - 4 : सञ्चालक समिति'),
    clause('27', 'सञ्चालक समितिको गठन, संख्या र कार्यकाल', `(1) नियुक्ति/निर्वाचन वार्षिक साधारण सभाबाट हुनेछ । (2) यस कम्पनीमा ${v(payload.board_total_count, '७')} जनाको सञ्चालक समिति हुनेछ जसमा ${v(payload.board_independent_count, '१')} जना स्वतन्त्र सञ्चालक रहनेछन् । (3) सञ्चालकहरूको कार्यकाल ${v(payload.board_tenure_years, '४')} वर्षको हुनेछ । (4) रिक्त पदमा बाँकी अवधिको लागि नियुक्ति/अर्को साधारण सभासम्म सञ्चालक समितिले नियुक्त गर्ने । (5) संगठित संस्थाले वैकल्पिक सञ्चालक नियुक्त गर्न सक्ने । (6) निर्वाचन निर्देशिका बनाउन सक्ने । (7) प्रथम वार्षिक साधारण सभा नभएसम्म प्रथम सञ्चालक समिति : ${boardText} ।`),
    clause('28', 'सञ्चालक हुन लिनु पर्ने न्यूनतम शेयर संख्या', `आफ्नो नाममा ${v(payload.min_director_shares, '१००')} कित्ता शेयर लिएको हुनु पर्नेछ (स्वतन्त्र सञ्चालक र संगठित संस्थाको प्रतिनिधिको हकमा लागु नहुने) ।`),
    clause('29', 'स्वतन्त्र र व्यवसायिक सञ्चालक', `(1) योग्यता, (2) कम्तीमा तीन गुणा बढी योग्य व्यक्तिहरूको नाम साधारण सभामा पेश गर्ने, (3) सोही मध्येबाट नियुक्ति, (4) काम, कर्तव्य, जवाफदेही तथा सुविधा ।`),
    clause('30', 'सञ्चालक पुनः नियुक्त हुन सक्ने वा नसक्ने', v(payload.rule_30_reappoint)),
    clause('31', 'सञ्चालक नियुक्ति सम्बन्धी कुनै खास व्यवस्था', v(payload.rule_31_special)),
    clause('32', 'सञ्चालकको पारिश्रमिक, भत्ता र सुविधा', `(1) साधारण सभाले तोके बमोजिम हुनेछ । (2) प्रथम साधारण सभा नभएसम्म सञ्चालक समितिले तोक्नेछ । (3) एकपटक तोकिएको सुविधा प्रथम साधारण सभा नभएसम्म परिवर्तन गर्न सकिने छैन ।`),
    clause('33', 'सञ्चालक समितिको काम कर्तव्य र अधिकारहरु', `ऐनमा उल्लेख भएका बाहेक विशेष अधिकार/कर्तव्य : ${v(payload.rule_33_duties)}`),
    clause('34', 'अधिकार प्रत्यायोजन सम्बन्धी व्यवस्था', `(1) प्रत्यायोजन गर्न सक्ने/नसक्ने, (2) विषय र व्यक्ति/उपसमिति खुलाउने ।`),
    clause('35', 'प्रबन्ध सञ्चालक सम्बन्धी व्यवस्था', `(1) नियुक्ति, (2) योग्यता/कर्तव्य/अधिकार, (3) करारद्वारा पारिश्रमिक तथा शर्त ।`),
    clause('36', 'प्रमुख कार्यकारी अधिकृत सम्बन्धी व्यवस्था', `(1) नियुक्ति, (2) योग्यता/कर्तव्य/अधिकार, (3) करारद्वारा पारिश्रमिक तथा शर्त ।`),
    clause('37', 'सञ्चालक समितिको बैठक कसले बोलाउने', v(payload.rule_37_caller)),
    clause('38', 'सञ्चालक समितिको बैठक सम्बन्धी कार्यविधि', `(1) 25% सञ्चालकले माग गरेमा 15 दिनभित्र बोलाउनु पर्ने । (2) लिखित वा विद्युतीय सूचना । (3) स्वयम् वा वैकल्पिक सञ्चालक उपस्थित । (4) 51% गणपूरक संख्या (पुनः बैठक 3 दिनको सूचना) । (5) अध्यक्षता । (6) बहुमत तथा निर्णायक मत; स्वार्थको द्वन्द्वमा भाग लिन नपाउने । (7) असहमति राय राख्न पाउने । (8) सबै सदस्य लिखित सहमत भए बैठक बिना निर्णय मान्य ।`),
    clause('39', 'सञ्चालक समितिको निर्णयको अभिलेख', `(1) माइन्यूटमा कम्तीमा 51% उपस्थित सञ्चालकको सही (सही नगरेकै कारण अमान्य नहुने) । (2) विद्युतीय/कम्प्यूटर अभिलेख फेरबदल नहुने गरी । (3) कार्यालय समयमा निरीक्षण व्यवस्था ।`),

    chapterHeading('परिच्छेद - 5 : हिसाबकिताब, लेखा तथा लेखापरीक्षण'),
    clause('40', 'कम्पनीको हिसाबकिताब, लेखा र लेखापरीक्षण', `(1) लेखा मापदण्ड अनुरुप । (2) प्रतिदिनको कारोबार स्पष्ट देखिने अद्यावधिक अभिलेख । (3) ऐन बमोजिम लेखापरीक्षण । (4) साधारण सभाबाट लेखापरीक्षक नियुक्ति र 15 दिनभित्र कार्यालयमा नाम पठाउने (प्रथम सभा अघि सञ्चालक समितिले) । (5) वासलात, नाफा नोक्सानी र नगद प्रवाह विवरण प्रमाणित गरी प्रतिवेदन पठाउने । (6) कार्यालय समयभित्र निरीक्षण ।`),
    clause('41', 'लेखापरीक्षण समिति सम्बन्धी व्यवस्था', `ऐन अनुसार लेखापरीक्षण समिति राख्नु पर्ने भए सो सम्बन्धी व्यवस्था : ${v(payload.rule_41_audit_comm)}`),

    chapterHeading('परिच्छेद - 6 : विविध'),
    clause('42', 'लाभांश सम्बन्धी व्यवस्था', `(1) निर्णय भएको 45 दिनभित्र वितरण गर्नु पर्ने । (2) वितरण नगरेमा 10% ब्याज थप गरी भुक्तानी । (3) अन्तरिम लाभांश सम्बन्धी व्यवस्था । (4) माग गरेको रकम चुक्ता नगर्ने शेयरधनीको लाभांश रोक्का राख्न सकिने ।`),
    clause('43', 'सूचना', `शेयरधनी, डिबेञ्चरवाला, सञ्चालक र पदाधिकारीलाई विद्युतीय वा अन्य माध्यमबाट सूचना दिने/लिने व्यवस्था ।`),
    clause('44', 'कम्पनी सचिव', `नियुक्ति, पदावधि, सेवा शर्त र काम, कर्तव्य र अधिकार ।`),
    clause('45', 'कम्पनीको छाप', `(1) जिम्मामा रहने पदाधिकारी । (2) अनधिकृत प्रयोगबाट सिर्जना हुने दायित्व असुल उपर गरिने ।`),
    clause('46', 'प्रतिलिपि दस्तुर सम्बन्धी व्यवस्था', `(1) प्रमुख लिखतको प्रतिलिपि रु. ${v(payload.copy_fee_doc, '५००')} । (2) साधारण सभाको निर्णय विवरण प्रति पृष्ठ रु. ${v(payload.copy_fee_agm, '५०')} । (3) सञ्चालक समितिको निर्णय प्रति पृष्ठ रु. ${v(payload.copy_fee_board, '५०')} । (4) शेयर प्रमाण पत्र प्रतिलिपि रु. ${v(payload.copy_fee_share_cert, '१००')} । (5) शेयरधनी वा डिबेञ्चरवालाको दर्ता किताब प्रति पृष्ठ रु. ${v(payload.copy_fee_reg, '५०')} ।`),
    clause('47', 'कम्पनी गाभिने कुरा', `(1) साधारण सभाबाट विशेष प्रस्ताव पारित गरी ऐन बमोजिम गाभ्न वा गाभिन सक्ने । (2) असहमत शेयरधनीको हकमा विशेष व्यवस्था ।`),
    clause('48', 'कम्पनीको खारेजी', `(1) विशेष प्रस्ताव पारित गरी खारेज गर्न सक्ने । (2) लिक्विडेटर तथा लेखापरीक्षक नियुक्ति र पारिश्रमिक । (3) खारेजी सम्बन्धी काम कारबाही ।`),
    clause('49', 'कुनै खास व्यवसाय गर्ने कम्पनीको नियमावलीमा खुलाउनु पर्ने विशेष व्यवस्था', v(payload.rule_49_special_biz)),
    clause('50', 'अन्य आवश्यक कुराहरु', v(payload.rule_50_other)),
    clause('51', 'नियमावलीमा संशोधन भएमा लागु हुने अवस्था', `साधारण सभामा विशेष प्रस्ताव पारित गरी सो निर्णय कार्यालयमा अभिलेख भएपछि मात्र संशोधन भएको मानिनेछ ।`),
    clause('52', 'नियमावली बाझिएको हदसम्म अमान्य हुने', `ऐन, अन्य प्रचलित कानून वा प्रबन्धपत्रसँग बाझिएमा बाझिएको हदसम्म स्वतः बदर हुनेछ ।`),
    clause('53', 'संस्थापकले तत्काल लिन कबुल गरेको शेयर संख्या र उद्घोषण', `हामी ${v(payload.company_name_np)} लि. का संस्थापकहरूले यो कम्पनी संस्थापना गरी प्रचलित कानून बमोजिम सञ्चालन गर्न मञ्जुर गरेका छौं । यो नियमावलीमा उल्लेखित हाम्रो नाम, ठेगाना, हस्ताक्षर, लिन कबुल गरेको शेयर र साक्षी सम्बन्धी व्यहोरा ठीक साँचो हो ।`),

    buildFoundersTable(payload.founders),
    p(`इति संवत् ${v(payload.draft_bs)} शुभम् ।`, { align: AlignmentType.LEFT, spaceBefore: 160, spaceAfter: 80 }),

    /* ════════════════════════════════════════════════════════════
       PART 2 — अनुसूची-11 (दफा 18 को उपदफा (6) सँग सम्बन्धित)
       पब्लिक लिमिटेड कम्पनीको प्रबन्धपत्र (Sections 1–15)
       ════════════════════════════════════════════════════════════ */
    centerTitle('अनुसूची-11', { size: 22, spaceAfter: 20, pageBreakBefore: true }),
    centerTitle('(दफा 18 को उपदफा (6) सँग सम्बन्धित)', { size: 21, spaceAfter: 20 }),
    centerTitle('पब्लिक लिमिटेड कम्पनीको प्रबन्धपत्रको ढाँचा', { bold: false, size: 21, spaceAfter: 20 }),
    centerTitle('कम्पनी ऐन, 2063 अन्तर्गत संस्थापित', { bold: false, size: 21, spaceAfter: 60 }),
    centerTitle(`${v(payload.company_name_np)} पब्लिक लिमिटेड कम्पनीको प्रबन्धपत्र`, { size: 26, spaceAfter: 140 }),

    clause('1', 'कम्पनीको नाम', `यस कम्पनीको नाम ${v(payload.company_name_np)} हुनेछ । जसलाई अंग्रेजीमा ${v(payload.company_name_en)} भनिनेछ ।`),
    clause('2', 'कम्पनीको रजिष्टर्ड कार्यालय', `यस कम्पनीको रजिष्टर्ड कार्यालय ${v(payload.district)} जिल्ला ${v(payload.muni_ward)} मा रहनेछ ।`),
    clause('3', 'कम्पनीले गर्ने व्यवसाय वा कारोबारको प्रकृति', `${v(payload.nature_of_business)} ।`),
    clause('4', 'कम्पनीको उद्देश्य', `(1) यस कम्पनीको उद्देश्य देहाय बमोजिम हुनेछ :- (क) ${v(payload.obj_a)} (ख) ${v(payload.obj_b)} (ग) ${v(payload.obj_c)} (घ) ${v(payload.obj_d)} । (2) प्रचलित कानून बमोजिम सम्बन्धित निकायबाट अनुमति वा इजाजत प्राप्त गर्नु पर्ने भएमा सो प्राप्त भएपछि मात्र कार्यान्वयन गरिनेछ । (3) अनुमति वा इजाजत प्राप्त गरेको पन्ध्र दिनभित्र त्यस्तो अनुमति वा इजाजतपत्रको प्रतिलिपि कार्यालयमा पेश गरिनेछ ।`),
    clause('5', 'कम्पनीको उद्देश्य प्राप्त गर्न गरिने कामहरू', `(क) आवश्यक जग्गा, भवन, सवारी साधन र उपकरण खरिद गर्ने वा भाडामा लिई प्रयोग गर्ने, (ख) कर्मचारी नियुक्त गर्ने तथा सेवाका शर्तहरू निर्धारण गर्ने, (ग) बैंक तथा वित्तीय संस्थामा खाता खोल्ने र सञ्चालन गर्ने, (घ) धितो राखी वा नराखी कर्जा लिने, (ङ) कम्पनीको नामबाट शेयर तथा डिबेञ्चर खरिद गर्ने तथा त्यसलाई बिक्री गर्ने ।`),
    clause('6', 'कम्पनीको पूँजीको संरचना', `(क) अधिकृत पूँजी रु. ${v(payload.authorized_capital)} (प्रतिशेयर रु. ${v(payload.share_par_value, '१००')}) दरका ${v(payload.auth_ordinary_shares)} थान साधारण शेयर र ${v(payload.auth_preference_shares)} थान अग्राधिकार शेयरमा विभाजित) । (ख) तत्काल जारी शेयर पूँजी रु. ${v(payload.issued_capital)} (प्रतिशेयर रु. ${v(payload.share_par_value, '१००')}) दरका ${v(payload.issued_ordinary_shares)} थान साधारण शेयर र ${v(payload.issued_preference_shares)} थान अग्राधिकार शेयरमा विभाजित) । (ग) संस्थापकहरूले तत्काल चुक्ता गर्न कबुल गरेको पूँजी रु. ${v(payload.paid_up_capital)} । (घ) जारी पूँजीको ${v(payload.public_ordinary_pct)} प्रतिशत साधारण शेयर र ${v(payload.public_preference_pct)} प्रतिशत अग्राधिकार शेयर सर्वसाधारणको लागि छुट्याएको छ ।`),
    clause('7', 'कम्पनीको शेयरको किसिम', `(1) साधारण शेयर मात्र वा साधारण र अग्राधिकार दुवै । (2) अग्राधिकार शेयर जारी गर्ने भए संख्या, प्रति शेयर मूल्य, हक अधिकार र साधारण शेयरमा परिणत हुने/नहुने व्यवस्था । (3) अन्य प्रकारको शेयर विवरण ।`),
    clause('8', 'शेयर खरिद वा हस्तान्तरण गर्न कुनै बन्देज रहेको भए सो कुरा', `(क) ${v(payload.restrict_a)} (ख) ${v(payload.restrict_b)} (ग) ${v(payload.restrict_c)} ।`),
    clause('9', 'शेयर वापतको रकमको भुक्तानी', `(1) सञ्चालक समितिको निर्णय गरी आंशिक वा पूर्ण रूपले भुक्तानी माग गर्न सक्ने । (2) निर्धारित समयमा बुझाउनु पर्ने । (3) नियमावलीमा उल्लेख भए बमोजिम हुने ।`),
    clause('10', 'दायित्व सीमित हुने', `शेयरधनीको दायित्व निजले खरिद गरेको वा खरिद गर्न कबुल गरेको शेयरको अंकित मूल्यसम्म मात्र सीमित रहनेछ (व्यक्तिगत जमानत बाहेक) ।`),
    clause('11', 'अन्य आवश्यक कुराहरु', `(1) संस्थापना खर्च, (2) नगद बाहेक शेयर खरिद/हक, (3) सम्पत्ति प्राप्ति, (4) विशेष सहूलियत वा अधिकार, (5) शेयर बिक्री वा हस्तान्तरणमा बन्देज ।`),
    clause('12', 'कम्पनीको प्रकृति अनुरुप अन्य थप व्यवस्था गर्ने भए', v(payload.moa_12_extra)),
    clause('13', 'प्रबन्धपत्र संशोधन भएमा लागू हुने अवस्था', `साधारण सभाबाट विशेष प्रस्ताव पारित गरी सो निर्णय कार्यालयमा अभिलेख भएपछि मात्र संशोधन भएको मानिनेछ ।`),
    clause('14', 'प्रबन्धपत्र बाझिएको हदसम्म अमान्य हुने', `कम्पनी ऐन, 2063 वा अन्य प्रचलित कानूनसँग बाझिएमा बाझिएको हदसम्म स्वतः बदर हुनेछ ।`),
    clause('15', 'संस्थापकहरुले तत्काल लिन कबुल गरेको शेयर संख्या र उद्घोषण', `हामी ${v(payload.company_name_np)} लि. का संस्थापकहरुले यो कम्पनी संस्थापना गरी प्रचलित कानून बमोजिम सञ्चालन गर्न मञ्जुर गरेका छौं ।`),

    buildFoundersTable(payload.founders),
    p(`इति संवत् ${v(payload.draft_bs)} शुभम् ।`, { align: AlignmentType.LEFT, spaceBefore: 160, spaceAfter: 80 }),

    /* ════════════════════════════════════════════════════════════
       PART 3 — अनुसूची-1 (दफा 4 को उपदफा (1) सँग सम्बन्धित)
       कम्पनी संस्थापना गर्नको लागि दिने निवेदनको ढाँचा
       ════════════════════════════════════════════════════════════ */
    centerTitle('अनुसूची-1', { size: 22, spaceAfter: 20, pageBreakBefore: true }),
    centerTitle('(दफा 4 को उपदफा (1) सँग सम्बन्धित)', { bold: true, size: 21, spaceAfter: 20 }),
    centerTitle('कम्पनी संस्थापना गर्नको लागि दिने निवेदनको ढाँचा', { bold: false, size: 21, spaceAfter: 140 }),

    p('श्रीमान् रजिष्ट्रारज्यू,', { align: AlignmentType.LEFT, spaceAfter: 10 }),
    p('कम्पनी रजिष्ट्रारको कार्यालय,', { align: AlignmentType.LEFT, spaceAfter: 10 }),
    p(`${v(payload.ocr_address, 'त्रिपुरेश्वर, काठमाडौं')} ।`, { align: AlignmentType.LEFT, bold: true, spaceAfter: 40 }),
    p(`मिति : ${v(payload.app_date)}`, { align: AlignmentType.RIGHT, bold: true, spaceAfter: 100 }),

    centerTitle('विषय : कम्पनी संस्थापना गरी पाऊँ ।', { bold: true, size: 22, underline: true, spaceAfter: 110 }),

    p('महोदय,', { align: AlignmentType.LEFT, spaceAfter: 40 }),
    p(`हामीलाई ${v(payload.company_name_np)} (${v(payload.company_name_en)}) नामको पब्लिक लिमिटेड कम्पनी संस्थापना गर्ने इच्छा भएको हुँदा कम्पनी ऐन, 2063 को दफा 4 को उपदफा (1) बमोजिम कम्पनी संस्थापना गर्न तपसिल बमोजिमका कागजातहरू संलग्न राखी यो निवेदन पेश गरेका छौं । उक्त कम्पनी हाम्रो नाममा दर्ता गरी पाऊँ ।`, { spaceAfter: 80 }),

    p('तपसिल :', { align: AlignmentType.LEFT, spaceAfter: 40 }),
    p('1. प्रबन्धपत्र तथा नियमावली प्रत्येकको दुई/दुई प्रति,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('2. संस्थापकहरू नेपाली नागरिक भएमा संस्थापकहरूको नागरिकताको प्रमाणपत्रको प्रतिलिपि,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('3. पब्लिक लिमिटेड कम्पनीको हकमा संस्थापना अघि संस्थापकहरूबीच कुनै सम्झौता भएको भए सोको प्रतिलिपि,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('4. प्राइभेट लिमिटेड कम्पनीको हकमा संस्थापकहरूबीच कुनै सर्वसम्मत सम्झौता भएको भए सोको प्रतिलिपि,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('5. कम्पनी संस्थापना गर्नेबारे सम्बन्धित निकायको पूर्व स्वीकृति वा इजाजतपत्र (चाहिने भएमा मात्र),', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('6. संस्थापक संगठित संस्था भए : (क) दर्ता प्रमाणपत्र, (ख) सञ्चालक समितिको निर्णय, (ग) संस्थापना प्रमाणपत्र र प्रमुख लिखत, (घ) प्रतिनिधित्व नियुक्ति लिखत,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('7. विदेशी लगानी हुने भए : (क) अनुमति पत्र, (ख) राहदानी प्रतिलिपि, (ग) विदेशी संगठित संस्थाको प्रमाणपत्र र प्रमुख लिखत,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('8. म/हामीले सरकारी वा सार्वजनिक संस्थानहरूलाई बुझाउनु पर्ने बाँकी बक्यौता छैन,', { align: AlignmentType.LEFT, spaceAfter: 25 }),
    p('9. उपर्युक्त व्यहोरा ठीक साँचो छ, झुट्टा ठहरे कानून बमोजिम सहुँला बुझाउँला ।', { align: AlignmentType.LEFT, spaceAfter: 100 }),

    p('निवेदकहरु (प्रत्येक संस्थापकको विवरण) :', { align: AlignmentType.LEFT, bold: true, spaceAfter: 60 }),
    buildApplicantsGrid(payload.founders)
  ];

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: {
              ascii: FONT,
              hAnsi: FONT,
              cs: FONT,
              eastAsia: FONT
            },
            size: 21
          }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips
              height: 16838 // A4 height in twips
            },
            margin: {
              top: 900,
              bottom: 900,
              left: 1080,
              right: 1080
            }
          }
        },
        children
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}
