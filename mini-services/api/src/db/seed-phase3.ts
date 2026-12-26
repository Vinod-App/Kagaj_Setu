/* ═══════════════════════════════════════════════════════════════
   Phase 3 seed — portal + CMS data (idempotent, INSERT OR IGNORE)

   Adds:
     • the remaining government offices required by the Phase 3 spec
       (District Administration Office, Municipality, Other Govt.)
     • 7 additional document services (director change,
       amendment, cancellation, industry/business
       registration, business agreements, other legal documents)
     • purpose / eligibility / attachments / related for ALL services
     • home CMS page (hero + how-it-works sections) with SEO defaults
     • managed navigation (header + footer columns)
     • testimonials (public portal section)
     • footer/site settings (about text, address, legal note)

   Every write is guarded so an admin's edits survive a re-seed.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database } from '../types';
import { uuid } from '../lib/ids';

interface Bi {
  en: string;
  ne: string;
}
const bi = (en: string, ne: string): Bi => ({ en, ne });

/* ── 1. Additional government offices (spec §2) ─────────────── */

const EXTRA_OFFICES: { name: Bi; short: string; icon: string; note: Bi }[] = [
  {
    name: bi('District Administration Office', 'जिल्ला प्रशासन कार्यालय'),
    short: 'DAO',
    icon: 'shield-check',
    note: bi('dao.moha.gov.np · recommendations, registration', 'डिएओ · सिफारिस, दर्ता')
  },
  {
    name: bi('Municipality / Rural Municipality', 'नगरपालिका / गाउँपालिका'),
    short: 'Municipality',
    icon: 'home',
    note: bi('Business registration, house tax, recommendations', 'व्यवसाय दर्ता, घरजग्गा कर, सिफारिस')
  },
  {
    name: bi('Other Government Institutions', 'अन्य सरकारी निकाय'),
    short: 'Other Govt',
    icon: 'landmark',
    note: bi('Boards, authorities, hydropower, SEBON filings', 'बोर्ड, प्राधिकरण, जलविद्युत्, सेबोन')
  }
];

/* ── 2. New document services (spec §3) ─────────────────────── */

interface NewService {
  slug: string;
  cat: string;
  icon: string;
  title: Bi;
  office: string;
  desc: Bi;
  free: boolean;
  price: number;
  mins: number;
  tag?: Bi;
  docs: number;
  purpose: Bi;
  eligibility: Bi;
  requirements: Bi[];
  attachments: Bi[];
  steps: Bi[];
  faq: { q: Bi; a: Bi }[];
  related: string[];
}

const NEW_SERVICES: NewService[] = [
  {
    slug: 'director-change',
    cat: 'amend',
    icon: 'user-check',
    title: bi('Director Appointment / Removal', 'निर्देशक नियुक्ति / हटाइ'),
    office: 'OCR / CAMIS',
    desc: bi(
      'Appoint a new director or record a resignation — consent letter, board resolution and OCR Form 9/10 pack with the updated director board.',
      'नयाँ निर्देशक नियुक्ति वा राजीनामा अभिलेख — स्वीकृति पत्र, सञ्चालक निर्णय र फारम ९/१० को प्याक, अद्यावधिक निर्देशक मण्डलसहित।'
    ),
    free: false,
    price: 800,
    mins: 7,
    docs: 4210,
    purpose: bi(
      'Keep the legal director board at OCR current — required for bank accounts, licences and every official filing.',
      'कार्यालय रजिस्ट्रारमा निर्देशक मण्डल अद्यावधिक राख्नुहोस् — बैंक खाता, इजाजत र हरेक आधिकारिक पेशका लागि आवश्यक।'
    ),
    eligibility: bi(
      'Any OCR-registered company; the incoming director must consent and not be disqualified under the Companies Act.',
      'कार्यालय रजिस्ट्रारमा दर्ता कुनै पनि कम्पनी; नयाँ निर्देशकले स्वीकृति दिनुपर्ने र कम्पनी ऐनअन्तर्गत अयोग्य नहुनुपर्ने।'
    ),
    requirements: [
      bi('Incoming director citizenship + photo', 'नयाँ निर्देकको नागरिकता + फोटो'),
      bi('Written consent of the incoming director', 'नयाँ निर्देशकको लिखित स्वीकृति'),
      bi('Board resolution for the change', 'परिवर्तनको सञ्चालक निर्णय'),
      bi('Current director list', 'हालका निर्देशकको सूची')
    ],
    attachments: [
      bi('Consent letter with signature', 'हस्ताक्षरसहित स्वीकृति पत्र'),
      bi('Resignation letter (for removal)', 'राजीनामा पत्र (हटाइको अवस्थामा)'),
      bi('Citizenship certificate copy', 'नागरिकता प्रमाणपत्रको प्रतिलिपि'),
      bi('Company registration certificate copy', 'कम्पनी दर्ता प्रमाणपत्रको प्रतिलिपि')
    ],
    steps: [
      bi('Collect consent / resignation letters', 'स्वीकृति / राजीनामा पत्र सङ्कलन'),
      bi('Pass and minute the board resolution', 'सञ्चालक निर्णय पारित गरी अभिलेख'),
      bi('File Form 9/10 pack at OCR / CAMIS', 'क्यामिसमा फारम ९/१० पेश'),
      bi('Download the updated director board', 'अद्यावधिक निर्देशक मण्डल डाउनलोड')
    ],
    faq: [
      {
        q: bi('How many directors are required?', 'कति निर्देशक चाहिन्छ?'),
        a: bi(
          'A private limited company needs at least one director resident in Nepal at all times.',
          'प्रा.लि. कम्पनीमा कुनै पनि बेला कम्तीमा एक जना नेपालमा बसोबास गर्ने निर्देशक आवश्यक हुन्छ।'
        )
      }
    ],
    related: ['shareholder-change', 'company-amendment', 'board-minute']
  },
  {
    slug: 'company-amendment',
    cat: 'amend',
    icon: 'pen',
    title: bi('MOA / AOA Amendment', 'प्रवन्धपत्र / नियमावली संशोधन'),
    office: 'OCR / CAMIS',
    desc: bi(
      'Amend objectives, rights or governing clauses — special resolution, amended MOA/AOA sections and the OCR amendment pack, drafted to statutory wording.',
      'उद्देश्य, अधिकार वा सञ्चालन धारा परिमार्जन — विशेष निर्णय, संशोधित प्रवन्धपत्र/नियमावली र कार्यालयको संशोधन प्याक, कानुनी शब्दावलीमै।'
    ),
    free: false,
    price: 1200,
    mins: 10,
    docs: 2380,
    purpose: bi(
      'Change what the company is legally allowed to do, or how it is governed, with an OCR-registered amendment.',
      'कम्पनीले कानुनी रूपमा गर्न पाउने काम वा सञ्चालन ढाँचा परिवर्तन गर्न कार्यालयमा दर्ता भएको संशोधनसहित।'
    ),
    eligibility: bi(
      'Registered companies; objective amendments need a special resolution passed by 75% of voting shares.',
      'दर्ता कम्पनीहरू; उद्देश्य संशोधनका लागि ७५% मतदान शेयरको विशेष निर्णय आवश्यक।'
    ),
    requirements: [
      bi('Current MOA / AOA clauses to change', 'परिवर्तन गर्नुपर्ने हालका धाराहरू'),
      bi('Proposed new wording', 'प्रस्तावित नयाँ पाठ'),
      bi('Special resolution date & AGM/EGM detail', 'विशेष निर्णय मिति र सभा विवरण'),
      bi('Shareholder voting breakdown', 'शेयरधनी मत विवरण')
    ],
    attachments: [
      bi('Certified copy of the special resolution', 'विशेष निर्णयको प्रमाणित प्रतिलिपि'),
      bi('Amended MOA / AOA full text', 'संशोधित प्रवन्धपत्र / नियमावली पूरा पाठ'),
      bi('Meeting notice & attendance record', 'सभा सूचना र उपस्थिति अभिलेख'),
      bi('Company registration certificate copy', 'कम्पनी दर्ता प्रमाणपत्रको प्रतिलिपि')
    ],
    steps: [
      bi('Draft the new clauses in statutory wording', 'नयाँ धारा कानुनी शब्दावलीमा मस्यौदा'),
      bi('Convene the meeting & pass the special resolution', 'सभा बोलाई विशेष निर्णय पारित'),
      bi('File the amendment pack at OCR', 'कार्यालयमा संशोधन प्याक पेश'),
      bi('Receive the amended certificate', 'संशोधित प्रमाणपत्र प्राप्त')
    ],
    faq: [
      {
        q: bi('How long does OCR take?', 'कार्यालयले कति समय लिन्छ?'),
        a: bi(
          'Most amendments are approved within 3 working days of a complete submission.',
          'पूरो पेश भएको ३ कार्य दिनभित्र अधिकांश संशोधन स्वीकृत हुन्छ।'
        )
      }
    ],
    related: ['company-registration', 'name-change', 'capital-change']
  },
  {
    slug: 'company-cancellation',
    cat: 'company',
    icon: 'shield-x',
    title: bi('Company Registration Cancellation', 'कम्पनी दर्ता रद्द'),
    office: 'OCR / CAMIS',
    desc: bi(
      'Voluntarily wind up and cancel a company — special resolution, asset & liability clearance statement, tax clearance and the OCR Form 34 pack.',
      'स्वेच्छाले कम्पनी बन्द गरी दर्ता रद्द — विशेष निर्णय, सम्पत्ति/दायित्व चुक्ता विवरण, कर चुक्ता र फारम ३४ को प्याक।'
    ),
    free: false,
    price: 1500,
    mins: 14,
    docs: 1160,
    purpose: bi(
      'Legally close a company that has stopped trading so directors are no longer liable for filings and fees.',
      'व्यापार बन्द भएको कम्पनी कानुनी रूपमा बन्द गर्नुहोस् — निर्देशकहरू पेश तथा शुल्कको दायित्वबाट मुक्त हुन।'
    ),
    eligibility: bi(
      'Companies with no outstanding debts, settled assets and a valid IRD tax clearance certificate.',
      'बाँकी ऋण नभएको, सम्पत्ति निपटान भएको र राजस्वबाट कर चुक्ता प्रमाणपत्र भएका कम्पनी।'
    ),
    requirements: [
      bi('Special resolution to wind up', 'बन्द गर्ने विशेष निर्णय'),
      bi('Asset & liability clearance statement', 'सम्पत्ति / दायित्व चुक्ता विवरण'),
      bi('IRD tax clearance certificate', 'आईआरडी कर चुक्ता प्रमाणपत्र'),
      bi('Company documents for surrender', 'बुझाउनुपर्ने कम्पनी कागजात')
    ],
    attachments: [
      bi('Certified special resolution', 'प्रमाणित विशेष निर्णय'),
      bi('Tax clearance certificate', 'कर चुक्ता प्रमाणपत्र'),
      bi('Final balance sheet', 'अन्तिम बासलात'),
      bi('Surrendered registration certificate', 'बुझाइएको दर्ता प्रमाणपत्र')
    ],
    steps: [
      bi('Pass the winding-up special resolution', 'बन्द गर्ने विशेष निर्णय पारित'),
      bi('Obtain IRD tax clearance', 'राजस्वबाट कर चुक्ता लिनुहोस्'),
      bi('Publish the notice & settle liabilities', 'सूचना प्रकाशन र दायित्व निपटान'),
      bi('File Form 34 & surrender the certificate', 'फारम ३४ पेश गरी प्रमाणपत्र बुझाउनुहोस्')
    ],
    faq: [
      {
        q: bi('Can it be reversed later?', 'पछि फिर्ता हुन्छ?'),
        a: bi(
          'Cancellation is final once OCR strikes the company off; a new registration is required to trade again.',
          'कार्यालयले नाम हटाइसकेपछि रद्द अन्तिम हुन्छ; पुनः व्यापार गर्न नयाँ दर्ता चाहिन्छ।'
        )
      }
    ],
    related: ['liquidation', 'tax-return', 'board-minute']
  },
  {
    slug: 'industry-registration',
    cat: 'company',
    icon: 'factory',
    title: bi('Industry Registration Certificate', 'उद्योग दर्ता प्रमाणपत्र'),
    office: 'DOI',
    desc: bi(
      'Register a manufacturing or processing industry at the Department of Industry — feasibility summary, fixed & working capital detail and the DOI application pack.',
      'उद्योग विभागमा उत्पादन तथा प्रशोधन उद्योग दर्ता — सम्भाव्यता सारांश, स्थिर तथा चालु पुँजी विवरण र विभागको निवेदन प्याक।'
    ),
    free: false,
    price: 1000,
    mins: 11,
    docs: 1890,
    tag: bi('New', 'नयाँ'),
    purpose: bi(
      'Obtain the DOI registration that manufacturing industries need for operation, VAT benefits and bank financing.',
      'उत्पादन उद्योगहरूलाई सञ्चालन, भ्याट सुविधा र बैंक वित्तका लागि चाहिने विभाग दर्ता प्राप्त गर्नुहोस्।'
    ),
    eligibility: bi(
      'Companies with a defined manufacturing process, premises and minimum fixed capital per DOI rules.',
      'उत्पादन प्रक्रिया, भवन र विभागको न्यूनतम स्थिर पुँजी भएका कम्पनी।'
    ),
    requirements: [
      bi('Industry type & products', 'उद्योगको प्रकार र उत्पादन'),
      bi('Fixed & working capital (NPR)', 'स्थिर र चालु पुँजी (रु.)'),
      bi('Machinery & manpower plan', 'मेशिनरी र जनशक्ति योजना'),
      bi('Premises / land ownership detail', 'भवन / जग्गा विवरण')
    ],
    attachments: [
      bi('Company registration certificate', 'कम्पनी दर्ता प्रमाणपत्र'),
      bi('Land / building ownership or lease deed', 'जग्गा / भवन धनी प्रमाण वा लिज सम्झौता'),
      bi('Machinery quotation or invoice', 'मेशिनरी कोटेशन वा बिल'),
      bi('Environment study letter (if applicable)', 'वातावरण अध्ययन पत्र (लागू भएमा)')
    ],
    steps: [
      bi('Prepare the feasibility & capital summary', 'सम्भाव्यता र पुँजी सारांश तयार'),
      bi('Submit the DOI application pack', 'विभागमा निवेदन प्याक पेश'),
      bi('Inspection & clarification round', 'निरीक्षण र स्पष्टीकरण चरण'),
      bi('Collect the registration certificate', 'दर्ता प्रमाणपत्र प्राप्त')
    ],
    faq: [
      {
        q: bi('Does this replace company registration?', 'कम्पनी दर्ताको विकल्प हो?'),
        a: bi(
          'No — the company must exist at OCR first; DOI registration adds the industry licence on top.',
          'होइन — पहिले कार्यालय रजिस्ट्रारमा कम्पनी हुनुपर्छ; विभाग दर्ता त्यसमाथि थपिने इजाजत हो।'
        )
      }
    ],
    related: ['company-registration', 'pan-vat', 'trademark']
  },
  {
    slug: 'business-registration',
    cat: 'local',
    icon: 'store',
    title: bi('Business / Sole Proprietorship Registration', 'व्यवसाय / एकल स्वामित्व दर्ता'),
    office: 'Municipality',
    desc: bi(
      'Register a shop, firm or sole proprietorship at your municipality — application, ward recommendation and PAN linkage, with the local tax schedule.',
      'पसल, फर्म वा एकल स्वामित्व व्यवसाय नगरपालिकामा दर्ता — निवेदन, वडा सिफारिस र प्यान लिंकेज, स्थानीय कर तालिकासहित।'
    ),
    free: true,
    price: 0,
    mins: 9,
    docs: 9640,
    purpose: bi(
      'Get the municipal business certificate needed to open a bank account, issue invoices and operate legally.',
      'बैंक खाता खोल्न, बिल जारी गर्न र कानुनी रूपमा सञ्चालन गर्न चाहिने नगरपालिकाको व्यवसाय प्रमाणपत्र लिनुहोस्।'
    ),
    eligibility: bi(
      'Nepali citizens operating a business within a municipality or rural municipality boundary.',
      'नगरपालिका वा गाउँपालिका क्षेत्रभित्र व्यवसाय गर्ने नेपाली नागरिक।'
    ),
    requirements: [
      bi('Business name & nature', 'व्यवसायको नाम र प्रकृति'),
      bi('Owner citizenship detail', 'स्वामीको नागरिकता विवरण'),
      bi('Business premises & ward no.', 'व्यवसाय स्थल र वडा नं.'),
      bi('Estimated annual turnover', 'अनुमानित वार्षिक कारोबार')
    ],
    attachments: [
      bi('Owner citizenship certificate copy', 'स्वामीको नागरिकता प्रतिलिपि'),
      bi('Passport-size photo', 'पासपोर्ट साइज फोटो'),
      bi('Premises rent deed or ownership proof', 'स्थल भाडा सम्झौता वा धनी प्रमाण'),
      bi('Ward recommendation letter', 'वडा सिफारिस पत्र')
    ],
    steps: [
      bi('Fill the municipal application', 'नगरपालिका निवेदन भर्नुहोस्'),
      bi('Attach ward recommendation', 'वडा सिफारिस जोड्नुहोस्'),
      bi('Pay the local registration fee', 'स्थानीय दर्ता शुल्क तिर्नुहोस्'),
      bi('Collect the certificate & register PAN', 'प्रमाणपत्र लिई प्यान दर्ता गर्नुहोस्')
    ],
    faq: [
      {
        q: bi('Do I also need PAN?', 'प्यान पनि चाहिन्छ?'),
        a: bi(
          'Yes — we generate the IRD PAN application in the same flow once the municipal certificate is issued.',
          'चाहिन्छ — नगरपालिका प्रमाणपत्र आएपछि उही प्रक्रियामा राजस्वको प्यान निवेदन पनि तयार हुन्छ।'
        )
      }
    ],
    related: ['pan-vat', 'ward-recommendation', 'industry-registration']
  },
  {
    slug: 'business-agreements',
    cat: 'contract',
    icon: 'handshake',
    title: bi('Business Agreements (Supply / Distribution / Franchise)', 'व्यवसायिक सम्झौता (आपूर्ति / वितरण / फ्रेन्चाइज)'),
    office: 'Private',
    desc: bi(
      'Bilingual supply, distribution, dealership and franchise agreements — payment terms, territory, IP use, termination and dispute clauses drafted to Nepali law.',
      'द्विभाषी आपूर्ति, वितरण, डिलरशिप र फ्रेन्चाइज सम्झौता — भुक्तानी सर्त, क्षेत्र, बौद्धिक सम्पत्ति प्रयोग, समापन र विवाद धारा नेपाली कानुनअनुसार।'
    ),
    free: false,
    price: 1400,
    mins: 12,
    docs: 2050,
    purpose: bi(
      'Put commercial relationships in writing so terms, territory and payment rights are enforceable.',
      'व्यापारिक सम्बन्धलाई लिखित रूप दिनुहोस् — सर्त, क्षेत्र र भुक्तानी अधिकार कार्यान्वयनयोग्य हुन।'
    ),
    eligibility: bi('Any registered business or company entering a commercial relationship.', 'व्यापारिक सम्बन्धमा रहेको दर्ता व्यवसाय वा कम्पनी।'),
    requirements: [
      bi('Both parties & their registration numbers', 'दुवै पक्ष र दर्ता नम्बर'),
      bi('Products / services covered', 'समेटिने उत्पादन / सेवा'),
      bi('Territory, duration & exclusivity', 'क्षेत्र, अवधि र एकल अधिकार'),
      bi('Payment & delivery terms', 'भुक्तानी र ओसारपसार सर्त')
    ],
    attachments: [
      bi('Registration certificates of both parties', 'दुवै पक्षको दर्ता प्रमाणपत्र'),
      bi('Authorized signatory details', 'अधिकृत हस्ताक्षरकर्ता विवरण'),
      bi('Price list / annex (if any)', 'मूल्य सूची / अनुलग्नक (भएमा)'),
      bi('PAN certificates', 'प्यान प्रमाणपत्र')
    ],
    steps: [
      bi('Collect party & term details', 'पक्ष र सर्त विवरण सङ्कलन'),
      bi('Draft the bilingual agreement', 'द्विभाषी सम्झौता मस्यौदा'),
      bi('Review clauses with both parties', 'दुवै पक्षसँग धारा समीक्षा'),
      bi('Execute with witnesses & notarize if needed', 'साक्षीसाथ हस्ताक्षर, आवश्यक परे नोटरी')
    ],
    faq: [
      {
        q: bi('Is notarization required?', 'नोटरी अनिवार्य छ?'),
        a: bi(
          'Most commercial agreements are valid on signature; notarization strengthens evidence for court.',
          'धेरैजसो व्यवसायिक सम्झौता हस्ताक्षरमै बाध्यकारी हुन्छ; अदालतका लागि प्रमाण बलियो बनाउन नोटरी गराउन सकिन्छ।'
        )
      }
    ],
    related: ['nda', 'employment-contract', 'rent-agreement']
  },
  {
    slug: 'other-legal-documents',
    cat: 'court',
    icon: 'file-text',
    title: bi('Other Legal Documents & Notary Drafts', 'अन्य कानुनी कागजात तथा नोटरी मस्यौदा'),
    office: 'Court / Notary',
    desc: bi(
      'Affidavits, deeds, declarations, bakspatra and custom legal drafts — pick a base format and our wizard adapts it to your facts.',
      'हलफनामा, लिखत, घोषणा, बकसपत्र र अन्य कानुनी मस्यौदा — आधार ढाँचा छानेर आफ्नो तथ्यअनुसार मिलाउनुहोस्।'
    ),
    free: false,
    price: 800,
    mins: 10,
    docs: 5320,
    purpose: bi(
      'Prepare any remaining legal or notarial document in the correct statutory layout without visiting a lawyer for the first draft.',
      'पहिलो मस्यौदाका लागि वकिलसम्म धाउनु पर्दैन — बाँकी कानुनी/नोटरी कागजात तोकिएकै ढाँचामा तयार गर्नुहोस्।'
    ),
    eligibility: bi('Any individual or business needing a written legal draft.', 'लिखित कानुनी मस्यौदा चाहिने कुनै पनि व्यक्ति वा व्यवसाय।'),
    requirements: [
      bi('Document type & purpose', 'कागजातको प्रकार र उद्देश्य'),
      bi('Party names & addresses', 'पक्षका नाम र ठेगाना'),
      bi('Key facts in order', 'मुख्य तथ्य क्रमबद्ध'),
      bi('Date & place of execution', 'तयार गर्ने मिति र स्थान')
    ],
    attachments: [
      bi('Citizenship certificates of parties', 'पक्षको नागरिकता प्रमाणपत्र'),
      bi('Supporting documents for the facts', 'तथ्य पुष्टि गर्ने कागजात'),
      bi('Photos (identity purpose, if needed)', 'फोटो (पहिचानका लागि, चाहिएमा)')
    ],
    steps: [
      bi('Choose the closest base format', 'सबैभन्दा मिल्ने आधार ढाँचा छान्नुहोस्'),
      bi('Fill the guided facts wizard', 'निर्देशित विजार्ड भर्नुहोस्'),
      bi('Preview in statutory layout', 'कानुनी ढाँचामा हेर्नुहोस्'),
      bi('Export & visit the notary / court', 'निर्यात गरी नोटरी / अदालत जानुहोस्')
    ],
    faq: [
      {
        q: bi('Can you notarize for me?', 'तपाईं नै नोटरी गरिदिनुहुन्छ?'),
        a: bi(
          'We prepare the draft; a licensed notary signs and seals it — our guide lists notaries near you.',
          'हामी मस्यौदा तयार गर्छौं; लाइसेन्स प्राप्त नोटरीले हस्ताक्षर/छाप लगाउँछ — नजिकका नोटरीको सूची पनि छ।'
        )
      }
    ],
    related: ['ghoshana-patra', 'power-of-attorney', 'court-plaint']
  }
];

/* ── 3. Detail upgrades for the 22 Phase-1 services ─────────── */

interface ServiceDetailUpgrade {
  slug: string;
  purpose: Bi;
  eligibility: Bi;
  attachments: Bi[];
  related: string[];
}

const SERVICE_UPGRADES: ServiceDetailUpgrade[] = [
  {
    slug: 'company-registration',
    purpose: bi('Incorporate a new private limited company at OCR with a complete, error-free CAMIS application pack.', 'क्यामिस निवेदन प्याक त्रुटिरहित बनाई प्रा.लि. कम्पनी दर्ता गर्नुहोस्।'),
    eligibility: bi('At least one promoter with Nepali citizenship (or approved foreign investment structure).', 'कम्तीमा एक नेपाली नागरिकता भएको प्रवर्तक (वा स्वीकृत वैदेशिक लगानी संरचना)।'),
    attachments: [
      bi('Citizenship certificates of all promoters', 'सबै प्रवर्तकको नागरिकता प्रमाणपत्र'),
      bi('Witness citizenship copies', 'साक्षीको नागरिकता प्रतिलिपि'),
      bi('Premises rent deed / ownership proof', 'स्थल भाडा सम्झौता / धनी प्रमाण'),
      bi('Name approval receipt from CAMIS', 'क्यामिस नाम स्वीकृति रसिद')
    ],
    related: ['pan-vat', 'business-registration', 'company-registration-application']
  },
  {
    slug: 'address-change',
    purpose: bi('Move the registered address of a company across wards, municipalities or districts with the OCR Form 11 pack.', 'फारम ११ प्याकसहित कम्पनीको दर्ता ठेगाना वडा, नगरपालिका वा जिल्ला परिवर्तन गर्नुहोस्।'),
    eligibility: bi('Companies with a board resolution approving the new address.', 'नयाँ ठेगाना स्वीकृत सञ्चालक निर्णय भएका कम्पनी।'),
    attachments: [
      bi('Board resolution for address change', 'ठेगाना परिवर्तनको सञ्चालक निर्णय'),
      bi('New premises rent deed / ownership proof', 'नयाँ स्थल भाडा सम्झौता / धनी प्रमाण'),
      bi('Ward recommendation of the new address', 'नयाँ ठेगानाको वडा सिफारिस'),
      bi('Company registration certificate copy', 'कम्पनी दर्ता प्रमाणपत्रको प्रतिलिपि')
    ],
    related: ['name-change', 'ward-recommendation']
  },
  {
    slug: 'name-change',
    purpose: bi('Change the registered name of a company with a special resolution and the OCR Form 18 pack.', 'विशेष निर्णय र फारम १८ प्याकसहित कम्पनीको दर्ता नाम परिवर्तन गर्नुहोस्।'),
    eligibility: bi('Companies with no pending OCR action and a passed special resolution.', 'कार्यालयमा विचल्ली कारबाही नभएको र विशेष निर्णय पारित भएका कम्पनी।'),
    attachments: [
      bi('Certified special resolution', 'प्रमाणित विशेष निर्णय'),
      bi('New name approval from CAMIS', 'क्यामिसबाट नयाँ नाम स्वीकृति'),
      bi('Minutes of the meeting', 'सभाको निर्णय अभिलेख'),
      bi('Original registration certificate', 'मूल दर्ता प्रमाणपत्र')
    ],
    related: ['address-change', 'company-amendment']
  },
  {
    slug: 'capital-change',
    purpose: bi('Increase or reduce authorised / paid-up capital with board approval and the OCR Form 20/21 pack.', 'सञ्चालक स्वीकृति र फारम २०/२१ प्याकसहित स्वीकृत / चुक्ता पुँजी वृद्धि वा घटाउनुहोस्।'),
    eligibility: bi('Companies whose AOA permits the change; reductions need creditor clearance.', 'नियमावलीले अनुमति दिएका कम्पनी; घटाउँदा लेनदार चुक्ता आवश्यक।'),
    attachments: [
      bi('Board / special resolution', 'सञ्चालक / विशेष निर्णय'),
      bi('Updated share ledger', 'अद्यावधिक शेयर खाता'),
      bi('Bank voucher for capital deposit', 'पुँजी जम्मा भौचर'),
      bi('Latest financial statements', 'पछिल्लो वित्तीय विवरण')
    ],
    related: ['share-transfer', 'company-amendment']
  },
  {
    slug: 'share-transfer',
    purpose: bi('Transfer shares between parties with a deed, board approval and the OCR / IRD record update.', 'सम्झौदा, सञ्चालक स्वीकृति र कार्यालय/राजस्व अभिलेख अद्यावधिकसहित शेयर हस्तान्तरण गर्नुहोस्।'),
    eligibility: bi('Private companies whose AOA does not restrict the transfer; seller must hold clear title.', 'नियमावलीले रोक नलगाएका प्रा.लि. कम्पनी; बेच्नेको स्वामित्व स्पष्ट हुनुपर्छ।'),
    attachments: [
      bi('Transfer deed signed by both parties', 'दुवै पक्षले हस्ताक्षर गरेको सम्झौदा'),
      bi('Original share certificate', 'मूल शेयर प्रमाणपत्र'),
      bi('Citizenship certificates of transferor & transferee', 'हस्तान्तरण गर्ने र लिनेको नागरिकता'),
      bi('Board approval minute', 'सञ्चालक स्वीकृति निर्णय')
    ],
    related: ['shareholder-change', 'agm-minutes']
  },
  {
    slug: 'liquidation',
    purpose: bi('Wind up a solvent company through voluntary liquidation — resolution, liquidator appointment and final accounts.', 'सम्पत्ति भएको कम्पनी स्वेच्छा परिसमापन गर्नुहोस् — निर्णय, परिसमापनकर्ता नियुक्ति र अन्तिम लेखा।'),
    eligibility: bi('Solvent companies able to pay all creditors within the liquidation period.', 'परिसमापन अवधिभित्र सबै लेनदार तिर्न सक्ने कम्पनी।'),
    attachments: [
      bi('Special resolution for liquidation', 'परिसमापनको विशेष निर्णय'),
      bi('Liquidator consent & details', 'परिसमापनकर्ता स्वीकृति र विवरण'),
      bi('Asset & liability statement', 'सम्पत्ति / दायित्व विवरण'),
      bi('Tax clearance certificate', 'कर चुक्ता प्रमाणपत्र')
    ],
    related: ['company-cancellation', 'tax-return']
  },
  {
    slug: 'prati-lipi',
    purpose: bi('Obtain a certified copy (प्रतिलिपि) of any registered document from OCR or the ward office.', 'कार्यालय वा वडाबाट दर्ता भएको कुनै पनि कागजातको प्रमाणित प्रतिलिपि लिनुहोस्।'),
    eligibility: bi('Anyone with a legitimate interest in the registered document.', 'दर्ता कागजातसँग वैध स्वार्थ रहेको कुनै पनि व्यक्ति।'),
    attachments: [
      bi('Application with document reference number', 'कागजात दर्ता नम्बरसहितको निवेदन'),
      bi('Applicant citizenship copy', 'निवेदकको नागरिकता प्रतिलिपि'),
      bi('Fee deposit receipt', 'शुल्क जम्मा रसिद')
    ],
    related: ['nibedan', 'ward-recommendation']
  },
  {
    slug: 'nibedan',
    purpose: bi('Draft a formal application (निवेदन) addressed to any office in the correct official format.', 'कुनै पनि कार्यालयलाई पठाउने आधिकारिक ढाँचामा निवेदन तयार गर्नुहोस्।'),
    eligibility: bi('Any individual or business applicant.', 'कुनै पनि व्यक्ति वा व्यवसाय।'),
    attachments: [
      bi('Applicant citizenship / registration copy', 'निवेदकको नागरिकता / दर्ता प्रतिलिपि'),
      bi('Supporting documents for the subject', 'विषयसँग सम्बन्धित प्रमाण'),
      bi('Local ward recommendation (if asked)', 'वडा सिफारिस (माग भएमा)')
    ],
    related: ['ghoshana-patra', 'prati-lipi']
  },
  {
    slug: 'ghoshana-patra',
    purpose: bi('Prepare a sworn declaration (घोषणापत्र) for official use in the statutory format.', 'आधिकारिक प्रयोगका लागि कानुनी ढाँचामा घोषणापत्र तयार गर्नुहोस्।'),
    eligibility: bi('Individuals needing a formal declaration for an office, bank or court.', 'कार्यालय, बैंक वा अदालतका लागि औपचारिक घोषणा चाहिने व्यक्ति।'),
    attachments: [
      bi('Declarant citizenship copy', 'घोषणा गर्नेको नागरिकता प्रतिलिपि'),
      bi('Photos (passport size)', 'फोटो (पासपोर्ट साइज)'),
      bi('Facts / documents being declared', 'घोषणा गरिने तथ्य / कागजात')
    ],
    related: ['nibedan', 'power-of-attorney']
  },
  {
    slug: 'board-minute',
    purpose: bi('Record board meeting decisions in the statutory minute format required for filings.', 'पेश गर्न चाहिने कानुनी ढाँचामा सञ्चालक समिति बैठकको निर्णय अभिलेख तयार गर्नुहोस्।'),
    eligibility: bi('Any registered company with a functioning board.', 'सञ्चालक समिति भएको दर्ता कम्पनी।'),
    attachments: [
      bi('Meeting notice copy', 'बैठक सूचनाको प्रतिलिपि'),
      bi('Attendance signatures', 'उपस्थिति हस्ताक्षर'),
      bi('Agenda & resolution details', 'कार्यसूची र निर्णय विवरण')
    ],
    related: ['agm-minutes', 'agm-notice']
  },
  {
    slug: 'pan-vat',
    purpose: bi('Register for PAN or VAT at the Inland Revenue Department with the complete IRD application pack.', 'पूरो प्याकसहित राजस्व विभागमा प्यान वा भ्याट दर्ता गर्नुहोस्।'),
    eligibility: bi('Businesses crossing the VAT threshold or needing PAN for banking and tenders.', 'भ्याट सीमा पार गरेका वा बैंक/बोलपत्रका लागि प्यान चाहिएका व्यवसाय।'),
    attachments: [
      bi('Business / company registration certificate', 'व्यवसाय / कम्पनी दर्ता प्रमाणपत्र'),
      bi('Citizenship certificate of the owner', 'स्वामीको नागरिकता प्रमाणपत्र'),
      bi('Premises proof (rent deed / ownership)', 'स्थल प्रमाण (भाडा सम्झौता / धनी प्रमाण)'),
      bi('Passport-size photo', 'पासपोर्ट साइज फोटो')
    ],
    related: ['tax-return', 'company-registration']
  },
  {
    slug: 'tax-return',
    purpose: bi('Prepare income tax and VAT returns with the IRD schedule sheets filled from your figures.', 'आफ्नो आंकडाबाट राजस्वको तालिकासहित आयकर र भ्याट विवरण तयार गर्नुहोस्।'),
    eligibility: bi('PAN / VAT registered businesses and companies.', 'प्यान / भ्याट दर्ता व्यवसाय र कम्पनी।'),
    attachments: [
      bi('Sales & purchase records', 'बिक्री र खरिद विवरण'),
      bi('Bank statements for the period', 'अवधिको बैंक विवरण'),
      bi('Previous return acknowledgement', 'पछिल्लो विवरणको स्वीकृति'),
      bi('Expense vouchers summary', 'खर्च भौचर सारांश')
    ],
    related: ['pan-vat', 'labour-audit']
  },
  {
    slug: 'trademark',
    purpose: bi('File a trademark application at the Department of Industry with the classified goods/services description.', 'वर्गीकृत वस्तु/सेवा विवरणसहित उद्योग विभागमा ट्रेडमार्क निवेदन पेश गर्नुहोस्।'),
    eligibility: bi('Brand owners using or intending to use the mark in Nepal commerce.', 'नेपालमा चिन्ह प्रयोग गर्ने वा गर्न खोज्ने स्वामी।'),
    attachments: [
      bi('Trademark specimen / logo', 'ट्रेडमार्क नमुना / लोगो'),
      bi('Applicant citizenship / registration', 'निवेदकको नागरिकता / दर्ता'),
      bi('Power of attorney to the agent (if any)', 'एजेन्टलाई दिने अख्तियारी (भएमा)'),
      bi('Class list of goods / services', 'वस्तु / सेवाको वर्ग सूची')
    ],
    related: ['industry-registration', 'business-agreements']
  },
  {
    slug: 'court-plaint',
    purpose: bi('File a civil plaint (फारिसी) at the District Court in the Muluki Civil Procedure format.', 'मुलुकी देवानी कार्यविधि ढाँचामा जिल्ला अदालतमा फारिसी दायर गर्नुहोस्।'),
    eligibility: bi('Parties with a civil claim within the limitation period.', 'म्यादभित्रको देवानी दाबी भएका पक्ष।'),
    attachments: [
      bi('Plaintiff citizenship copy', 'वादीको नागरिकता प्रतिलिपि'),
      bi('Evidence documents & list', 'प्रमाण कागजात र सूची'),
      bi('Defendant detail & address', 'प्रतिवादीको विवरण र ठेगाना'),
      bi('Court fee deposit receipt', 'अदालत शुल्क रसिद')
    ],
    related: ['power-of-attorney', 'ghoshana-patra']
  },
  {
    slug: 'power-of-attorney',
    purpose: bi('Authorize another person to act for you — general or special power of attorney, notary-ready.', 'अर्को व्यक्तिलाई आफ्नो तर्फबाट काम गर्न अधिकार दिनुहोस् — सामान्य वा विशेष अख्तियारीपत्र, नोटरीका लागि तयार।'),
    eligibility: bi('Any competent adult principal with a chosen agent.', 'वयस्क, सक्षम प्रधान र रोजिएको एजेन्ट।'),
    attachments: [
      bi('Principal & agent citizenship copies', 'प्रधान र एजेन्टको नागरिकता प्रतिलिपि'),
      bi('Passport photos of both', 'दुवैको फोटो'),
      bi('Scope description (for special POA)', 'कार्यक्षेत्र विवरण (विशेषका लागि)')
    ],
    related: ['court-plaint', 'rent-agreement']
  },
  {
    slug: 'rent-agreement',
    purpose: bi('Document a house / premises tenancy with rent, duration, deposit and renewal terms.', 'घर / स्थल भाडाको रकम, अवधि, जमानत र नवीकरण सर्तसहित लिखित बनाउनुहोस्।'),
    eligibility: bi('Landlords and tenants of residential or commercial premises.', 'आवासीय वा व्यावसायिक स्थलका मालिक र भाडावाल।'),
    attachments: [
      bi('Land ownership certificate (लिलाम/जग्गा धनी)', 'जग्गा धनी प्रमाणपत्र'),
      bi('Citizenship of landlord & tenant', 'मालिक र भाडावालको नागरिकता'),
      bi('Recent tax receipt of the property', 'जग्गाको पछिल्लो कर रसिद'),
      bi('Witness details', 'साक्षी विवरण')
    ],
    related: ['nda', 'ward-recommendation']
  },
  {
    slug: 'employment-contract',
    purpose: bi('Hire staff with a Labour Act 2074 compliant contract — role, wage, hours, leave and termination.', 'श्रम ऐन २०७४ अनुसार करार — पद, तलब, कार्यघण्टा, बिदा र समापन सर्तसहित कर्मचारी राख्नुहोस्।'),
    eligibility: bi('Employers hiring workers under Nepali labour law.', 'नेपाली श्रम कानुनअन्तर्गत कामदार राख्ने नियोक्ता।'),
    attachments: [
      bi('Employee citizenship copy', 'कर्मचारीको नागरिकता प्रतिलिपि'),
      bi('Employer registration certificate', 'नियोक्ताको दर्ता प्रमाणपत्र'),
      bi('Job description note', 'कामको विवरण'),
      bi('Appointment letter reference', 'नियुक्ति पत्र सन्दर्भ')
    ],
    related: ['nda', 'labour-audit']
  },
  {
    slug: 'labour-audit',
    purpose: bi('Complete the annual labour audit report and Internal Revenue / Labour Office filing pack.', 'वार्षिक श्रम परीक्षण प्रतिवेदन र पेश गर्ने प्याक पूरा गर्नुहोस्।'),
    eligibility: bi('Businesses employing 10 or more workers.', '१० वा बढी कामदार राख्ने व्यवसाय।'),
    attachments: [
      bi('Employee register with wages', 'तलबसहित कर्मचारी अभिलेख'),
      bi('Social security contribution receipts', 'सामाजिक सुरक्षा रसिद'),
      bi('Previous audit report', 'पछिल्लो परीक्षण प्रतिवेदन'),
      bi('Business registration certificate', 'व्यवसाय दर्ता प्रमाणपत्र')
    ],
    related: ['employment-contract', 'tax-return']
  }
];

/* ── 4. Home CMS page content (hero + how-it-works) ─────────── */

const HOME_HERO = {
  eyebrow: bi('GovTech · Built for Nepal', 'गभटेक · नेपालका लागि निर्मित'),
  title1: bi('Learn Government Processes.', 'सरकारी प्रक्रिया सिक्नुहोस्।'),
  title2a: bi('Generate Official Documents', 'आधिकारिक कागजात'),
  title2b: bi('in Minutes.', 'मिनेटमै।'),
  sub: bi(
    'Company registration, name change, certified copies, applications, court documents and tax filings — in correct Nepali legal format, exported as PDF/DOCX.',
    'कागज सेतु — कम्पनी दर्ता, नाम परिवर्तन, प्रतिलिपि, निवेदन, अदालती कागजात र कर फाइल: सबै नेपाली कानुनी ढाँचामा, PDF/DOCX मा निर्यात गर्नुहोस्।'
  ),
  sub2: bi(
    'Company registration, amendments, certified copies, court filings and tax packs — drafted in the correct legal format, exported as PDF/DOCX.',
    'कागज सेतु — कम्पनी दर्ता, नाम परिवर्तन, प्रतिलिपि, निवेदन, अदालती कागजात र कर फाइल: सबै नेपाली कानुनी ढाँचामा, PDF/DOCX मा निर्यातसहित।'
  ),
  cta1: bi('Start Free', 'निःशुल्क सुरु गर्नुहोस्'),
  cta2: bi('Watch Demo', 'डेमो हेर्नुहोस्')
};

const HOME_HOW = {
  steps: [
    { n: '01', icon: 'grid', t: bi('Choose the document', 'कागजात छान्नुहोस्'), d: bi('Government and legal document services across OCR, IRD, courts, wards and banks — with the exact statutory format pre-loaded.', 'कार्यालय, राजस्व, अदालत, वडा र बैंकका कागजात सेवा — कानुनी ढाँचा पहिले नै तयार।') },
    { n: '02', icon: 'pen', t: bi('Fill the guided wizard', 'निर्देशित विजार्ड भर्नुहोस्'), d: bi('Smart autofill from your company vault, BS/AD date picker, Devanagari transliteration hints.', 'कम्पनी भल्टबाट अटोफिल, वि.सं./ई.सं. मिति, देवनागरी ट्रान्सलिटरेशन सुझाव।') },
    { n: '03', icon: 'file-text', t: bi('Preview & edit live', 'प्रत्यक्ष हेर्नुहोस् र सम्पादन'), d: bi('Split-screen A4 preview in real Nepali legal format. Edit any clause inline, save versions.', 'वास्तविक नेपाली कानुनी ढाँचामा A4 प्रीभ्यू। कुनै पनि धारा सम्पादन, संस्करण सुरक्षित।') },
    { n: '04', icon: 'arrow', t: bi('Export & submit', 'निर्यात गरी पेश गर्नुहोस्'), d: bi('PDF, DOCX or print. A submission guide tells you exactly which portal or counter to file at.', 'PDF, DOCX वा प्रिन्ट। कुन पोर्टल/काउन्टरमा पेश गर्ने भन्ने मार्गनिर्देशनसहित।') }
  ]
};

/* ── 5. Managed navigation ──────────────────────────────────── */

const NAV_HEADER = [
  { label: bi('Services', 'सेवाहरू'), href: '#services' },
  { label: bi('Document Categories', 'कागजात वर्ग'), href: '#categories' },
  { label: bi('Process Guide', 'प्रक्रिया निर्देशिका'), href: '#how' },
  { label: bi('Citizen Charter', 'नागरिक वडापत्र'), href: '#charter' },
  { label: bi('Pricing', 'मूल्य'), href: '#pricing' },
  { label: bi('Blog', 'ब्लग'), href: '#blog' },
  { label: bi('Support', 'सहायता'), href: '#faq' }
];

const NAV_FOOTER_COMPANY = [
  { label: bi('About us', 'हाम्रो बारे'), href: '/page/about' },
  { label: bi('Blog', 'ब्लग'), href: '/page/blog' },
  { label: bi('Careers', 'करियर'), href: '/page/careers' },
  { label: bi('Partner advocates', 'साझेदार अधिवक्ता'), href: '/page/partners' },
  { label: bi('Press kit', 'प्रेस किट'), href: '/page/press' }
];

const NAV_FOOTER_LEGAL = [
  { label: bi('Terms of service', 'सेवाका सर्तहरू'), href: '/page/terms' },
  { label: bi('Privacy policy', 'गोपनीयता नीति'), href: '/page/privacy' },
  { label: bi('Refund policy', 'रकम फिर्ता नीति'), href: '/page/refund' },
  { label: bi('Data residency (Nepal)', 'डाटा नेपालमै'), href: '/page/data' },
  { label: bi('Support', 'सहायता'), href: '/page/support' }
];

/* ── 6. Testimonials (mirrors the approved portal content) ──── */

interface SeedTestimonial {
  quote: Bi;
  name: string;
  role: Bi;
  initials: string;
  rating: number;
}

const TESTIMONIALS: SeedTestimonial[] = [
  { quote: bi('हामीले ४ वटा कम्पनीको शेयर हस्तान्तरण र एजीएमका कागजात एकै दिन तयार पार्‍यौं। पहिले दुई हप्ता लाग्थ्यो।', 'We prepared share-transfer and AGM papers for four companies in a single day. This used to take us two weeks.'), name: 'CA Sunita Shrestha', role: bi('प्रबन्ध साझेदार, श्रेष्ठ एण्ड एसोसिएट्स, काठमाडौँ', 'Managing Partner, Shrestha & Associates, Kathmandu'), initials: 'SS', rating: 5 },
  { quote: bi('पोखरामा बसेर विराटनगरको शाखा कार्यालयको ठेगाना परिवर्तन गर्न सकियो — वडिको सिफारिस पत्र पनि सोहीबाट।', 'Sitting in Pokhara I changed the registered address of our Biratnagar branch — even the ward recommendation came from the same flow.'), name: 'Bishal Gurung', role: bi('सञ्चालक, हिमालयन ट्रेक सप्लाइज प्रा.लि.', 'Director, Himalayan Trek Supplies Pvt. Ltd.'), initials: 'BG', rating: 5 },
  { quote: bi('फारिसीको ढाँचा मुलुकी देवानी कार्यविधि अनुसार नै आउँछ। जूनियर अधिवक्ताहरूलाई तालिम दिन पनि सजिलो भयो।', 'The plaint follows the Muluki Civil Procedure Code format exactly. It has even made training junior advocates easier.'), name: 'Adv. Anjali K.C.', role: bi('वरिष्ठ सहयोगी, न्याय पार्टनर्स, ललितपुर', 'Senior Associate, Nyaya Partners, Lalitpur'), initials: 'AK', rating: 5 },
  { quote: bi('वडा कार्यालयमा आउने निवेदनहरू अब एउटै ढाँचामा आउँछन् — अभिलेख राख्न र खोज्न सजिलो।', 'Applications reaching our ward office now arrive in one consistent format — record-keeping and retrieval became simple.'), name: 'Rajesh Thapa', role: bi('वडा सचिव, वडा नं. १६, कागेश्वरी मनोहरा', 'Ward Secretary, Ward No. 16, Kageshwari-Manohara'), initials: 'RT', rating: 4 },
  { quote: bi('भन्सार र वारेजका कागजात वीरगन्जबाटै मिलाउन पाइयो। हिन्दी/नेपाली दुवैमा मस्यौदा तयार हुनु ठूलो कुरा हो।', 'Customs and warehouse papers are handled from Birgunj itself. Getting drafts in both Nepali and English is a big deal.'), name: 'Mohd. Arif Ansari', role: bi('सञ्चालक, बीरगन्ज ट्रेडर्स, पर्सा', 'Proprietor, Birgunj Traders, Parsa'), initials: 'MA', rating: 5 },
  { quote: bi('Our hydropower SPV needed 40+ landowner agreements. Bulk generation saved roughly NPR 3 lakh in legal hours.', 'हाम्रो जलविद्युत् कम्पनीलाई ४०+ जग्गाधनी सम्झौता चाहिन्थ्यो। बल्क जेनेरेसनले करिब रु. ३ लाख बचत गर्यो।'), name: 'Prakash Dhungana', role: bi('कम्पनी सचिव, तल्लो सेती जलविद्युत्', 'Company Secretary, Lower Seti Hydropower'), initials: 'PD', rating: 5 }
];

/* ── runner ─────────────────────────────────────────────────── */

export interface Phase3SeedReport {
  offices: number;
  services: number;
  upgrades: number;
  testimonials: number;
  navItems: number;
  homeSections: number;
  settings: number;
}

export async function runSeedPhase3(db: D1Database, now: string): Promise<Phase3SeedReport> {
  const report: Phase3SeedReport = {
    offices: 0,
    services: 0,
    upgrades: 0,
    testimonials: 0,
    navItems: 0,
    homeSections: 0,
    settings: 0
  };

  /* 1 ── extra active offices */
  const officeRows = EXTRA_OFFICES.map((o, i) => [
    uuid(),
    JSON.stringify(o.name),
    o.short,
    /court/i.test(o.name.en) ? 'court' : 'department',
    o.icon,
    JSON.stringify(o.note),
    1,
    50 + i,
    now,
    now
  ]);
  report.offices = officeRows.length;
  await db.batch(
    officeRows.map((v) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO government_offices
             (id, name_json, short_code, office_type, icon, note_json, is_active, sort_order, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(...v)
    )
  );

  /* 2 ── resolve FK maps */
  const officeIdByShort = new Map(
    (await db.prepare('SELECT id, short_code FROM government_offices').all<{ id: string; short_code: string }>())
      .results.map((r) => [r.short_code, r.id])
  );
  const categoryIdBySlug = new Map(
    (await db.prepare('SELECT id, slug FROM service_categories').all<{ id: string; slug: string }>())
      .results.map((r) => [r.slug, r.id])
  );

  /* 3 ── new services (full Phase-3 detail set) */
  const maxOrder =
    (await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM services').first<{ m: number }>())?.m ?? 0;
  const serviceRows: unknown[][] = [];
  NEW_SERVICES.forEach((s, i) => {
    const categoryId = categoryIdBySlug.get(s.cat);
    const officeId = officeIdByShort.get(s.office);
    if (!categoryId || !officeId) return;
    serviceRows.push([
      uuid(),
      s.slug,
      categoryId,
      officeId,
      s.icon,
      JSON.stringify(s.title),
      JSON.stringify(s.desc),
      s.tag ? JSON.stringify(s.tag) : null,
      s.free ? 1 : 0,
      s.price,
      s.mins,
      s.docs,
      JSON.stringify(s.requirements),
      JSON.stringify(s.steps),
      JSON.stringify(s.faq),
      s.docs,
      1,
      maxOrder + 1 + i,
      JSON.stringify(s.purpose),
      JSON.stringify(s.eligibility),
      JSON.stringify(s.attachments),
      JSON.stringify(s.related),
      now,
      now
    ]);
  });
  report.services = serviceRows.length;
  await db.batch(
    serviceRows.map((v) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO services
             (id, slug, category_id, office_id, icon, title_json, desc_json, tag_json, is_free, price_npr,
              processing_minutes, docs_generated, requirements_json, steps_json, faq_json, popularity,
              is_active, sort_order, purpose_json, eligibility_json, attachments_json, related_json,
              created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(...v)
    )
  );

  /* 4 ── detail upgrades for Phase-1 services (guarded: only when NULL) */
  for (const u of SERVICE_UPGRADES) {
    await db
      .prepare(
        `UPDATE services SET
           purpose_json = COALESCE(purpose_json, ?),
           eligibility_json = COALESCE(eligibility_json, ?),
           attachments_json = CASE WHEN attachments_json = '[]' THEN ? ELSE attachments_json END,
           related_json = CASE WHEN related_json = '[]' THEN ? ELSE related_json END,
           updated_at = ?
         WHERE slug = ?`
      )
      .bind(
        JSON.stringify(u.purpose),
        JSON.stringify(u.eligibility),
        JSON.stringify(u.attachments),
        JSON.stringify(u.related),
        now,
        u.slug
      )
      .run();
    report.upgrades += 1;
  }

  /* 5 ── home CMS page + hero/how sections + SEO defaults */
  const homeId = uuid();
  await db
    .prepare(
      `INSERT OR IGNORE INTO cms_pages
         (id, slug, title_json, status, seo_title, seo_description, canonical_url, schema_type, published_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    )
    .bind(
      homeId,
      'home',
      JSON.stringify(bi('Home', 'गृहपृष्ठ')),
      'published',
      'eKagajSetu | कागज सेतु — Smart Government & Legal Documents Nepal',
      'Generate official Nepali government and legal documents in minutes — OCR, IRD, courts and ward offices. Free for basic filings.',
      'https://ekagajsetu.np/',
      'GovernmentService',
      now,
      now
    )
    .run();
  const home = await db.prepare('SELECT id FROM cms_pages WHERE slug = ?').bind('home').first<{ id: string }>();

  const sectionRows: unknown[][] = [];
  if (home) {
    sectionRows.push([uuid(), home.id, 'hero', null, null, JSON.stringify(HOME_HERO), 0, 1, now, now]);
    sectionRows.push([uuid(), home.id, 'how', null, null, JSON.stringify(HOME_HOW), 1, 1, now, now]);
  }
  report.homeSections = sectionRows.length;
  await db.batch(
    sectionRows.map((v) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO cms_sections
             (id, page_id, section_key, title_json, body_json, data_json, sort_order, is_active, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(...v)
    )
  );

  /* 6 ── navigation */
  const navRows: unknown[][] = [];
  const pushNav = (items: { label: Bi; href: string }[], location: string, from: number) => {
    items.forEach((n, i) => navRows.push([uuid(), location, JSON.stringify(n.label), n.href, from + i, 1, now, now]));
  };
  pushNav(NAV_HEADER, 'header', 0);
  pushNav(NAV_FOOTER_COMPANY, 'footer-company', 0);
  pushNav(NAV_FOOTER_LEGAL, 'footer-legal', 0);
  report.navItems = navRows.length;
  await db.batch(
    navRows.map((v) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO cms_nav_items (id, location, label_json, href, sort_order, is_active, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?)`
        )
        .bind(...v)
    )
  );

  /* 7 ── testimonials */
  const testimonialRows = TESTIMONIALS.map((t, i) => [
    uuid(),
    JSON.stringify(t.quote),
    t.name,
    JSON.stringify(t.role),
    t.initials,
    t.rating,
    1,
    i,
    now,
    now
  ]);
  report.testimonials = testimonialRows.length;
  await db.batch(
    testimonialRows.map((v) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO testimonials
             (id, quote_json, author_name, role_json, initials, rating, is_active, sort_order, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(...v)
    )
  );

  /* 8 ── footer / site settings (INSERT OR IGNORE — admin edits win) */
  const settings: [string, string, string][] = [
    ['footer_about', JSON.stringify(bi('कागज सेतु — सरकारी प्रक्रिया र कागजातबीचको डिजिटाल पुल। कम्पनी रजिस्ट्रार, आन्तरिक राजस्व, अदालत र वडा कार्यालयका कागजात मिनेटमै तयार।', 'eKagajSetu is the digital bridge between citizens and Nepal\'s government paperwork — OCR, IRD, courts and ward offices, in minutes.')), 'json'],
    ['footer_address', JSON.stringify(bi('Budhanagar Ward no-10, Kathmandu, Nepal', 'बुढानगर वडा नं. १०, काठमाडौँ, नेपाल')), 'json'],
    ['footer_legal_note', JSON.stringify(bi('कम्पनी दर्ता नं. OC-2081-03-01-XXXXX · प्यान 6XXXXXXXXXX', 'Company Reg. No. OC-2081-03-01-XXXXX · PAN 6XXXXXXXXXX')), 'json'],
    ['contact_intro', JSON.stringify(bi('प्रश्न, सुझाव वा सहयोग चाहिएमा लेख्नुहोस् — हामी १ कार्य दिनभित्र जवाफ दिन्छौं।', 'Questions, suggestions or support — we reply within one working day.')), 'json']
  ];
  report.settings = settings.length;
  await db.batch(
    settings.map(([key, value, type]) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO system_settings (key, value_json, type, description, updated_at)
           VALUES (?,?,?,?,?)`
        )
        .bind(key, value, type, 'Phase 3 portal content', now)
    )
  );

  return report;
}
