/* ═══════════════════════════════════════════════════════════════
   Footer topic pages — canonical bilingual content.

   These are the "Company" and "Legal & Support" pages linked from
   the portal footer (#/page/<slug>):
     about · careers · partners · press ·
     terms · privacy · refund · data · support

   The same definitions feed:
     1. seed-footer-pages.ts   — inserts them into cms_pages /
                                 cms_sections (admin-editable, idempotent)
     2. routes/cms.ts          — read-only fallback when a row is absent
                                 (e.g. a deployment where the remote
                                 seed has not run yet)

   NOTE: the existing "blog" CMS page is owned by seed.ts (its sections
   hold the post rows rendered on the home page) and is intentionally
   NOT part of this list.
   ═══════════════════════════════════════════════════════════════ */

export interface TopicBi {
  en: string;
  ne: string;
}

export interface TopicSection {
  key: string;
  title: TopicBi;
  body: TopicBi;
}

export interface TopicPage {
  slug: string;
  title: TopicBi;
  seoTitle: string;
  seoDescription: string;
  schemaType: string;
  sections: TopicSection[];
}

const bi = (en: string, ne: string): TopicBi => ({ en, ne });

export const FOOTER_TOPIC_PAGES: TopicPage[] = [
  /* ── COMPANY · About us ─────────────────────────────────────── */
  {
    slug: 'about',
    title: bi('About us', 'हाम्रो बारे'),
    seoTitle: 'About eKagajSetu — Nepal Government & Legal Document Platform',
    seoDescription:
      'eKagajSetu is a Nepal-based bilingual document automation platform by B. and L. Corporate House Pvt. Ltd., Budhanagar Ward no-10, Kathmandu.',
    schemaType: 'AboutPage',
    sections: [
      {
        key: 'who-we-are',
        title: bi('Who we are', 'हामी को हौं'),
        body: bi(
          `eKagajSetu (कागज सेतु) is a Nepal-based document automation platform operated by B. and L. Corporate House Pvt. Ltd. from Budhanagar Ward no-10, Kathmandu. We help citizens, companies, advocates, auditors, company secretaries and ward offices prepare official government and legal paperwork in the correct Nepali statutory format.

Our name means "the paper bridge" — a digital bridge between people and the paperwork Nepal's offices ask for.`,
          `eKagajSetu (कागज सेतु) बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि. द्वारा बुढानगर वडा नं. १०, काठमाडौँबाट सञ्चालित नेपाली डकुमेन्ट अटोमेसन मञ्च हो। हामी नागरिक, कम्पनी, अधिवक्ता, लेखापरीक्षक, कम्पनी सचिव र वडा कार्यालयलाई सही नेपाली कानुनी ढाँचामा सरकारी तथा कानुनी कागजात तयार पार्न सघाउँछौँ।

हाम्रो नामको अर्थ "कागजको सेतु" — नागरिक र नेपालका कार्यालयले माग्ने कागजातबीचको डिजिटल पुल हो।`
        )
      },
      {
        key: 'what-we-cover',
        title: bi('What we help you prepare', 'हामी के तयार पार्न सघाउँछौँ'),
        body: bi(
          `Our catalogue spans the paperwork citizens and businesses need most: company registration (MOA & AOA), name, address, capital, director and shareholder changes, certified copies (प्रतिलिपि), AGM and board minutes, tax and VAT return packs, court plaints and vakaspatra, partnership and employment contracts, bank and ward applications, and many other Nepali official documents.

Every document is drafted in the recognised Nepali legal format, with Bikram Sambat dates and Devanagari numerals, and can be previewed on an A4 page, edited clause by clause, and exported as PDF or DOCX.`,
          `हाम्रो सेवासूचीमा नागरिक र व्यवसायलाई सबैभन्दा बढी चाहिने कागजातहरू समेटिएका छन्: कम्पनी दर्ता (प्रवन्धपत्र र नियमावली), नाम, ठेगाना, पूँजी, निर्देशक र शेयरधनी परिवर्तन, प्रतिलिपि, साधारण सभा र सञ्चालक समितिको बैठक निर्णय, कर तथा भ्याट विवरण प्याक, अदालती फारिसी र बकसपत्र, साझेदारी र रोजगार सम्झौता, बैंक तथा वडा निवेदन र अन्य धेरै नेपाली सरकारी कागजात।

हरेक कागजात मान्य नेपाली कानुनी ढाँचामा, विसं मिति र देवनागरी अङ्कसहित तयार हुन्छ; A4 पृष्ठमा प्रत्यक्ष हेरेर धारा-धारा सम्पादन गरी PDF वा DOCX मा निर्यात गर्न सकिन्छ।`
        )
      },
      {
        key: 'how-it-works',
        title: bi('How eKagajSetu works', 'eKagajSetu कसरी काम गर्छ'),
        body: bi(
          `1. Choose the document you need from the service catalogue.
2. Fill the guided wizard — company details, parties, dates and facts, with smart autofill from your saved company profile.
3. Preview the live A4 draft in Nepali legal format and edit any clause inline.
4. Export as PDF or DOCX and follow the built-in submission guide for the concerned office or portal.

The whole flow is bilingual: switch between Nepali and English at any time without losing your data.`,
          `१. सेवा सूचीबाट आवश्यक कागजात छान्नुहोस्।
२. निर्देशित विजार्ड भर्नुहोस् — कम्पनी विवरण, पक्षकार, मिति र तथ्य; सुरक्षित कम्पनी प्रोफाइलबाट स्वतः भरिने सुविधासहित।
३. नेपाली कानुनी ढाँचामा A4 मस्यौदा प्रत्यक्ष हेर्नुहोस् र कुनै पनि धारा इनलाइन सम्पादन गर्नुहोस्।
४. PDF वा DOCX मा निर्यात गरी सम्बन्धित कार्यालय/पोर्टलमा पेश गर्ने मार्गनिर्देशन पछ्याउनुहोस्।

पूरै प्रक्रिया द्विभाषिक छ: कुनै पनि समय नेपाली र अंग्रेजीबीच स्विच गर्न सकिन्छ, तपाईंको डाटा हराउँदैन।`
        )
      },
      {
        key: 'our-principles',
        title: bi('What we are — and what we are not', 'हामी के हौं — र के होइनौं'),
        body: bi(
          `We are a technology platform, not a government office and not a law firm. We prepare document drafts in statutory formats based on the information you provide. The legal effect of any document, the acceptance of a filing and the final decision always rest with the concerned government office, court or authority. We do not submit filings on your behalf or promise a particular outcome.

We are committed to Nepali-language correctness, transparent pricing, data residency in Nepal, and giving you full control over your own documents.`,
          `हामी प्राविधिक मञ्च हौं — सरकारी कार्यालय वा कानुनी संस्था होइनौं। तपाईंले दिनुभएको जानकारीका आधारमा हामी कानुनी ढाँचामा कागजातको मस्यौदा तयार गर्छौं। कुनै पनि कागजातको कानुनी प्रभाव, पेश भएको निवेदनको स्वीकृति र अन्तिम निर्णय सम्बन्धित सरकारी कार्यालय, अदालत वा निकायकै अधिकारक्षेत्रमा रहन्छ। हामी तपाईंको तर्फबाट पेश गर्दैनौं र निश्चित नतिजाको ग्यारेन्टी गर्दैनौं।

हामी नेपाली भाषाको शुद्धता, पारदर्शी मूल्य, नेपालमै डाटा राख्ने नीति र तपाईंका कागजातमाथिको पूर्ण नियन्त्रणप्रति प्रतिबद्ध छौं।`
        )
      },
      {
        key: 'contact',
        title: bi('Contact', 'सम्पर्क'),
        body: bi(
          `B. and L. Corporate House Pvt. Ltd.
Budhanagar Ward no-10, Kathmandu, Nepal
Email: support@ekagajsetu.com
Phone: +977-9863194761

For product help, legal-policy questions, press or partnership enquiries, write to us and mention the subject in your email — we reply within one working day.`,
          `बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि.
बुढानगर वडा नं. १०, काठमाडौँ, नेपाल
इमेल: support@ekagajsetu.com
फोन: +९७७-९८६३१९४७६१

उत्पादन सहयोग, कानुनी नीति, प्रेस वा साझेदारीसम्बन्धी जिज्ञासाका लागि इमेल गर्दा विषय उल्लेख गर्नुहोस् — हामी एक कार्य दिनभित्र जवाफ दिन्छौं।`
        )
      }
    ]
  },

  /* ── COMPANY · Careers ──────────────────────────────────────── */
  {
    slug: 'careers',
    title: bi('Careers', 'करियर'),
    seoTitle: 'Careers at eKagajSetu — Build Nepal’s Legal-Tech Future',
    seoDescription:
      'Join eKagajSetu in Kathmandu or remotely across Nepal. Engineering, legal content, quality and support roles for people who care about Nepali paperwork.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'why-eKagajSetu',
        title: bi('Why build with us', 'हामीसँग किन काम गर्ने'),
        body: bi(
          `Every day, Nepalis lose hours — sometimes days — to forms, affidavits and queues for documents that should take minutes. eKagajSetu exists to fix that. We are a small, product-minded team in Kathmandu building software that combines Nepali legal drafting, DOCX/PDF generation, Bikram Sambat dates and cloud infrastructure.

If you like hard problems with visible public impact — and you believe Nepali-language software deserves the same craft as English software — you will feel at home here.`,
          `हरेक दिन नेपालीहरूले मिनेटमा हुनुपर्ने कागजातका लागि फारम, सन्नदी र लाइनमा घण्टा — कहिलेकाहीँ दिन — बिताउनुपर्छ। eKagajSetu त्यही समस्या समाधान गर्न खोलिएको हो। हामी काठमाडौँस्थित सानो तर उत्पादनकेन्द्रित टिम हौं, जसले नेपाली कानुनी मस्यौदा, DOCX/PDF निर्माण, विसं मिति र क्लाउड पूर्वाधारलाई एउटै सफ्टवेयरमा जोड्छ।

चुनौतीपूर्ण समस्या र देखिने सामाजिक प्रभाव मन पराउने, र नेपाली भाषाको सफ्टवेयर पनि अंग्रेजी सफ्टवेयरकै स्तरको हुनुपर्छ भन्ने मान्यता राख्ने व्यक्तिलाई हामीकहाँ स्वागत छ।`
        )
      },
      {
        key: 'areas-we-hire',
        title: bi('Areas we hire for', 'हामी जुन क्षेत्रमा नियुक्ति गर्छौं'),
        body: bi(
          `• Software engineering — full-stack TypeScript (Next.js/React), Hono APIs on Cloudflare Workers, D1/R2 storage, document-generation pipelines.
• Legal content & drafting — Nepali company law, tax and court formats; reviewing master templates and statutory language (advocates, company secretaries, CAs welcome).
• Quality & document formats — testing DOCX/PDF output, Devanagari typography, Bikram Sambat calculations and filing checklists.
• Customer support & operations — bilingual (Nepali/English) support, onboarding and payment reconciliation.

Openings are published here as they arise. We also welcome speculative applications from strong candidates at any time.`,
          `• सफ्टवेयर इन्जिनियरिङ — फुल-स्ट्याक TypeScript (Next.js/React), Cloudflare Workers माथि Hono API, D1/R2 भण्डारण र कागजात निर्माण पाइपलाइन।
• कानुनी सामग्री तथा मस्यौदा — नेपाली कम्पनी कानुन, कर र अदालती ढाँचा; मास्टर टेम्प्लेट र कानुनी भाषाको समीक्षा (अधिवक्ता, कम्पनी सचिव, लेखा परीक्षकलाई प्रोत्साहन)।
• गुणस्तर तथा कागजात ढाँचा — DOCX/PDF नतिजा परीक्षण, देवनागरी टाइपोग्राफी, विसं मिति गणना र पेश गर्ने चेकलिस्ट।
• ग्राहक सहयोग तथा सञ्चालन — द्विभाषिक (नेपाली/अंग्रेजी) सहयोग, अनबोर्डिङ र भुक्तानी मिलान।

खुला पदहरू आएपछि यहीँ प्रकाशित हुन्छन्। सक्षम उम्मेदवारका लागि जुनसुकै बेला स्वतःस्फूर्त आवेदन पनि स्वागत छ।`
        )
      },
      {
        key: 'how-we-hire',
        title: bi('How we hire', 'हाम्रो भर्ती प्रक्रिया'),
        body: bi(
          `1. Application review — we read every application and reply.
2. Practical conversation — one or two discussions plus a short, paid or unpaid-by-agreement work sample relevant to the role (never an excessive take-home task).
3. Offer — we aim to complete the process within about two weeks.

We hire on merit regardless of gender, caste, ethnicity, religion, disability, province or background.`,
          `१. आवेदन समीक्षा — हामी हरेक आवेदन पढ्छौं र जवाफ दिन्छौं।
२. व्यावहारिक छलफल — एक वा दुई अन्तर्वार्ता र पदसँग सम्बन्धित छोटो कार्य नमुना (कामको प्रकृति अनुसार पारिश्रमिकसहित वा सहमतिमा)।
३. प्रस्ताव — सम्पूर्ण प्रक्रिया करिब दुई हप्ताभित्र टुङ्ग्याउने प्रयास गर्छौं।

लिङ्ग, जात, जातीयता, धर्म, अपाङ्गता, प्रदेश वा पृष्ठभूमिको आधारमा भेदभाव नगरी योग्यताका आधारमा मात्र नियुक्ति गर्छौं।`
        )
      },
      {
        key: 'apply',
        title: bi('How to apply', 'आवेदन कसरी दिने'),
        body: bi(
          `Email support@ekagajsetu.com with the subject line "Careers" and include: the role or area you are interested in, your CV, a short note on relevant work or portfolio links, your current location, and availability.

eKagajSetu never charges any fee at any stage of recruitment. If anyone asks you for money in our name, please report it to us immediately.`,
          `support@ekagajsetu.com मा "Careers" विषय राखेर इमेल गर्नुहोस्: इच्छुक पद वा क्षेत्र, तपाईंको बायोडाटा, सम्बन्धित काम वा पोर्टफोलियो लिंकको छोटो टिप्पणी, हालको स्थान र उपलब्धता।

eKagajSetu भर्तीको कुनै पनि चरणमा कुनै शुल्क लिँदैन। कसैले हाम्रो नाममा पैसा मागेमा तुरुन्तै हामीलाई खबर गर्नुहोस्।`
        )
      }
    ]
  },

  /* ── COMPANY · Partner advocates ────────────────────────────── */
  {
    slug: 'partners',
    title: bi('Partner advocates', 'साझेदार अधिवक्ता'),
    seoTitle: 'Partner Advocates Programme — eKagajSetu',
    seoDescription:
      'Partner with eKagajSetu as an advocate, CA, company secretary or consultancy: prepare filings faster, offer document packs to clients and co-brand with us.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'programme',
        title: bi('The programme', 'कार्यक्रमको परिचय'),
        body: bi(
          `The eKagajSetu Partner Advocates Programme is for licensed Nepali advocates, chartered accountants, company secretaries, tax practitioners and registered consultancies who want to prepare client documents faster and add a digital workflow to their practice.

Partners get a dedicated onboarding session, priority support, volume or referral terms, early access to new document templates, and the option to co-brand client document packs with their firm.`,
          `eKagajSetu साझेदार अधिवक्ता कार्यक्रम नेपालका इजाजतप्राप्त अधिवक्ता, लेखापरीक्षक, कम्पनी सचिव, कर परामर्शदाता र दर्ता भएका परामर्श संस्थाहरूका लागि हो — जसले ग्राहकका कागजात छिटो तयार पार्न र आफ्नो अभ्यासमा डिजिटल कार्यप्रवाह जोड्न चाहन्छन्।

साझेदारलाई समर्पित अनबोर्डिङ, प्राथमिकता सहयोग, परिमाण वा रेफरल सर्त, नयाँ टेम्प्लेटमा प्रारम्भिक पहुँच र ग्राहकको कागजात प्याकमा आफ्नो फर्मको सह-ब्रान्डिङ गर्ने विकल्प दिइन्छ।`
        )
      },
      {
        key: 'who-can-join',
        title: bi('Who can join', 'को सहभागी हुन सक्छन्'),
        body: bi(
          `• Advocates licensed by the Nepal Bar Council.
• Chartered accountants (ICAN members) and registered tax practitioners.
• Company secretaries and corporate compliance consultants.
• Registered business consultancies and service providers assisting clients with company, tax or court filings.

Applicants should be in good professional standing, maintain client confidentiality, and agree to use the platform lawfully and ethically.`,
          `• नेपाल बार काउन्सिलबाट इजाजतप्राप्त अधिवक्ता।
• चार्टर्ड एकाउन्टेन्ट (आइक्यान सदस्य) र दर्ता भएका कर परामर्शदाता।
• कम्पनी सचिव र कर्पोरेट अनुपालन परामर्शदाता।
• कम्पनी, कर वा अदालती पेशमा ग्राहकलाई सहयोग गर्ने दर्ता भएका व्यावसायिक परामर्श संस्था।

आवेदकको पेसागत प्रतिष्ठा राम्रो हुनुपर्छ, ग्राहकको गोपनीयता कायम राख्नुपर्छ र मञ्चको प्रयोग कानुनसम्मत तथा नैतिक रूपमा गर्न सहमत हुनुपर्छ।`
        )
      },
      {
        key: 'benefits',
        title: bi('What partners get', 'साझेदारले के पाउँछन्'),
        body: bi(
          `• Priority support from our team and a named contact for escalations.
• Volume / referral arrangements agreed in writing — details depend on practice size and case mix.
• Early access to new templates and statutory updates (OCR, IRD, court and ward formats).
• Training for your juniors on using the wizard, preview and DOCX/PDF export.
• Optional co-branding on client document packs and participation in joint webinars or legal-update notes.`,
          `• हाम्रो टिमबाट प्राथमिकता सहयोग र उचाल्नका लागि तोकिएको सम्पर्क व्यक्ति।
• लिखित रूपमा तय हुने परिमाण / रेफरल व्यवस्था — विवरण अभ्यासको आकार र मुद्दाको प्रकृतिमा निर्भर हुन्छ।
• नयाँ टेम्प्लेट र कानुनी अद्यावधिक (कार्यालय रजिस्ट्रार, आन्तरिक राजस्व, अदालत र वडा ढाँचा) मा प्रारम्भिक पहुँच।
• विजार्ड, प्रिभ्यू र DOCX/PDF निर्यातबारे तपाईंका जुनियर कर्मचारीलाई तालिम।
• ग्राहकको कागजात प्याकमा वैकल्पिक सह-ब्रान्डिङ र संयुक्त वेबिनार वा कानुनी अद्यावधिक जानकारीमा सहभागिता।`
        )
      },
      {
        key: 'responsibilities',
        title: bi('Shared responsibilities', 'साझा जिम्मेवारी'),
        body: bi(
          `Partners remain responsible for the professional advice they give and for reviewing, signing or certifying any document under their own licence and judgement. eKagajSetu provides the drafting technology; it does not practise law, does not verify the truth of client instructions, and does not guarantee acceptance by any government office.

Partners must not use the platform for forged, misleading or unlawful documents, and must obtain their client's authority before entering personal data.`,
          `साझेदारले आफ्नो पेसागत सल्लाह र आफ्नै इजाजत तथा विवेकअनुसार कागजातको समीक्षा, हस्ताक्षर वा प्रमाणीकरणको जिम्मेवारी लिनुपर्छ। eKagajSetu मस्यौदा प्रविधि उपलब्ध गराउँछ; कानुन अभ्यास गर्दैन, ग्राहकको निर्देशनको सत्यता जाँच्दैन र कुनै सरकारी कार्यालयले स्वीकार गर्ने ग्यारेन्टी दिँदैन।

साझेदारले नक्कली, भ्रामक वा गैरकानुनी कागजात बनाउन मञ्चको प्रयोग गर्न हुँदैन र व्यक्तिगत विवरण भर्नुअघि ग्राहकको अनुमति लिनुपर्छ।`
        )
      },
      {
        key: 'join',
        title: bi('Join the programme', 'कार्यक्रममा सहभागी हुनुहोस्'),
        body: bi(
          `Write to support@ekagajsetu.com with the subject "Partner Advocates" and tell us: your name, firm, licence/registration number, practice areas, city and approximate monthly document volume. Our partnerships lead will schedule a short call, demonstrate the workflow and send a written partner terms sheet.

You can also call +977-9863194761 during office hours (Sunday–Friday, 10:00–18:00 NPT).`,
          `support@ekagajsetu.com मा "Partner Advocates" विषय राखेर इमेल गर्नुहोस् र बताउनुहोस्: नाम, फर्म, इजाजत/दर्ता नम्बर, अभ्यास क्षेत्र, सहर र करिब मासिक कागजात संख्या। हाम्रो साझेदारी टिमले छोटो फोन/भिडियो कल मिलाएर कार्यप्रवाह देखाउनेछ र लिखित सर्तपत्र पठाउनेछ।

कार्यालय समय (आइतबार–शुक्रबार, १०:००–१८:०० बजे) मा +९७७-९८६३१९४७६१ मा पनि सम्पर्क गर्न सक्नुहुन्छ।`
        )
      }
    ]
  },

  /* ── COMPANY · Press kit ────────────────────────────────────── */
  {
    slug: 'press',
    title: bi('Press kit', 'प्रेस किट'),
    seoTitle: 'Press Kit — eKagajSetu Brand, Facts & Media Contact',
    seoDescription:
      'Official boilerplate, key facts, brand guidance and media contact details for journalists covering eKagajSetu and Nepal’s legal-tech sector.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'boilerplate',
        title: bi('About eKagajSetu (boilerplate)', 'eKagajSetu बारे (प्रेस विवरण)'),
        body: bi(
          `Short: eKagajSetu (कागज सेतु) is a Nepal-based bilingual document automation platform that helps citizens, businesses and professionals prepare government and legal documents in correct Nepali statutory formats.

Long: Operated by B. and L. Corporate House Pvt. Ltd. in Budhanagar Ward no-10, Kathmandu, eKagajSetu turns guided forms and saved company details into ready-to-file company, tax, court and ward documents — complete with Bikram Sambat dates, Devanagari numerals and PDF/DOCX export. Documents are stored on servers located in Nepal, and the interface works in both Nepali and English.`,
          `छोटो: eKagajSetu (कागज सेतु) नेपालमा आधारित द्विभाषिक डकुमेन्ट अटोमेसन मञ्च हो, जसले नागरिक, व्यवसायी र पेसाकर्मीलाई सही नेपाली कानुनी ढाँचामा सरकारी तथा कानुनी कागजात तयार पार्न सघाउँछ।

विस्तृत: बुढानगर वडा नं. १०, काठमाडौँस्थित बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि. द्वारा सञ्चालित eKagajSetu ले निर्देशित फारम र सुरक्षित कम्पनी विवरणबाट कम्पनी, कर, अदालत र वडासम्बन्धी कागजात पेश गर्न तयार रूपमा बनाउँछ — विसं मिति, देवनागरी अङ्क र PDF/DOCX निर्यातसहित। कागजात नेपालभित्रै रहेका सर्भरमा भण्डारण हुन्छन् र इन्टरफेस नेपाली तथा अंग्रेजी दुवैमा उपलब्ध छ।`
        )
      },
      {
        key: 'key-facts',
        title: bi('Key facts', 'मुख्य तथ्यहरू'),
        body: bi(
          `• Product: eKagajSetu (कागज सेतु) — bilingual Nepali/English document automation SaaS.
• Operator: B. and L. Corporate House Pvt. Ltd., Budhanagar Ward no-10, Kathmandu, Nepal.
• Coverage: company registration and amendments, certified copies, AGM/board minutes, tax and VAT packs, court plaints, contracts, bank and ward applications, and other official Nepali documents.
• Output: A4 live preview, PDF and DOCX export with Bikram Sambat dates and Devanagari numerals.
• Data residency: primary customer data and documents are hosted on servers located in Nepal.
• Access: web portal, with a mobile-friendly interface; sign in with email/password or Google.
• Pricing: a free daily plan plus paid Daily, Monthly and pay-per-document options shown in the app in NPR.`,
          `• उत्पादन: eKagajSetu (कागज सेतु) — नेपाली/अंग्रेजी द्विभाषिक डकुमेन्ट अटोमेसन SaaS।
• सञ्चालक: बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि., बुढानगर वडा नं. १०, काठमाडौँ, नेपाल।
• क्षेत्र: कम्पनी दर्ता र संशोधन, प्रतिलिपि, साधारण सभा/सञ्चालक समितिको निर्णय, कर र भ्याट प्याक, अदालती फारिसी, सम्झौता, बैंक तथा वडा निवेदन र अन्य सरकारी नेपाली कागजात।
• नतिजा: विसं मिति र देवनागरी अङ्कसहित A4 प्रत्यक्ष प्रिभ्यू, PDF र DOCX निर्यात।
• डाटा स्थान: प्राथमिक ग्राहक डाटा र कागजात नेपालभित्र रहेका सर्भरमा राखिन्छन्।
• पहुँच: वेब पोर्टल, मोबाइल-मैत्री इन्टरफेस; इमेल/पासवर्ड वा Google बाट लगइन।
• मूल्य: दैनिक निःशुल्क योजनासहित दैनिक, मासिक र प्रति-कागजात भुक्तानी विकल्प — अनुप्रयोगभित्र नेपाली रुपैयाँमा देखाइन्छ।`
        )
      },
      {
        key: 'brand-usage',
        title: bi('Brand and naming', 'ब्रान्ड र नामकरण'),
        body: bi(
          `Please write the brand name as eKagajSetu (or कागज सेतु in Nepali text). The earlier spelling "KagazSetu" may appear in legacy content; use eKagajSetu in new coverage.

Our logo, app screenshots and product illustrations may be used in editorial coverage of eKagajSetu without alteration of colours or proportions. Please do not imply government endorsement or partnership. High-resolution assets are available on request.`,
          `ब्रान्डको नाम eKagajSetu (नेपालीमा कागज सेतु) लेख्नुहोस्। पुरानो सामग्रीमा "KagazSetu" लेखिएको भेटिन सक्छ; नयाँ समाचार/लेखमा eKagajSetu नै प्रयोग गर्नुहोस्।

eKagajSetu सम्बन्धी सम्पादकीय सामग्रीमा हाम्रो लोगो, अनुप्रयोग स्क्रिनसट र उत्पादन चित्रहरू रङ वा अनुपात नबदली प्रयोग गर्न सकिन्छ। सरकारी समर्थन वा साझेदारी रहेको भान नपार्नुहोस्। उच्च रिजोल्युसन सामग्री अनुरोधमा उपलब्ध हुन्छ।`
        )
      },
      {
        key: 'media-contact',
        title: bi('Media contact', 'सञ्चार माध्यम सम्पर्क'),
        body: bi(
          `Email: support@ekagajsetu.com — please use the subject "Press".
Phone: +977-9863194761
Address: Budhanagar Ward no-10, Kathmandu, Nepal

Tell us your outlet, deadline and what you need (interview, data point, logo file or screenshot) and we will respond as quickly as possible — usually within two working days.`,
          `इमेल: support@ekagajsetu.com — कृपया विषयमा "Press" लेख्नुहोस्।
फोन: +९७७-९८६३१९४७६१
ठेगाना: बुढानगर वडा नं. १०, काठमाडौँ, नेपाल

आफ्नो सञ्चारमाध्यम, समयसीमा र आवश्यक कुरा (अन्तर्वार्ता, तथ्याङ्क, लोगो फाइल वा स्क्रिनसट) उल्लेख गरी लेख्नुहोस् — हामी सकेसम्म छिटो, सामान्यतया दुई कार्य दिनभित्र जवाफ दिनेछौं।`
        )
      }
    ]
  },

  /* ── LEGAL & SUPPORT · Terms of service ─────────────────────── */
  {
    slug: 'terms',
    title: bi('Terms of service', 'सेवाका सर्तहरू'),
    seoTitle: 'Terms of Service — eKagajSetu',
    seoDescription:
      'Terms governing use of the eKagajSetu document automation platform: accounts, acceptable use, plans and payments, content ownership, liability and governing law.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'acceptance',
        title: bi('Acceptance of these terms', 'यी सर्तहरूको स्वीकृति'),
        body: bi(
          `These Terms of Service ("Terms") govern your access to and use of eKagajSetu's website, applications, document templates and related services (the "Service"), operated by B. and L. Corporate House Pvt. Ltd., Budhanagar Ward no-10, Kathmandu, Nepal.

By creating an account or using the Service, you agree to these Terms and our Privacy Policy. If you use the Service on behalf of a company, firm or other organisation, you confirm that you are authorised to accept these Terms for it. If you do not agree, please do not use the Service.`,
          `यी सेवाका सर्तहरू ("सर्तहरू") ले eKagajSetu को वेबसाइट, अनुप्रयोग, कागजात टेम्प्लेट र सम्बन्धित सेवाहरू ("सेवा") को पहुँच र प्रयोगलाई नियमन गर्छन्। सेवा बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि., बुढानगर वडा नं. १०, काठमाडौँ, नेपालद्वारा सञ्चालित छ।

खाता खोली वा सेवा प्रयोग गरेपछि तपाईं यी सर्तहरू र हाम्रो गोपनीयता नीतिमा सहमत हुनुहुन्छ। कम्पनी, फर्म वा अन्य संस्थाको तर्फबाट प्रयोग गर्दै हुनुहुन्छ भने तपाईंसँग त्यसको तर्फबाट सर्तहरू स्वीकार गर्ने अधिकार छ भन्ने पुष्टि हुन्छ। सहमत नभएमा सेवा प्रयोग नगर्नुहोस्।`
        )
      },
      {
        key: 'service-description',
        title: bi('What the Service does — and does not do', 'सेवाले के गर्छ — र के गर्दैन'),
        body: bi(
          `eKagajSetu is a document-drafting technology platform. Based on the information you enter, it generates drafts of government and legal documents in formats commonly required by Nepali offices and courts, and lets you preview and export them as PDF or DOCX.

eKagajSetu is not a government office, court, law firm, chartered accountancy firm or immigration/tax adviser. We do not provide legal, tax or professional advice, do not file documents with any authority on your behalf, and do not guarantee that any office will accept a document or approve an application. You are responsible for verifying the accuracy, completeness and legal suitability of every document before signing, submitting or relying on it. The final decision always rests with the concerned office or court.`,
          `eKagajSetu कागजातको मस्यौदा तयार गर्ने प्रविधि मञ्च हो। तपाईंले प्रविष्ट गर्नुभएको जानकारीका आधारमा नेपाली कार्यालय र अदालतले सामान्यतया माग्ने ढाँचामा सरकारी तथा कानुनी कागजातको मस्यौदा बनाउँछ र PDF वा DOCX मा हेर्न/निर्यात गर्न दिन्छ।

eKagajSetu सरकारी कार्यालय, अदालत, कानुनी संस्था, लेखापरीक्षण फर्म वा कर/आप्रवासन परामर्शदाता होइन। हामी कानुनी, कर वा पेसागत सल्लाह दिँदैनौं, तपाईंको तर्फबाट कुनै निकायमा कागजात पेश गर्दैनौं, र कुनै कार्यालयले कागजात स्वीकार गर्ने वा निवेदन स्वीकृत गर्ने ग्यारेन्टी गर्दैनौं। हस्ताक्षर, पेश वा प्रयोग गर्नुअघि हरेक कागजातको शुद्धता, पूर्णता र कानुनी उपयुक्तता जाँच्ने जिम्मेवारी तपाईंकै हो। अन्तिम निर्णय सम्बन्धित कार्यालय वा अदालतको हुन्छ।`
        )
      },
      {
        key: 'accounts',
        title: bi('Accounts and security', 'खाता र सुरक्षा'),
        body: bi(
          `You must provide accurate registration details and keep them updated. You are responsible for maintaining the confidentiality of your password, OTP codes and device access, and for all activity that occurs under your account. Notify us immediately at support@ekagajsetu.com if you suspect unauthorised access.

You must be at least 18 years old to create an account. We may refuse, suspend or close accounts that contain false information or are used in breach of these Terms.`,
          `दर्ता गर्दा सही विवरण दिनुपर्छ र परिवर्तन भएमा अद्यावधिक गर्नुपर्छ। तपाईंको पासवर्ड, OTP कोड र यन्त्रको पहुँच गोप्य राख्ने र खाताबाट हुने सबै गतिविधिको जिम्मेवारी तपाईंकै हो। अनधिकृत पहुँचको शङ्का लागेमा तुरुन्तै support@ekagajsetu.com मा जानकारी दिनुहोस्।

खाता खोल्न कम्तीमा १८ वर्ष उमेर पूरा भएको हुनुपर्छ। झुटा विवरण भएका वा यी सर्तहरूको उल्लङ्घनमा प्रयोग हुने खाता अस्वीकार, निलम्बन वा बन्द गर्न सक्छौं।`
        )
      },
      {
        key: 'acceptable-use',
        title: bi('Acceptable use', 'स्वीकार्य प्रयोग'),
        body: bi(
          `You agree not to use the Service to:
• create forged, fraudulent, defamatory or unlawful documents, or impersonate any person or authority;
• forge seals, signatures, certificates or official letterheads;
• upload malicious code or attempt to probe, disrupt or bypass the Service's security;
• scrape, resell or reproduce the Service or its templates without our written permission;
• enter another person's personal data without lawful authority or consent.

You are responsible for the lawfulness of the information and documents you create. We may remove content or suspend access where we reasonably believe these rules are breached or where required by law.`,
          `तपाईं सेवाको प्रयोग निम्न कार्यका लागि नगर्ने प्रतिबद्धता गर्नुहुन्छ:
• नक्कली, ठगीपूर्ण, मानहानिकारक वा गैरकानुनी कागजात बनाउने, वा कसैको व्यक्तित्व वा निकायको नक्कल गर्ने;
• छाप, हस्ताक्षर, प्रमाणपत्र वा सरकारी लेटरहेड नक्कल गर्ने;
• हानिकारक कोड अपलोड गर्ने वा सेवाको सुरक्षामा अनधिकृत प्रवेश/अवरोध गर्ने;
• हाम्रो लिखित अनुमति बिना सेवा वा टेम्प्लेट स्क्र्याप, पुनर्विक्री वा प्रतिलिपि गर्ने;
• कानुनी अधिकार वा अनुमति बिना अन्य व्यक्तिको व्यक्तिगत विवरण प्रविष्ट गर्ने।

तपाईंले बनाउनुभएको जानकारी र कागजातको वैधताको जिम्मेवारी तपाईंकै हो। यी नियम उल्लङ्घन भएको विश्वास गर्ने आधार भएमा वा कानुनले माग गरेमा हामी सामग्री हटाउन वा पहुँच निलम्बन गर्न सक्छौं।`
        )
      },
      {
        key: 'fees',
        title: bi('Plans, fees and payments', 'योजना, शुल्क र भुक्तानी'),
        body: bi(
          `The Service offers a Free plan and paid options (Daily, Monthly and pay-per-document) as displayed in the app. Prices are in Nepalese Rupees (NPR) and, unless stated otherwise, include applicable taxes. Plan quotas, validity periods and features are those shown at the time of purchase.

Payments are processed through third-party payment channels integrated with the Service. We do not store full card details or wallet PINs. Prices and plan terms may change from time to time; changes apply from your next purchase or renewal and do not affect a period already paid for. Refunds are handled under our Refund Policy.`,
          `सेवामा अनुप्रयोगभित्र देखाइएअनुसार निःशुल्क योजना र सशुल्क विकल्प (दैनिक, मासिक र प्रति-कागजात) छन्। मूल्य नेपाली रुपैयाँ (NPR) मा हुन्छ र अन्यथा उल्लेख नगरेसम्म लागू कर समावेश हुन्छ। योजनाको कोटा, म्याद र सुविधा खरिद गर्दाको समयमा देखाइएअनुसार हुन्छ।

भुक्तानी सेवासँग जोडिएका तेस्रो पक्षका भुक्तानी माध्यमबाट प्रशोधन हुन्छ। हामी पूर्ण कार्ड विवरण वा वालेट PIN भण्डारण गर्दैनौं। मूल्य र योजनाका सर्त समय-समयमा परिवर्तन हुन सक्छन्; परिवर्तन तपाईंको अर्को खरिद वा नवीकरणदेखि लागू हुन्छ र पहिले नै तिरेको अवधिमा असर पर्दैन। रकम फिर्ता हाम्रो रकम फिर्ता नीतिअनुसार हुन्छ।`
        )
      },
      {
        key: 'content-ip',
        title: bi('Your content and our intellectual property', 'तपाईंको सामग्री र हाम्रो बौद्धिक सम्पत्ति'),
        body: bi(
          `You retain ownership of the information, files and documents you input or generate through the Service. You grant us a limited, non-exclusive licence to host, process, transmit and display that content solely to operate and secure the Service for you, as described in our Privacy Policy.

We (and our licensors) own the Service's software, design, source code, document templates, master formats, databases and branding. You may use the documents you generate for your own lawful personal or business purposes, but you may not resell or redistribute the templates themselves as a competing product or service.`,
          `तपाईंले सेवामा प्रविष्ट गर्नुभएको वा सेवाबाट तयार गराउनुभएको जानकारी, फाइल र कागजातमाथिको स्वामित्व तपाईंकै रहन्छ। हाम्रो गोपनीयता नीतिमा वर्णितअनुसार सेवा सञ्चालन र सुरक्षाका लागि मात्र त्यो सामग्री भण्डारण, प्रशोधन, प्रसारण र प्रदर्शन गर्ने सीमित, अनन्य-रहित अनुमति तपाईं हामीलाई दिनुहुन्छ।

सेवाको सफ्टवेयर, डिजाइन, स्रोत कोड, कागजात टेम्प्लेट, मास्टर ढाँचा, डाटाबेस र ब्रान्ड हाम्रो (र हाम्रा अनुमतिदाताको) हो। तपाईंले तयार गर्नुभएको कागजात आफ्नो वैध व्यक्तिगत वा व्यावसायिक प्रयोजनमा प्रयोग गर्न सक्नुहुन्छ, तर टेम्प्लेटलाई प्रतिस्पर्धी उत्पादन वा सेवाका रूपमा पुनर्विक्री वा पुनर्वितरण गर्न पाइँदैन।`
        )
      },
      {
        key: 'third-party',
        title: bi('Third-party services', 'तेस्रो पक्षका सेवाहरू'),
        body: bi(
          `The Service relies on third-party providers for functions such as payment processing, Google sign-in, SMS/email delivery and hosting infrastructure. Your use of those functions may also be subject to the provider's own terms and privacy policy.

We are not responsible for the availability, accuracy or acts of third-party websites, government portals, payment gateways or service providers, and we are not liable for delays or failures caused by them.`,
          `सेवाले भुक्तानी प्रशोधन, Google लगइन, SMS/इमेल डेलिभरी र होस्टिङ पूर्वाधारजस्ता कार्यका लागि तेस्रो पक्षका प्रदायकमाथि भर पर्छ। ती सुविधा प्रयोग गर्दा सम्बन्धित प्रदायकका सर्त र गोपनीयता नीति पनि लागू हुन सक्छन्।

तेस्रो पक्षका वेबसाइट, सरकारी पोर्टल, भुक्तानी गेटवे वा सेवा प्रदायकको उपलब्धता, शुद्धता वा कार्यको जिम्मेवारी हाम्रो होइन, र तिनका कारण भएको ढिलाइ वा असफलताका लागि हामी उत्तरदायी हुँदैनौं।`
        )
      },
      {
        key: 'liability',
        title: bi('Disclaimers and limitation of liability', 'अस्वीकरण र दायित्वको सीमा'),
        body: bi(
          `The Service is provided on an "as is" and "as available" basis with reasonable skill and care. To the maximum extent permitted by the laws of Nepal, we disclaim all implied warranties, including fitness for a particular purpose, non-infringement and uninterrupted or error-free operation.

To the maximum extent permitted by law, our total aggregate liability for any claim arising out of or relating to the Service or these Terms is limited to the amount you actually paid to us for the Service in the three months before the event giving rise to the claim (or NPR 5,000 if you have not paid us anything). We are not liable for indirect, incidental, special or consequential losses, including lost profits, lost business, penalties, or rejection of a document by an authority. Nothing in these Terms limits liability that cannot be limited under applicable Nepali law.`,
          `सेवा यथास्थिति ("as is") र उपलब्धताअनुसार ("as available") रूपमा, उचित सीप र सतर्कतासहित उपलब्ध गराइन्छ। नेपालको कानुनले अनुमति दिएको अधिकतम सीमासम्म, विशेष प्रयोजनका लागि उपयुक्तता, उल्लङ्घन नगर्ने र निर्बाध/त्रुटिरहित सञ्चालनजस्ता निहित वारेन्टीहरू अस्वीकार गर्दछौं।

कानुनले अनुमति दिएको अधिकतम सीमासम्म, सेवा वा यी सर्तबाट उत्पन्न कुनै पनि दाबीमा हाम्रो कुल दायित्व दाबी उत्पन्न भएको घटनाअघिका तीन महिनामा तपाईंले सेवाका लागि हामीलाई वास्तवमै तिर्नुभएको रकम (केही तिर्नुभएको छैन भने NPR ५,०००) मा सीमित हुन्छ। नाफा/व्यवसायको हानि, जरिवाना वा निकायद्वारा कागजात अस्वीकार जस्ता अप्रत्यक्ष, आकस्मिक, विशेष वा परिणामस्वरूप हुने नोक्सानका लागि हामी उत्तरदायी हुँदैनौं। लागू नेपाली कानुनअनुसार सीमित गर्न नमिल्ने दायित्व यी सर्तले सीमित गर्दैनन्।`
        )
      },
      {
        key: 'termination-changes-law',
        title: bi('Termination, changes and governing law', 'अन्त्य, परिवर्तन र लागू कानुन'),
        body: bi(
          `You may stop using the Service at any time and request account deletion as described in the Privacy Policy. We may suspend or terminate access if you breach these Terms, if required by law, or if continuing the Service becomes impracticable; where reasonable, we will give notice and allow you to export your documents first.

We may update these Terms from time to time and will post the revised version on this page with its effective date. Material changes will be notified by email or a prominent site notice before they take effect. Continued use after the effective date means you accept the updated Terms.

These Terms are governed by the laws of Nepal. Any dispute shall first be attempted to be resolved amicably; failing that, the courts of Kathmandu shall have exclusive jurisdiction. Questions about these Terms: support@ekagajsetu.com.`,
          `तपाईं कुनै पनि समयमा सेवा प्रयोग रोक्न र गोपनीयता नीतिमा उल्लेख गरिएअनुसार खाता मेटाउन अनुरोध गर्न सक्नुहुन्छ। तपाईंले यी सर्त उल्लङ्घन गर्नुभएमा, कानुनले माग गरेमा वा सेवा जारी राख्न अव्यावहारिक भएमा हामी पहुँच निलम्बन वा अन्त्य गर्न सक्छौं; सम्भव भएमा हामी पहिले सूचना दिनेछौं र कागजात निर्यात गर्न मौका दिनेछौं।

हामी यी सर्त समय-समयमा अद्यावधिक गर्न सक्छौं र संशोधित संस्करण यही पृष्ठमा प्रभावी मितिसहित राख्नेछौं। महत्त्वपूर्ण परिवर्तन लागू हुनुअघि इमेल वा साइटमा स्पष्ट सूचनाद्वारा जानकारी दिनेछौं। प्रभावी मितिपछि सेवा प्रयोग जारी राख्नुभयो भने अद्यावधिक सर्त स्वीकार गरेको मानिन्छ।

यी सर्तहरू नेपालको कानुनबाट शासित हुन्छन्। कुनै विवाद पहिले सद्भावपूर्ण ढङ्गले समाधान गर्ने प्रयास गरिनेछ; सकिएन भने काठमाडौँका अदालतको अनन्य क्षेत्राधिकार हुनेछ। सर्तसम्बन्धी जिज्ञासा: support@ekagajsetu.com।`
        )
      }
    ]
  },

  /* ── LEGAL & SUPPORT · Privacy policy ───────────────────────── */
  {
    slug: 'privacy',
    title: bi('Privacy policy', 'गोपनीयता नीति'),
    seoTitle: 'Privacy Policy — eKagajSetu',
    seoDescription:
      'How eKagajSetu collects, uses, stores in Nepal and protects your personal data and documents, and the rights you have over your information.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'overview',
        title: bi('Overview and who we are', 'सिंहावलोकन र हामी को हौं'),
        body: bi(
          `This Privacy Policy explains how B. and L. Corporate House Pvt. Ltd. ("eKagajSetu", "we", "us"), Budhanagar Ward no-10, Kathmandu, Nepal, handles personal information when you use our website, applications and document services.

We are the controller of the personal data described here. If you have any question or request about privacy, contact us at support@ekagajsetu.com with the subject "Privacy".`,
          `यो गोपनीयता नीतिले तपाईं हाम्रो वेबसाइट, अनुप्रयोग र कागजात सेवा प्रयोग गर्दा बी. एण्ड एल. कर्पोरेट हाउस प्रा.लि. ("eKagajSetu", "हामी"), बुढानगर वडा नं. १०, काठमाडौँ, नेपालले व्यक्तिगत जानकारीलाई कसरी व्यवस्थापन गर्छ भन्ने स्पष्ट पार्छ।

यहाँ वर्णित व्यक्तिगत डाटाको नियन्त्रक हामी हौं। गोपनीयतासम्बन्धी कुनै प्रश्न वा अनुरोध भएमा support@ekagajsetu.com मा "Privacy" विषय राखेर सम्पर्क गर्नुहोस्।`
        )
      },
      {
        key: 'data-we-collect',
        title: bi('Information we collect', 'हामीले संकलन गर्ने जानकारी'),
        body: bi(
          `• Account data: name, email address, phone number, password (stored only as a salted hash), preferred language and role, and — if you choose Google sign-in — the basic profile information Google shares (name, email, profile picture).
• Company and document data: the details you enter to generate documents (company name, PAN/VAT numbers, registered address, directors, shareholders, dates, party names, financial figures) and the content of documents you create or upload.
• Payment data: plan or document purchased, amount, transaction status, and a gateway reference ID. Card numbers and wallet PINs are handled by the payment provider and are not stored by us.
• Technical and usage data: IP address, browser/device type, timestamps, pages and features used, and security logs.
• Support data: messages you send via the contact form, email, phone or support tickets, and our replies.`,
          `• खाता डाटा: नाम, इमेल ठेगाना, फोन नम्बर, पासवर्ड (सोड्युक्त ह्यासका रूपमा मात्र भण्डारण), मनपर्ने भाषा र भूमिका, र Google लगइन रोज्नुभएमा Google ले साझा गर्ने आधारभूत प्रोफाइल (नाम, इमेल, प्रोफाइल तस्बिर)।
• कम्पनी र कागजात डाटा: कागजात बनाउन प्रविष्ट गर्नुभएको विवरण (कम्पनीको नाम, स्थायी लेखा/भ्याट नम्बर, दर्ता ठेगाना, निर्देशक, शेयरधनी, मिति, पक्षकारको नाम, आर्थिक अङ्क) र तपाईंले तयार गर्नुभएको वा अपलोड गर्नुभएको कागजातको सामग्री।
• भुक्तानी डाटा: खरिद गरेको योजना वा कागजात, रकम, कारोबारको स्थिति र गेटवे सन्दर्भ नम्बर। कार्ड नम्बर र वालेट PIN भुक्तानी प्रदायकले व्यवस्थापन गर्छन्, हामी भण्डारण गर्दैनौं।
• प्राविधिक र प्रयोग डाटा: IP ठेगाना, ब्राउजर/यन्त्रको प्रकार, समय, प्रयोग गरिएका पृष्ठ र सुविधा, र सुरक्षा लग।
• सहयोग डाटा: सम्पर्क फारम, इमेल, फोन वा सहयोग टिकटबाट पठाउनुभएका सन्देश र हाम्रा जवाफ।`
        )
      },
      {
        key: 'how-we-use',
        title: bi('How we use information', 'जानकारीको प्रयोग कसरी हुन्छ'),
        body: bi(
          `We use personal data to: create and manage your account; generate, preview, store and export the documents you request; process payments, invoices and refunds; provide customer support; maintain security, prevent fraud and misuse, and keep audit logs; comply with legal and tax obligations; and improve the Service through aggregated, non-identifying analytics.

With your consent (which you can withdraw at any time), we may also send service updates or a newsletter to the email address you provide. We do not sell your personal data and do not use your documents for advertising.`,
          `हामी व्यक्तिगत डाटाको प्रयोग: खाता खोल्न र व्यवस्थापन गर्न; तपाईंले अनुरोध गरेका कागजात बनाउन, हेर्न, भण्डारण र निर्यात गर्न; भुक्तानी, इनभ्वाइस र रकम फिर्ता प्रशोधन गर्न; ग्राहक सहयोग दिन; सुरक्षा कायम राख्न, ठगी र दुरुपयोग रोक्न र लग अभिलेख राख्न; कानुनी र कर दायित्व पूरा गर्न; र समग्र, पहिचान नखुल्ने तथ्याङ्कबाट सेवा सुधार गर्न गर्छौं।

तपाईंको सहमतिमा (जुन कुनै पनि समय फिर्ता लिन सक्नुहुन्छ), हामी दिइएको इमेलमा सेवा अपडेट वा न्यूजलेटर पठाउन सक्छौं। हामी व्यक्तिगत डाटा बेच्दैनौं र तपाईंका कागजात विज्ञापनका लागि प्रयोग गर्दैनौं।`
        )
      },
      {
        key: 'sharing',
        title: bi('When we share information', 'जानकारी कहिले साझा हुन्छ'),
        body: bi(
          `We do not sell or rent personal data. We share it only as needed:
• with service providers who help us operate the Service (hosting in Nepal, payment gateways, email/SMS delivery, Google sign-in) under confidentiality and need-to-know limits;
• with government, tax or law-enforcement authorities when required by Nepali law or valid legal process;
• with professional advisers (auditors, lawyers) under confidentiality;
• with a successor entity in a merger or reorganisation, subject to this Policy;
• with your direction or consent — for example, if you choose to share a document pack with your advocate or partner.

Service providers receive only the data necessary for their function and are not permitted to use it for their own purposes.`,
          `हामी व्यक्तिगत डाटा बेच्दैनौं वा भाडामा दिँदैनौं। आवश्यकता अनुसार मात्र साझा गर्छौं:
• सेवा सञ्चालनमा सहयोग गर्ने सेवा प्रदायक (नेपालभित्रको होस्टिङ, भुक्तानी गेटवे, इमेल/SMS डेलिभरी, Google लगइन) सँग — गोपनीयता र आवश्यक जानकारीमा सीमित रहने सर्तमा;
• नेपाली कानुन वा वैध कानुनी प्रक्रियाअनुसार सरकारी, कर वा कानुन प्रवर्तन निकायसँग;
• गोपनीयताका सर्तमा पेसागत सल्लाहकार (लेखापरीक्षक, कानुन व्यवसायी) सँग;
• मर्जर वा पुनर्संरचनाको अवस्थामा उत्तराधिकारी संस्थासँग — यही नीतिको अधीनमा;
• तपाईंको निर्देशन वा सहमतिमा — जस्तै तपाईंले कागजात प्याक आफ्नो अधिवक्ता वा साझेदारसँग साझा गर्न रोज्नुभएमा।

सेवा प्रदायकले आफ्नो कार्यका लागि आवश्यक डाटा मात्र पाउँछन् र आफ्नै प्रयोजनमा प्रयोग गर्न पाउँदैनन्।`
        )
      },
      {
        key: 'storage-security',
        title: bi('Storage, residency and security', 'भण्डारण, स्थान र सुरक्षा'),
        body: bi(
          `Primary customer data, uploaded files and generated documents are stored on servers located in Nepal, in line with our Data Residency commitment. Some limited functions (for example Google sign-in or international email delivery) may involve providers outside Nepal; see the Data Residency page for details.

We use encryption in transit (HTTPS/TLS), salted password hashing, role-based access controls, session timeouts, CSRF protection and audit logging. We keep data for as long as your account is active and thereafter only as long as required for legal, tax, accounting or security purposes or to resolve disputes, after which it is deleted or anonymised.`,
          `हाम्रो डाटा स्थान प्रतिबद्धताअनुसार प्राथमिक ग्राहक डाटा, अपलोड गरिएका फाइल र तयार भएका कागजात नेपालभित्र रहेका सर्भरमा भण्डारण गरिन्छ। केही सीमित सुविधा (जस्तै Google लगइन वा अन्तर्राष्ट्रिय इमेल डेलिभरी) मा नेपालबाहिरका प्रदायक संलग्न हुन सक्छन्; विवरणका लागि "डाटा नेपालमै" पृष्ठ हेर्नुहोस्।

हामी प्रसारणमा इन्क्रिप्सन (HTTPS/TLS), सोड्युक्त पासवर्ड ह्यासिङ, भूमिकामा आधारित पहुँच नियन्त्रण, सेसन समयसीमा, CSRF सुरक्षा र लग अभिलेख प्रयोग गर्छौं। खाता सक्रिय रहेसम्म र त्यसपछि कानुनी, कर, लेखा, सुरक्षा वा विवाद समाधानका लागि आवश्यक अवधिभर मात्र डाटा राख्छौं; त्यसपछि मेटाइन्छ वा पहिचान नखुल्ने बनाइन्छ।`
        )
      },
      {
        key: 'your-rights',
        title: bi('Your rights and choices', 'तपाईंका अधिकार र विकल्प'),
        body: bi(
          `Subject to applicable Nepali law, you may ask us to: confirm what personal data we hold about you; correct inaccurate or incomplete data; provide a copy or export of your data and generated documents; delete your account and personal data; withdraw consent for optional communications or processing; or restrict certain processing while a request is reviewed.

To exercise any right, email support@ekagajsetu.com with the subject "Privacy Request" from your registered email address. We may need to verify your identity before acting. We aim to respond within 30 days. You may also raise a complaint with the relevant Nepali authority where the law provides for it.`,
          `लागू नेपाली कानुनको अधीनमा रही तपाईं हामीलाई निम्न अनुरोध गर्न सक्नुहुन्छ: तपाईंबारे राखिएको व्यक्तिगत डाटाको पुष्टि गर्न; गलत वा अपूर्ण डाटा सच्याउन; डाटा र तयार भएका कागजातको प्रतिलिपि वा निर्यात उपलब्ध गराउन; खाता र व्यक्तिगत डाटा मेटाउन; वैकल्पिक सञ्चार वा प्रशोधनको सहमति फिर्ता लिन; वा अनुरोध समीक्षाको क्रममा केही प्रशोधन सीमित गर्न।

कुनै पनि अधिकार प्रयोग गर्न दर्ता भएको इमेलबाट support@ekagajsetu.com मा "Privacy Request" विषय राखेर लेख्नुहोस्। कारबाही गर्नुअघि हामीले तपाईंको पहिचान पुष्टि गर्न आवश्यक पर्न सक्छ। ३० दिनभित्र जवाफ दिने लक्ष्य राखेका छौं। कानुनले व्यवस्था गरेको अवस्थामा सम्बन्धित नेपाली निकायमा उजुरी पनि गर्न सक्नुहुन्छ।`
        )
      },
      {
        key: 'cookies',
        title: bi('Cookies and local storage', 'कुकी र स्थानीय भण्डारण'),
        body: bi(
          `We use strictly necessary cookies and browser storage to keep you signed in, protect forms against CSRF attacks, remember your language and theme preference, and keep the app working reliably. We do not use third-party advertising trackers on eKagajSetu.

You can clear or block cookies in your browser settings, but essential cookies are required for sign-in and document generation to work.`,
          `हामी तपाईंको लगइन सक्रिय राख्न, फारमलाई CSRF आक्रमणबाट जोगाउन, भाषा र थिम प्राथमिकता सम्झन र अनुप्रयोग भरपर्दो रूपमा चलाउन अत्यावश्यक कुकी र ब्राउजर भण्डारण प्रयोग गर्छौं। eKagajSetu मा हामी तेस्रो पक्षका विज्ञापन ट्र्याकर प्रयोग गर्दैनौं।

ब्राउजर सेटिङबाट कुकी हटाउन वा रोक्न सक्नुहुन्छ, तर लगइन र कागजात निर्माणका लागि अत्यावश्यक कुकी चाहिन्छ।`
        )
      },
      {
        key: 'children-changes',
        title: bi('Children and policy changes', 'बालबालिका र नीति परिवर्तन'),
        body: bi(
          `The Service is intended for adults and is not directed to children under 18. We do not knowingly collect personal data from children; if you believe a child has created an account, contact us and we will delete it.

We may update this Privacy Policy as the Service or the law changes. The revised version will be posted on this page with its effective date, and material changes will be notified by email or a prominent site notice before they take effect.`,
          `सेवा वयस्कहरूका लागि हो र १८ वर्षमुनिका बालबालिकालाई लक्षित गर्दैन। हामी जानाजान बालबालिकाको व्यक्तिगत डाटा संकलन गर्दैनौं; बालबालिकाले खाता खोलेको जानकारी भएमा सम्पर्क गर्नुहोस्, हामी त्यो मेटाउनेछौं।

सेवा वा कानुनमा परिवर्तन भएअनुसार हामी यो गोपनीयता नीति अद्यावधिक गर्न सक्छौं। संशोधित संस्करण प्रभावी मितिसहित यही पृष्ठमा राखिनेछ र महत्त्वपूर्ण परिवर्तन लागू हुनुअघि इमेल वा साइटमा स्पष्ट सूचनाद्वारा जानकारी दिइनेछ।`
        )
      }
    ]
  },

  /* ── LEGAL & SUPPORT · Refund policy ────────────────────────── */
  {
    slug: 'refund',
    title: bi('Refund policy', 'रकम फिर्ता नीति'),
    seoTitle: 'Refund Policy — eKagajSetu',
    seoDescription:
      'When eKagajSetu subscriptions and pay-per-document charges are refundable, how to request a refund, and how long processing takes.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'scope',
        title: bi('Scope', 'लागू क्षेत्र'),
        body: bi(
          `This Refund Policy applies to payments made to eKagajSetu for subscriptions (Daily or Monthly), pay-per-document charges and any other paid feature offered on the platform. All amounts are in Nepalese Rupees (NPR) and, unless stated otherwise, include applicable taxes.

Government fees, court fees, stamp duty or charges paid directly to a government office, bank or advocate are not collected by eKagajSetu and are outside the scope of this Policy.`,
          `यो रकम फिर्ता नीति eKagajSetu लाई सदस्यता (दैनिक वा मासिक), प्रति-कागजात शुल्क र मञ्चमा उपलब्ध अन्य सशुल्क सुविधाका लागि गरिएको भुक्तानीमा लागू हुन्छ। सबै रकम नेपाली रुपैयाँ (NPR) मा हुन्छ र अन्यथा उल्लेख नगरेसम्म लागू कर समावेश हुन्छ।

सरकारी कार्यालय, बैंक वा अधिवक्तालाई प्रत्यक्ष तिरिएको सरकारी शुल्क, अदालती शुल्क, दस्तुर वा अन्य रकम eKagajSetu ले संकलन गर्दैन र यो नीतिको दायराभन्दा बाहिर हुन्छ।`
        )
      },
      {
        key: 'digital-nature',
        title: bi('Digital nature of the Service', 'सेवाको डिजिटल प्रकृति'),
        body: bi(
          `Documents are generated digitally and delivered immediately on screen and for download. Once a paid document has been generated or downloaded, or subscription quota has been consumed, the digital service has been delivered and that amount is generally non-refundable.

We therefore encourage you to check your details in the live preview before exporting, and to contact support if a document does not generate or appears incorrect due to a platform fault.`,
          `कागजात डिजिटल रूपमा तयार भई तुरुन्तै स्क्रिनमा देखिन्छ र डाउनलोड हुन्छ। सशुल्क कागजात तयार भइसकेपछि वा डाउनलोड भइसकेपछि, वा सदस्यताको कोटा प्रयोग भइसकेपछि डिजिटल सेवा प्रदान भइसकेको मानिन्छ र त्यो रकम सामान्यतया फिर्ता हुँदैन।

त्यसैले निर्यात गर्नुअघि प्रत्यक्ष प्रिभ्यूमा विवरण जाँच्न र मञ्चको त्रुटिका कारण कागजात नबनेमा वा गलत देखिएमा सहयोग टिमलाई सम्पर्क गर्न अनुरोध गर्छौं।`
        )
      },
      {
        key: 'eligible',
        title: bi('When a refund is considered', 'रकम फिर्ता विचार गरिने अवस्था'),
        body: bi(
          `We will review a refund request in good faith where:
• you were charged twice, or an incorrect amount was charged due to a technical error;
• payment was debited but the plan or document was not credited/activated, and we cannot resolve it within a reasonable time;
• you purchased a subscription by mistake and request a refund within 24 hours of payment, provided no paid document has been generated or quota consumed under that subscription;
• a payment was collected after you cancelled a recurring mandate, where cancellation was properly completed; or
• a refund is required by applicable Nepali consumer-protection law.

Approved refunds are made at our reasonable discretion where the above conditions are met.`,
          `निम्न अवस्थामा रकम फिर्ता अनुरोध सद्भावपूर्वक समीक्षा गरिन्छ:
• प्राविधिक त्रुटिका कारण दोहोरो वा गलत रकम लिइएको छ;
• भुक्तानी कटिए पनि योजना वा कागजात जोडिएन/सक्रिय भएन र उचित समयभित्र समाधान गर्न सकिएन;
• भूलवश सदस्यता खरिद भएको छ र भुक्तानीको २४ घण्टाभित्र फिर्ता अनुरोध गरिएको छ, साथै त्यो सदस्यताअन्तर्गत कुनै सशुल्क कागजात तयार नभएको र कोटा प्रयोग नभएको छ;
• स्वतः नवीकरण रद्द गरिएको भए पनि (रद्द प्रक्रिया पूरा भएको अवस्थामा) भुक्तानी लिइएको छ; वा
• लागू नेपाली उपभोक्ता संरक्षण कानुनले फिर्ता आवश्यक ठहराएको छ।

माथिका सर्त पूरा भएमा स्वीकृत रकम फिर्ता हाम्रो उचित विवेकअनुसार गरिन्छ।`
        )
      },
      {
        key: 'non-refundable',
        title: bi('What is not refundable', 'फिर्ता नहुने अवस्था'),
        body: bi(
          `Refunds are generally not available for:
• documents already generated, downloaded or exported, and subscription quota already used;
• change of mind after a document or service has been delivered;
• rejection, delay, objection or request for correction by a government office, court or bank, or a change in statutory formats, fees or requirements after the document was generated;
• incorrect information entered by the user, including wrong names, dates, PANs or figures;
• accounts suspended or terminated for breach of our Terms of Service;
• charges imposed by your bank, wallet or payment gateway (such as transaction or currency fees) that are not received by us.`,
          `सामान्यतया निम्न अवस्थामा रकम फिर्ता हुँदैन:
• पहिले नै तयार, डाउनलोड वा निर्यात भइसकेका कागजात र प्रयोग भइसकेको सदस्यता कोटा;
• कागजात वा सेवा प्रदान भइसकेपछि मन फिराएको अवस्था;
• कागजात तयार भइसकेपछि सरकारी कार्यालय, अदालत वा बैंकले अस्वीकार गरेको, ढिलाइ गरेको, आपत्ति वा सच्याउन भनेको, वा कानुनी ढाँचा, दस्तुर वा आवश्यकता परिवर्तन भएको;
• प्रयोगकर्ताले गलत नाम, मिति, स्थायी लेखा नम्बर वा अङ्क प्रविष्ट गरेको;
• सेवाका सर्त उल्लङ्घनका कारण खाता निलम्बन वा रद्द भएको;
• बैंक, वालेट वा भुक्तानी गेटवेले लिएको र हामीलाई नप्राप्त भएको शुल्क (जस्तै कारोबार वा मुद्रा शुल्क)।`
        )
      },
      {
        key: 'how-to-request',
        title: bi('How to request a refund', 'रकम फिर्ताको अनुरोध कसरी गर्ने'),
        body: bi(
          `Email support@ekagajsetu.com within 7 days of the charge with the subject "Refund Request" and include:
• the email address registered on your eKagajSetu account;
• the date and amount of the payment and the payment method (eSewa, Khalti QR, Connect IPS, IME Pay, mobile/bank transfer);
• the transaction, invoice or receipt reference number;
• a short description of the problem and, if relevant, a screenshot of the error.

Please do not send your password, OTP, wallet PIN or full card number. We may ask for additional information to verify the payment.`,
          `शुल्क लागेको ७ दिनभित्र support@ekagajsetu.com मा "Refund Request" विषय राखेर इमेल गर्नुहोस् र समावेश गर्नुहोस्:
• eKagajSetu खातामा दर्ता भएको इमेल ठेगाना;
• भुक्तानीको मिति, रकम र माध्यम (eSewa, Khalti QR, Connect IPS, IME Pay, मोबाइल/बैंक ट्रान्सफर);
• कारोबार, इनभ्वाइस वा रसिद सन्दर्भ नम्बर;
• समस्याको छोटो विवरण र आवश्यक भएमा त्रुटिको स्क्रिनसट।

कृपया पासवर्ड, OTP, वालेट PIN वा पूर्ण कार्ड नम्बर नपठाउनुहोस्। भुक्तानी पुष्टि गर्न हामीले थप जानकारी माग्न सक्छौं।`
        )
      },
      {
        key: 'processing',
        title: bi('Review and processing time', 'समीक्षा र प्रशोधन समय'),
        body: bi(
          `We acknowledge refund requests within 2 working days and complete our review within 3 working days of receiving the necessary details. If approved, we initiate the refund to the original payment method within 7–10 working days; your bank, wallet or gateway may take additional time to post it.

Where the original channel cannot process a refund, we may offer an equivalent credit or alternative refund method agreed with you. Refunds are issued in NPR; exchange-rate differences or fees charged by your bank are not borne by us.`,
          `रकम फिर्ता अनुरोध हामी २ कार्य दिनभित्र पुष्टि गर्छौं र आवश्यक विवरण प्राप्त भएपछि ३ कार्य दिनभित्र समीक्षा सक्छौं। स्वीकृत भएमा ७–१० कार्य दिनभित्र मूल भुक्तानी माध्यममा रकम फिर्ता सुरु गर्छौं; बैंक, वालेट वा गेटवेलाई रकम जम्मा हुन अतिरिक्त समय लाग्न सक्छ।

मूल माध्यमबाट फिर्ता गर्न नसकिने अवस्थामा तपाईंसँग सहमति गरी बराबरको क्रेडिट वा वैकल्पिक माध्यमबाट फिर्ता दिन सक्छौं। फिर्ता NPR मा गरिन्छ; विनिमय दर वा बैंकले लिएको शुल्क हामीले बेहोर्दैनौं।`
        )
      },
      {
        key: 'chargebacks',
        title: bi('Payment disputes and contact', 'भुक्तानी विवाद र सम्पर्क'),
        body: bi(
          `If you disagree with the outcome of a refund request, reply to our email with the subject "Refund Grievance" and the ticket details; we will review it at a senior level and respond within 10 working days.

Please contact us before raising a chargeback or dispute with your bank or wallet. Fraudulent or abusive chargebacks may result in suspension of your account and recovery of the disputed amount and related costs where permitted by law.`,
          `रकम फिर्ता अनुरोधको नतिजासँग असहमत हुनुहुन्छ भने हाम्रो इमेलमा "Refund Grievance" विषय र टिकट विवरणसहित जवाफ पठाउनुहोस्; हामी वरिष्ठ स्तरबाट समीक्षा गरी १० कार्य दिनभित्र जवाफ दिनेछौं।

बैंक वा वालेटमा चार्जब्याक वा विवाद उठाउनुअघि कृपया हामीलाई सम्पर्क गर्नुहोस्। ठगीपूर्ण वा दुरुपयोगपूर्ण चार्जब्याकमा कानुनले अनुमति दिएको सीमासम्म खाता निलम्बन गर्ने र विवादित रकम तथा सम्बन्धित खर्च असुल गर्ने अधिकार सुरक्षित रहन्छ।`
        )
      }
    ]
  },

  /* ── LEGAL & SUPPORT · Data residency (Nepal) ───────────────── */
  {
    slug: 'data',
    title: bi('Data residency (Nepal)', 'डाटा नेपालमै'),
    seoTitle: 'Data Residency (Nepal) — Where eKagajSetu Stores Your Data',
    seoDescription:
      'eKagajSetu stores customer data and documents on servers located in Nepal. Read what stays in Nepal, limited cross-border exceptions and the safeguards we use.',
    schemaType: 'WebPage',
    sections: [
      {
        key: 'commitment',
        title: bi('Our commitment', 'हाम्रो प्रतिबद्धता'),
        body: bi(
          `eKagajSetu is built on a simple principle: Nepali citizens' and businesses' data should rest in Nepal. Your account information, company profiles, uploaded documents and generated drafts are stored on servers located in Nepal and processed there for the normal operation of the Service.

We do not sell data, and we do not transfer your document content out of Nepal for our own purposes.`,
          `eKagajSetu एउटा सरल सिद्धान्तमा आधारित छ: नेपाली नागरिक र व्यवसायको डाटा नेपालमै रहनुपर्छ। तपाईंको खाता जानकारी, कम्पनी प्रोफाइल, अपलोड गरिएका कागजात र तयार भएका मस्यौदा नेपालभित्र रहेका सर्भरमा भण्डारण हुन्छन् र सेवाको सामान्य सञ्चालनका लागि त्यहीँ प्रशोधन हुन्छन्।

हामी डाटा बेच्दैनौं र आफ्नो प्रयोजनका लागि तपाईंको कागजातको सामग्री नेपालबाहिर सार्दैनौं।`
        )
      },
      {
        key: 'what-stays',
        title: bi('What stays in Nepal', 'नेपालमै रहने कुरा'),
        body: bi(
          `The following are stored in Nepal:
• account records (name, email, phone, hashed password, roles);
• company profiles and all fields entered in document wizards;
• documents you generate, versions, previews and exported files;
• files you upload (such as scans or reference documents);
• audit logs, security logs and support tickets linked to your account;
• backups used for disaster recovery.

Our database, file storage and application services serving customer data are hosted with infrastructure located in Nepal.`,
          `नेपालमै भण्डारण हुने कुरा:
• खाता अभिलेख (नाम, इमेल, फोन, ह्यास गरिएको पासवर्ड, भूमिका);
• कम्पनी प्रोफाइल र विजार्डमा प्रविष्ट सबै विवरण;
• तपाईंले तयार गर्नुभएका कागजात, संस्करण, प्रिभ्यू र निर्यात गरिएका फाइल;
• तपाईंले अपलोड गर्नुभएका फाइल (स्क्यान वा सन्दर्भ कागजात आदि);
• खातासँग सम्बन्धित लग अभिलेख, सुरक्षा लग र सहयोग टिकट;
• विपद् पुनर्स्थापनाका लागि प्रयोग हुने ब्याकअप।

ग्राहक डाटा सेवा गर्ने हाम्रो डाटाबेस, फाइल भण्डारण र अनुप्रयोग सेवाहरू नेपालभित्र रहेको पूर्वाधारमा राखिएका छन्।`
        )
      },
      {
        key: 'why-it-matters',
        title: bi('Why residency matters', 'डाटा नेपालमै राख्नु किन महत्त्वपूर्ण छ'),
        body: bi(
          `Company documents carry sensitive information — directors' citizenship details, shareholdings, PAN/VAT numbers, financial figures and personal addresses. Keeping that data in Nepal means it stays under Nepali jurisdiction and is handled in line with Nepal's privacy and electronic-transaction framework, including the Privacy Act 2075 and the Electronic Transactions Act 2063.

It also reduces the risk of foreign legal orders reaching Nepali data, simplifies compliance for Nepali firms and supports the growth of local digital infrastructure.`,
          `कम्पनीका कागजातमा संवेदनशील जानकारी हुन्छ — निर्देशकको नागरिकता विवरण, शेयर स्वामित्व, स्थायी लेखा/भ्याट नम्बर, आर्थिक अङ्क र व्यक्तिगत ठेगाना। त्यो डाटा नेपालमै राख्दा नेपाली अधिकारक्षेत्रभित्र रहन्छ र गोपनीयता ऐन २०७५ तथा विद्युतीय कारोबार ऐन २०६३समेतको नेपाली गोपनीयता र विद्युतीय कारोबार ढाँचाअनुसार व्यवस्थापन हुन्छ।

यसले विदेशी कानुनी आदेश नेपाली डाटासम्म पुग्ने जोखिम घटाउँछ, नेपाली फर्मको अनुपालन सरल बनाउँछ र स्थानीय डिजिटल पूर्वाधारको विकासलाई सघाउँछ।`
        )
      },
      {
        key: 'exceptions',
        title: bi('Limited exceptions and third parties', 'सीमित अपवाद र तेस्रो पक्ष'),
        body: bi(
          `A few supporting functions rely on providers that may operate infrastructure outside Nepal. These involve only the minimum data needed for that function and never include your document contents unless you explicitly choose to use that feature:
• Google sign-in (optional) — Google processes your email and basic profile to authenticate you;
• international payment gateways — your payment is processed by the gateway and our bank; we receive only a transaction reference and status;
• email/SMS delivery — our notification providers see your email address/phone number and the message content we send you;
• content delivery and security services — network providers may see technical request metadata such as IP address and browser type.

Where such a transfer happens, we rely on your consent for the optional feature, contractual safeguards with the provider, and data minimisation. Accessing eKagajSetu from outside Nepal may route your requests over international networks, but storage of your data remains in Nepal.`,
          `केही सहायक सुविधाहरू नेपालबाहिर पूर्वाधार चलाउन सक्ने प्रदायकमाथि निर्भर हुन्छन्। तिनमा त्यो सुविधाका लागि आवश्यक न्यूनतम डाटा मात्र समावेश हुन्छ र तपाईंले त्यो सुविधा नरोजेसम्म कागजातको सामग्री कहिल्यै समावेश हुँदैन:
• Google लगइन (वैकल्पिक) — तपाईंको प्रमाणीकरणका लागि Google ले इमेल र आधारभूत प्रोफाइल प्रशोधन गर्छ;
• अन्तर्राष्ट्रिय भुक्तानी गेटवे — भुक्तानी गेटवे र हाम्रो बैंकले प्रशोधन गर्छ; हामीले कारोबार सन्दर्भ र स्थिति मात्र पाउँछौं;
• इमेल/SMS डेलिभरी — हाम्रो सूचना प्रदायकले तपाईंको इमेल/फोन नम्बर र हामीले पठाएको सन्देशको सामग्री देख्छ;
• सामग्री वितरण र सुरक्षा सेवा — नेटवर्क प्रदायकले IP ठेगाना, ब्राउजर प्रकारजस्ता प्राविधिक मेटाडाटा देख्न सक्छन्।

यस्तो स्थानान्तरण हुँदा वैकल्पिक सुविधाका लागि तपाईंको सहमति, प्रदायकसँगको सम्झौतागत सुरक्षा र न्यूनतम डाटा सिद्धान्तमा भर पर्छौं। नेपालबाहिरबाट eKagajSetu प्रयोग गर्दा अनुरोध अन्तर्राष्ट्रिय नेटवर्कबाट जान सक्छ, तर डाटाको भण्डारण नेपालमै रहन्छ।`
        )
      },
      {
        key: 'security',
        title: bi('Security and incident response', 'सुरक्षा र घटना प्रतिक्रिया'),
        body: bi(
          `Access to Nepal-hosted systems is restricted to authorised personnel on a need-to-know basis, protected with strong authentication and logged for audit. Data is encrypted in transit, passwords are stored as salted hashes, and regular backups are kept within Nepal.

If a data breach affecting your personal data occurs, we will investigate promptly and notify affected users and the competent Nepali authority as required by applicable law, along with the steps you should take to protect yourself.`,
          `नेपालमा रहेका प्रणालीमा पहुँच अधिकृत कर्मचारीमा मात्र, आवश्यकता जान्ने आधारमा सीमित हुन्छ; बलियो प्रमाणीकरणले सुरक्षित राखिन्छ र लग अभिलेख राखिन्छ। डाटा प्रसारणमा इन्क्रिप्टेड हुन्छ, पासवर्ड सोड्युक्त ह्यासका रूपमा राखिन्छ र नियमित ब्याकअप नेपालभित्रै राखिन्छ।

तपाईंको व्यक्तिगत डाटामा असर पर्ने डाटा उल्लङ्घन भएमा हामी तुरुन्त अनुसन्धान गर्नेछौं र लागू कानुनअनुसार प्रभावित प्रयोगकर्ता तथा सम्बन्धित नेपाली निकायलाई आवश्यक जानकारी तथा तपाईंले चाल्नुपर्ने कदमबारे सूचित गर्नेछौं।`
        )
      },
      {
        key: 'contact',
        title: bi('Questions about data residency', 'डाटा स्थानसम्बन्धी जिज्ञासा'),
        body: bi(
          `For questions about where your data is stored, to request a copy of our data-handling practices, or to raise a concern, contact our privacy contact at support@ekagajsetu.com with the subject "Data Residency" or write to us at Budhanagar Ward no-10, Kathmandu, Nepal.`,
          `तपाईंको डाटा कहाँ भण्डारण हुन्छ भन्ने जिज्ञासा, डाटा व्यवस्थापन अभ्यासको प्रतिलिपि अनुरोध वा गुनासोका लागि support@ekagajsetu.com मा "Data Residency" विषय राखेर सम्पर्क गर्नुहोस् वा बुढानगर वडा नं. १०, काठमाडौँ, नेपालमा लेख्नुहोस्।`
        )
      }
    ]
  },

  /* ── LEGAL & SUPPORT · Support ──────────────────────────────── */
  {
    slug: 'support',
    title: bi('Support', 'सहायता'),
    seoTitle: 'Support — Contact eKagajSetu Help Desk',
    seoDescription:
      'Get help with eKagajSetu accounts, payments, document generation and submission guidance. Email support@ekagajsetu.com or call +977-9863194761.',
    schemaType: 'ContactPage',
    sections: [
      {
        key: 'how-to-reach',
        title: bi('How to reach us', 'हामीसम्म कसरी पुग्ने'),
        body: bi(
          `Our support desk is here to help with any question about eKagajSetu.
• Email: support@ekagajsetu.com
• Phone: +977-9863194761 (Sunday–Friday, 10:00–18:00 NPT, except public holidays)
• Office: Budhanagar Ward no-10, Kathmandu, Nepal
• Contact form: use the contact card in the FAQ section of our home page

You can also check the FAQ on our home page for quick answers about accounts, pricing, data storage and how documents are prepared.`,
          `eKagajSetu सम्बन्धी कुनै पनि प्रश्नका लागि हाम्रो सहयोग डेस्क उपलब्ध छ।
• इमेल: support@ekagajsetu.com
• फोन: +९७७-९८६३१९४७६१ (आइतबार–शुक्रबार, १०:००–१८:०० बजे, सार्वजनिक बिदाबाहेक)
• कार्यालय: बुढानगर वडा नं. १०, काठमाडौँ, नेपाल
• सम्पर्क फारम: हाम्रो गृहपृष्ठको जिज्ञासा खण्डमा रहेको सम्पर्क कार्ड प्रयोग गर्नुहोस्

खाता, मूल्य, डाटा भण्डारण र कागजात कसरी तयार हुन्छ भन्ने छिटो उत्तरका लागि गृहपृष्ठको जिज्ञासा खण्ड पनि हेर्नुहोस्।`
        )
      },
      {
        key: 'what-we-help-with',
        title: bi('What we can help with', 'हामी कुन कुरामा सघाउँछौं'),
        body: bi(
          `• Account access — sign-up, email/password login, Google sign-in, OTP issues and password reset.
• Payments and plans — Free, Daily and Monthly plans, pay-per-document charges, invoices, failed payments and refund requests.
• Document generation — selecting the right service, filling the wizard, preview or formatting problems, and PDF/DOCX export.
• Company profiles — saving, updating or deleting company details used for autofill.
• Submission guidance — which office or portal generally receives a document and what supporting papers are typically attached.
• Privacy and data requests — accessing, correcting or deleting your data.`,
          `• खाता पहुँच — दर्ता, इमेल/पासवर्ड लगइन, Google लगइन, OTP समस्या र पासवर्ड रिसेट।
• भुक्तानी र योजना — निःशुल्क, दैनिक र मासिक योजना, प्रति-कागजात शुल्क, इनभ्वाइस, असफल भुक्तानी र रकम फिर्ता अनुरोध।
• कागजात निर्माण — सही सेवा छनोट, विजार्ड भर्ने तरिका, प्रिभ्यू वा ढाँचाका समस्या, र PDF/DOCX निर्यात।
• कम्पनी प्रोफाइल — अटोफिलका लागि प्रयोग हुने कम्पनी विवरण सुरक्षित, अद्यावधिक वा मेटाउने।
• पेश गर्ने मार्गनिर्देशन — कुन कागजात सामान्यतया कुन कार्यालय/पोर्टलमा पेश गरिन्छ र के सहायक कागपत्र चाहिन्छ।
• गोपनीयता र डाटा अनुरोध — डाटा हेर्ने, सच्याउने वा मेटाउने।`
        )
      },
      {
        key: 'response-times',
        title: bi('Response times', 'जवाफ पाउने समय'),
        body: bi(
          `We aim to send an initial reply to every email or contact-form message within one working day. Payment failures and issues that block document access are treated as priority.

Some questions — especially those requiring a check against a specific government office's current practice — may take longer to answer. We will keep you updated on the status and give you a realistic timeline.`,
          `हरेक इमेल वा सम्पर्क फारम सन्देशको पहिलो जवाफ एक कार्य दिनभित्र पठाउने लक्ष्य राखेका छौं। भुक्तानी असफलता र कागजातको पहुँच रोक्ने समस्यालाई प्राथमिकतामा राखिन्छ।

केही प्रश्न — विशेषगरी कुनै सरकारी कार्यालयको हालको अभ्यास जाँच्नुपर्ने — को जवाफ दिन अलि बढी समय लाग्न सक्छ। हामी स्थितिबारे जानकारी दिँदै यथार्थपरक समयसीमा बताउनेछौं।`
        )
      },
      {
        key: 'before-you-write',
        title: bi('Before you write to us', 'इमेल गर्नुअघि'),
        body: bi(
          `To help us resolve your issue faster, please include:
• the email address registered on your eKagajSetu account;
• the service or document name (for example, company registration or name change);
• any order, invoice or transaction reference number;
• a screenshot and the exact error message, if any;
• the device and browser you are using.

Never send your password, OTP code, wallet PIN or full card number — our team will never ask for them.`,
          `समस्या छिटो समाधान गर्न सघाउन कृपया समावेश गर्नुहोस्:
• eKagajSetu खातामा दर्ता भएको इमेल ठेगाना;
• सेवा वा कागजातको नाम (जस्तै कम्पनी दर्ता वा नाम परिवर्तन);
• सम्बन्धित अर्डर, इनभ्वाइस वा कारोबार सन्दर्भ नम्बर;
• त्रुटि भएमा स्क्रिनसट र सही त्रुटि सन्देश;
• प्रयोग गरिरहेको यन्त्र र ब्राउजर।

पासवर्ड, OTP कोड, वालेट PIN वा पूर्ण कार्ड नम्बर कहिल्यै नपठाउनुहोस् — हाम्रो टिमले कहिल्यै माग्दैन।`
        )
      },
      {
        key: 'self-help',
        title: bi('Quick answers', 'छिटो उत्तर'),
        body: bi(
          `• Is eKagajSetu a government office? No. We are a technology platform that prepares documents in statutory formats; the concerned office takes the final decision.
• Where is my data stored? On servers located in Nepal — see the Data residency page.
• How do I get a document? Choose the service, complete the wizard, review the A4 preview and export as PDF or DOCX.
• Can I edit after exporting? Yes — reopen the document in the editor or generate a new version from your saved details.
• Do you file documents for me? No. We provide a submission guide so you or your representative can file at the right office or portal.`,
          `• eKagajSetu सरकारी कार्यालय हो? होइन। हामी कानुनी ढाँचामा कागजात तयार पार्ने प्रविधि मञ्च हौं; अन्तिम निर्णय सम्बन्धित कार्यालयले गर्छ।
• मेरो डाटा कहाँ रहन्छ? नेपालभित्र रहेका सर्भरमा — "डाटा नेपालमै" पृष्ठ हेर्नुहोस्।
• कागजात कसरी पाउने? सेवा छान्नुहोस्, विजार्ड पूरा गर्नुहोस्, A4 प्रिभ्यू हेर्नुहोस् र PDF वा DOCX मा निर्यात गर्नुहोस्।
• निर्यात गरेपछि सम्पादन गर्न सकिन्छ? अवश्य — सम्पादकमा पुनः खोल्नुहोस् वा सुरक्षित विवरणबाट नयाँ संस्करण बनाउनुहोस्।
• तपाईंले मेरो तर्फबाट कागजात पेश गर्नुहुन्छ? होइन। तपाईं वा तपाईंको प्रतिनिधिले सही कार्यालय/पोर्टलमा पेश गर्न सक्ने गरी मार्गनिर्देशन उपलब्ध गराउँछौं।`
        )
      },
      {
        key: 'grievance',
        title: bi('Escalation and grievances', 'उच्च निकाय र गुनासो'),
        body: bi(
          `If your issue is not resolved to your satisfaction, reply to our email thread or write to support@ekagajsetu.com with the subject "Grievance" and include your earlier ticket details. A senior team member will review the matter and aim to respond within 10 working days.

Nothing in this support process limits your legal rights under the laws of Nepal.`,
          `तपाईंको समस्या सन्तोषजनक रूपमा समाधान नभएमा हाम्रो इमेल थ्रेडमा जवाफ दिनुहोस् वा support@ekagajsetu.com मा "Grievance" विषय र पहिलेको टिकट विवरणसहित लेख्नुहोस्। वरिष्ठ टिम सदस्यले समीक्षा गरी १० कार्य दिनभित्र जवाफ दिने लक्ष्य राख्नेछ।

यो सहयोग प्रक्रियाले नेपालको कानुनअनुसार तपाईंका कानुनी अधिकारलाई सीमित गर्दैन।`
        )
      }
    ]
  }
];

/** Lookup a built-in footer topic page by slug (undefined for other slugs). */
export function getFooterTopicPage(slug: string): TopicPage | undefined {
  return FOOTER_TOPIC_PAGES.find((p) => p.slug === slug);
}
