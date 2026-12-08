"use client";
/* ══════════════════════════════════════════════════════════════
   COMPANY MANAGEMENT — Phase 5 (real data)
   Cards with health rings · shareholders + transfers + history ·
   directors + history · document repository · compliance
   checklist · government process progress.
   Original Arena design preserved.
   ══════════════════════════════════════════════════════════════ */
import { useMemo, useRef, useState } from "react";
import { cn } from "@/arena/utils/cn";
import { useApp } from "@/arena/lib/app";
import { Badge, Btn, Card, Icon, Meter, Modal, Reveal, Ring, Stepper, Field, inputCls, Skeleton } from "@/arena/components/ui";
import {
  useMyCompaniesWithStats, useCompanyOverview, useCreateCompany, useUpdateCompany, useArchiveCompany,
  useRestoreCompany, useAddShareholder, useUpdateShareholder, useRemoveShareholder, useTransferShares,
  useShareholderHistory, useAddDirector, useUpdateDirector, useRemoveDirector, useDirectorHistory,
  useUploadCompanyDocument, downloadCompanyFile, useCreateComplianceTask, useUpdateComplianceTask,
  useGenerateComplianceTasks,
  type CompanyStats, type Shareholder, type Director, type ComplianceTask,
} from "@/lib/api/phase5-hooks";

/* ── display helpers ────────────────────────────────────────── */
const rs = (v: number | null | undefined): string =>
  v === null || v === undefined ? "—" : `Rs ${v.toLocaleString("en-IN")}`;

const DOC_CATEGORY_LABEL: Record<string, [string, string]> = {
  registration_certificate: ["Registration Certificate", "दर्ता प्रमाणपत्र"],
  moa: ["MOA", "प्रवन्धपत्र"],
  aoa: ["AOA", "नियमावली"],
  pan: ["PAN", "प्यान"],
  tax: ["Tax Document", "कर कागजात"],
  shareholder: ["Shareholder Document", "शेयरधनी कागजात"],
  director: ["Director Document", "सञ्चालक कागजात"],
  agm_minutes: ["AGM Minutes", "साधारण सभा निर्णय"],
  board_minutes: ["Board Minutes", "बैठक निर्णय"],
  application: ["Application", "निवेदन"],
  generated: ["Generated Document", "उत्पादित कागजात"],
  attachment: ["Attachment", "संलग्नक"],
  other: ["Other", "अन्य"],
};

const TASK_CATEGORY_LABEL: Record<string, [string, string]> = {
  annual_return: ["Annual return", "वार्षिक विवरण"],
  agm: ["AGM", "साधारण सभा"],
  tax: ["Tax", "कर"],
  renewal: ["Renewal", "नवीकरण"],
  audit: ["Audit", "लेखापरीक्षण"],
  other: ["Other", "अन्य"],
};

const COMPANY_TYPE_LABEL: Record<string, [string, string]> = {
  private: ["Private Ltd.", "प्रा. लि."],
  public: ["Public Ltd.", "प. लि."],
  branch: ["Foreign Branch", "विदेशी शाखा"],
  proprietorship: ["Proprietorship", "एकल स्वामित्व"],
  ngo: ["NGO", "गैरसरकारी संस्था"],
  ingo: ["INGO", "अन्तर्राष्ट्रिय संस्था"],
};

const EVENT_LABEL: Record<string, [string, string]> = {
  added: ["Added", "थपियो"],
  updated: ["Updated", "अद्यावधिक"],
  removed: ["Removed", "हटाइयो"],
  transferred_in: ["Received", "प्राप्त"],
  transferred_out: ["Transferred", "हस्तान्तरण"],
  appointed: ["Appointed", "नियुक्त"],
  resigned: ["Resigned", "राजिनामा"],
};

const fmtDate = (iso: string | null | undefined, lang: string): string => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
};

const initials = (name: string): string =>
  name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/* ══════════════════════════════════════════════════════════════
   COMPANY FORM MODAL (add / edit — full profile)
   ══════════════════════════════════════════════════════════════ */
function CompanyFormModal({ open, onClose, initial, onSaved }: {
  open: boolean;
  onClose: () => void;
  initial?: CompanyStats | null;
  onSaved: (c: CompanyStats) => void;
}) {
  const { p, toast } = useApp();
  const create = useCreateCompany();
  const update = useUpdateCompany();
  const [f, setF] = useState(() => ({
    name_en: initial?.name_en ?? "",
    name_ne: initial?.name_ne ?? "",
    registration_no: initial?.registration_no ?? "",
    pan_vat_no: initial?.pan_vat_no ?? "",
    company_type: initial?.company_type ?? "private",
    incorporated_at: initial?.incorporated_at?.slice(0, 10) ?? "",
    authorized_capital: initial?.authorized_capital?.toString() ?? "",
    issued_capital: initial?.issued_capital?.toString() ?? "",
    paid_up_capital: initial?.paid_up_capital?.toString() ?? "",
    fiscal_year: initial?.fiscal_year ?? "",
    street_address: initial?.street_address ?? "",
    municipality: initial?.municipality ?? "",
    ward_no: initial?.ward_no?.toString() ?? "",
    district: initial?.district ?? "",
    province: initial?.province ?? "",
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  const busy = create.isPending || update.isPending;

  const submit = async () => {
    if (!f.name_en.trim()) return;
    const num = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));
    const ward = f.ward_no.trim() === "" ? undefined : Number(f.ward_no);
    const input = {
      name_en: f.name_en.trim(),
      name_ne: f.name_ne.trim() || undefined,
      registration_no: f.registration_no.trim() || undefined,
      pan_vat_no: f.pan_vat_no.trim() || undefined,
      company_type: f.company_type,
      incorporated_at: f.incorporated_at || undefined,
      authorized_capital: num(f.authorized_capital),
      issued_capital: num(f.issued_capital),
      paid_up_capital: num(f.paid_up_capital),
      fiscal_year: f.fiscal_year.trim() || undefined,
      street_address: f.street_address.trim() || undefined,
      municipality: f.municipality.trim() || undefined,
      ward_no: ward && !Number.isNaN(ward) ? ward : undefined,
      district: f.district.trim() || undefined,
      province: f.province.trim() || undefined,
    };
    try {
      const saved = initial ? await update.mutateAsync({ id: initial.id, input }) : await create.mutateAsync(input);
      toast(initial ? p("कम्पनी अद्यावधिक भयो", "Company updated") : p("कम्पनी भल्टमा थपियो", "Company added to your vault"), "ok");
      onSaved(saved as CompanyStats);
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सुरक्षित गर्न सकिएन", "Could not save"), "warn");
    }
  };

  return (
    <Modal open={open} onClose={onClose} wide
      title={initial ? p("कम्पनी सम्पादन", "Edit company") : p("नयाँ कम्पनी थप्नुहोस्", "Add a company")}
      sub={p("भल्टमा सुरक्षित — पछि अटोफिलमा प्रयोग हुन्छ", "Stored in your vault — used for smart autofill later")}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("कम्पनीको नाम (English)", "Company name (English)")} required>
            <input className={inputCls} value={f.name_en} onChange={set("name_en")} placeholder="Himalayan Trek Supplies Pvt. Ltd." required />
          </Field>
          <Field label={p("कम्पनीको नाम (नेपाली)", "Company name (Nepali)")}>
            <input className={inputCls} value={f.name_ne} onChange={set("name_ne")} placeholder="हिमालयन ट्रेक सप्लाईज प्रा. लि." />
          </Field>
          <Field label={p("दर्ता नम्बर", "Registration no.")}>
            <input className={cn(inputCls, "font-mono")} value={f.registration_no} onChange={set("registration_no")} placeholder="OC-2082-XX-XX-XXXXX" />
          </Field>
          <Field label="PAN">
            <input className={cn(inputCls, "font-mono")} value={f.pan_vat_no} onChange={set("pan_vat_no")} placeholder="6XXXXXXXX" />
          </Field>
          <Field label={p("दर्ता मिति (AD)", "Registration date")}>
            <input type="date" className={inputCls} value={f.incorporated_at} onChange={set("incorporated_at")} />
          </Field>
          <Field label={p("कम्पनीको प्रकार", "Company type")}>
            <select className={inputCls} value={f.company_type} onChange={set("company_type")}>
              {Object.entries(COMPANY_TYPE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{p(l[1], l[0])}</option>
              ))}
            </select>
          </Field>
        </div>

        <p className="pt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("पुँजी संरचना", "Capital structure")}</p>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={p("अधिकृत पुँजी (रु)", "Authorized (Rs)")}>
            <input type="number" min={0} className={inputCls} value={f.authorized_capital} onChange={set("authorized_capital")} placeholder="10000000" />
          </Field>
          <Field label={p("निष्काशित पुँजी (रु)", "Issued (Rs)")}>
            <input type="number" min={0} className={inputCls} value={f.issued_capital} onChange={set("issued_capital")} placeholder="6000000" />
          </Field>
          <Field label={p("चुक्ता पुँजी (रु)", "Paid-up (Rs)")}>
            <input type="number" min={0} className={inputCls} value={f.paid_up_capital} onChange={set("paid_up_capital")} placeholder="5000000" />
          </Field>
          <Field label={p("आर्थिक वर्ष", "Fiscal year")}>
            <input className={cn(inputCls, "font-mono")} value={f.fiscal_year} onChange={set("fiscal_year")} placeholder="2082-83" />
          </Field>
        </div>

        <p className="pt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("दर्ता ठेगाना", "Registered address")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("सडक / क्षेत्र", "Street / area")}>
            <input className={inputCls} value={f.street_address} onChange={set("street_address")} placeholder="Baneshwor" />
          </Field>
          <Field label={p("नगरपालिका", "Municipality")}>
            <input className={inputCls} value={f.municipality} onChange={set("municipality")} placeholder={p("काठमाडौं महानगरपालिका", "Kathmandu Metropolitan City")} />
          </Field>
          <Field label={p("वडा नम्बर", "Ward no.")}>
            <input type="number" min={1} max={35} className={inputCls} value={f.ward_no} onChange={set("ward_no")} placeholder="10" />
          </Field>
          <Field label={p("जिल्ला", "District")}>
            <input className={inputCls} value={f.district} onChange={set("district")} placeholder="Kathmandu" />
          </Field>
          <Field label={p("प्रदेश", "Province")}>
            <input className={inputCls} value={f.province} onChange={set("province")} placeholder="Bagmati" />
          </Field>
        </div>

        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" iconRight="arrow" disabled={busy}>
            {busy ? p("सुरक्षित गर्दै…", "Saving…") : initial ? p("अद्यावधिक गर्नुहोस्", "Update") : p("भल्टमा थप्नुहोस्", "Add to vault")}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   SHAREHOLDER MODAL (add / edit)
   ══════════════════════════════════════════════════════════════ */
function ShareholderModal({ open, onClose, initial, companyId, onSaved }: {
  open: boolean; onClose: () => void; initial?: Shareholder | null; companyId: string;
  onSaved: () => void;
}) {
  const { p, toast } = useApp();
  const add = useAddShareholder(companyId);
  const update = useUpdateShareholder(companyId);
  const [f, setF] = useState(() => ({
    full_name: initial?.full_name ?? "",
    citizenship_no: initial?.citizenship_no ?? "",
    address: initial?.address ?? "",
    share_type: initial?.share_type ?? "",
    num_shares: initial?.num_shares?.toString() ?? "",
    share_value: initial?.share_value?.toString() ?? "",
    share_certificate_ref: initial?.share_certificate_ref ?? "",
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));
  const busy = add.isPending || update.isPending;

  const submit = async () => {
    if (!f.full_name.trim()) return;
    const num = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));
    const input = {
      full_name: f.full_name.trim(),
      citizenship_no: f.citizenship_no.trim() || undefined,
      address: f.address.trim() || undefined,
      share_type: f.share_type.trim() || undefined,
      num_shares: num(f.num_shares),
      share_value: num(f.share_value),
      share_certificate_ref: f.share_certificate_ref.trim() || undefined,
    };
    try {
      if (initial) await update.mutateAsync({ sid: initial.id, input });
      else await add.mutateAsync(input);
      toast(initial ? p("शेयरधनी अद्यावधिक भयो", "Shareholder updated") : p("शेयरधनी थपियो", "Shareholder added"), "ok");
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सुरक्षित गर्न सकिएन", "Could not save"), "warn");
    }
  };

  return (
    <Modal open={open} onClose={onClose}
      title={initial ? p("शेयरधनी सम्पादन", "Edit shareholder") : p("शेयरधनी थप्नुहोस्", "Add shareholder")}
      sub={p("स्वामित्व परिवर्तन इतिहासमा सुरक्षित राखिन्छ", "Ownership changes are preserved in history")}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label={p("पूरा नाम", "Full name")} required>
          <input className={inputCls} value={f.full_name} onChange={set("full_name")} placeholder="Bishal Gurung" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("नागरिकता नम्बर", "Citizenship no.")}>
            <input className={cn(inputCls, "font-mono")} value={f.citizenship_no} onChange={set("citizenship_no")} placeholder="34-01-75-01234" />
          </Field>
          <Field label={p("शेयर प्रकार", "Share type")}>
            <input className={inputCls} value={f.share_type} onChange={set("share_type")} placeholder={p("साधारण", "Ordinary")} />
          </Field>
          <Field label={p("शेयर संख्या", "Number of shares")}>
            <input type="number" min={0} className={inputCls} value={f.num_shares} onChange={set("num_shares")} placeholder="4200" />
          </Field>
          <Field label={p("प्रति शेयर मूल्य (रु)", "Share value (Rs)")}>
            <input type="number" min={0} className={inputCls} value={f.share_value} onChange={set("share_value")} placeholder="100" />
          </Field>
          <Field label={p("शेयर प्रमाणपत्र सन्दर्भ", "Share certificate ref.")}>
            <input className={cn(inputCls, "font-mono")} value={f.share_certificate_ref} onChange={set("share_certificate_ref")} placeholder="SH-CERT-001" />
          </Field>
          <Field label={p("ठेगाना", "Address")}>
            <input className={inputCls} value={f.address} onChange={set("address")} placeholder={p("पोखरा, कास्की", "Pokhara, Kaski")} />
          </Field>
        </div>
        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" disabled={busy}>
            {busy ? p("सुरक्षित गर्दै…", "Saving…") : p("सुरक्षित गर्नुहोस्", "Save")}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   TRANSFER MODAL
   ══════════════════════════════════════════════════════════════ */
function TransferModal({ open, onClose, shareholder, companyId, onSaved }: {
  open: boolean; onClose: () => void; shareholder: Shareholder | null; companyId: string; onSaved: () => void;
}) {
  const { p, toast } = useApp();
  const transfer = useTransferShares(companyId);
  const [f, setF] = useState({ to_name: "", to_citizenship_no: "", num_shares: "", share_value: "", share_certificate_ref: "", note: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  const submit = async () => {
    if (!shareholder || !f.to_name.trim() || !f.num_shares) return;
    try {
      await transfer.mutateAsync({
        sid: shareholder.id,
        to_name: f.to_name.trim(),
        to_citizenship_no: f.to_citizenship_no.trim() || undefined,
        num_shares: Number(f.num_shares),
        share_value: f.share_value.trim() === "" ? undefined : Number(f.share_value),
        share_certificate_ref: f.share_certificate_ref.trim() || undefined,
        note: f.note.trim() || undefined,
      });
      toast(p("शेयर हस्तान्तरण रेकर्ड भयो", "Share transfer recorded"), "ok");
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("हस्तान्तरण सकिएन", "Transfer failed"), "warn");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={p("शेयर हस्तान्तरण", "Transfer shares")}
      sub={shareholder ? `${shareholder.full_name} · ${shareholder.num_shares ?? "—"} ${p("शेयर", "shares")}` : undefined}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label={p("ग्रहणकर्ताको नाम", "Receiving shareholder")} required hint={p("नयाँ वा विद्यमान शेयरधनीको नाम", "New or existing shareholder by name")}>
          <input className={inputCls} value={f.to_name} onChange={set("to_name")} placeholder="Sunita Shrestha" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("ग्रहणकर्ताको नागरिकता", "Receiver citizenship no.")}>
            <input className={cn(inputCls, "font-mono")} value={f.to_citizenship_no} onChange={set("to_citizenship_no")} />
          </Field>
          <Field label={p("हस्तान्तरण शेयर संख्या", "Shares to transfer")} required>
            <input type="number" min={1} className={inputCls} value={f.num_shares} onChange={set("num_shares")} required />
          </Field>
          <Field label={p("प्रति शेयर मूल्य (रु)", "Price per share (Rs)")}>
            <input type="number" min={0} className={inputCls} value={f.share_value} onChange={set("share_value")} />
          </Field>
          <Field label={p("प्रमाणपत्र सन्दर्भ", "Certificate ref.")}>
            <input className={cn(inputCls, "font-mono")} value={f.share_certificate_ref} onChange={set("share_certificate_ref")} />
          </Field>
        </div>
        <Field label={p("टिप्पणी", "Note")}>
          <input className={inputCls} value={f.note} onChange={set("note")} />
        </Field>
        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" disabled={transfer.isPending}>
            {transfer.isPending ? p("हस्तान्तरण गर्दै…", "Transferring…") : p("हस्तान्तरण रेकर्ड", "Record transfer")}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   DIRECTOR MODAL (add / edit)
   ══════════════════════════════════════════════════════════════ */
function DirectorModal({ open, onClose, initial, companyId, onSaved }: {
  open: boolean; onClose: () => void; initial?: Director | null; companyId: string; onSaved: () => void;
}) {
  const { p, toast } = useApp();
  const add = useAddDirector(companyId);
  const update = useUpdateDirector(companyId);
  const [f, setF] = useState(() => ({
    full_name: initial?.full_name ?? "",
    position: initial?.position ?? "",
    citizenship_no: initial?.citizenship_no ?? "",
    appointment_date: initial?.appointment_date?.slice(0, 10) ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    address: initial?.address ?? "",
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((prev) => ({ ...prev, [k]: e.target.value }));
  const busy = add.isPending || update.isPending;

  const submit = async () => {
    if (!f.full_name.trim()) return;
    const input = {
      full_name: f.full_name.trim(),
      position: f.position.trim() || undefined,
      citizenship_no: f.citizenship_no.trim() || undefined,
      appointment_date: f.appointment_date || undefined,
      email: f.email.trim() || undefined,
      phone: f.phone.trim() || undefined,
      address: f.address.trim() || undefined,
    };
    try {
      if (initial) await update.mutateAsync({ did: initial.id, input });
      else await add.mutateAsync(input);
      toast(initial ? p("सञ्चालक अद्यावधिक भयो", "Director updated") : p("सञ्चालक नियुक्त भयो", "Director appointed"), "ok");
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("सुरक्षित गर्न सकिएन", "Could not save"), "warn");
    }
  };

  return (
    <Modal open={open} onClose={onClose}
      title={initial ? p("सञ्चालक सम्पादन", "Edit director") : p("सञ्चालक थप्नुहोस्", "Add director")}
      sub={p("नियुक्ति र हटाइ इतिहासमा सुरक्षित", "Appointments and removals are kept in history")}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("पूरा नाम", "Full name")} required>
            <input className={inputCls} value={f.full_name} onChange={set("full_name")} placeholder="Ramesh Adhikari" required />
          </Field>
          <Field label={p("पद", "Position")}>
            <input className={inputCls} value={f.position} onChange={set("position")} placeholder={p("अध्यक्ष", "Chairman")} />
          </Field>
          <Field label={p("नागरिकता नम्बर", "Citizenship no.")}>
            <input className={cn(inputCls, "font-mono")} value={f.citizenship_no} onChange={set("citizenship_no")} />
          </Field>
          <Field label={p("नियुक्ति मिति", "Appointment date")}>
            <input type="date" className={inputCls} value={f.appointment_date} onChange={set("appointment_date")} />
          </Field>
          <Field label={p("इमेल", "Email")}>
            <input type="email" className={inputCls} value={f.email} onChange={set("email")} placeholder="director@company.com" />
          </Field>
          <Field label={p("मोबाइल", "Phone")}>
            <input className={cn(inputCls, "font-mono")} value={f.phone} onChange={set("phone")} placeholder="98XXXXXXXX" />
          </Field>
        </div>
        <Field label={p("ठेगाना", "Address")}>
          <input className={inputCls} value={f.address} onChange={set("address")} />
        </Field>
        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" disabled={busy}>
            {busy ? p("सुरक्षित गर्दै…", "Saving…") : p("सुरक्षित गर्नुहोस्", "Save")}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   HISTORY MODAL (shareholder / director)
   ══════════════════════════════════════════════════════════════ */
function HistoryModal({ open, onClose, kind, companyId }: {
  open: boolean; onClose: () => void; kind: "shareholders" | "directors"; companyId: string;
}) {
  const { p, lang } = useApp();
  const shQ = useShareholderHistory(open && kind === "shareholders" ? companyId : null);
  const dirQ = useDirectorHistory(open && kind === "directors" ? companyId : null);
  const rows =
    kind === "shareholders"
      ? (shQ.data ?? []).map((r) => ({
          id: r.id,
          type: r.event_type,
          who: r.full_name,
          detail:
            r.event_type === "transferred_out" || r.event_type === "transferred_in"
              ? `${r.num_shares ?? "—"} ${p("शेयर", "shares")} · ${r.counterparty ?? ""}`
              : `${r.num_shares !== null && r.num_shares !== undefined ? `${r.num_shares} ${p("शेयर", "shares")} · ` : ""}${r.share_percent !== null && r.share_percent !== undefined ? `${r.share_percent}%` : ""}`,
          date: r.effective_date ?? r.created_at,
          note: r.note,
        }))
      : (dirQ.data ?? []).map((r) => ({
          id: r.id,
          type: r.event_type,
          who: r.full_name,
          detail: r.position ?? "",
          date: r.effective_date ?? r.created_at,
          note: r.note,
        }));
  const toneOf = (t: string): "ok" | "warn" | "risk" | "muted" =>
    t === "removed" || t === "transferred_out" ? "risk" : t === "updated" ? "warn" : t === "added" || t === "appointed" ? "ok" : "muted";

  return (
    <Modal open={open} onClose={onClose} wide
      title={kind === "shareholders" ? p("शेयर स्वामित्व इतिहास", "Shareholding history") : p("सञ्चालक इतिहास", "Director history")}
      sub={p("महत्वपूर्ण परिवर्तनहरू अधिलेखित — मेटिँदैनन्", "Important changes are recorded — never overwritten")}>
      <ol className="relative space-y-3 pl-6">
        <span className="absolute left-[7px] top-2 bottom-2 w-px bg-[var(--line)]" />
        {rows.map((r) => (
          <li key={r.id} className="group relative flex items-center gap-3">
            <span className={cn("absolute -left-6 h-3.5 w-3.5 rounded-full border-2",
              toneOf(r.type) === "ok" ? "border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_30%,transparent)]"
                : toneOf(r.type) === "risk" ? "border-[var(--crimson)] bg-[color-mix(in_srgb,var(--crimson)_30%,transparent)]"
                : "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_30%,transparent)]")} />
            <div className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[var(--ink)]">{r.who}</p>
                <Badge tone={toneOf(r.type)}>{lang === "ne" ? EVENT_LABEL[r.type]?.[1] : EVENT_LABEL[r.type]?.[0] ?? r.type}</Badge>
              </div>
              <p className="mt-0.5 text-[10.5px] text-[var(--ks-muted)]">
                {r.detail}{r.note ? ` · ${r.note}` : ""} · {fmtDate(r.date, lang)}
              </p>
            </div>
          </li>
        ))}
        {rows.length === 0 && !shQ.isLoading && !dirQ.isLoading && (
          <li className="py-8 text-center text-[13px] text-[var(--ks-muted)]">{p("अझ कुनै इतिहास छैन।", "No history recorded yet.")}</li>
        )}
      </ol>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   COMPLIANCE TASK MODAL
   ══════════════════════════════════════════════════════════════ */
function TaskModal({ open, onClose, companyId, onSaved }: {
  open: boolean; onClose: () => void; companyId: string; onSaved: () => void;
}) {
  const { p, toast } = useApp();
  const create = useCreateComplianceTask();
  const [f, setF] = useState({ title: "", title_ne: "", category: "other", due_date: "", reminder: "7" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  const submit = async () => {
    if (!f.title.trim() || !f.due_date) return;
    try {
      await create.mutateAsync({
        company_id: companyId,
        title: f.title.trim(),
        title_ne: f.title_ne.trim() || undefined,
        category: f.category,
        due_date: f.due_date,
        reminder_days_before: f.reminder === "" ? undefined : Number(f.reminder),
      });
      toast(p("अनुपालन कार्य थपियो", "Compliance task added"), "ok");
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : p("थप्न सकिएन", "Could not add"), "warn");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={p("अनुपालन कार्य थप्नुहोस्", "Add compliance task")}
      sub={p("म्याद र सम्झनासहित", "With deadline and reminder")}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label={p("शीर्षक", "Title")} required>
          <input className={inputCls} value={f.title} onChange={set("title")} placeholder={p("भ्याट रिटर्न (मासिक)", "VAT return (monthly)")} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p("वर्ग", "Category")}>
            <select className={inputCls} value={f.category} onChange={set("category")}>
              {Object.entries(TASK_CATEGORY_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{p(l[1], l[0])}</option>
              ))}
            </select>
          </Field>
          <Field label={p("म्याद", "Due date")} required>
            <input type="date" className={inputCls} value={f.due_date} onChange={set("due_date")} required />
          </Field>
          <Field label={p("म्यादअघि सम्झना (दिन)", "Reminder (days before)")}>
            <input type="number" min={0} max={180} className={inputCls} value={f.reminder} onChange={set("reminder")} />
          </Field>
        </div>
        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="outline" className="flex-1" onClick={onClose}>{p("रद्द", "Cancel")}</Btn>
          <Btn type="submit" variant="primary" className="flex-1" disabled={create.isPending}>
            {create.isPending ? p("थप्दै…", "Adding…") : p("थप्नुहोस्", "Add task")}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════════
   MAIN SCREEN
   ══════════════════════════════════════════════════════════════ */
export default function Companies() {
  const { p, lang, toast, navigate } = useApp();
  const [filter, setFilter] = useState<"active" | "archived">("active");
  const companiesQ = useMyCompaniesWithStats(filter);
  const companies = companiesQ.data ?? [];
  const [selId, setSelId] = useState<string | null>(null);
  const selected = companies.find((c) => c.id === selId) ?? companies[0] ?? null;
  const overviewQ = useCompanyOverview(selected?.id ?? null);
  const ov = overviewQ.data;

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [shModal, setShModal] = useState<{ open: boolean; initial: Shareholder | null }>({ open: false, initial: null });
  const [transferFor, setTransferFor] = useState<Shareholder | null>(null);
  const [dirModal, setDirModal] = useState<{ open: boolean; initial: Director | null }>({ open: false, initial: null });
  const [historyKind, setHistoryKind] = useState<"shareholders" | "directors" | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);
  const [docCategory, setDocCategory] = useState("registration_certificate");
  const uploadDoc = useUploadCompanyDocument(selected?.id ?? null);
  const archive = useArchiveCompany();
  const restore = useRestoreCompany();
  const generate = useGenerateComplianceTasks();
  const toggleTask = useUpdateComplianceTask();
  const removeSh = useRemoveShareholder(selected?.id ?? null);
  const removeDir = useRemoveDirector(selected?.id ?? null);
  const fileRef = useRef<HTMLInputElement>(null);

  const atRisk = companies.filter((c) => c.risk === "risk").length;
  const city = (c: CompanyStats): string => {
    const muni = c.municipality ? `${c.municipality}${c.ward_no ? `-${c.ward_no}` : ""}` : c.street_address ?? "";
    return [muni, c.district].filter(Boolean).join(", ") || "—";
  };

  const primary = ov?.primary_process ?? null;
  const milestones = primary?.milestones ?? [];
  const stepperCurrent = primary ? Math.max(0, primary.current_milestone_no - 1) : -1;

  /* merged document timeline (uploads + generated docs) */
  const timeline = useMemo(() => {
    if (!ov) return [];
    const uploads = ov.documents.map((d) => ({
      key: `u-${d.id}`, name: DOC_CATEGORY_LABEL[d.doc_type]?.[lang === "ne" ? 1 : 0] ?? d.doc_type,
      file: d.file_name, when: d.created_at, status: "uploaded" as const,
    }));
    const generated = ov.generated_documents.map((g) => ({
      key: `g-${g.id}`,
      name: (lang === "ne" ? g.template?.ne : g.template?.en) ?? g.title,
      file: g.doc_number ?? "", when: g.created_at, status: g.status as "generated" | "draft" | "submitted",
    }));
    return [...uploads, ...generated].sort((a, b) => (a.when < b.when ? 1 : -1)).slice(0, 5);
  }, [ov, lang]);

  const tasks: ComplianceTask[] = ov?.compliance.tasks ?? [];
  const pendingTasks = tasks.filter((t) => t.state === "overdue" || t.state === "due_soon" || t.state === "upcoming");
  const doneCount = tasks.filter((t) => t.state === "done" || t.status === "done").length;
  const recommended = [...pendingTasks].sort((a, b) => a.days_left - b.days_left).slice(0, 3);

  const tone = { generated: "brand", submitted: "ok", signed: "free", draft: "muted", uploaded: "brand", pending_payment: "warn" } as const;

  const onUpload = (file: File) => {
    if (!selected) return;
    uploadDoc.mutate(
      { file, docType: docCategory },
      {
        onSuccess: () => toast(p("कागजात भण्डारमा थपियो", "Document added to the repository"), "ok"),
        onError: (e) => toast(e instanceof Error ? e.message : p("अपलोड सकिएन", "Upload failed"), "warn"),
      }
    );
  };

  const onGenerate = () => {
    if (!selected) return;
    generate.mutate(selected.id, {
      onSuccess: (r) =>
        toast(
          p(`${r.tasks_created} नयाँ अनुपालन कार्य थपियो (${r.rules_evaluated} नियम जाँच)`, `${r.tasks_created} new compliance task(s) added (${r.rules_evaluated} rules checked)`),
          "ok"
        ),
      onError: (e) => toast(e instanceof Error ? e.message : p("सुरु गर्न सकिएन", "Could not start"), "warn"),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,3vw,1.9rem)] font-extrabold tracking-tight text-[var(--ink)]">{p("मेरा कम्पनी", "My Companies")}</h1>
          <p className="mt-1 text-[12.5px] text-[var(--ks-muted)]">
            {p(
              `${companies.length} कम्पनी · ${atRisk} जोखिममा · सबै OCR र IRD सँग लिङ्क गरिएको`,
              `${companies.length} companies · ${atRisk} at risk · all linked to OCR and IRD records`
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn size="sm" variant="outline" icon="clipboard-check" onClick={onGenerate} disabled={!selected || generate.isPending}>
            {generate.isPending ? p("जाँच्दै…", "Checking…") : p("अनुपालन जाँच", "Run compliance check")}
          </Btn>
          <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setAddOpen(true)}>{p("कम्पनी थप्नुहोस्", "Add company")}</Btn>
        </div>
      </div>

      {/* active / archived filter pills (Documents-page pattern) */}
      <div className="flex flex-wrap items-center gap-2">
        {[["active", p("सक्रिय", "Active")], ["archived", p("संग्रहित", "Archived")]].map(([id, l]) => (
          <button key={id} onClick={() => setFilter(id as "active" | "archived")}
            className={cn("rounded-xl border px-3 py-2 text-[12px] font-semibold transition-all",
              filter === id ? "grad-fill border-transparent text-white" : "border-[var(--line)] bg-[var(--panel)] text-[var(--ks-muted)] hover:text-[var(--ink)]")}>{l}</button>
        ))}
      </div>

      {/* company cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {companiesQ.isLoading && [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[228px] rounded-2xl" />)}
        {companies.map((co, i) => {
          const on = co.id === selected?.id;
          const col = co.health > 80 ? "var(--success)" : co.health > 60 ? "var(--warn)" : "var(--crimson)";
          const total = co.process_progress?.total ?? 0;
          const done = co.process_progress?.done ?? 0;
          return (
            <Reveal key={co.id} d={i * 80} className="min-w-0">
              <button onClick={() => setSelId(co.id)} className="w-full min-w-0 text-left">
                <Card hover className={cn("relative h-full overflow-hidden p-5 transition-all", on && "border-[color-mix(in_srgb,var(--brand)_55%,var(--line))] shadow-[0_30px_60px_-34px_var(--shadow-a)]")}>
                  {on && <span className="absolute inset-x-0 top-0 h-0.5 grad-fill" />}
                  <div className="flex items-start gap-3">
                    <Ring pct={co.health} size={62} stroke={6} color={col} label={`${co.health}%`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[13.5px] font-extrabold leading-tight text-[var(--ink)]">
                        {lang === "ne" && co.name_ne ? co.name_ne : co.name_en}
                      </p>
                      <p className="mt-1 truncate font-mono text-[10px] text-[var(--ks-muted)]">{co.registration_no ?? "—"}</p>
                      <p className="truncate font-mono text-[10px] text-[var(--ks-muted)]">PAN {co.pan_vat_no ?? "—"}</p>
                    </div>
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-[var(--ks-muted)]">
                    <Icon n="map-pin" className="h-3.5 w-3.5 shrink-0 text-[var(--brand-fg)]" />
                    <span className="truncate">{city(co)}</span>
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--line)] pt-3 text-center">
                    {[[p("सञ्चालक", "Directors"), co.counts.directors], [p("शेयरधनी", "Shareholders"), co.counts.shareholders], [p("कागजात", "Docs"), co.counts.documents]].map(([l, v], k) => (
                      <div key={k}>
                        <p className="font-display text-[14px] font-extrabold text-[var(--ink)]">{v as number}</p>
                        <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[var(--ks-muted)]">{l as string}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3">
                    <Meter pct={total > 0 ? (done / total) * 100 : 0} color={col} label={p("प्रक्रिया चरण", "Process stage")}
                      right={total > 0 ? `${done + 1}/${total}` : p("छैन", "none")} />
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <Badge tone={co.risk === "ok" ? "ok" : co.risk === "warn" ? "warn" : "risk"}>
                      {co.risk === "ok" ? p("अनुपालित", "Compliant") : co.risk === "warn" ? p("ध्यान दिनुहोस्", "Attention") : p("जोखिममा", "At risk")}
                    </Badge>
                    <span className="text-[11px] font-semibold text-[var(--ks-muted)]">{co.paid_up_capital ? rs(co.paid_up_capital) : co.fiscal_year ?? "—"}</span>
                  </div>
                </Card>
              </button>
            </Reveal>
          );
        })}
        {!companiesQ.isLoading && companies.length === 0 && (
          <Card className="col-span-full flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl grad-fill text-white"><Icon n="building" className="h-6 w-6" /></span>
            <p className="font-display text-[15px] font-bold text-[var(--ink)]">
              {filter === "archived" ? p("कुनै संग्रहित कम्पनी छैन", "No archived companies") : p("पहिलो कम्पनी थप्नुहोस्", "Add your first company")}
            </p>
            <p className="max-w-sm text-[12.5px] text-[var(--ks-muted)]">
              {p("कम्पनी भल्टमा राख्एर शेयरधनी, सञ्चालक, कागजात र सरकारी प्रक्रिया एकै ठाउँबाट व्यवस्थापन गर्नुहोस्।",
                "Store companies in the vault to manage shareholders, directors, documents and government processes in one place.")}
            </p>
            {filter === "active" && <Btn size="sm" variant="primary" icon="sparkles" onClick={() => setAddOpen(true)}>{p("कम्पनी थप्नुहोस्", "Add company")}</Btn>}
          </Card>
        )}
      </div>

      {/* detail */}
      {selected && (
        <Reveal>
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center gap-4 border-b border-[var(--line)] px-5 py-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl grad-fill font-display text-[14px] font-extrabold text-white">
                {initials(selected.name_en)}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-[16px] font-extrabold text-[var(--ink)]">
                  {lang === "ne" && selected.name_ne ? selected.name_ne : selected.name_en}
                </h2>
                <p className="truncate text-[11.5px] text-[var(--ks-muted)]">
                  {selected.registration_no ?? "—"} · PAN {selected.pan_vat_no ?? "—"} · {city(selected)} · {p(`चुक्ता पुँजी ${rs(selected.paid_up_capital)}`, `paid-up ${rs(selected.paid_up_capital)}`)}
                  {selected.fiscal_year ? ` · FY ${selected.fiscal_year}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {filter === "archived" ? (
                  <Btn size="sm" variant="outline" icon="sparkles" onClick={() => restore.mutate(selected.id, { onSuccess: () => toast(p("कम्पनी पुनःस्थापित", "Company restored"), "ok") })}>
                    {p("पुनःस्थापना", "Restore")}
                  </Btn>
                ) : (
                  <>
                    <Btn size="sm" variant="outline" icon="sparkles" onClick={() => navigate("/app/wizard")}>{p("कागजात बनाउनुहोस्", "New document")}</Btn>
                    <Btn size="sm" variant="soft" icon="pen" onClick={() => setEditOpen(true)}>{p("सम्पादन", "Edit")}</Btn>
                    <Btn size="sm" variant="ghost" icon="close" onClick={() => setArchiveOpen(true)}>{p("संग्रह", "Archive")}</Btn>
                  </>
                )}
              </div>
            </div>

            <div className="grid gap-6 p-5 lg:grid-cols-[1.1fr_.9fr]">
              {/* left */}
              <div className="space-y-5">
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("प्रक्रिया प्रगति", "Process progress")}</p>
                    <button onClick={() => navigate("/app/tracker")} className="text-[11px] font-bold text-[var(--brand-fg)] hover:underline">
                      {p("ट्र्याकरमा जानुहोस्", "Open tracker")}
                    </button>
                  </div>
                  {milestones.length > 0 ? (
                    <Stepper steps={milestones.map((m) => (lang === "ne" && m.title_ne ? m.title_ne : m.title))} current={stepperCurrent} />
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] bg-[color-mix(in_srgb,var(--brand)_6%,transparent)] px-4 py-3">
                      <Icon n="clipboard-check" className="h-4 w-4 shrink-0 text-[var(--brand-fg)]" />
                      <p className="min-w-0 flex-1 text-[12px] text-[var(--ks-muted)]">
                        {p("यो कम्पनीको लागि कुनै सरकारी प्रक्रिया ट्र्याक भइरहेको छैन।", "No government process is being tracked for this company yet.")}
                      </p>
                      <Btn size="sm" variant="soft" onClick={() => navigate("/app/tracker")}>{p("प्रक्रिया सुरु", "Start a process")}</Btn>
                    </div>
                  )}
                </div>

                {/* share structure */}
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("शेयर संरचना", "Share structure")}</p>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setHistoryKind("shareholders")} className="text-[11px] font-bold text-[var(--brand-fg)] hover:underline">{p("इतिहास", "History")}</button>
                      <Btn size="sm" variant="soft" icon="users" onClick={() => setShModal({ open: true, initial: null })}>{p("थप्नुहोस्", "Add")}</Btn>
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[var(--line)]">
                    {(ov?.shareholders ?? []).map((s, i) => (
                      <div key={s.id} className={cn("group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]", i > 0 && "border-t border-[var(--line)]")}>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel)] font-display text-[10.5px] font-extrabold text-[var(--brand-fg)]">
                          {initials(s.full_name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{s.full_name}</p>
                          <p className="text-[10.5px] text-[var(--ks-muted)]">
                            {s.share_type ?? p("शेयरधनी", "Shareholder")}
                            {s.num_shares !== null ? ` · ${(s.num_shares ?? 0).toLocaleString("en-IN")} ${p("शेयर", "shares")}` : ""}
                            {s.share_certificate_ref ? ` · ${s.share_certificate_ref}` : ""}
                          </p>
                        </div>
                        <div className="hidden w-28 sm:block">
                          <Meter pct={s.share_percent ?? 0} color={i === 0 ? "var(--brand)" : i === 1 ? "var(--brand-2)" : i === 2 ? "var(--brand-3)" : "var(--crimson)"} />
                        </div>
                        <span className="w-10 text-right font-display text-[12.5px] font-extrabold text-[var(--ink)]">{s.share_percent ?? "—"}%</span>
                        <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          <button title={p("हस्तान्तरण", "Transfer")} onClick={() => setTransferFor(s)} aria-label="transfer"
                            className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-fg)]">
                            <Icon n="arrow" className="h-3 w-3" />
                          </button>
                          <button title={p("सम्पादन", "Edit")} onClick={() => setShModal({ open: true, initial: s })} aria-label="edit"
                            className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-fg)]">
                            <Icon n="pen" className="h-3 w-3" />
                          </button>
                          <button title={p("हटाउनुहोस्", "Remove")} onClick={() => removeSh.mutate({ sid: s.id }, { onSuccess: () => toast(p("शेयरधनी हटाइयो — इतिहास सुरक्षित छ", "Shareholder removed — history preserved"), "ok") })} aria-label="remove"
                            className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">
                            <Icon n="close" className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {(ov?.shareholders ?? []).length === 0 && (
                      <div className="px-4 py-6 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै सक्रिय शेयरधनी छैन।", "No active shareholders yet.")}</div>
                    )}
                  </div>
                </div>

                {/* directors */}
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("सञ्चालक समिति", "Board of directors")}</p>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setHistoryKind("directors")} className="text-[11px] font-bold text-[var(--brand-fg)] hover:underline">{p("इतिहास", "History")}</button>
                      <Btn size="sm" variant="soft" icon="users" onClick={() => setDirModal({ open: true, initial: null })}>{p("थप्नुहोस्", "Add")}</Btn>
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[var(--line)]">
                    {(ov?.directors ?? []).map((d, i) => (
                      <div key={d.id} className={cn("group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[color-mix(in_srgb,var(--brand)_6%,transparent)]", i > 0 && "border-t border-[var(--line)]")}>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel)] font-display text-[10.5px] font-extrabold text-[var(--brand-fg)]">
                          {initials(d.full_name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-[var(--ink)]">{d.full_name}</p>
                          <p className="truncate text-[10.5px] text-[var(--ks-muted)]">
                            {d.position ?? p("सञ्चालक", "Director")} · {p("नियुक्ति", "appt.")} {fmtDate(d.appointment_date, lang)}
                            {d.phone ? ` · ${d.phone}` : ""}
                          </p>
                        </div>
                        <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                          <button title={p("सम्पादन", "Edit")} onClick={() => setDirModal({ open: true, initial: d })} aria-label="edit"
                            className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-fg)]">
                            <Icon n="pen" className="h-3 w-3" />
                          </button>
                          <button title={p("हटाउनुहोस्", "Remove")} onClick={() => removeDir.mutate({ did: d.id }, { onSuccess: () => toast(p("सञ्चालक हटाइयो — इतिहास सुरक्षित छ", "Director removed — history preserved"), "ok") })} aria-label="remove"
                            className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--ks-muted)] transition-colors hover:border-[var(--crimson)] hover:text-[var(--crimson-fg)]">
                            <Icon n="close" className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {(ov?.directors ?? []).length === 0 && (
                      <div className="px-4 py-6 text-center text-[12px] text-[var(--ks-muted)]">{p("कुनै सक्रिय सञ्चालक छैन।", "No active directors yet.")}</div>
                    )}
                  </div>
                </div>

                {/* document timeline */}
                <div>
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("कागजात समयरेखा", "Document timeline")}</p>
                  <ol className="relative space-y-3 pl-6">
                    <span className="absolute left-[7px] top-2 bottom-2 w-px bg-[var(--line)]" />
                    {timeline.map((d) => (
                      <li key={d.key} className="group relative flex items-center gap-3">
                        <span className={cn("absolute -left-6 h-3.5 w-3.5 rounded-full border-2 transition-all duration-300 group-hover:scale-125",
                          d.status === "generated" ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_30%,transparent)]"
                            : d.status === "submitted" ? "border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_30%,transparent)]"
                              : "border-[var(--brand-2)] bg-[color-mix(in_srgb,var(--brand-2)_30%,transparent)]")} />
                        <div className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:border-[color-mix(in_srgb,var(--brand)_35%,var(--line))]">
                          <div className="flex items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-[var(--ink)]">{d.name}</p>
                            <Badge tone={tone[d.status as keyof typeof tone] ?? "muted"}>{d.status}</Badge>
                          </div>
                          <p className="mt-0.5 truncate text-[10.5px] text-[var(--ks-muted)]">{d.file} · {fmtDate(d.when, lang)}</p>
                        </div>
                      </li>
                    ))}
                    {timeline.length === 0 && (
                      <li className="py-4 text-[12px] text-[var(--ks-muted)]">{p("अझ कुनै कागजात छैन।", "No documents yet.")}</li>
                    )}
                  </ol>
                </div>
              </div>

              {/* right */}
              <div className="space-y-5">
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--ks-muted)]">{p("अनुपालन चेकलिस्ट", "Compliance checklist")}</p>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[color-mix(in_srgb,var(--success)_14%,transparent)] px-2 py-0.5 font-display text-[10.5px] font-bold text-[var(--success-fg)]">
                        {doneCount}/{tasks.length} {p("पूरा", "done")}
                      </span>
                      <Btn size="sm" variant="soft" icon="clipboard-check" onClick={() => setTaskOpen(true)}>{p("कार्य", "Task")}</Btn>
                    </div>
                  </div>
                  <ul className="max-h-96 space-y-2 overflow-y-auto thin-scroll pr-1">
                    {tasks.map((it) => {
                      const on = it.status === "done" || it.state === "done";
                      return (
                        <li key={it.id}>
                          <button
                            onClick={() =>
                              toggleTask.mutate(
                                { id: it.id, input: { status: on ? "pending" : "done" } },
                                on ? undefined : { onSuccess: () => toast(p("अनुपालन कार्य पूरा भयो", "Compliance task completed"), "ok") }
                              )
                            }
                            className={cn("flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-all duration-300",
                              on ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_9%,transparent)]"
                                : it.state === "overdue" ? "border-[color-mix(in_srgb,var(--crimson)_35%,var(--line))] bg-[color-mix(in_srgb,var(--crimson)_6%,transparent)]"
                                  : it.state === "due_soon" ? "border-[color-mix(in_srgb,var(--warn)_35%,var(--line))] bg-[color-mix(in_srgb,var(--warn)_6%,transparent)]"
                                    : "border-[var(--line)] bg-[var(--panel)] hover:border-[color-mix(in_srgb,var(--brand)_30%,var(--line))]")}>
                            <span className={cn("mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border transition-all",
                              on ? "border-[var(--success)] bg-[var(--success)]" : "border-[var(--line-strong)]")}>
                              {on && <Icon n="check" className="h-3 w-3 text-white" sw={3.4} />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={cn("block text-[12.5px] font-semibold leading-snug", on ? "text-[var(--ks-muted)] line-through" : "text-[var(--ink)]")}>
                                {lang === "ne" && it.title_ne ? it.title_ne : it.title}
                              </span>
                              <span className="mt-0.5 block text-[10.5px] text-[var(--ks-muted)]">
                                {it.company_name ?? ""} · {p("म्याद", "due")} {fmtDate(it.due_date, lang)}
                                {it.state === "overdue" ? ` · ${Math.abs(it.days_left)} ${p("दिन ढिलो", "days overdue")}` : it.state === "due_soon" ? ` · ${it.days_left} ${p("दिनमा", "days")}` : ""}
                              </span>
                            </span>
                            {!on && (
                              <Badge tone={it.state === "overdue" ? "risk" : it.state === "due_soon" ? "warn" : "muted"}>
                                {it.state === "overdue" ? p("जोखिम", "Risk") : it.state === "due_soon" ? p("म्याद नजिक", "Due soon") : p("ठीक", "OK")}
                              </Badge>
                            )}
                          </button>
                        </li>
                      );
                    })}
                    {tasks.length === 0 && !overviewQ.isLoading && (
                      <li className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-6 text-center text-[12px] text-[var(--ks-muted)]">
                        {p("कुनै अनुपालन कार्य छैन — 'अनुपालन जाँच' चलाउनुहोस्।", "No compliance tasks — run the compliance check.")}
                      </li>
                    )}
                  </ul>
                </div>

                {/* recommended next */}
                <Card className="p-4">
                  <p className="flex items-center gap-2 font-display text-[12.5px] font-extrabold text-[var(--ink)]">
                    <Icon n="info" className="h-4 w-4 text-[var(--brand-fg)]" />{p("सुझाव", "Recommended next")}
                  </p>
                  <ul className="mt-3 space-y-2 text-[12px] text-[var(--ink-soft)]">
                    {recommended.map((t) => (
                      <li key={t.id} className="flex items-start gap-2">
                        <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", t.state === "overdue" ? "bg-[var(--crimson)]" : "bg-[var(--warn)]")} />
                        {lang === "ne" && t.title_ne ? t.title_ne : t.title} · {fmtDate(t.due_date, lang)}
                      </li>
                    ))}
                    {recommended.length === 0 && (
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
                        {p("सबै अनुपालन पूरा", "All compliance complete")}
                      </li>
                    )}
                  </ul>
                  <Btn size="sm" variant="soft" className="mt-4 w-full" onClick={() => navigate("/app/wizard")}>{p("आवश्यक कागजात बनाउनुहोस्", "Generate the required document")}</Btn>
                </Card>

                {/* document repository */}
                <Card className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-display text-[12.5px] font-extrabold text-[var(--ink)]">
                      <Icon n="file-stack" className="h-4 w-4 text-[var(--brand-fg)]" />{p("कागजात भण्डार", "Document repository")}
                    </p>
                    <Btn size="sm" variant="soft" icon="arrow" disabled={uploadDoc.isPending} onClick={() => fileRef.current?.click()}>
                      {uploadDoc.isPending ? p("अपलोड…", "Uploading…") : p("अपलोड", "Upload")}
                    </Btn>
                  </div>
                  <select className={cn(inputCls, "mt-3 py-2 text-[12px]")} value={docCategory} onChange={(e) => setDocCategory(e.target.value)} aria-label={p("कागजात वर्ग", "Document category")}>
                    {Object.entries(DOC_CATEGORY_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>{p(l[1], l[0])}</option>
                    ))}
                  </select>
                  <input ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.zip"
                    onChange={(e) => { const file = e.target.files?.[0]; if (file) onUpload(file); e.target.value = ""; }} />
                  <ul className="mt-3 max-h-64 space-y-1.5 overflow-y-auto thin-scroll pr-1">
                    {(ov?.documents ?? []).map((d) => (
                      <li key={d.id}>
                        <button onClick={() => void downloadCompanyFile(d.id, d.file_name)}
                          className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]">
                          <Icon n="file-text" className="h-3.5 w-3.5 shrink-0 text-[var(--brand-fg)]" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12px] font-semibold text-[var(--ink)]">{d.file_name}</span>
                            <span className="block truncate text-[10px] text-[var(--ks-muted)]">
                              {DOC_CATEGORY_LABEL[d.doc_type]?.[lang === "ne" ? 1 : 0] ?? d.doc_type} · {(d.size_bytes / 1024).toFixed(0)} KB · {fmtDate(d.created_at, lang)}
                            </span>
                          </span>
                          <Icon n="arrow" className="h-3.5 w-3.5 shrink-0 rotate-90 text-[var(--ks-muted)]" />
                        </button>
                      </li>
                    ))}
                    {(ov?.documents ?? []).length === 0 && (
                      <li className="py-3 text-center text-[11.5px] text-[var(--ks-muted)]">
                        {p("दर्ता प्रमाणपत्र, प्रवन्धपत्र, प्यान आदि यहाँ सुरक्षित राख्नुहोस्।", "Store registration certificate, MOA, PAN and more here.")}
                      </li>
                    )}
                  </ul>
                </Card>
              </div>
            </div>
          </Card>
        </Reveal>
      )}

      {/* modals */}
      {addOpen && <CompanyFormModal open onClose={() => setAddOpen(false)} onSaved={() => void 0} />}
      {editOpen && selected && <CompanyFormModal open initial={selected} onClose={() => setEditOpen(false)} onSaved={() => void 0} />}
      <Modal open={archiveOpen} onClose={() => setArchiveOpen(false)} title={p("कम्पनी संग्रह गर्नुहोस्", "Archive company")}
        sub={p("कम्पनी डाटा र इतिहास सुरक्षित रहन्छ — कुनै पनि बेला पुनःस्थापना गर्न सकिन्छ", "Company data and history are kept — you can restore it any time")}>
        <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
          {p(`"${selected?.name_en}" लाई संग्रहित गर्ने? यसले आफ्नो शेयरधनी, सञ्चालक र कागजातको अभिलेख गुमाउँदैन।`,
            `Archive "${selected?.name_en}"? This will not delete its shareholders, directors or documents.`)}
        </p>
        <div className="mt-5 flex gap-2">
          <Btn variant="outline" className="flex-1" onClick={() => setArchiveOpen(false)}>{p("रद्द", "Cancel")}</Btn>
          <Btn variant="crimson" className="flex-1" icon="close" disabled={archive.isPending}
            onClick={() => selected && archive.mutate(selected.id, {
              onSuccess: () => { toast(p("कम्पनी संग्रहित भयो", "Company archived"), "ok"); setArchiveOpen(false); },
            })}>
            {archive.isPending ? p("संग्रह गर्दै…", "Archiving…") : p("संग्रह गर्नुहोस्", "Archive")}
          </Btn>
        </div>
      </Modal>
      {shModal.open && selected && (
        <ShareholderModal open initial={shModal.initial} companyId={selected.id} onClose={() => setShModal({ open: false, initial: null })} onSaved={() => void 0} />
      )}
      {transferFor && selected && (
        <TransferModal open shareholder={transferFor} companyId={selected.id} onClose={() => setTransferFor(null)} onSaved={() => void 0} />
      )}
      {dirModal.open && selected && (
        <DirectorModal open initial={dirModal.initial} companyId={selected.id} onClose={() => setDirModal({ open: false, initial: null })} onSaved={() => void 0} />
      )}
      {historyKind && selected && (
        <HistoryModal open kind={historyKind} companyId={selected.id} onClose={() => setHistoryKind(null)} />
      )}
      {taskOpen && selected && <TaskModal open companyId={selected.id} onClose={() => setTaskOpen(false)} onSaved={() => void 0} />}
    </div>
  );
}
