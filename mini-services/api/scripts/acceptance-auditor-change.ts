/* Engine-level acceptance test for the auditor-change master.
   Renders the official three-document pack (विशेष साधारण सभा /
   एकल शेयरधनीको निर्णय माइन्युट + दफा १११(३) जानकारी पत्र +
   लेखापरीक्षक नियुक्ति पत्र) with a full E2E test case and
   inspects the generated document.xml. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { renderMasterDocx } from '../src/lib/engine/master-docx';
import {
  templateSpecSchema,
  type TemplateSpec,
  type FormData
} from '../src/lib/engine/types';
import { deriveFormData } from '../src/lib/engine/master-docx';
import { validateFormData } from '../src/lib/engine/validate';

/* the published spec, straight from the database */
import { Database } from 'bun:sqlite';

const db = new Database('./data/kagazsetu.db', { readonly: true });
const tplRow = db
  .query("SELECT id FROM document_templates WHERE code = 'auditor-change'")
  .get() as { id: string };
if (!tplRow) {
  console.error('auditor-change template row not found — seed did not run');
  process.exit(1);
}
const verRow = db
  .query(
    "SELECT body_template_json FROM document_template_versions WHERE template_id = ? AND status != 'archived' ORDER BY version_no DESC LIMIT 1"
  )
  .get(tplRow.id) as { body_template_json: string };
const spec: TemplateSpec = templateSpecSchema.parse(JSON.parse(verRow.body_template_json));

/* the E2E test case — full pack: two attendees (first = chair),
   outgoing + incoming auditors, fee, dispatch numbers */
const data: FormData = {
  company_name: 'नेहा टेक प्रा. लि.',
  registration_no: '१२३४५६/७८/०८४',
  pan_vat_number: '६०१२३४५६७',
  registered_address: 'ललितपुर महानगरपालिका–११, ललितपुर',
  contact_no: '९८४१२३४५६७',
  letter_date: '2082-09-05',
  dispatch_no: '३०५',
  dispatch_no_appt: '३०६',
  meeting_date: '2082-08-15',
  audit_fiscal_year: '२०८२/०८३',
  resignation_date: '2082-08-01',
  attendance: [
    { name: 'राजेश शर्मा', post: 'अध्यक्ष', shares: '६०' },
    { name: 'सरिता श्रेष्ठ', post: 'संचालक', shares: '४०' }
  ],
  chairperson_name: '',
  chairperson_role: '',
  old_auditor_firm: 'एभरेष्ट अडिट तथा लेखापरीक्षण सेवा',
  old_auditor_name: 'सीए रामबाबु शर्मा',
  old_auditor_ican: '१२३४५',
  new_auditor_firm: 'हिमाल एकाउन्ट्स तथा अडिट प्रा.लि.',
  new_auditor_name: 'सीए कृष्णप्रसाद अधिकारी',
  new_auditor_ican: '६७८९०',
  new_auditor_pan: '६०१२३४५६७',
  new_auditor_address: 'काठमाडौं महानगरपालिका–१०, न्यूरोड, काठमाडौं',
  audit_fee: '30000'
};

/* 0 — derived fields (chairperson follows the first attendance row) */
const derived = deriveFormData(spec, data);
console.log('DERIVED chairperson_name:', derived.chairperson_name);
console.log('DERIVED chairperson_role:', derived.chairperson_role);

/* 1 — validation must pass */
const issues = validateFormData(spec, derived);
console.log('VALIDATION ISSUES:', issues.length === 0 ? 'none — OK' : JSON.stringify(issues, null, 1));

/* 2 — render the official master */
const masterBytes = new Uint8Array(readFileSync('./assets/master-templates/auditor-change-v1.docx'));
const result = renderMasterDocx(masterBytes, spec.masterDocx!, derived, spec);
console.log('REPLACEMENTS:', result.replacements.length);

/* 3 — inspect the generated document.xml */
const files = unzipSync(result.bytes);
const xml = new TextDecoder().decode(files['word/document.xml']);
mkdirSync('/tmp/auditor-change-test', { recursive: true });
writeFileSync('/tmp/auditor-change-test/generated.docx', result.bytes);
writeFileSync('/tmp/auditor-change-test/document.xml', xml);

const left = xml.match(/\{\{[a-zA-Z_0-9]+\}\}/g);
console.log('\nLEFTOVER PLACEHOLDERS:', left ? JSON.stringify(left) : 'none — OK');
const leftSample = xml.includes('रमेश') || xml.includes('shareholder');
console.log('SAMPLE-DATA LEAKS:', leftSample ? 'FOUND — FAIL' : 'none — OK');

/* critical text checks */
const checks: [string, string][] = [
  ['minute opening with chair', 'आज मिति २०८२ साल मंसिर महिना १५ गते का दिन यस नेहा टेक प्रा. लि. को अध्यक्ष श्री राजेश शर्मा को अध्यक्षतामा'],
  ['title intact', 'विशेेष साधारण सभा / एकल शेयरधनीको निर्णय (माइन्युट)'],
  ['act ref intact', 'कम्पनी ऐन, २०६३ को दफा १११, ११२ तथा ११३ बमोजिम लेखापरीक्षक परिवर्तन एवं'],
  ['attendance row 1', 'राजेश शर्मा'],
  ['attendance row 2 name', 'सरिता श्रेष्ठ'],
  ['attendance row 2 post', 'संचालक'],
  ['attendance shares', '६०'],
  ['proposal 1 old auditor', 'साविकका लेखापरीक्षक एभरेष्ट अडिट तथा लेखापरीक्षण सेवा (प्रोप्राइटर / पार्टनरः सीए रामबाबु शर्मा, ICAN सदस्यता नं. १२३४५)'],
  ['proposal 2 new auditor', 'लेखापरीक्षक हिमाल एकाउन्ट्स तथा अडिट प्रा.लि. (लेखापरीक्षकः सीए कृष्णप्रसाद अधिकारी, ICAN सदस्यता नं. ६७८९०, पान नं. ६०१२३४५६७)'],
  ['decision 1 resignation date', 'राजीनामा / कार्यकाल समाप्ति मिति २०८२।०८।०१ देखि लागू हुने गरी'],
  ['decision 2 fee', 'रू. ३०,०००।–'],
  ['decision 2 fy + firm', 'आर्थिक वर्ष २०८२/०८३ को लागि कम्पनीको हिसाब–किताब'],
  ['decision 3 authority', 'यस कम्पनीका अध्यक्ष श्री राजेश शर्मा लाई पूर्ण'],
  ['111(3) intimation subject', 'विषयः आ.व. २०८२/०८३ को लागि लेखापरीक्षक परिवर्तन एवं नयाँ लेखापरीक्षक नियुक्ति जानकारी सम्बन्धमा ।'],
  ['letter strip intimation', 'चलानी नं.ः ३०५'],
  ['letter strip appointment', 'चलानी नं.ः ३०६'],
  ['letter date danda', 'मितिः २०८२।०९।०५'],
  ['registrar addressee intact', 'श्री रजिष्ट्रारज्यू,'],
  ['intimation body 111(3)', 'कम्पनी ऐन, २०६३ को दफा १११(३) बमोजिम जानकारी एवं अभिलेखको लागि सादर अनुरोध गर्दछु ।'],
  ['appointment addressee', 'श्री हिमाल एकाउन्ट्स तथा अडिट प्रा.लि.,'],
  ['appointment subject', 'विषयः आ.व. २०८२/०८३ को लेखापरीक्षक (Auditor) पदमा नियुक्ति गरिएको बारे ।'],
  ['appointment fee', 'रू. ३०,०००।– पारिश्रमिक'],
  ['contact in signature', 'सम्पर्क नं.ः ९८४१२३४५६७'],
  ['signature post', 'पदः अध्यक्ष'],
  ['annex list intact', 'नवनियुक्त लेखापरीक्षकको मञ्जुरीनामा (Acceptance Letter), ICAN प्रमाणपत्र'],
  ['closing statement intact', 'अन्य छलफलको विषय नभएकोले सभा / बैठक समापन गरियो ।']
];
let pass = 0, fail = 0;
for (const [label, needle] of checks) {
  const ok = xml.includes(needle);
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}`);
  ok ? pass++ : fail++;
}

/* 4 — single-attendee case: one row must rebuild the table cleanly */
const dataSingle: FormData = {
  ...data,
  attendance: [{ name: 'राजेश शर्मा', post: 'अध्यक्ष', shares: '१००' }]
};
const derivedSingle = deriveFormData(spec, dataSingle);
const resultSingle = renderMasterDocx(masterBytes, spec.masterDocx!, derivedSingle, spec);
const xmlSingle = new TextDecoder().decode(unzipSync(resultSingle.bytes)['word/document.xml']);
const leftSingle = xmlSingle.match(/\{\{[a-zA-Z_0-9]+\}\}/g);
console.log('\nSINGLE-ATTENDEE leftover placeholders:', leftSingle ? JSON.stringify(leftSingle) : 'none — OK');
const singleOk = !xmlSingle.includes('सरिता श्रेष्ठ') && xmlSingle.includes('१००');
console.log(`${singleOk ? 'PASS' : 'FAIL'} — single attendee: second sample row gone, shares print`);
singleOk ? pass++ : fail++;
const issuesSingle = validateFormData(spec, derivedSingle);
console.log('SINGLE-ATTENDEE validation:', issuesSingle.length === 0 ? 'none — OK' : JSON.stringify(issuesSingle));
if (issuesSingle.length === 0) { pass++; } else { fail++; }

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
