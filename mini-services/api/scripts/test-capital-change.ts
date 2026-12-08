/* Engine-level acceptance test for the capital-change master.
   Renders the official master with the exact E2E test case and
   inspects the generated document.xml. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import {
  renderMasterDocx
} from '../src/lib/engine/master-docx';
import {
  templateSpecSchema,
  type TemplateSpec,
  type FormData
} from '../src/lib/engine/types';
import { validateFormData } from '../src/lib/engine/validate';

/* the published spec, straight from the database */
import { Database } from 'bun:sqlite';

const db = new Database('./data/kagazsetu.db', { readonly: true });
const tplRow = db
  .query("SELECT id FROM document_templates WHERE code = 'capital-increase'")
  .get() as { id: string };
const verRow = db
  .query(
    "SELECT body_template_json FROM document_template_versions WHERE template_id = ? AND status = 'approved' ORDER BY version_no DESC LIMIT 1"
  )
  .get(tplRow.id) as { body_template_json: string };
const spec: TemplateSpec = templateSpecSchema.parse(JSON.parse(verRow.body_template_json));

/* the E2E test case — shareholder roster carries only the full
   name and पद per attendee (no address column) */
const data: FormData = {
  company_name: 'एभरेष्ट टेक्नोलोजी प्रा. लि.',
  registration_no: '१२३४५६/७८/०८४',
  pan_no: '६०१२३४५६७',
  registered_address: 'का.म.न.पा.–१०, काठमाडौँ',
  old_authorized_capital: '100000',
  old_issued_capital: '100000',
  old_paid_up_capital: '100000',
  old_nominal_value: '100',
  new_authorized_capital: '200000',
  new_issued_capital: '200000',
  new_paid_up_capital: '200000',
  new_nominal_value: '100',
  shareholders: [
    { full_name: 'अनुप श्रेष्ठ', post: 'संचालक' },
    { full_name: 'सरिता श्रेष्ठ', post: 'संचालक' }
  ],
  meeting_date: '2082-08-15',
  application_date: '2082-08-20',
  fiscal_year: '२०८२/०८३',
  dispatch_no: '१२३'
};

/* 1 — validation must pass (and derive the share counts) */
const issues = validateFormData(spec, data);
console.log('VALIDATION ISSUES:', issues.length === 0 ? 'none — OK' : JSON.stringify(issues, null, 1));

/* 2 — render the official master */
const masterBytes = new Uint8Array(readFileSync('./assets/master-templates/capital-change-v1.docx'));
const result = renderMasterDocx(masterBytes, spec.masterDocx!, data, spec);
console.log('REPLACEMENTS:', result.replacements.length);
for (const r of result.replacements) {
  const to = r.to.length > 90 ? `${r.to.slice(0, 90)}…` : r.to;
  console.log(`  ${r.token}: ${to}`);
}

/* 3 — inspect the generated document.xml */
const files = unzipSync(result.bytes);
const xml = new TextDecoder().decode(files['word/document.xml']);
mkdirSync('/tmp/capital-test', { recursive: true });
writeFileSync('/tmp/capital-test/generated.docx', result.bytes);
writeFileSync('/tmp/capital-test/document.xml', xml);

const left = xml.match(/\{\{[a-zA-Z_]+\}\}/g);
console.log('\nLEFTOVER PLACEHOLDERS:', left ? JSON.stringify(left) : 'none — OK');

/* critical text checks */
const checks: [string, string][] = [
  ['application p11 six capitals', 'अधिकृत पूँजी रू. १,००,००० (एक लाख रुपैयाँ), जारी पूँजी रू. १,००,००० (एक लाख रुपैयाँ) तथा चुक्ता पूँजी रू. १,००,००० (एक लाख रुपैयाँ) बाट वृद्धि गरी अधिकृत पूँजी रू. २,००,००० (दुई लाख रुपैयाँ), जारी पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) तथा चुक्ता पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) कायम गर्ने'],
  ['decision1 old trio', 'हालको अधिकृत पूँजी रू. १,००,०००, जारी पूँजी रू. १,००,००० र चुक्ता पूँजी रू. १,००,००० लाई वृद्धि गरी'],
  ['decision1 new trio', 'अधिकृत पूँजी रू. २,००,००० (दुई लाख रुपैयाँ), जारी पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) तथा चुक्ता पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) कायम गर्ने'],
  ['decision2 swap', 'साबिकको पूँजी रू. १,००,००० (एक लाख रुपैयाँ) को सट्टा रू. २,००,००० (दुई लाख रुपैयाँ) कायम गर्ने'],
  ['three-col old क with shares', 'क) अधिकृत पूँजी रू. १,००,००० (एक लाख रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका १,००० थान'],
  ['three-col new क with shares', 'क) अधिकृत पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका २,००० थान'],
  ['MOA दफा ६ क', 'क) कम्पनीको अधिकृत पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका २,००० थान'],
  ['MOA दफा ६ ख', 'ख) कम्पनीको जारी पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका २,००० थान'],
  ['meeting date style', 'आज मिति २०८२ साल मंसिर महिना १५ गते का दिन'],
  ['application date style', 'मितिः २०८२ साल मंसिर महिना २० गते'],
  ['letter strip', 'पत्र संख्याः २०८२/०८३'],
  ['director in attendance', 'श्री अनुप श्रेष्ठ'],
  ['second attendee in attendance', 'श्री सरिता श्रेष्ठ'],
  ['attendance post prints', 'संचालक'],
  ['attendance table has no ठेगाना column', 'ठेगाना__ABSENT__'],
  ['subject intact', 'विषयः कम्पनीको पूँजी वृद्धि (परिवर्तन) अभिलेख गरी पाउँ ।'],
  ['act reference intact', 'कम्पनी ऐन, २०६३ को दफा २१, दफा ५६'],
  ['dristabha intact', 'द्रष्टव्यः यस प्रबन्धपत्रको अन्य दफाहरुमा कुनै परिवर्तन नगरी'],
  ['company name', 'एभरेष्ट टेक्नोलोजी प्रा. लि.'],
  ['pan', 'पान नं. ६०१२३४५६७']
];
let pass = 0, fail = 0;
for (const [label, needle] of checks) {
  const ok = needle.endsWith('__ABSENT__') ? !xml.includes(needle.replace('__ABSENT__', '')) : xml.includes(needle);
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}`);
  ok ? pass++ : fail++;
}
console.log(`\n${pass} passed, ${fail} failed`);

/* 4 — differing-values case: authorized 500000, issued 300000, paid 200000 → 1000000/800000/500000 */
const data2: FormData = {
  ...data,
  old_authorized_capital: '500000',
  old_issued_capital: '300000',
  old_paid_up_capital: '200000',
  new_authorized_capital: '1000000',
  new_issued_capital: '800000',
  new_paid_up_capital: '500000'
};
const issues2 = validateFormData(spec, data2);
console.log('\nDIFFERENT-VALUES VALIDATION:', issues2.length === 0 ? 'none — OK' : JSON.stringify(issues2));
const result2 = renderMasterDocx(masterBytes, spec.masterDocx!, data2, spec);
const xml2 = new TextDecoder().decode(unzipSync(result2.bytes)['word/document.xml']);
writeFileSync('/tmp/capital-test/document2.xml', xml2);
writeFileSync('/tmp/capital-test/generated2.docx', result2.bytes);
const checks2: [string, string][] = [
  ['application six distinct amounts', 'अधिकृत पूँजी रू. ५,००,००० (पाँच लाख रुपैयाँ), जारी पूँजी रू. ३,००,००० (तीन लाख रुपैयाँ) तथा चुक्ता पूँजी रू. २,००,००० (दुई लाख रुपैयाँ) बाट वृद्धि गरी अधिकृत पूँजी रू. १०,००,००० (दस लाख रुपैयाँ), जारी पूँजी रू. ८,००,००० (आठ लाख रुपैयाँ) तथा चुक्ता पूँजी रू. ५,००,००० (पाँच लाख रुपैयाँ) कायम गर्ने'],
  ['three-col old distinct', 'क) अधिकृत पूँजी रू. ५,००,००० (पाँच लाख रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका ५,००० थान'],
  ['MOA ख issued', 'ख) कम्पनीको जारी पूँजी रू. ८,००,००० (आठ लाख रुपैयाँ) हुनेछ, जसलाई प्रति शेयर रू. १००।– दरका ८,००० थान']
];
for (const [label, needle] of checks2) {
  console.log(`${xml2.includes(needle) ? 'PASS' : 'FAIL'} — ${label}`);
}
const left2 = xml2.match(/\{\{[a-zA-Z_]+\}\}/g);
console.log('LEFTOVER (case 2):', left2 ? JSON.stringify(left2) : 'none — OK');

/* 5 — inconsistent case must FAIL validation: issued > authorized */
const bad: FormData = { ...data, new_issued_capital: '3000000' };
const issues3 = validateFormData(spec, bad);
console.log('\nISSUED>AUTHORIZED BLOCKED:', issues3.some((i) => i.field === 'new_issued_capital') ? 'yes — OK' : 'NO — PROBLEM', JSON.stringify(issues3.filter(i => i.field === 'new_issued_capital')));
const bad2: FormData = { ...data, new_authorized_capital: '50000' };
const issues4 = validateFormData(spec, bad2);
console.log('DECREASE BLOCKED:', issues4.some((i) => i.field === 'new_authorized_capital') ? 'yes — OK' : 'NO — PROBLEM');
const bad3: FormData = { ...data, old_authorized_capital: '100001' };
const issues5 = validateFormData(spec, bad3);
console.log('NON-INTEGER SHARES BLOCKED:', issues5.some((i) => i.field === 'old_authorized_shares') ? 'yes — OK' : 'NO — PROBLEM');
db.close();
