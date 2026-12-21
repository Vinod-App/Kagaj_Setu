/* ────────────────────────────────────────────────────────────────
   Share Transfer Deed → official master DOCX data mapping.

   The dedicated Share Transfer form payload (ShareTransferPayload)
   carries the dynamic CAMIS pack fields (company / filing metadata,
   directors, sellers, buyers, register rows, investor rows, totals).
   The approved master DOCX (v3+) binds single-value placeholders
   such as {{seller_name}}, {{sh_1_kitta_from}}, {{dir_1_name}},
   {{inv_1_name}}, {{buy_app_date}} … This module maps the payload
   into those placeholder keys, always producing a non-empty value
   (falling back to "………" like the legacy renderer) so the master
   renders even from a partially filled form preview.
   ──────────────────────────────────────────────────────────────── */
import type { FormData } from './types';
import { toEnglishDigits, toNepaliDigits, formatIndianNumber } from './nepali';
import type { ShareTransferPayload, StSeller, StBuyer, StRegisterRow, StInvestRow, StDirector } from './share-transfer-docx';

const DOTS = '………';

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());
const orDots = (v: unknown): string => str(v) || DOTS;

const num = (v: unknown): number | null => {
  const raw = toEnglishDigits(str(v)).replace(/[^\d.-]/g, '');
  if (raw === '' || raw === '-' || raw === '.') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

const sum = <T extends object>(rows: T[], key: keyof T & string): string => {
  let any = false;
  let acc = 0;
  for (const row of rows) {
    const n = num((row as Record<string, unknown>)[key]);
    if (n !== null) {
      any = true;
      acc += n;
    }
  }
  return any ? formatIndianNumber(acc, true) : '';
};

/** Tolerant runtime coercion for preview payloads (partial forms). */
export function coerceShareTransferPayload(input: unknown): ShareTransferPayload {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const text = (key: string): string => str(src[key]);
  const rows = (key: string): Record<string, unknown>[] => {
    const v = src[key];
    return Array.isArray(v) ? v.map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>) : {})) : [];
  };

  return {
    company_name: text('company_name'),
    registered_address: text('registered_address'),
    reg_number: text('reg_number'),
    pan_number: text('pan_number'),
    contact_no: text('contact_no'),
    fiscal_year: text('fiscal_year'),
    face_value: text('face_value'),
    notice_dispatch_no: text('notice_dispatch_no'),
    notice_date: text('notice_date'),
    board_meeting_date: text('board_meeting_date'),
    board_meeting_time: text('board_meeting_time'),
    egm_date: text('egm_date'),
    camis_dispatch_no: text('camis_dispatch_no'),
    camis_app_date: text('camis_app_date'),
    chairperson_name: text('chairperson_name'),
    chairperson_role: text('chairperson_role'),
    moa_aoa_clause_no: text('moa_aoa_clause_no'),
    old_clause_text: text('old_clause_text'),
    new_clause_text: text('new_clause_text'),
    amendment_reason: text('amendment_reason'),
    directors: rows('directors').map((r) => ({ name: str(r.name), role: str(r.role) }) as StDirector),
    sellers: rows('sellers').map((r) => ({
      name: str(r.name), father: str(r.father), cit_no: str(r.cit_no), cit_dist: str(r.cit_dist),
      address: str(r.address), age: str(r.age), phone: str(r.phone),
      kitta_from: str(r.kitta_from), kitta_to: str(r.kitta_to), total_kitta: str(r.total_kitta),
      paid_amount: str(r.paid_amount), sale_amount: str(r.sale_amount),
      consideration_words: str(r.consideration_words), deed_date: str(r.deed_date),
      deed_day: str(r.deed_day), app_date: str(r.app_date)
    }) as StSeller),
    buyers: rows('buyers').map((r) => ({
      name: str(r.name), father: str(r.father), cit_no: str(r.cit_no), cit_dist: str(r.cit_dist),
      address: str(r.address), age: str(r.age), phone: str(r.phone),
      dakhil_app_date: str(r.dakhil_app_date)
    }) as StBuyer),
    register: rows('register').map((r) => ({
      name_address: str(r.name_address), father: str(r.father), cit_dist: str(r.cit_dist),
      kitta_from: str(r.kitta_from), kitta_to: str(r.kitta_to), total_kitta: str(r.total_kitta),
      paid: str(r.paid), unpaid: str(r.unpaid), reg_date: str(r.reg_date),
      cancel_date: str(r.cancel_date), remarks: str(r.remarks)
    }) as StRegisterRow),
    invest: rows('invest').map((r) => ({
      name: str(r.name), address_phone: str(r.address_phone), security_type: str(r.security_type),
      amount: str(r.amount), source: str(r.source), remarks: str(r.remarks)
    }) as StInvestRow),
    witness_1_name: text('witness_1_name'),
    witness_1_address: text('witness_1_address'),
    witness_2_name: text('witness_2_name'),
    witness_2_address: text('witness_2_address'),
    total_kitta_all: text('total_kitta_all'),
    total_paid_all: text('total_paid_all'),
    total_unpaid_all: text('total_unpaid_all'),
    total_invest_amount: text('total_invest_amount')
  };
}

/**
 * Map the Share Transfer payload onto every placeholder key used by
 * the official CAMIS master DOCX (v3's 90 unique tokens).
 */
export function shareTransferToMasterData(payload: ShareTransferPayload): FormData {
  const firstSeller = payload.sellers[0];
  const firstBuyer = payload.buyers[0];
  const dirs = payload.directors;
  const reg = payload.register;
  const inv = payload.invest;

  const sellerField = (key: keyof StSeller): string => orDots(firstSeller?.[key]);
  const buyerField = (key: keyof StBuyer): string => orDots(firstBuyer?.[key]);

  const regRow = (index: number, row: StRegisterRow | undefined): Record<string, string> => ({
    [`sh_${index}_sn`]: orDots(toNepaliDigits(index)),
    [`sh_${index}_name_address`]: orDots(row?.name_address),
    [`sh_${index}_father_husband`]: orDots(row?.father),
    [`sh_${index}_cit_district`]: orDots(row?.cit_dist),
    [`sh_${index}_kitta_from`]: orDots(row?.kitta_from),
    [`sh_${index}_kitta_to`]: orDots(row?.kitta_to),
    [`sh_${index}_total_kitta`]: orDots(row?.total_kitta),
    [`sh_${index}_paid_amount`]: orDots(row?.paid),
    [`sh_${index}_unpaid_amount`]: orDots(row?.unpaid),
    [`sh_${index}_reg_date`]: orDots(row?.reg_date),
    [`sh_${index}_cancel_date`]: orDots(row?.cancel_date),
    [`sh_${index}_nominee_remarks`]: orDots(row?.remarks)
  });

  const inv0 = inv[0];
  const totalKitta = str(payload.total_kitta_all) || sum(reg, 'total_kitta');
  const totalPaid = str(payload.total_paid_all) || sum(reg, 'paid');
  const totalUnpaid = str(payload.total_unpaid_all) || sum(reg, 'unpaid');
  const totalInvest = str(payload.total_invest_amount) || sum(inv, 'amount');

  const data: Record<string, unknown> = {
    /* seller application */
    sell_app_date: sellerField('app_date'),
    company_name: orDots(payload.company_name),
    registered_address: orDots(payload.registered_address),
    seller_name: sellerField('name'),
    seller_father: sellerField('father'),
    seller_cit_no: sellerField('cit_no'),
    seller_cit_dist: sellerField('cit_dist'),
    seller_address: sellerField('address'),
    reg_number: orDots(payload.reg_number),
    sell_kitta_from: sellerField('kitta_from'),
    sell_kitta_to: sellerField('kitta_to'),
    sell_total_kitta: sellerField('total_kitta'),
    face_value: orDots(payload.face_value),
    sell_paid_amount: sellerField('paid_amount'),
    buyer_name: buyerField('name'),
    buyer_address: buyerField('address'),
    buyer_cit_no: buyerField('cit_no'),
    buyer_cit_dist: buyerField('cit_dist'),
    sale_consideration_amount: sellerField('sale_amount'),
    seller_phone: sellerField('phone'),
    dakhil_kharej_app_date: buyerField('dakhil_app_date'),
    deed_date: sellerField('deed_date'),
    buyer_father: buyerField('father'),
    buyer_phone: buyerField('phone'),
    buyer_age: buyerField('age'),
    seller_age: sellerField('age'),
    sale_consideration_words: sellerField('consideration_words'),
    witness_1_name: orDots(payload.witness_1_name),
    witness_1_address: orDots(payload.witness_1_address),
    witness_2_name: orDots(payload.witness_2_name),
    witness_2_address: orDots(payload.witness_2_address),
    deed_day: sellerField('deed_day'),

    /* letterhead, filing metadata & board / EGM / CAMIS */
    pan_number: orDots(payload.pan_number),
    contact_no: orDots(payload.contact_no),
    fiscal_year: orDots(payload.fiscal_year),
    notice_dispatch_no: orDots(payload.notice_dispatch_no),
    notice_date: orDots(payload.notice_date),
    board_meeting_date: orDots(payload.board_meeting_date),
    board_meeting_time: orDots(payload.board_meeting_time),
    chairperson_name: orDots(payload.chairperson_name),
    chairperson_role: orDots(payload.chairperson_role),
    egm_date: orDots(payload.egm_date),
    moa_aoa_clause_no: orDots(payload.moa_aoa_clause_no),
    old_clause_text: orDots(payload.old_clause_text),
    new_clause_text: orDots(payload.new_clause_text),
    amendment_reason: orDots(payload.amendment_reason),
    camis_dispatch_no: orDots(payload.camis_dispatch_no),
    camis_app_date: orDots(payload.camis_app_date),

    /* directors attendance rows */
    dir_1_name: orDots(dirs[0]?.name),
    dir_1_role: orDots(dirs[0]?.role),
    dir_2_name: orDots(dirs[1]?.name),
    dir_2_role: orDots(dirs[1]?.role),
    dir_3_name: orDots(dirs[2]?.name),
    dir_3_role: orDots(dirs[2]?.role),

    /* §46(1) register rows + totals */
    ...regRow(1, reg[0]),
    ...regRow(2, reg[1]),
    total_kitta_all: orDots(totalKitta),
    total_paid_all: orDots(totalPaid),
    total_unpaid_all: orDots(totalUnpaid),

    /* source-of-fund investor row + total */
    inv_1_sn: orDots(toNepaliDigits(1)),
    inv_1_name: orDots(inv0?.name),
    inv_1_address_phone: orDots(inv0?.address_phone),
    inv_1_security_type: orDots(inv0?.security_type),
    inv_1_invest_amount: orDots(inv0?.amount),
    inv_1_source_of_fund: orDots(inv0?.source),
    inv_1_remarks: orDots(inv0?.remarks),
    total_invest_amount: orDots(totalInvest),

    /* buyer's approval application (added in master v3) */
    buy_app_date: orDots(
      str(firstBuyer?.dakhil_app_date) ||
      str(firstSeller?.app_date) ||
      str(payload.camis_app_date) ||
      str(payload.notice_date)
    ),

    /* certified amended AOA + certification date (added in master v4) */
    amended_text_content: orDots(str(payload.new_clause_text) || str(payload.old_clause_text)),
    date: orDots(str(payload.egm_date) || str(payload.camis_app_date) || str(payload.notice_date) || str(payload.board_meeting_date))
  };

  return data;
}
