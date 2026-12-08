/* Quick standalone test of the master-docx engine against the real
   application.docx (run with: bun scripts/test-master-engine.ts) */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { renderMasterDocx, readMasterDocumentXml, validateMasterBindings } from '../src/lib/engine/master-docx';
import { masterBindingSchema } from '../src/lib/engine/types';
import type { MasterDocxConfig, FormData, MasterBindingInput } from '../src/lib/engine/types';

const MASTER = readFileSync('/home/z/my-project/upload/application.docx');

const BINDINGS: MasterBindingInput[] = [
    { token: 'DATE', find: '२०८०।२।२५', fromField: 'application_date', valueTransform: 'bsDateDanda', repeatMode: 'none' },
    { token: 'COMPANY_NAME', find: 'ए. एण्ड एस. मार्केट', fromField: 'company_name', valueTransform: 'none', repeatMode: 'none' },
    { token: 'AUTHORIZED_PERSON', find: 'लक्ष्मी गौली', fromField: 'authorized_person', valueTransform: 'stripAdvocatePrefix', repeatMode: 'none' },
    { token: 'FOUNDERS', find: 'क) अनुप श्रेष्', fromField: 'founders', valueTransform: 'none', repeatMode: 'founderList', founderNameColumn: 'name_ne' }
  ];

const config: MasterDocxConfig = {
  r2Key: 'templates/master/company-registration/v2/master.docx',
  masterVersion: '1.0',
  bindings: masterBindingSchema.array().parse(BINDINGS)
};

const data: FormData = {
  application_date: '2083-08-02',
  company_name: 'एभरेष्ट टेक्नोलोजी',
  authorized_person: 'अधिवक्ता राम प्रसाद शर्मा',
  founders: [
    { name_ne: 'अनुप श्रेष्ठ', name_en: 'Anup Shrestha', citizenship_no: '12-01-75-01234', address: 'काठमाडौं', phone: '9841000000' },
    { name_ne: 'सीता कार्की', name_en: 'Sita Karki', citizenship_no: '', address: 'ललितपुर', phone: '' }
  ]
};

console.log('1. validateMasterBindings:', validateMasterBindings(readMasterDocumentXml(MASTER), config.bindings));
const result = renderMasterDocx(MASTER, config, data);
console.log('2. replacements:', JSON.stringify(result.replacements, null, 1));
console.log('3. founderCount:', result.founderCount, '| bytes:', result.bytes.byteLength);

mkdirSync('/tmp/master-out', { recursive: true });
writeFileSync('/tmp/master-out/generated.docx', result.bytes);

/* structural checks */
import { unzipSync, strFromU8 } from 'fflate';
const files = unzipSync(result.bytes);
const xml = strFromU8(files['word/document.xml']);
const masterFiles = unzipSync(MASTER);
const masterXml = strFromU8(masterFiles['word/document.xml']);

const checks: [string, boolean][] = [
  ['new date present', xml.includes('मितिः- २०८३।०८।०२')],
  ['new company present', xml.includes('एभरेष्ट टेक्नोलोजी')],
  ['new person present', xml.includes('राम प्रसाद शर्मा')],
  ['no advocate duplication', !xml.includes('अधिवक्ता अधिवक्ता')],
  ['founder 1', xml.includes('क) अनुप श्रेष्ठ')],
  ['founder 2', xml.includes('ख) सीता कार्की')],
  ['old date gone', !xml.includes('२०८०।२।२५')],
  ['old company gone', !xml.includes('ए. एण्ड एस. मार्केट')],
  ['old person gone', !xml.includes('लक्ष्मी गौली')],
  
  ['recipient kept', xml.includes('श्रीमान् रजिष्ट्रारज्यू, ')],
  ['subject kept', xml.includes('विषयः- – प्रा.लि. कम्पनी दर्ता गरिपाऊँ र अख्तियारी सम्बन्धमा ।')],
  ['main para kept', xml.includes('कम्पनी ऐन, २०६३ को दफा ४ को उपदफा (१) बमोंजिम')],
  ['tapasil kept', xml.includes('प्रवन्धपत्र तथा नियमावली २/२ प्रति')],
  ['sig sample kept', xml.includes('अख्तियारवालाको दस्तखत नमुना')],
  ['nibedak kept', xml.includes('निवेदक')],
  ['dastakhat kept', xml.includes('दस्तखत')],
  ['sectPr identical', xml.includes('<w:pgSz w:w="11906" w:h="16838"/>') && xml.includes('<w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800"')],
  ['bold kept on company run', (() => { const i = xml.indexOf('एभरेष्ट टेक्नोलोजी'); const runStart = xml.lastIndexOf('<w:r>', i); return xml.slice(runStart, i).includes('<w:b/>') && xml.slice(runStart, i).includes('w:ascii="Baloo"'); })()],
  ['bold kept on person run', (() => { const i = xml.indexOf('राम प्रसाद शर्मा'); const runStart = xml.lastIndexOf('<w:r>', i); return xml.slice(runStart, i).includes('<w:b/>'); })()],
  ['bold kept on founder runs', (() => { let ok = true; for (const nm of ['क) अनुप श्रेष्ठ', 'ख) सीता कार्की']) { const i = xml.indexOf(nm); const runStart = xml.lastIndexOf('<w:r>', i); ok = ok && i >= 0 && xml.slice(runStart, i).includes('<w:b/>'); } return ok; })()],
  ['old founder node gone', !xml.includes('>क) अनुप श्रेष्</w:t>')],
  ['styles.xml identical', Buffer.compare(Buffer.from(masterFiles['word/styles.xml']), Buffer.from(files['word/styles.xml'])) === 0],
  ['fontTable identical', Buffer.compare(Buffer.from(masterFiles['word/fontTable.xml']), Buffer.from(files['word/fontTable.xml'])) === 0],
  ['settings identical', Buffer.compare(Buffer.from(masterFiles['word/settings.xml']), Buffer.from(files['word/settings.xml'])) === 0],
  ['paragraph count = master + extra founders', (xml.match(/<w:p\s/g) ?? []).length === (masterXml.match(/<w:p\s/g) ?? []).length + 1]
];
let fail = 0;
for (const [name, pass] of checks) {
  console.log(`${pass ? '  ✓' : '  ✗ FAIL'} ${name}`);
  if (!pass) fail++;
}
console.log(fail === 0 ? 'ALL CHECKS PASSED' : `${fail} CHECKS FAILED`);
process.exit(fail === 0 ? 0 : 1);
