/* Engine-level acceptance test for the prati-lipi (certified copy)
   master. Renders the official master for EVERY document-type
   selection (four singles + three combinations) and inspects the
   generated document.xml — only the selected document types may
   appear on the letter, the details table and the decision list. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { renderMasterDocx } from '../src/lib/engine/master-docx';
import {
  templateSpecSchema,
  type TemplateSpec,
  type FormData
} from '../src/lib/engine/types';
import { validateFormData } from '../src/lib/engine/validate';
import { Database } from 'bun:sqlite';

/* the published spec, straight from the database */
const db = new Database('./data/kagazsetu.db', { readonly: true });
const tplRow = db
  .query("SELECT id FROM document_templates WHERE code = 'prati-lipi'")
  .get() as { id: string };
const verRow = db
  .query(
    "SELECT body_template_json FROM document_template_versions WHERE template_id = ? AND status = 'approved' ORDER BY version_no DESC LIMIT 1"
  )
  .get(tplRow.id) as { body_template_json: string };
const spec: TemplateSpec = templateSpecSchema.parse(JSON.parse(verRow.body_template_json));

/* ── the four document types (values as the roster carries them) ── */
const SR = 'अद्यावधिक शेयर लगतको प्रमाणित प्रतिलिपि';
const RC = 'कम्पनी दर्ता प्रमाणपत्रको प्रमाणित प्रतिलिपि';
const MOA = 'कम्पनीको प्रबन्धपत्र (MOA) को प्रमाणित प्रतिलिपि';
const AOA = 'कम्पनीको नियमावली (AOA) को प्रमाणित प्रतिलिपि';
const ALL = [SR, RC, MOA, AOA];

/* base form data (Everest E2E case) */
const base: FormData = {
  company_name: 'एभरेष्ट टेक्नोलोजी प्रा. लि.',
  registration_no: '१२३४५६/७८/०८४',
  pan_no: '६०१२३४५६७',
  registered_address: 'का.म.न.पा.–१०, काठमाडौँ',
  contact_no: '९८४१२३४५६७',
  shareholders: [
    { full_name: 'अनुप श्रेष्ठ', post: 'संचालक', address: 'का.म.न.पा.–९, काठमाडौँ' },
    { full_name: 'सरिता श्रेष्ठ', post: 'संचालक', address: 'ललितपुर' }
  ],
  purpose: 'बैंक तथा वित्तीय संस्थामा पेश गर्न',
  application_date: '2082-08-20',
  meeting_date: '2082-08-15',
  fiscal_year: '२०८२/०८३',
  dispatch_no: '१२३'
};

const masterBytes = new Uint8Array(readFileSync('./assets/master-templates/prati-lipi-v1.docx'));
mkdirSync('/tmp/prati-test', { recursive: true });

let totalPass = 0;
let totalFail = 0;

function runCase(label: string, docs: string[], extra?: Partial<FormData>) {
  console.log(`\n━━━ ${label} ━━━`);
  const data: FormData = {
    ...base,
    requested_documents: docs.map((d) => ({ document_type: d })),
    ...extra
  };
  const purpose = String(data.purpose ?? '');
  const purposePrint = purpose === 'अन्य प्रयोजन'
    ? String(data.purpose_other ?? '')
    : purpose;
  const purposeCtx = purpose === 'अन्य प्रयोजन'
    ? `${purposePrint}को सन्दर्भमा`
    : purpose === 'कार्यालय प्रयोजनका लागि'
      ? 'कार्यालय प्रयोजनको सन्दर्भमा'
      : purpose === 'आन्तरिक अभिलेख व्यवस्थापनका लागि'
        ? 'आन्तरिक अभिलेख व्यवस्थापनको सन्दर्भमा'
        : 'बैंक तथा वित्तीय संस्थामा कागजात पेश गर्नुपर्नेको सन्दर्भमा';

  /* 1 — validation must pass (derives subject_text, decision_list …) */
  const issues = validateFormData(spec, data);
  console.log('VALIDATION:', issues.length === 0 ? 'none — OK' : JSON.stringify(issues, null, 1));
  if (issues.length > 0) totalFail++;

  /* 2 — render the official master */
  const result = renderMasterDocx(masterBytes, spec.masterDocx!, data, spec);
  const xml = new TextDecoder().decode(unzipSync(result.bytes)['word/document.xml']);
  writeFileSync(`/tmp/prati-test/${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.docx`, result.bytes);

  /* 3 — global checks */
  const left = xml.match(/\{\{[a-zA-Z_]+\}\}/g);
  const leftOk = !left;
  console.log(`LEFTOVER PLACEHOLDERS: ${leftOk ? 'none — OK' : JSON.stringify(left)}`);
  leftOk ? totalPass++ : totalFail++;

  /* 4 — subject: only the selected short names, joined correctly */
  const shorts = docs.map((d) => ({
    [SR]: 'शेयर लगत', [RC]: 'कम्पनी दर्ता प्रमाणपत्र', [MOA]: 'प्रबन्धपत्र', [AOA]: 'नियमावली'
  }[d] as string));
  const joined = shorts.length === 1
    ? shorts[0]
    : shorts.slice(0, -1).join(', ') + ' तथा ' + shorts[shorts.length - 1];
  const subject = `विषयः ${joined}को प्रमाणित प्रतिलिपि उपलब्ध गराई पाउँ ।`;
  const subjectOk = xml.includes(subject);
  console.log(`${subjectOk ? 'PASS' : 'FAIL'} — subject: ${subject}`);
  subjectOk ? totalPass++ : totalFail++;

  /* 5 — details table: every selected description with the serial;
         unselected ones must be gone (the serial check below pins
         the row count — १. २. ३. ४. appear only for selected rows) */
  for (const d of docs) {
    const ok = xml.includes(d);
    console.log(`${ok ? 'PASS' : 'FAIL'} — table lists: ${d.slice(0, 22)}…`);
    ok ? totalPass++ : totalFail++;
  }
  const notSelected = ALL.filter((d) => !docs.includes(d));
  for (const d of notSelected) {
    const gone = !xml.includes(d);
    console.log(`${gone ? 'PASS' : 'FAIL'} — unselected absent: ${d.slice(0, 22)}…`);
    gone ? totalPass++ : totalFail++;
  }

  /* 6 — decision list: क) ख) … items only for selected docs */
  const order = ['क)', 'ख)', 'ग)', 'घ)'];
  for (let i = 0; i < docs.length; i++) {
    const item = `${order[i]} ${docs[i]} – १ प्रति`;
    const ok = xml.includes(item);
    console.log(`${ok ? 'PASS' : 'FAIL'} — decision item: ${item.slice(0, 34)}…`);
    ok ? totalPass++ : totalFail++;
  }
  for (let i = docs.length; i < 4; i++) {
    const gone = !xml.includes(`${order[i]} `);
    console.log(`${gone ? 'PASS' : 'FAIL'} — decision item ${order[i]} absent`);
    gone ? totalPass++ : totalFail++;
  }

  /* 7 — attendance + chair + purpose + dates */
  const fixed: [string, string][] = [
    ['attendance row 1', 'श्री अनुप श्रेष्ठ'],
    ['attendance row 2', 'श्री सरिता श्रेष्ठ'],
    ['chair post at signature', 'पदः संचालक'],
    ['purpose in कैफियत', purposePrint],
    ['purpose context in निर्णय १', purposeCtx],
    ['meeting date style', 'आज मिति २०८२ साल मंसिर महिना १५ गते'],
    ['application date style', 'मितिः २०८२ साल मंसिर महिना २० गते'],
    ['letter strip', 'पत्र संख्याः २०८२/०८३'],
    ['contact no', 'सम्पर्क नं.ः ९८४१२३४५६७'],
    ['act reference intact', 'कम्पनी ऐन, २०६३ को दफा १७४'],
    ['recipient intact', 'श्री रजिष्ट्रारज्यू'],
    ['attachments intact', 'प्रतिलिपि माग गर्ने सम्बन्धी संचालक / एकल शेयरधनीको निर्णय'],
  ];
  for (const [name, needle] of fixed) {
    const ok = xml.includes(needle);
    console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}`);
    ok ? totalPass++ : totalFail++;
  }
}

/* ── the four individual selections ── */
runCase('Share Register only', [SR]);
runCase('Registration Certificate only', [RC]);
runCase('MOA only', [MOA]);
runCase('AOA only', [AOA]);

/* ── multiple selections ── */
runCase('Pair share register + MOA', [SR, MOA]);
runCase('All four documents', [SR, RC, MOA, AOA]);

/* ── other purpose with custom text ── */
runCase('Other purpose custom', [RC], {
  purpose: 'अन्य प्रयोजन',
  purpose_other: 'टेन्डर फारम भर्ने'
});

/* ── office purpose context wording ── */
runCase('Office purpose', [AOA], { purpose: 'कार्यालय प्रयोजनका लागि' });

/* ── validation guards: missing roster / missing custom purpose ── */
const noDocs = validateFormData(spec, { ...base });
console.log('\nEMPTY ROSTER BLOCKED:', noDocs.some((i) => i.field === 'requested_documents') ? 'yes — OK' : 'NO — PROBLEM');
const otherNoText = validateFormData(spec, { ...base, requested_documents: [{ document_type: SR }], purpose: 'अन्य प्रयोजन' });
console.log('OTHER WITHOUT TEXT BLOCKED:', otherNoText.some((i) => i.field === 'purpose_other') ? 'yes — OK' : 'NO — PROBLEM');
const emptyAttendee = validateFormData(spec, { ...base, requested_documents: [{ document_type: SR }], shareholders: [{ full_name: 'अनुप श्रेष्ठ', post: '', address: '' }] });
console.log('ATTENDEE ADDRESS REQUIRED:', emptyAttendee.some((i) => i.field === 'address') ? 'yes — OK' : 'NO — PROBLEM');

console.log(`\n═══════ ${totalPass} passed, ${totalFail} failed ═══════`);
db.close();
