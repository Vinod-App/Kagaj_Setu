/* ══════════════════════════════════════════════════════════════
   Content dictionary — realistic Nepali government / legal data
   ══════════════════════════════════════════════════════════════ */

export type Bi = { en: string; ne: string };
export const bi = (en: string, ne: string): Bi => ({ en, ne });

/* ── Supported government offices ───────────────────────────── */
export const OFFICES: { name: Bi; short: string; icon: string; note: Bi }[] = [
  { name: bi("Office of the Company Registrar", "कम्पनी रजिस्ट्रारको कार्यालय"), short: "OCR / CAMIS", icon: "building", note: bi("ocr.gov.np · CAMIS e-filing", "ocr.gov.np · क्यामिस इ-फाइलिङ") },
  { name: bi("Inland Revenue Department", "आन्तरिक राजस्व विभाग"), short: "IRD", icon: "receipt", note: bi("ird.gov.np · PAN / VAT / Tax clearance", "ird.gov.np · प्यान / भ्याट / कर चुक्ता") },
  { name: bi("Department of Industry", "उद्योग विभाग"), short: "DOI", icon: "factory", note: bi("Trademark, foreign investment, industry registration", "ट्रेडमार्क, वैदेशिक लगानी, उद्योग दर्ता") },
  { name: bi("Department of Commerce & Supplies", "वाणिज्य तथा आपूर्ति विभाग"), short: "DoCS", icon: "store", note: bi("Trade / export-import licences", "व्यापार तथा आयात-निर्यात इजाजत") },
  { name: bi("District Court", "जिल्ला अदालत"), short: "District Court", icon: "scale", note: bi("Bakspatra, plaints, affidavits", "बकसपत्र, फारिसी, हलफनामा") },
  { name: bi("High Court", "उच्च अदालत"), short: "High Court", icon: "scale", note: bi("Appeals, writ petitions", "पुनरावेदन, रिट निवेदन") },
  { name: bi("Supreme Court", "सर्वोच्च अदालत"), short: "Supreme Court", icon: "landmark", note: bi("Special leave petitions", "विशेष इजाजत निवेदन") },
  { name: bi("Ward / Local Level Office", "वडा / स्थानीय तह कार्यालय"), short: "Ward Office", icon: "home", note: bi("Recommendation letters, citizenship, business", "सिफारिस पत्र, नागरिकता, व्यवसाय") },
  { name: bi("Banks & Financial Institutions", "बैंक तथा वित्तीय संस्था"), short: "Banks", icon: "bank", note: bi("Account opening, KYC, loan deeds", "खाता खोल्ने, केवाईसी, ऋण सम्झौता") },
];

/* ── Service categories ─────────────────────────────────────── */
export const CATEGORIES: { id: string; label: Bi; icon: string }[] = [
  { id: "all", label: bi("All Services", "सबै सेवा"), icon: "grid" },
  { id: "company", label: bi("Company Registration", "कम्पनी दर्ता"), icon: "building" },
  { id: "amend", label: bi("Amendments", "परिवर्तन / संशोधन"), icon: "pen" },
  { id: "tax", label: bi("Tax & IRD", "कर तथा राजस्व"), icon: "receipt" },
  { id: "court", label: bi("Court & Legal", "अदालत तथा कानुनी"), icon: "scale" },
  { id: "contract", label: bi("Contracts", "सम्झौता"), icon: "handshake" },
  { id: "local", label: bi("Local Level", "स्थानीय तह"), icon: "home" },
  { id: "ip", label: bi("IP & Trademark", "बौद्धिक सम्पत्ति"), icon: "badge" },
];

/* ── Services ───────────────────────────────────────────────── */
export type Service = {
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
  requirements: Bi[];
  steps: Bi[];
  faq: { q: Bi; a: Bi }[];
  purpose?: Bi;
  eligibility?: Bi;
  attachments?: Bi[];
};

export const SERVICES: Service[] = [
  {
    slug: "company-registration",
    cat: "company",
    icon: "building",
    title: bi("Private Company MOA & AOA (प्रवन्धपत्र / नियमावली)", "प्रवन्धपत्र तथा नियमावली"),
    office: "OCR / CAMIS",
    desc: bi(
      "Name approval to certificate of incorporation — MOA, AOA, promoter details and the OCR CAMIS application pack, generated and cross-checked.",
      "नाम स्वीकृतिदेखि दर्ता प्रमाणपत्रसम्म — प्रवन्धपत्र, नियमावली, प्रवर्तक विवरण र क्यामिस अनलाइन फारमको पूरा प्याकेट, जाँचसहित।"
    ),
    free: true,
    price: 0,
    mins: 12,
    tag: bi("Most used", "सर्वाधिक प्रयोग"),
    docs: 24810,
    requirements: [
      bi("Proposed company name (3 options)", "प्रस्तावित कम्पनीको नाम (३ विकल्प)"),
      bi("Registered address (Ward, District)", "दर्ता ठेगाना (वडा, जिल्ला)"),
      bi("Authorised & paid-up capital (NPR)", "स्वीकृत तथा चुक्ता पुँजी (रु.)"),
      bi("Share structure per promoter", "प्रवर्तक प्रति शेयर संरचना"),
      bi("Citizenship certificate of every promoter", "प्रत्येक प्रवर्तकको नागरिकता प्रमाणपत्र"),
      bi("Witness details (साक्षी)", "साक्षी विवरण (नाम, ठेगाना, नागरिकता)"),
    ],
    steps: [
      bi("Reserve the company name on OCR CAMIS (approval ~1 working day)", "क्यामिस पोर्टलमा नाम सुरक्षित गर्नुहोस् (स्वीकृति ~१ कार्य दिन)"),
      bi("Fill the wizard — MOA/AOA auto-drafted in Nepali", "विजार्ड भर्नुहोस् — प्रवन्धपत्र/नियमावली नेपालीमा स्वतः तयार"),
      bi("Upload citizenship scans & sign digitally", "नागरिकता स्क्यान अपलोड गरी डिजिटल हस्ताक्षर"),
      bi("Pay OCR government fee (Rs 9,500 for Rs 10 lakh capital)", "सरकारी दस्तुर तिर्नुहोस् (रु. १० लाख पुँजीको रु. ९,५००)"),
      bi("Download certificate & PAN application pack", "दर्ता प्रमाणपत्र र प्यान निवेदन प्याक डाउनलोड"),
    ],
    faq: [
      { q: bi("How many promoters are required?", "कति जना प्रवर्तक चाहिन्छ?"), a: bi("A private limited company needs at least 1 and at most 101 promoters under the Companies Act 2063.", "कम्पनी ऐन २०६३ अनुसार प्राइभेट लिमिटेड कम्पनीमा कम्तीमा १ र बढीमा १०१ जना प्रवर्तक हुनुपर्छ।") },
      { q: bi("Do I need to visit the OCR office?", "कम्पनी रजिस्ट्रार कार्यालय धाउनुपर्छ?"), a: bi("No. Since 2080 BS the full process is online via CAMIS; only original documents may be requested for verification.", "पर्दैन। वि.सं. २०८० देखि सम्पूर्ण प्रक्रिया क्यामिसबाटै अनलाइन हुन्छ; प्रमाणीकरणका लागि मात्र सक्कल कागजात मागिन सक्छ।") },
    ],
  },
  {
    slug: "company-registration-application",
    cat: "company",
    icon: "file-text",
    title: bi("Application for New Company Registration", "प्रा.लि. कम्पनी दर्ता निवेदन"),
    office: "OCR / CAMIS",
    desc: bi(
      "The official OCR registration application rendered from the original government Word file — company name, founders, authorized advocate and date print on the exact original layout, ready to sign and file.",
      "कम्पनी रजिष्ट्रारको मूल वर्ड फाइलबाटै तयार हुने आधिकारिक दर्ता निवेदन — कम्पनीको नाम, संस्थापकहरू, अख्तियारवाला अधिवक्ता र मिति सरकारको मूल ढाँचामै छापिन्छन्, हस्ताक्षर गरी पेश गर्न तत्पर।"
    ),
    free: true,
    price: 0,
    mins: 4,
    tag: bi("New", "नयाँ"),
    docs: 0,
    requirements: [
      bi("Memorandum & Articles of Association, 2/2 copies", "प्रवन्धपत्र तथा नियमावली २/२ प्रति"),
      bi("Citizenship certificate copy of every founder", "प्रत्येक संस्थापकको नागरिकताको प्रमाणपत्रको प्रतिलिपि"),
      bi("Consent letter (मञ्जुरनामा) original, 1 copy", "मञ्जुरनामा सक्कल १ प्रति"),
      bi("Authorized person's signature sample", "अख्तियारवालाको दस्तखत नमुना"),
    ],
    steps: [
      bi("Fill the company, founders and authorized advocate details", "कम्पनी, संस्थापक र अख्तियारवाला अधिवक्ताको विवरण भर्नुहोस्"),
      bi("Watch the live preview render on the official form", "मूल सरकारी ढाँचामै प्रत्यक्ष पूर्वावलोकन हेर्नुहोस्"),
      bi("Download PDF/DOCX and sign with the authorized advocate", "PDF/DOCX डाउनलोड गरी अख्तियारवालासँग हस्ताक्षर गर्नुहोस्"),
      bi("File at the Company Registrar's office, Tripureshwor", "कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वरमा पेश गर्नुहोस्"),
    ],
    faq: [
      { q: bi("Where is this application filed?", "यो निवेदन कहाँ पेश गर्ने?"), a: bi("At the Office of the Company Registrar, Tripureshwor, Kathmandu (or the applicable provincial office) — the letter is already addressed to it.", "कम्पनी रजिष्ट्रारको कार्यालय, त्रिपुरेश्वर, काठमाडौं (वा सम्बन्धित प्रादेशिक कार्यालय) — निवेदन त्यही कार्यालयमा मात्र सम्बोधित छ।") },
      { q: bi("Can multiple founders sign one application?", "एउटै निवेदनमा धेरै संस्थापकले हस्ताक्षर गर्न मिल्छ?"), a: bi("Yes — add every founder in the wizard and each prints arranged क) ख) ग) … at the signature block, exactly like the official form.", "मिल्छ — विजार्डमा सबै संस्थापक थप्नुहोस्; सबैको नाम आधिकारिक ढाँचाझैँ क) ख) ग) क्रममा हस्ताक्षर खण्डमा छापिन्छ।") },
    ],
  },
  {
    slug: "initial-info-share",
    cat: "company",
    icon: "file-stack",
    title: bi("Initial Information and Share Distribution", "कम्पनी स्थापनाको जानकारी तथा शुरु शेयर बाँडफाँड"),
    office: "OCR / CAMIS",
    desc: bi(
      "The complete CAMIS compliance pack — incorporation & initial share allotment minute, auditor appointment decision, board meeting minute, the CAMIS application letter, the 12-column shareholder register book (दफा ४६ उपदफा १) and the investment source form — auto-filled from your company, shareholder and investor details.",
      "पूरा क्यामिस अनुपालन प्याक — कम्पनी स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्ति निर्णय, संचालक समितिको बैठक माइन्युट, क्यामिस निवेदन पत्र, १२-महले शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) र लगानीको श्रोत फारम — कम्पनी, शेयरधनी र लगानीकर्ता विवरणबाट स्वतः तयार।"
    ),
    free: true,
    price: 0,
    mins: 8,
    tag: bi("New", "नयाँ"),
    docs: 0,
    requirements: [
      bi("Company registration, PAN & contact details", "कम्पनी दर्ता नं., प्यान र सम्पर्क विवरण"),
      bi("Meeting & application dates (BS)", "बैठक तथा निवेदन मितिहरू (वि.सं.)"),
      bi("Chairperson, authorized person & certifying details", "अध्यक्ष, अख्तियारप्राप्त र प्रमाणित गर्नेको विवरण"),
      bi("Auditor name & ICAN licence no.", "लेखापरीक्षकको नाम तथा आइक्यान दर्ता नं."),
      bi("Shareholder details (12-column register)", "शेयरधनी विवरण (१२ महले दर्ता किताब)"),
      bi("Investor & source-of-fund details", "लगानीकर्ता तथा लगानीको श्रोत विवरण"),
    ],
    steps: [
      bi("Fill the company, dates, chairperson & auditor details", "कम्पनी, मिति, अध्यक्ष र लेखापरीक्षक विवरण भर्नुहोस्"),
      bi("Add shareholders & investors — totals auto-sum", "शेयरधनी र लगानीकर्ता थप्नुहोस् — जम्मा स्वतः गणना हुन्छ"),
      bi("Preview the six-page CAMIS pack live", "६ पृष्ठको क्यामिस प्याक पूर्वावलोकन गर्नुहोस्"),
      bi("Download the .docx, sign & file via CAMIS", ".docx डाउनलोड गरी हस्ताक्षर गरेर क्यामिसमा पेश गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which documents are included?", "कुन कागजातहरू समावेश छन्?"),
        a: bi(
          "Six documents: the incorporation & initial share allotment minute, the auditor appointment decision (Companies Act 2063 दफा १११), the board meeting minute, the CAMIS application letter, the 12-column shareholder register book (दफा ४६ उपदफा १) and the investment source form.",
          "छ कागजात: कम्पनी स्थापना तथा शुरु शेयर बाँडफाँड माइन्युट, लेखापरीक्षक नियुक्ति निर्णय (कम्पनी ऐन २०६३ दफा १११), संचालक समितिको बैठक निर्णय, क्यामिस निवेदन पत्र, १२ महले शेयरवालाको दर्ता किताब (दफा ४६ को उपदफा १) र लगानीको श्रोत फारम।"
        ),
      },
      {
        q: bi("Are totals computed automatically?", "जम्मा रकम स्वतः गणना हुन्छ?"),
        a: bi(
          "Yes — the कित्ता, paid, unpaid and investment totals are auto-summed from your shareholder and investor rows and printed in the जम्मा rows.",
          "हो — कित्ता, चुक्ता, बाँकी र लगानी रकम शेयरधनी तथा लगानीकर्ता पंक्तिबाट स्वतः जोडिई जम्मा महलमा छापिन्छ।"
        ),
      },
    ],
  },
  {
    slug: "address-change",
    cat: "amend",
    icon: "map-pin",
    title: bi("Registered Address Change", "दर्ता ठेगाना परिवर्तन"),
    office: "OCR / CAMIS",
    desc: bi("The complete five-part OCR pack from the original Word format — application letter, single shareholder decision, three-column amendment details, amended MOA clause and AOA rule — auto-filled with your company, both addresses, shareholder and meeting details.", "मूल वर्ड ढाँचाबाटै तयार हुने पाँच-भागको प्याक — निवेदन पत्र, एकल शेयरधनीको निर्णय, तीन महले विवरण, संशोधित प्रबन्धपत्र र संशोधित नियमावली — कम्पनी, दुवै ठेगाना, शेयरधनी र बैठक विवरण स्वतः भरिन्छ।"),
    free: true, price: 0, mins: 5, docs: 9870, tag: bi("Free forever", "सधैं निःशुल्क"),
    requirements: [bi("Company registration & PAN numbers", "कम्पनी दर्ता नं. र पान नं."), bi("Existing and new registered addresses", "साविक र नयाँ दर्ता ठेगाना"), bi("Shareholder / director details with designation", "शेयरधनी / संचालकको विवरण र पद"), bi("Decision date (BS) and the reason for the change", "निर्णय मिति (वि.सं.) र परिवर्तनको कारण"), bi("Rent agreement / ownership proof of new premises", "नयाँ स्थानको भाडा सम्झौता वा लालपुर्जा")],
    steps: [bi("Fill the company, existing address and new address details", "कम्पनी, साविक र नयाँ ठेगानाको विवरण भर्नुहोस्"), bi("Enter the shareholder, decision date and reason", "शेयरधनी, निर्णय मिति र कारण भर्नुहोस्"), bi("Preview the five-part pack on the original official layout", "मूल आधिकारिक ढाँचामै पाँच-भागको प्याक हेर्नुहोस्"), bi("Download PDF/DOCX, sign and file at CAMIS", "PDF/DOCX डाउनलोड गरी हस्ताक्षर गरेर क्यामिसमा पेश गर्नुहोस्")],
    faq: [{ q: bi("What is the government fee?", "सरकारी दस्तुर कति?"), a: bi("Rs 1,000 for an address change application filed within 30 days of the decision.", "निर्णय भएको ३० दिनभित्र पेश गर्दा रु. १,००० दस्तुर लाग्छ।") }],
  },
  {
    slug: "name-change",
    cat: "amend", icon: "type",
    title: bi("Company Name Change", "कम्पनीको नाम परिवर्तन"),
    office: "OCR / CAMIS",
    desc: bi("Special resolution under Section 12, name reservation check and the amendment pack for OCR.", "दफा १२ अनुसारको विशेष प्रस्ताव, नाम उपलब्धता जाँच र कार्यालयका लागि परिमार्जन प्याकेट।"),
    free: false, price: 1200, mins: 6, docs: 7410,
    requirements: [bi("3 alternative names", "३ वैकल्पिक नाम"), bi("Special resolution passed by 75% shareholders", "७५% शेयरधनीबाट पारित विशेष प्रस्ताव"), bi("Shareholder register snapshot", "शेयरधनी अभिलेखको विवरण")],
    steps: [bi("Check name availability", "नाम उपलब्धता जाँच"), bi("Draft & e-sign the special resolution", "विशेष प्रस्ताव तयार गरी इ-हस्ताक्षर"), bi("File the amendment application", "परिमार्जन निवेदन पेश"), bi("Receive the new certificate & update PAN/bank", "नयाँ प्रमाणपत्र लिई प्यान/बैंक अपडेट")],
    faq: [{ q: bi("Must PAN and bank be updated too?", "प्यान र बैंक पनि अपडेट गर्नुपर्छ?"), a: bi("Yes. eKagajSetu auto-generates the IRD name-change application and bank request letters as part of this pack.", "हो। कागज सेतुले यस प्याकसँगै आन्तरिक राजस्वको नाम परिवर्तन निवेदन र बैंकलाई पत्र पनि तयार पार्छ।") }],
  },
  {
    slug: "capital-change",
    cat: "amend", icon: "trending-up",
    title: bi("Share Capital Increase", "पुँजी वृद्धि"),
    office: "OCR / CAMIS",
    desc: bi("Authorised capital enhancement: board + AGM resolutions, prospectus-style allotment sheet and amended MOA clause 5.", "स्वीकृत पुँजी वृद्धि: सञ्चालक समिति तथा साधारण सभाको निर्णय, बाँडफाँट विवरण र परिमार्जित प्रवन्धपत्र दफा ५।"),
    free: false, price: 1800, mins: 9, docs: 5230,
    requirements: [bi("Current authorised & paid-up capital", "हालको स्वीकृत तथा चुक्ता पुँजी"), bi("Proposed new capital", "प्रस्तावित नयाँ पुँजी"), bi("Allotment basis per shareholder", "शेयरधनी अनुसार बाँडफाँट आधार"), bi("AGM / board resolution date", "साधारण सभा / बैठक मिति")],
    steps: [bi("Enter current and target capital", "हालको र लक्षित पुँजी राख्नुहोस्"), bi("Generate resolutions & allotment schedule", "निर्णय तथा बाँडफाँट तालिका तयार"), bi("Amend MOA clause automatically", "प्रवन्धपत्र दफा स्वतः परिमार्जन"), bi("File with OCR and pay ad-valorem fee", "कार्यालयमा पेश गरी दस्तुर तिर्नुहोस्")],
    faq: [{ q: bi("How is the fee calculated?", "दस्तुर कसरी गणना हुन्छ?"), a: bi("OCR charges on a slab basis per additional authorised capital — the wizard shows the exact slab before you file.", "थप स्वीकृत पुँजीको आधारमा कार्यालयले श्रेणीगत दस्तुर लिन्छ — विजार्डले पेश गर्नुअघि नै ठ्याक्कै रकम देखाउँछ।") }],
  },
  {
    slug: "share-transfer",
    cat: "amend", icon: "arrow-left-right",
    title: bi("Share Transfer Deed", "शेयर हस्तान्तरण"),
    office: "OCR / IRD",
    desc: bi("Transfer deed, board approval minute, updated shareholder register and the 5% capital-gains working sheet.", "हस्तान्तरण सम्झौता, बैठकको स्वीकृति निर्णय, अद्यावधिक शेयरधनी अभिलेख र ५% पुँजीगत लाभगत गणना पत्रक।"),
    free: false, price: 900, mins: 7, docs: 8640,
    requirements: [bi("Transferor & transferee citizenship", "हस्तान्तरणकर्ता र लिनेको नागरिकता"), bi("Number of shares & price per share", "शेयर संख्या र प्रति शेयर मूल्य"), bi("Board approval minute", "सञ्चालक समितिको स्वीकृति निर्णय"), bi("Tax deposit voucher (5% CGT)", "कर बुझाएको भौचर (५% पुँजीगत लाभकर)")],
    steps: [bi("Fill parties & share details", "पक्ष र शेयर विवरण भर्नुहोस्"), bi("Board approves the transfer", "सञ्चालक समितिले स्वीकृति दिने"), bi("Pay 5% capital gains tax at IRD", "राजस्वमा ५% पुँजीगत लाभकर बुझाउने"), bi("Update shareholder register at OCR", "कम्पनी रजिस्ट्रारमा शेयरधनी अभिलेख अद्यावधिक")],
    faq: [{ q: bi("What is the capital gains rate?", "पुँजीगत लाभकर दर कति?"), a: bi("5% of the gain on listed shares and 5% for private companies on the transfer value as per the Income Tax Act 2058.", "आयकर ऐन २०५८ अनुसार सूचीकृत शेयरमा लाभको ५% र प्राइभेट कम्पनीको हस्तान्तरण मूल्यमा ५%।") }],
  },
  {
    slug: "liquidation",
    cat: "company", icon: "shield-x",
    title: bi("Liquidation / Deregistration", "परिसमापन / खारेजी"),
    office: "OCR / IRD",
    desc: bi("Voluntary winding-up: liquidator appointment, creditor notice, tax clearance request and the final strike-off application.", "इच्छाधिक परिसमापन: परिसमापक नियुक्ति, महाजन सूचना, कर चुक्ता निवेदन र अन्तिम खारेजी निवेदन।"),
    free: false, price: 6500, mins: 22, docs: 1240, tag: bi("Complex", "जटिल"),
    requirements: [bi("Special resolution for winding up", "परिसमापनसम्बन्धी विशेष प्रस्ताव"), bi("Statement of assets & liabilities", "सम्पत्ति तथा दायित्वको विवरण"), bi("Tax clearance certificate request", "कर चुक्ता प्रमाणपत्र निवेदन"), bi("Creditor list & public notice draft", "महाजन सूची तथा सार्वजनिक सूचना मस्यौदा")],
    steps: [bi("Pass the special resolution (75%)", "विशेष प्रस्ताव पारित (७५%)"), bi("Appoint liquidator & publish notice", "परिसमापक नियुक्ति र सूचना प्रकाशन"), bi("Obtain tax clearance from IRD", "राजस्वबाट कर चुक्ता प्राप्त"), bi("File final report → company struck off", "अन्तिम प्रतिवेदन पेश → कम्पनी खारेज")],
    faq: [{ q: bi("How long does deregistration take?", "खारेजीमा कति समय लाग्छ?"), a: bi("Typically 60–120 days, depending on creditor objections and IRD clearance.", "महाजनको दाबी र राजस्व चुक्ताको अवस्था अनुसार सामान्यतया ६०–१२० दिन।") }],
  },
  {
    slug: "prati-lipi",
    cat: "company", icon: "copy",
    title: bi("Certified Copy (प्रतिलिपि)", "प्रमाणित प्रतिलिपि"),
    office: "OCR / Ward",
    desc: bi("Application for certified copies of registration, MOA/AOA, letters or court records — with the correct fee stamp wording.", "दर्ता, प्रवन्धपत्र/नियमावली, पत्र वा अदालती अभिलेखको प्रतिलिपि निवेदन — दस्तुर र आवश्यक पर्ने शब्दावलीसहित।"),
    free: true, price: 0, mins: 3, docs: 31200, tag: bi("Unlimited", "असीमित"),
    requirements: [bi("Document to be copied", "प्रतिलिपि चाहिएको कागजात"), bi("Purpose (बैंक / अदालत / अन्य)", "प्रयोजन (बैंक / अदालत / अन्य)"), bi("Number of copies", "कति प्रतिलिपि"), bi("Applicant citizenship", "निवेदकको नागरिकता")],
    steps: [bi("Choose record & purpose", "अभिलेख र प्रयोजन छान्नुहोस्"), bi("Auto-filled application in Nepali", "नेपालीमा स्वतः भरिएको निवेदन"), bi("Pay counter fee (Rs 100–500)", "दस्तुर तिर्नुहोस् (रु. १००–५००)"), bi("Collect or receive the stamped copy", "छाप लागेको प्रतिलिपि प्राप्त गर्नुहोस्")],
    faq: [{ q: bi("Can someone else collect it?", "अरू कसैले लिन सक्छ?"), a: bi("Yes, with a power-of-attorney letter — eKagajSetu can generate the मुख्तियारनामा in the same flow.", "हो, मुख्तियारनामासहित — कागज सेतुले सोही प्रवाहमा मुख्तियारनामा पनि तयार पार्छ।") }],
  },
  {
    slug: "nibedan",
    cat: "local", icon: "file-text",
    title: bi("General Application (निवेदन)", "सामान्य निवेदन"),
    office: "All offices",
    desc: bi("Any Nepali official application — to the CDO, ward office, ministry or bank — in correct सम्बोधन/विषय/निवेदक format.", "प्रमुख जिल्ला अधिकारी, वडा, मन्त्रालय वा बैंकलाई — ठीक सम्बोधन/विषय/निवेदक ढाँचामा कुनै पनि नेपाली निवेदन।"),
    free: true, price: 0, mins: 3, docs: 42180,
    requirements: [bi("Addressee office & designation", "सम्बोधन गर्ने कार्यालय र पद"), bi("Subject line", "विषय"), bi("Your details & request", "आफ्नो विवरण र मागदाबी"), bi("Attachments list", "संलग्न कागजातको सूची")],
    steps: [bi("Pick the office", "कार्यालय छान्नुहोस्"), bi("Type the request in Nepali or English (auto-transliterated)", "नेपाली वा अंग्रेजीमा माग लेख्नुहोस् (स्वतः ट्रान्सलिटरेशन)"), bi("Attach list & sign", "कागजात सूची थपेर हस्ताक्षर"), bi("Export / print", "निर्यात / प्रिन्ट")],
    faq: [{ q: bi("Does it support transliteration?", "ट्रान्सलिटरेशन छ?"), a: bi("Yes — typing in Roman letters shows a Nepali Devanagari hint for legal terms.", "छ — रोमन अक्षरमा टाइप गर्दा कानुनी शब्दको नेपाली देवनागरी सङ्केत देखिन्छ।") }],
  },
  {
    slug: "ghoshana-patra",
    cat: "court", icon: "file-badge",
    title: bi("Declaration (घोषणापत्र)", "घोषणापत्र / हलफनामा"),
    office: "Court / Notary",
    desc: bi("Self-declaration and affidavit drafts ready for notary attestation, including source of income and single-status declarations.", "नोटरी प्रमाणीकरणका लागि तयार आत्मघोषणा तथा हलफनामा — आम्दानी स्रोत र अविवाहित घोषणापत्रसहित।"),
    free: true, price: 0, mins: 4, docs: 11940,
    requirements: [bi("Declarant's full name & citizenship no.", "घोषणाकर्ताको पूरा नाम र नागरिकता नं."), bi("Purpose of declaration", "घोषणाको प्रयोजन"), bi("Notary / ward for attestation", "प्रमाणीकरण गर्ने नोटरी / वडा")],
    steps: [bi("Choose declaration type", "घोषणाको प्रकार छान्नुहोस्"), bi("Fill personal & purpose fields", "व्यक्तिगत तथा प्रयोजन विवरण भर्नुहोस्"), bi("Print on stamp paper / notarise", "स्ट्याम्प पेपरमा प्रिन्ट गरी नोटरी"), bi("Scan & store in your vault", "स्क्यान गरी भल्टमा सुरक्षित")],
    faq: [{ q: bi("Is stamp paper needed?", "स्ट्याम्प पेपर चाहिन्छ?"), a: bi("For affidavits used in court, yes — usually Rs 50 stamp paper. Simple declarations to a ward office often need only a notary seal.", "अदालतमा पेश हुने हलफनामाका लागि हो — सामान्यतया रु. ५० को स्ट्याम्प पेपर। वडामा बुझाउने साधारण घोषणापत्रका लागि नोटरी छाप नै पुग्छ।") }],
  },
  {
    slug: "board-minute",
    cat: "company", icon: "notebook",
    title: bi("Annual General Meeting (Sections 51, 111, 92)", "वार्षिक साधारण सभा (दफा ५१, १११, ९२)"),
    office: "Internal / OCR",
    desc: bi("Formal minute with quorum, agenda, resolutions and signature block for every director — Nepali legal wording included.", "कोरम, कार्यसूची, प्रस्ताव र हस्ताक्षर खण्डसहित औपचारिक निर्णय पुस्तिका — नेपाली कानुनी शब्दावलीसहित।"),
    free: true, price: 0, mins: 5, docs: 18760,
    requirements: [bi("Meeting date (BS) & time", "बैठक मिति (वि.सं.) र समय"), bi("Directors present", "उपस्थित सञ्चालकहरू"), bi("Agenda items", "कार्यसूची"), bi("Resolutions passed", "पारित निर्णयहरू")],
    steps: [bi("Pick a minute template", "निर्णय ढाँचा छान्नुहोस्"), bi("Add agenda & resolutions", "कार्यसूची र निर्णय थप्नुहोस्"), bi("Auto signature block", "स्वतः हस्ताक्षर खण्ड"), bi("Export PDF / DOCX", "PDF / DOCX निर्यात")],
    faq: [{ q: bi("Can it be reused as a template?", "टेम्प्लेटको रूपमा दोहोर्‍याउन मिल्छ?"), a: bi("Yes — save any minute to My Templates and re-use it for the next meeting with one click.", "मिल्छ — कुनै पनि निर्णय 'मेरा टेम्प्लेट' मा सुरक्षित गरी अर्को बैठकका लागि एक क्लिकमा दोहोर्‍याउन सकिन्छ।") }],
  },
  {
    slug: "pan-vat",
    cat: "tax", icon: "hash",
    title: bi("PAN / VAT Registration", "स्थायी लेखा नम्बर / भ्याट दर्ता"),
    office: "IRD",
    desc: bi("IRD application pack for PAN, VAT and excise registration with the required business details and office letter.", "प्यान, भ्याट तथा अन्तःशुल्क दर्ताका लागि आवश्यक व्यवसाय विवरण र कार्यालय पत्रसहितको राजस्व निवेदन प्याक।"),
    free: false, price: 1000, mins: 6, docs: 13420,
    requirements: [bi("Company registration certificate", "कम्पनी दर्ता प्रमाणपत्र"), bi("MOA / AOA copy", "प्रवन्धपत्र / नियमावली प्रतिलिपि"), bi("Estimated annual turnover", "अनुमानित वार्षिक कारोबार"), bi("Bank account (if any)", "बैंक खाता (भएमा)"), bi("Landlord consent for premises", "घरधनीको मञ्जुरीनामा")],
    steps: [bi("Generate IRD form + cover letter", "राजस्व फारम र कभर पत्र तयार"), bi("Upload documents at ird.gov.np taxpayer portal", "ird.gov.np करदाता पोर्टलमा अपलोड"), bi("Biometric / photo at the service centre", "सेवा केन्द्रमा बायोमेट्रिक / फोटो"), bi("PAN certificate issued instantly", "प्यान प्रमाणपत्र तत्काल जारी")],
    faq: [{ q: bi("When is VAT mandatory?", "भ्याट कहिले अनिवार्य?"), a: bi("When annual turnover crosses Rs 50 lakh (goods) or Rs 20 lakh (services), or immediately for certain notified businesses.", "वार्षिक कारोबार रु. ५० लाख (वस्तु) वा रु. २० लाख (सेवा) नाघेमा, वा तोकिएका विशेष व्यवसायमा तुरुन्तै।") }],
  },
  {
    slug: "tax-return",
    cat: "tax", icon: "calculator",
    title: bi("Annual Tax Return Pack", "वार्षिक कर रिटर्न प्याक"),
    office: "IRD",
    desc: bi("D-03 style return, audited financial statement cover, self-assessment sheet and the e-filing checklist for Ashadh end.", "आर्थिक वर्ष सकिँदा चाहिने डि-०३ ढाँचाको रिटर्न, लेखापरीक्षित वित्तीय विवरण कभर, आत्मआकलन पत्रक र इ-फाइलिङ चेकलिस्ट।"),
    free: false, price: 2500, mins: 15, docs: 6120, tag: bi("Seasonal", "मौसमी"),
    requirements: [bi("Audited financial statements", "लेखापरीक्षित वित्तीय विवरण"), bi("TDS certificates (पनि)", "अग्रिम कर कट्टी प्रमाणपत्र"), bi("Bank statements", "बैंक विवरण"), bi("Depreciation schedule", "थिग्रेट तालिका")],
    steps: [bi("Import last year's return (auto)", "गत वर्षको रिटर्न स्वतः आयात"), bi("Fill turnover, expenses & tax paid", "कारोबार, खर्च र बुझाएको कर भर्नुहोस्"), bi("System checks against current Finance Act rates", "प्रणालीले चालु आर्थिक ऐनका दरसँग जाँच्छ"), bi("e-File and save the submission receipt", "इ-फाइल गरी पेश रसिद सुरक्षित")],
    faq: [{ q: bi("What is the deadline?", "अन्तिम मिति कहिले?"), a: bi("Within 3 months of fiscal year end (Ashwin मसान्त), extendable by 3 months on application.", "आर्थिक वर्ष समाप्ति भएको ३ महिनाभित्र (असोज मसान्त), निवेदन दिएमा ३ महिना थप सकिन्छ।") }],
  },
  {
    slug: "trademark",
    cat: "ip", icon: "badge",
    title: bi("Trademark Registration", "ट्रेडमार्क / पेटेन्ट दर्ता"),
    office: "DOI",
    desc: bi("Class search, mark description, power of attorney and the Department of Industry application with fee schedule.", "वर्ग खोज, चिन्हको विवरण, मुख्तियारनामा र उद्योग विभागको निवेदन दस्तुर तालिकासहित।"),
    free: false, price: 5500, mins: 14, docs: 3180,
    requirements: [bi("Mark image / word", "चिन्ह (शब्द वा लोगो)"), bi("Nice classification (1–45)", "वर्ग (१–४५)"), bi("First use date", "पहिलो प्रयोग मिति"), bi("Applicant & agent details", "निवेदक र प्रतिनिधि विवरण")],
    steps: [bi("Search existing marks", "पहिले दर्ता भएका चिन्ह खोज्नुहोस्"), bi("Prepare application + POA", "निवेदन र मुख्तियारनामा तयार"), bi("File at DOI, pay per class", "विभागमा पेश, प्रति वर्ग दस्तुर"), bi("Publication → registration certificate", "राजपत्र प्रकाशन → दर्ता प्रमाणपत्र")],
    faq: [{ q: bi("How long is protection valid?", "सुरक्षा कति वर्ष?"), a: bi("7 years from registration, renewable every 7 years on payment of the renewal fee.", "दर्ता मितिबाट ७ वर्ष, नविकरण दस्तुर तिरेर हरेक ७ वर्ष नवीकरण गर्न सकिन्छ।") }],
  },
  {
    slug: "court-plaint",
    cat: "court", icon: "scale",
    title: bi("Court Plaint (फारिसी)", "अदालती फारिसी / बकसपत्र"),
    office: "District Court",
    desc: bi("Plaint formatted per the Muluki Civil Procedure Code 2074 — parties, cause of action, relief claimed, valuation and jurisdiction.", "मुलुकी देवानी कार्यविधि संहिता २०७४ अनुसारको फारिसी — पक्ष, दाबीको आधार, मागदाबी, मूल्यांकन र क्षेत्राधिकार।"),
    free: false, price: 3500, mins: 18, docs: 2140, tag: bi("Advocate review", "अधिवक्ता समीक्षा"),
    requirements: [bi("Plaintiff & defendant details", "वादी र प्रतिवादी विवरण"), bi("Cause of action & dates", "दाबीको आधार र मिति"), bi("Relief claimed & valuation", "माग दाबी र मूल्यांकन"), bi("Evidence / witness list", "प्रमाण तथा साक्षी सूची")],
    steps: [bi("Choose case type", "मुद्दाको प्रकार छान्नुहोस्"), bi("Draft plaint with statutory clauses", "ऐनका दफासहित फारिसी मस्यौदा"), bi("Attach evidence index", "प्रमाण सूची संलग्न"), bi("Print, sign & file at the court registry", "प्रिन्ट, हस्ताक्षर गरी दर्ता शाखामा पेश")],
    faq: [{ q: bi("Can I file this myself?", "आफैं पेश गर्न मिल्छ?"), a: bi("Yes for most civil matters, though we recommend an advocate review — eKagajSetu can route the draft to a partner advocate.", "धेरैजसो देवानी मुद्दामा मिल्छ, तर अधिवक्ता समीक्षा सिफारिस गरिन्छ — कागज सेतुले साझेदार अधिवक्तालाई मस्यौदा पठाइदिन सक्छ।") }],
  },
  {
    slug: "power-of-attorney",
    cat: "court", icon: "user-check",
    title: bi("Power of Attorney (अख्तियारनामा)", "अख्तियारनामा"),
    office: "Court / Notary",
    desc: bi("General or special power of attorney with clearly bounded authority, notarisation block and witness signatures.", "सामान्य वा विशेष अख्तियारनामा — स्पष्ट अधिकार क्षेत्र, नोटरी खण्ड र साक्षी हस्ताक्षरसहित।"),
    free: false, price: 800, mins: 5, docs: 4980,
    requirements: [bi("Principal & attorney details", "प्रधान र मुख्तियारको विवरण"), bi("Scope of authority", "अधिकारको क्षेत्र"), bi("Validity period", "मान्य अवधि"), bi("Two witnesses", "दुई जना साक्षी")],
    steps: [bi("Select general or special POA", "सामान्य वा विशेष छान्नुहोस्"), bi("Define scope & limits", "अधिकार र सीमा तोक्नुहोस्"), bi("Notarise & register if immovable property", "नोटरी गरी अचल सम्पत्ति भएमा दर्ता"), bi("Keep scanned copy in vault", "स्क्यान प्रतिलिपि भल्टमा राख्नुहोस्")],
    faq: [{ q: bi("Is registration compulsory?", "दर्ता अनिवार्य हो?"), a: bi("For POA involving immovable property, registration at the Malpot office is compulsory; otherwise notarisation is enough.", "अचल सम्पत्ति सम्बन्धी अख्तियारनामा मालपोत कार्यालयमा दर्ता अनिवार्य छ; अन्य अवस्थामा नोटरी नै पुग्छ।") }],
  },
  {
    slug: "rent-agreement",
    cat: "contract", icon: "house",
    title: bi("House Rent Agreement", "घर भाडा सम्झौता"),
    office: "Ward / Malpot",
    desc: bi("Landlord-tenant agreement with advance, escalation clause, TDS on rent and ward registration letter.", "अग्रिम भाडा, वृद्धि व्यवस्था, भाडाको अग्रिम कर कट्टी र वडा दर्ता पत्रसहित घर भाडा सम्झौता।"),
    free: true, price: 0, mins: 6, docs: 9310,
    requirements: [bi("Landlord & tenant citizenship", "घरधनी र भाडावालको नागरिकता"), bi("Monthly rent & advance", "मासिक भाडा र अग्रिम"), bi("Tenure & escalation %", "अवधि र वृद्धि प्रतिशत"), bi("Property details (plot no.)", "सम्पत्ति विवरण (कित्ता नं.)")],
    steps: [bi("Fill parties & property", "पक्ष र सम्पत्ति विवरण भर्नुहोस्"), bi("Set rent, tenure & deposit", "भाडा, अवधि र धरौटी तय"), bi("Both parties e-sign", "दुवै पक्षको इ-हस्ताक्षर"), bi("Register at ward office (Rs 100–500)", "वडा कार्यालयमा दर्ता (रु. १००–५००)")],
    faq: [{ q: bi("Who pays TDS on rent?", "भाडाको अग्रिम कर कट्टी कसले?"), a: bi("The tenant must withhold 10% TDS on rent paid to an individual and deposit it at IRD within 25 days of month end.", "भाडावालले व्यक्तिगत घरधनीलाई तिरेको भाडाबाट १०% अग्रिम कर कट्टी गरी महिना सकिएको २५ दिनभित्र राजस्वमा बुझाउनुपर्छ।") }],
  },
  {
    slug: "employment-contract",
    cat: "contract", icon: "briefcase",
    title: bi("Employment Service Contract", "रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र"),
    office: "Labour Office",
    desc: bi(
      "Labor Act 2074 & Labor Rules 2075 compliant Employment Service Contract in Nepali Unicode (Kalimati, Navy #1E3A8A, A4) with parties table, Clauses 1–12, signatures & witnesses.",
      "श्रम ऐन, २०७४ तथा श्रम नियमावली, २०७५ बमोजिम Kalimati युनिकोड (Navy #1E3A8A, A4) ढाँचामा पक्षहरूको विवरण, दफा १–१२, हस्ताक्षर र साक्षी तालिका सहितको रोजगारी तथा सेवा शर्त सम्बन्धी सम्झौतापत्र।"
    ),
    free: false, price: 700, mins: 7, docs: 5460,
    purpose: bi(
      "Draft an official Nepali Employment Service Contract under the Labor Act, 2074 and Labor Rules, 2075 covering role, probation, working hours, salary, leave, confidentiality, conflict of interest, discipline, notice period and dispute resolution.",
      "श्रम ऐन, २०७४ तथा श्रम नियमावली, २०७५ बमोजिम पद, परीक्षणकाल, कामको समय, पारिश्रमिक, बिदा, गोपनीयता, अनुशासन, पूर्व सूचना र विवाद समाधान समेटिएको आधिकारिक रोजगार सम्झौतापत्र तयार गर्न।"
    ),
    requirements: [
      bi("Contract date, place & employer company details (पहिलो पक्ष)", "सम्झौता मिति, स्थान र रोजगारदाता कम्पनी विवरण (पहिलो पक्ष)"),
      bi("Employee identity, citizenship, address & contact (दोस्रो पक्ष)", "कर्मचारीको परिचय, नागरिकता, ठेगाना र सम्पर्क विवरण (दोस्रो पक्ष)"),
      bi("Department, job title, employment type, start date, probation & working hours", "विभाग, पद, रोजगारी प्रकृति, नियुक्ति मिति, परीक्षणकाल र कामको समय"),
      bi("Basic salary, allowances, gross salary, pay day, notice days & 2 witnesses", "आधारभूत तलब, भत्ता, जम्मा पारिश्रमिक, भुक्तानी दिन, सूचना अवधि र २ साक्षी"),
    ],
    steps: [
      bi("Enter contract metadata & employer details", "सम्झौता मिति र रोजगारदाता विवरण भर्नुहोस्"),
      bi("Enter employee personal & citizenship details", "कर्मचारीको व्यक्तिगत र नागरिकता विवरण भर्नुहोस्"),
      bi("Set role, tenure, working hours & duties", "पद, कार्यसमय र कर्तव्य विवरण भर्नुहोस्"),
      bi("Configure salary, notice period & witnesses and download .docx", "पारिश्रमिक, सूचना अवधि र साक्षी विवरण पूरा गरी .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [{ q: bi("What legal framework does this contract follow?", "यो सम्झौता कुन कानून बमोजिम तयार गरिएको छ?"), a: bi("Labor Act, 2074 (श्रम ऐन, २०७४) and Labor Rules, 2075 (श्रम नियमावली, २०७५) — Clauses 1–12 formatted in Kalimati Unicode (Navy #1E3A8A).", "श्रम ऐन, २०७४ तथा श्रम नियमावली, २०७५ बमोजिम — दफा १–१२ सहित Kalimati युनिकोड (Navy #1E3A8A) ढाँचामा।") }],
  },
  {
    slug: "labour-audit",
    cat: "contract", icon: "clipboard-check",
    title: bi("Labour Audit Report", "श्रम अडिट प्रतिवेदन"),
    office: "Labour Office",
    desc: bi("Annual labour audit filing pack: employee roster, compliance scorecard and the prescribed report format.", "वार्षिक श्रम अडिट पेश प्याक: कर्मचारी विवरण, अनुपालन स्कोरकार्ड र तोकिएको प्रतिवेदन ढाँचा।"),
    free: false, price: 3000, mins: 20, docs: 980,
    requirements: [bi("Employee list with salary", "कर्मचारी सूची र तलब"), bi("SSF & tax deposit records", "सामाजिक सुरक्षा कोष र कर बुझाएको अभिलेख"), bi("Leave & overtime register", "बिदा र अतिरिक्त कार्य समय अभिलेख"), bi("Safety measures adopted", "अवलम्बन गरिएका सुरक्षा उपाय")],
    steps: [bi("Import employee roster", "कर्मचारी विवरण आयात"), bi("Answer the compliance questionnaire", "अनुपालन प्रश्नावलीको उत्तर"), bi("System scores & flags gaps", "प्रणालीले अंक दिई कमजोरी देखाउँछ"), bi("Export report & file within fiscal year end", "प्रतिवेदन निर्यात गरी आर्थिक वर्षभित्र पेश")],
    faq: [{ q: bi("Who must file it?", "कसले पेश गर्नुपर्छ?"), a: bi("Every establishment employing 10 or more workers must file the labour audit each fiscal year.", "१० जना वा सोभन्दा बढी कामदार भएका प्रत्येक प्रतिष्ठानले हरेक आर्थिक वर्षमा श्रम अडिट पेश गर्नुपर्छ।") }],
  },
  {
    slug: "empowerment-contract",
    cat: "contract", icon: "handshake",
    title: bi("Empowerment Contract (सशक्तिकरण करारनामा)", "सशक्तिकरण करारनामा"),
    office: "Private",
    desc: bi(
      "The complete 4-page empowerment suite — सशक्तिकरण करारनामा with the party & term tables and the five statutory clauses, कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम with the consent declaration, प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण with the 4-row milestone evaluation table, and करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र — auto-filled from your program, party and settlement details.",
      "पूरा ४-पृष्ठको सशक्तिकरण प्याक — पक्ष तथा अवधि तालिका र पाँच दफा शर्तसहित सशक्तिकरण करारनामा, मञ्जुरीनामा खण्डसहित कार्यक्रम सहभागिता फारम, ४-पंक्तिको मूल्यांकन तालिकासहित प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण, र करार संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र — कार्यक्रम, पक्ष र फर्स्यौट विवरणबाट स्वतः तयार।"
    ),
    free: true, price: 0, mins: 7, docs: 0, tag: bi("New", "नयाँ"),
    requirements: [
      bi("Contract no., date, place & program name", "करार नं., मिति, स्थान र कार्यक्रमको नाम"),
      bi("First party (provider) organization & representative details", "पहिलो पक्ष (प्रदायक) संस्था र प्रतिनिधि विवरण"),
      bi("Second party (participant) & guardian / emergency contact", "दोस्रो पक्ष (सहभागी) र संरक्षक / आपत्कालीन सम्पर्क"),
      bi("Scope, support package, financial terms & duration", "दायरा, सहयोग प्याकेज, आर्थिक शर्त र अवधि"),
      bi("Milestone outcomes & settlement details", "उपलब्धि तथा फर्स्यौट विवरण"),
      bi("Two witnesses", "दुई जना साक्षी"),
    ],
    steps: [
      bi("Fill the contract, program & both party details", "करार, कार्यक्रम र दुवै पक्षको विवरण भर्नुहोस्"),
      bi("Set the scope, support package, terms & duration", "दायरा, सहयोग प्याकेज, शर्त र अवधि तय गर्नुहोस्"),
      bi("Preview the four-page empowerment suite live", "४ पृष्ठको सशक्तिकरण प्याक पूर्वावलोकन गर्नुहोस्"),
      bi("Download the .docx, sign with witnesses & archive", ".docx डाउनलोड गरी साक्षीसामु हस्ताक्षर गरी अभिलेख राख्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which documents are included?", "कुन कागजातहरू समावेश छन्?"),
        a: bi(
          "Four documents: the main सशक्तिकरण करारनामा (with the party, duration & worksite tables and clauses १.–५.), the program enrollment & consent form (मञ्जुरीनामा), the progress report & completion certificate with the 4-row milestone evaluation table, and the amendment / termination & settlement agreement.",
          "चार कागजात: मुख्य सशक्तिकरण करारनामा (पक्ष, अवधि र कार्यस्थल तालिका तथा दफा १.–५. सहित), कार्यक्रम सहभागिता तथा मञ्जुरीनामा फारम, ४-पंक्तिको मूल्यांकन तालिकासहित प्रगति प्रतिवेदन तथा सम्पन्नता प्रमाणिकरण, र संशोधन / समाप्ति तथा फर्स्यौट सहमति पत्र।"
        ),
      },
      {
        q: bi("Who signs the contract?", "करारमा कसले हस्ताक्षर गर्ने?"),
        a: bi(
          "The authorized representative of the provider organization (पहिलो पक्ष) and the participant or group lead (दोस्रो पक्ष) sign with their stamps, in front of two witnesses whose names and addresses print in the साक्षी block.",
          "प्रदायक संस्थाको अख्तियारप्राप्त प्रतिनिधि (पहिलो पक्ष) र सहभागी वा समूह प्रमुख (दोस्रो पक्ष) ले छापसहित हस्ताक्षर गर्नुहुन्छ — दुई जना साक्षीको नाम र ठेगाना साक्षी खण्डमा छापिन्छ।"
        ),
      },
    ],
  },
  {
    slug: "business-agreements",
    cat: "contract", icon: "handshake",
    title: bi("Business Agreements (Supply / Distribution / Franchise)", "व्यवसायिक सम्झौता (आपूर्ति / वितरण / फ्रेन्चाइज)"),
    office: "Private",
    desc: bi(
      "Pick the agreement type — आपूर्ति (Supply), वितरण (Distribution) or फ्रेन्चाइज (Franchise) — and the letter auto-drafts under the Civil Code, 2074 and prevailing Nepali commercial law: the supply schedule of goods/services table with delivery, VAT/TDS and replacement clauses; the distributor territory, exclusivity, sales target, margin & security deposit terms with MRP and trademark protection; or the franchise brand/SOP rights, initial fee, monthly royalty % & marketing fee % with training, inspection, 2-year non-compete and de-branding — each with dual party + witness signature blocks.",
      "सम्झौताको प्रकार छान्नुहोस् — आपूर्ति, वितरण वा फ्रेन्चाइज — र मुलुकी देवानी संहिता, २०७४ तथा प्रचलित नेपाली व्यावसायिक कानून बमोजिम पत्र स्वतः तयार हुन्छ: आपूर्तिको वस्तु/सेवा तालिका, डेलिभरी, भ्याट/TDS र प्रतिस्थापन धारासहित; वितरकको क्षेत्र, एकल अधिकार, बिक्री लक्ष्य, मार्जिन र धरौटी सर्त, MRP र ट्रेडमार्क संरक्षणसहित; वा फ्रेन्चाइजको ब्राण्ड/SOP अधिकार, प्रारम्भिक शुल्क, मासिक रोयल्टी % र मार्केटिङ शुल्क % — तालिम, निरीक्षण, २ वर्षे प्रतिस्पर्धा निषेध र डि-ब्राण्डिङसहित — हरेकमा दुवै पक्ष र साक्षीको हस्ताक्षर खण्ड।"
    ),
    free: false, price: 1400, mins: 12, docs: 2050,
    requirements: [
      bi("Both parties, registration & PAN numbers", "दुवै पक्ष, दर्ता र PAN नम्बर"),
      bi("Authorized representatives & citizenship numbers", "अधिकृत प्रतिनिधि र नागरिकता नं."),
      bi("Agreement date, execution place & effective period", "सम्झौता मिति, निष्पादन स्थान र लागू अवधि"),
      bi("Type-specific terms — supply schedule / territory & target / franchise fee & royalty", "प्रकारअनुसारका सर्त — आपूर्ति तालिका / क्षेत्र र लक्ष्य / फ्रेन्चाइज शुल्क र रोयल्टी"),
      bi("Two witnesses", "दुई जना साक्षी"),
    ],
    steps: [
      bi("Pick the type — Supply, Distribution or Franchise", "प्रकार छान्नुहोस् — आपूर्ति, वितरण वा फ्रेन्चाइज"),
      bi("Import your company & fill both parties' details", "कम्पनी आयात गरी दुवै पक्षको विवरण भर्नुहोस्"),
      bi("Set the type-specific commercial terms & witnesses", "प्रकारअनुसारका व्यावसायिक सर्त र साक्षी राख्नुहोस्"),
      bi("Preview live and download the .docx — sign with both parties & witnesses", "पूर्वावलोकन गरी .docx डाउनलोड — दुवै पक्ष र साक्षीसामु हस्ताक्षर गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which agreement types can I generate?", "कुन प्रकारका सम्झौता बनाउन सकिन्छ?"),
        a: bi(
          "Three types, each STRICTLY linked to its own format: आपूर्ति (Supply — supplier ↔ buyer with the goods/services schedule table), वितरण (Distribution — principal ↔ authorized distributor with territory & margin) and फ्रेन्चाइज (Franchise — franchisor ↔ franchisee with royalty terms).",
          "तीन प्रकार, हरेक आफ्नै ढाँचामा मात्र: आपूर्ति (आपूर्तिकर्ता ↔ क्रेता, वस्तु/सेवा तालिकासहित), वितरण (मुख्य कम्पनी ↔ आधिकारिक वितरक, क्षेत्र र मार्जिनसहित) र फ्रेन्चाइज (फ्रेन्चाइजर ↔ फ्रेन्चाइजी, रोयल्टी सर्तसहित)।"
        ),
      },
      {
        q: bi("Is notarization required?", "नोटरी अनिवार्य छ?"),
        a: bi(
          "Most commercial agreements are valid on signature; notarization strengthens evidence for court.",
          "धेरैजसो व्यवसायिक सम्झौता हस्ताक्षरमै बाध्यकारी हुन्छ; अदालतका लागि प्रमाण बलियो बनाउन नोटरी गराउन सकिन्छ।"
        ),
      },
    ],
  },
  {
    slug: "public-to-private",
    cat: "amend",
    icon: "building",
    title: bi("Public to Private Conversion", "पब्लिकबाट प्राइभेट कम्पनीमा परिणत"),
    office: "OCR / CAMIS",
    desc: bi(
      "Convert a public limited company into a private limited company under Companies Act 2063 (Section 14 & Section 21) — 3-page CAMIS pack: Application Letter, EGM Minute (with Role-based attendance) and three-column comparative MOA/AOA Amendment Tables (तिनमहले).",
      "कम्पनी ऐन, २०६३ को दफा १४ तथा दफा २१ बमोजिम पब्लिक लिमिटेड कम्पनीलाई प्राइभेट लिमिटेड कम्पनीमा परिणत गर्ने पूरा ३-पृष्ठको क्यामिस प्याक — निवेदन पत्र, विशेष साधारण सभाको निर्णय (पद सहितको उपस्थिति तालिका) र प्रबन्धपत्र/नियमावलीको तिनमहले तुलनात्मक तालिका।"
    ),
    free: true,
    price: 0,
    mins: 8,
    tag: bi("New", "नयाँ"),
    docs: 0,
    requirements: [
      bi("Old & proposed new company name (प्रा.लि.)", "साबिक र प्रस्तावित नयाँ कम्पनीको नाम (प्रा.लि.)"),
      bi("Registration no., PAN & registered address", "दर्ता नं., प्यान नं. र दर्ता ठेगाना"),
      bi("EGM date, time, shareholder count & paid-up capital", "विशेष साधारण सभाको मिति, समय, शेयरधनी संख्या र चुक्ता पूँजी"),
      bi("Attending shareholders / officers (Name & Role)", "उपस्थित शेयरधनी / पदाधिकारीको नाम र पद"),
      bi("Three-column comparative MOA & AOA clauses", "प्रबन्धपत्र र नियमावलीका तिनमहले संशोधन विवरण"),
    ],
    steps: [
      bi("Import company or enter filing metadata", "कम्पनी आयात गर्नुहोस् वा विवरण भर्नुहोस्"),
      bi("Add EGM date, time & capital clauses", "सभा मिति, समय र पूँजी विवरण राख्नुहोस्"),
      bi("Enter attending shareholders / officers (Name & Role)", "उपस्थित शेयरधनी/पदाधिकारीको नाम र पद राख्नुहोस्"),
      bi("Review MOA/AOA three-column tables & download .docx", "तिनमहले तालिका समीक्षा गरी .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which statutory sections apply?", "कुन कानूनी दफा लागू हुन्छ?"),
        a: bi(
          "Conversion is governed by Section 14(1)–(2) and the MOA/AOA amendment by Section 21 of the Companies Act, 2063.",
          "कम्पनी ऐन, २०६३ को दफा १४(१)–(२) र प्रबन्धपत्र/नियमावली संशोधन दफा २१ बमोजिम हुन्छ।"
        ),
      },
    ],
  },
  {
    slug: "private-to-public",
    cat: "amend",
    icon: "building",
    title: bi("Private to Public Conversion", "प्राइभेटबाट पब्लिक कम्पनीमा परिणत"),
    office: "OCR / CAMIS",
    desc: bi(
      "Convert a private limited company into a public limited company under Companies Act 2063 (Section 13 & Section 21) — 3-page CAMIS pack: Application Letter (7 enclosures), EGM Minute (Role-based attendance) and three-column comparative MOA/AOA Amendment Tables (तिनमहले).",
      "कम्पनी ऐन, २०६३ को दफा १३ तथा दफा २१ बमोजिम प्राइभेट लिमिटेड कम्पनीलाई पब्लिक लिमिटेड कम्पनीमा परिणत गर्ने पूरा ३-पृष्ठको क्यामिस प्याक — निवेदन पत्र (७ संलग्न), विशेष साधारण सभाको निर्णय (पद सहितको उपस्थिति तालिका) र प्रबन्धपत्र/नियमावलीको तिनमहले तुलनात्मक तालिका।"
    ),
    free: true,
    price: 0,
    mins: 8,
    tag: bi("New", "नयाँ"),
    docs: 0,
    requirements: [
      bi("Old & proposed new company name (लिमिटेड)", "साबिक र प्रस्तावित नयाँ कम्पनीको नाम (लिमिटेड)"),
      bi("Registration no., PAN & registered address", "दर्ता नं., प्यान नं. र दर्ता ठेगाना"),
      bi("EGM date, time, shareholder count & paid-up capital", "विशेष साधारण सभाको मिति, समय, शेयरधनी संख्या र चुक्ता पूँजी"),
      bi("Attending shareholders / officers (Name & Role)", "उपस्थित शेयरधनी / पदाधिकारीको नाम र पद"),
      bi("Three-column comparative MOA & AOA clauses", "प्रबन्धपत्र र नियमावलीका तिनमहले संशोधन विवरण"),
    ],
    steps: [
      bi("Import company or enter filing metadata", "कम्पनी आयात गर्नुहोस् वा विवरण भर्नुहोस्"),
      bi("Add EGM date, time & capital clauses", "सभा मिति, समय र पूँजी विवरण राख्नुहोस्"),
      bi("Enter attending shareholders / officers (Name & Role)", "उपस्थित शेयरधनी/पदाधिकारीको नाम र पद राख्नुहोस्"),
      bi("Review MOA/AOA three-column tables & download .docx", "तिनमहले तालिका समीक्षा गरी .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which statutory sections apply?", "कुन कानूनी दफा लागू हुन्छ?"),
        a: bi(
          "Conversion is governed by Section 13(1)–(2), shareholder/transfer provisions by Section 11/13, board composition by Section 86, and MOA/AOA amendment by Section 21 of the Companies Act, 2063.",
          "कम्पनी ऐन, २०६३ को दफा १३(१)–(२), दफा ११/१३, दफा ८६ र प्रबन्धपत्र/नियमावली संशोधन दफा २१ बमोजिम हुन्छ।"
        ),
      },
    ],
  },
  {
    slug: "foreign-company-branch-liaison",
    cat: "company",
    icon: "globe",
    title: bi("Foreign Company Branch Liaison", "विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता"),
    office: "OCR / CAMIS",
    desc: bi(
      "Register a Foreign Company Branch or Liaison Office in Nepal under Companies Act 2063 (Section 154 & Chapter 16, CAMIS Portal) — complete 6-page English pack: Application Form, Board Resolution, Power of Attorney, MOA, AOA, Directors Particulars & Statutory Declaration.",
      "कम्पनी ऐन, २०६३ को दफा १५४ तथा परिच्छेद १६ बमोजिम नेपालमा विदेशी कम्पनीको शाखा वा सम्पर्क कार्यालय दर्ता गर्ने पूरा ६-पृष्ठको अङ्ग्रेजी (Times New Roman) क्यामिस प्याक — निवेदन, बोर्ड निर्णय, वारेसनामा, प्रबन्धपत्र, नियमावली, संचालक विवरण र उद्घोषण पत्र।"
    ),
    free: true,
    price: 0,
    mins: 12,
    tag: bi("New", "नयाँ"),
    docs: 0,
    requirements: [
      bi("Parent company incorporation, registration no. & capital details", "मुख्य विदेशी कम्पनीको दर्ता, देश र पूँजी विवरण"),
      bi("Nepal office address, representative & commencement date", "नेपाल कार्यालयको ठेगाना, आधिकारिक प्रतिनिधि र सुरु मिति"),
      bi("Board resolution & Power of Attorney details", "संचालक समितिको निर्णय र वारेसनामा विवरण"),
      bi("Directors, Managing Director & Company Secretary particulars", "संचालक, प्रबन्ध संचालक र कम्पनी सचिवको विवरण"),
    ],
    steps: [
      bi("Import company or enter parent foreign company metadata", "कम्पनी आयात गर्नुहोस् वा मुख्य कम्पनीको विवरण भर्नुहोस्"),
      bi("Enter Nepal office, representative & commencement details", "नेपाल कार्यालय र प्रतिनिधिको विवरण भर्नुहोस्"),
      bi("Fill Board Resolution & Power of Attorney details", "बोर्ड निर्णय र वारेसनामा विवरण भर्नुहोस्"),
      bi("Complete Directors table & download 6-page .docx", "संचालक तालिका पूरा गरी ६-पृष्ठको .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which statutory provisions apply?", "कुन कानूनी व्यवस्था लागू हुन्छ?"),
        a: bi(
          "Registration of foreign company branch and liaison offices is governed by Section 154 and Chapter 16 of the Companies Act, 2063 (2006) of Nepal.",
          "विदेशी कम्पनीको शाखा र सम्पर्क कार्यालय दर्ता कम्पनी ऐन, २०६३ को दफा १५४ तथा परिच्छेद १६ बमोजिम हुन्छ।"
        ),
      },
    ],
  },
  {
    slug: "company-merger",
    cat: "amend",
    icon: "layers",
    title: bi("Company Merger", "कम्पनी गाभ्ने / मर्ज गर्ने"),
    office: "OCR / CAMIS",
    desc: bi(
      "Complete 5-page Company Merger CAMIS pack under Companies Act 2063 (including Section 51(1) particulars) in Nepali Unicode (Kalimati): Merger Application, Joint Board Meeting, Board Meeting, AGM/EGM Special Resolution & Section 51(1) Return.",
      "कम्पनी ऐन, २०६३ तथा दफा ५१(१) बमोजिम कम्पनी गाभ्ने (मर्ज गर्ने) पूरा ५-पृष्ठको क्यामिस प्याक (Kalimati युनिकोड) — निवेदन पत्र, संयुक्त बोर्ड बैठक, संचालक समितिको बैठक, वार्षिक/विशेष साधारण सभाको निर्णय र दफा ५१(१) बमोजिमको लगत।"
    ),
    free: true,
    price: 0,
    mins: 12,
    tag: bi("New", "नयाँ"),
    docs: 0,
    purpose: bi(
      "Draft and file a complete statutory company merger suite combining one acquirer and any number of target companies with swap ratio, employee transfer, joint board minutes and Section 51(1) particulars.",
      "गाभ्ने र गाभिने कम्पनीहरूको संयुक्त निर्णय, विशेष साधारण सभा, शेयर आदानप्रदान अनुपात, कर्मचारी स्थानान्तरण र दफा ५१(१) को लगतसहितको पूर्ण मर्जर प्याक तयार गर्न।"
    ),
    eligibility: bi(
      "OCR-registered companies with compatible objectives passing special resolutions to merge under the Companies Act, 2063.",
      "उद्देश्य मिल्दो र कम्पनी ऐन, २०६३ बमोजिम विशेष साधारण सभाबाट मर्जर प्रस्ताव पारित गर्ने दर्ता कम्पनीहरू।"
    ),
    attachments: [
      bi("Certified AGM/EGM minutes of all merging companies (1/1 copy)", "सबै कम्पनीको साधारण सभाको प्रमाणित प्रतिलिपि (१/१ थान)"),
      bi("Merger Agreement copy (1 copy)", "मर्जर/गाभ्ने सम्झौता पत्र (१ थान)"),
      bi("Audited financial statements & AGM reports (1/1 copy)", "लेखापरीक्षण प्रतिवेदन तथा साधारण सभा प्रतिवेदन (१/१ थान)"),
      bi("Section 51(1) return of all companies (1/1 copy)", "दफा ५१(१) बमोजिमको लगत (१/१ थान)"),
      bi("Joint Board Resolution & Power of Attorney (1/1 copy)", "संयुक्त बैठकको निर्णय तथा अख्तियारनामा (१/१ थान)"),
    ],
    requirements: [
      bi("Acquirer & target company registration, address & PAN details", "गाभ्ने र गाभिने कम्पनीको दर्ता, ठेगाना र प्यान विवरण"),
      bi("Joint board meeting, board meeting & AGM/EGM schedule", "संयुक्त बैठक, बोर्ड बैठक र साधारण सभा विवरण"),
      bi("Merger agreement date, auditor & swap ratio", "मर्जर सम्झौता मिति, लेखापरीक्षक र स्वाप अनुपात"),
      bi("Section 51(1) capital & share particulars", "दफा ५१(१) बमोजिमको पूँजी तथा शेयर लगत"),
    ],
    steps: [
      bi("Import acquirer & target company details", "गाभ्ने र गाभिने कम्पनीको विवरण आयात गर्नुहोस्"),
      bi("Enter joint board meeting & attorney details", "संयुक्त बैठक र अख्तियारवाला विवरण भर्नुहोस्"),
      bi("Set board/AGM schedule, auditor & swap ratio", "सभा मिति, लेखापरीक्षक र स्वाप अनुपात तय गर्नुहोस्"),
      bi("Complete Section 51(1) return & download .docx", "दफा ५१(१) लगत पूरा गरी .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("How many pages are generated?", "कति पृष्ठ तयार हुन्छ?"),
        a: bi(
          "Five pages: Merger Application, Joint Board Meeting, Board Meeting, AGM/EGM Minute, and Section 51(1) Return — all formatted in Kalimati Unicode font.",
          "पाँच पृष्ठः निवेदन पत्र, संयुक्त बैठक, संचालक समितिको बैठक, साधारण सभाको निर्णय र दफा ५१(१) बमोजिमको लगत — सबै Kalimati युनिकोड फन्टमा।"
        ),
      },
    ],
  },
  {
    slug: "public-company-moa-aoa",
    cat: "company",
    icon: "building",
    title: bi("Public Company MOA & AOA (प्रवन्धपत्र / नियमावली)", "पब्लिक कम्पनी प्रवन्धपत्र / नियमावली (Public Company MOA & AOA)"),
    office: "OCR / CAMIS",
    desc: bi(
      "Complete statutory Public Limited Company incorporation pack under Companies Act 2063 (Schedule-15 AOA Rules 1–53, Schedule-11 MOA Sections 1–15, Schedule-1 Application Items 1–9) in Nepali Unicode (Kalimati).",
      "कम्पनी ऐन, २०६३ बमोजिम पब्लिक लिमिटेड कम्पनी दर्ताको पूर्ण प्याक (अनुसूची-१५ नियमावली नियम १–५३, अनुसूची-११ प्रबन्धपत्र दफा १–१५ र अनुसूची-१ संस्थापना निवेदन) Kalimati युनिकोड फन्टमा।"
    ),
    free: true,
    price: 0,
    mins: 15,
    tag: bi("New", "नयाँ"),
    docs: 0,
    purpose: bi(
      "Generate ready-to-file Public Limited Company incorporation documents matching OCR statutory templates: AOA (Schedule-15), MOA (Schedule-11), and Incorporation Application (Schedule-1).",
      "कम्पनी रजिष्ट्रारको कार्यालयमा पेश गर्न सकिने पब्लिक लिमिटेड कम्पनीको नियमावली (अनुसूची-१५), प्रबन्धपत्र (अनुसूची-११) र निवेदन (अनुसूची-१) तयार गर्न।"
    ),
    eligibility: bi(
      "Founders establishing a Public Limited Company under Section 4(1) of the Companies Act, 2063 with at least 7 founders or statutory minimum.",
      "कम्पनी ऐन, २०६३ को दफा ४(१) बमोजिम पब्लिक लिमिटेड कम्पनी संस्थापना गर्न चाहने संस्थापकहरू।"
    ),
    attachments: [
      bi("MOA & AOA (2 copies each)", "प्रबन्धपत्र तथा नियमावली प्रत्येकको दुई/दुई प्रति"),
      bi("Citizenship copies of Nepali founders", "नेपाली संस्थापकहरूको नागरिकताको प्रमाणपत्रको प्रतिलिपि"),
      bi("Pre-incorporation agreement (if any)", "संस्थापना अघि संस्थापकहरूबीच भएको सम्झौताको प्रतिलिपि"),
      bi("Prior regulatory approval / license (if applicable)", "सम्बन्धित निकायको पूर्व स्वीकृति वा इजाजतपत्र (चाहिने भएमा मात्र)"),
      bi("Corporate founder / foreign investment documents (if applicable)", "संगठित संस्था वा विदेशी लगानी सम्बन्धी कागजात (लागू भएमा)"),
    ],
    requirements: [
      bi("Company Nepali & English names, district, municipality/ward & nature of business", "कम्पनीको नेपाली/अंग्रेजी नाम, ठेगाना र व्यवसायको प्रकृति"),
      bi("Authorized, issued, paid-up capital & ordinary/preference share breakdown", "अधिकृत, जारी, चुक्ता पूँजी र शेयर विवरण"),
      bi("Objectives (a–d), AGM/EGM notice days & quorum rules", "उद्देश्यहरू, साधारण सभा सूचना दिन र गणपूरक संख्या"),
      bi("Board composition, independent director count, tenure & copy fees", "सञ्चालक समिति संरचना, कार्यकाल र प्रतिलिपि दस्तुर"),
      bi("Founders & witnesses table (name, address, phone, email, citizenship, shares)", "संस्थापक र साक्षीको पूरा विवरण तथा कबुल शेयर संख्या"),
    ],
    steps: [
      bi("Enter company identity & OCR metadata", "कम्पनी परिचय र कार्यालय विवरण भर्नुहोस्"),
      bi("Configure capital structure, shares & debentures", "पूँजी संरचना, शेयर र डिबेञ्चर विवरण भर्नुहोस्"),
      bi("Define objectives, general meetings & quorum", "उद्देश्य, साधारण सभा र गणपूरक संख्या भर्नुहोस्"),
      bi("Set board members, audit & copy fees", "सञ्चालक समिति, लेखा र दस्तुर विवरण भर्नुहोस्"),
      bi("Add founders & witnesses and download .docx", "संस्थापक/साक्षी तालिका पूरा गरी .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("Which statutory schedules are included?", "कुन-कुन अनुसूची समावेश छन्?"),
        a: bi(
          "Three complete statutory documents in Kalimati Unicode: Schedule-15 (AOA, Rules 1–53), Schedule-11 (MOA, Sections 1–15), and Schedule-1 (Incorporation Application, Items 1–9).",
          "तीन पूर्ण कानूनी कागजातहरू (Kalimati युनिकोड): अनुसूची-१५ (नियमावली, नियम १–५३), अनुसूची-११ (प्रबन्धपत्र, दफा १–१५), र अनुसूची-१ (संस्थापना निवेदन, तपसिल १–९)।"
        ),
      },
    ],
  },
  {
    slug: "fdi-project-proposal-nepal",
    cat: "company",
    icon: "globe",
    title: bi("FDI Project Proposal Nepal", "वैदेशिक लगानी परियोजना प्रस्ताव (FDI Project Proposal Nepal)"),
    office: "OCR / CAMIS",
    desc: bi(
      "FITTA-compliant English FDI Project Proposal (.docx, Times New Roman, Navy #1E3A8A headers, A4) covering Executive Summary, Investor Profile, Market & Technical Plans, HR Matrix, Project Cost & Financing, 5-Year P&L, KPIs, ESG, Implementation Schedule & Declaration.",
      "विदेशी लगानी तथा प्रविधि हस्तान्तरण ऐन (FITTA) बमोजिम तयार गरिएको पूर्ण अंग्रेजी वैदेशिक लगानी परियोजना प्रस्ताव (.docx, Times New Roman, A4) — कार्यकारी सारांश, लगानीकर्ता विवरण, बजार/प्राविधिक योजना, जनशक्ति, ५-वर्षे प्रक्षेपण र कार्यान्वयन तालिका सहित।"
    ),
    free: true,
    price: 0,
    mins: 20,
    tag: bi("New", "नयाँ"),
    docs: 0,
    purpose: bi(
      "Prepare a structured Foreign Direct Investment approval proposal under FITTA, Government of Nepal, ready for submission to DOI / IBN and Nepal Rastra Bank.",
      "नेपाल सरकार (उद्योग विभाग / लगानी बोर्ड) र नेपाल राष्ट्र बैंकमा पेश गर्न FITTA बमोजिमको वैदेशिक लगानी परियोजना प्रस्ताव तयार गर्न।"
    ),
    eligibility: bi(
      "Foreign investors, joint-venture partners, and Nepali consultants preparing an FDI approval application under FITTA, 2019.",
      "वैदेशिक लगानी स्वीकृतिका लागि आवेदन तयार गर्ने विदेशी लगानीकर्ता, संयुक्त उद्यम साझेदार वा परामर्शदाताहरू।"
    ),
    attachments: [
      bi("Investor incorporation / passport documents", "लगानीकर्ताको दर्ता वा राहदानी कागजात"),
      bi("Joint Venture Agreement (if applicable)", "संयुक्त उद्यम सम्झौता (लागू भएमा)"),
      bi("Financial commitment / bank reference letter", "वित्तीय प्रतिबद्धता / बैंक सिफारिस पत्र"),
    ],
    requirements: [
      bi("Project particulars & executive summary", "परियोजना विवरण र कार्यकारी सारांश"),
      bi("Foreign & local investor profiles and shareholding %", "विदेशी र स्थानीय लगानीकर्ताको विवरण तथा शेयर प्रतिशत"),
      bi("Project scope, market analysis, technical plan & machinery table", "बजार, प्राविधिक योजना र मेसिनरी सूची"),
      bi("HR employment matrix, project cost & means of financing", "जनशक्ति तालिका, परियोजना लागत र वित्तीय स्रोत"),
      bi("5-year P&L projections, KPIs, ESG, schedule & signatory", "५-वर्षे प्रक्षेपण, KPI, कार्यान्वयन तालिका र हस्ताक्षरकर्ता"),
    ],
    steps: [
      bi("Enter project particulars & executive summary", "परियोजना विवरण र कार्यकारी सारांश भर्नुहोस्"),
      bi("Add foreign & local investor profiles", "विदेशी र स्थानीय लगानीकर्ताको विवरण भर्नुहोस्"),
      bi("Fill scope, market, technical & machinery list", "बजार, प्राविधिक योजना र मेसिनरी विवरण भर्नुहोस्"),
      bi("Complete HR matrix, cost & means of financing", "जनशक्ति, लागत र वित्तीय स्रोत भर्नुहोस्"),
      bi("Enter 5-year P&L, KPIs, ESG, schedule & download .docx", "५-वर्षे P&L, KPI, तालिका पूरा गरी .docx डाउनलोड गर्नुहोस्"),
    ],
    faq: [
      {
        q: bi("What format is generated?", "कुन ढाँचामा कागजात तयार हुन्छ?"),
        a: bi(
          "A formatted A4 English .docx in Times New Roman with Navy (#1E3A8A) headers, zebra-striped tables, and soft-blue total rows matching FDI_Project_Proposal_Nepal.docx.",
          "Times New Roman फन्ट, Navy (#1E3A8A) हेडर र A4 लेआउटमा FITTA अनुरुपको पूर्ण अंग्रेजी .docx तयार हुन्छ।"
        ),
      },
    ],
  },
];

/* ── Trust counters ─────────────────────────────────────────── */
export const COUNTERS = [
  { label: "hero.stat1" as const, value: 184320, suffix: "+", icon: "file-stack" },
  { label: "hero.stat2" as const, value: 12480, suffix: "+", icon: "building" },
  { label: "hero.stat3" as const, value: 753, suffix: "", icon: "landmark" },
  { label: "hero.stat4" as const, value: 6.5, suffix: " min", icon: "timer", decimals: 1 },
];

/* ── Pricing ──────────────────────────────────────────────────
   Three-plan model (values mirror the DB seed — the API payload
   replaces this placeholder on first paint):
     Free · Daily (NPR 1,000 / 1 day / 5 docs) · Monthly (NPR 14,000 / 30 days / 150 docs) */
export interface PlanCatalogEntry {
  id: string;
  name: Bi;
  price: { daily: number; weekly: number; monthly: number; yearly: number };
  quota: Record<string, string>;
  durationDays: number | null;
  limits: Record<string, number>;
  unlimitedUsage: boolean;
  tagline: Bi;
  highlight: boolean;
  badge?: Bi;
  features: Bi[];
  excluded: Bi[];
}

export const PLANS: PlanCatalogEntry[] = [
  {
    id: "free", name: bi("Free", "निःशुल्क"), price: { daily: 0, weekly: 0, monthly: 0, yearly: 0 },
    quota: { daily: "1 document / day", monthly: "1 document / day" },
    durationDays: null,
    limits: {
      advanced_monthly: 0, advanced_daily: 0, free_daily: 1, seats: 1, clients: 3,
      pdf_daily: 1, docx: 0, total_daily: 0, total_period: 0, watermark: 1,
    },
    unlimitedUsage: false,
    tagline: bi("One document every day, free forever", "हरेक दिन एउटा कागजात, सधैं निःशुल्क"),
    highlight: false,
    features: [
      bi("One free document generation per day", "दिनको एउटा निःशुल्क कागजात उत्पादन"),
      bi("One document from any eligible Free Service Card per Nepal calendar day", "नेपाली क्यालेन्डर दिनको एउटा निःशुल्क सेवा कार्डबाट एक कागजात"),
      bi("Free document services only", "निःशुल्क कागजात सेवा मात्र"),
      bi("eKagajSetu logo watermark on generated documents", "उत्पादित कागजातमा कागज सेतु लोगो वाटरमार्क"),
      bi("Daily remaining document quota display", "दैनिक बाँकी कोटा देखाउने"),
      bi("1 user seat", "१ प्रयोगकर्ता"),
    ],
    excluded: [bi("Paid Service Cards", "शुल्क लाग्ने सेवा कार्ड"), bi("DOCX export", "DOCX निर्यात")],
  },
  {
    id: "daily", name: bi("Daily Subscription", "दैनिक सदस्यता"), price: { daily: 1000, weekly: 0, monthly: 0, yearly: 0 },
    quota: { daily: "5 documents / day", monthly: "5 documents / day" },
    durationDays: 1,
    limits: {
      advanced_monthly: -1, advanced_daily: 5, free_daily: 5, seats: 1, clients: 3,
      pdf_daily: -1, docx: 1, total_daily: 5, total_period: 0, watermark: 0,
    },
    unlimitedUsage: false,
    tagline: bi("All documents, one busy day at a time", "सबै कागजात, एक व्यस्त दिनको लागि"),
    highlight: false, badge: bi("1 day pass", "१ दिनको पास"),
    features: [
      bi("Access to all document services", "सबै कागजात सेवाहरूमा पहुँच"),
      bi("Generate from both Free and Paid Service Cards", "निःशुल्क र शुल्क दुवै सेवा कार्डबाट उत्पादन"),
      bi("5 documents per active subscription day", "सक्रिय सदस्यताको प्रत्येक दिन ५ कागजात"),
      bi("No additional per-document charge while active", "सदस्यता सक्रिय रहुन्जेल प्रति-कागजात शुल्क छैन"),
      bi("PDF and DOCX download", "PDF र DOCX डाउनलोड"),
      bi("Daily quota and expiry display", "दैनिक कोटा र म्याद देखाउने"),
    ],
    excluded: [bi("Per-document purchases beyond the daily quota", "दैनिक कोटाभन्दा बाहिरको प्रति-कागजात खरिद")],
  },
  {
    id: "monthly", name: bi("Monthly Subscription", "मासिक सदस्यता"), price: { daily: 0, weekly: 0, monthly: 14000, yearly: 0 },
    quota: { monthly: "150 documents / 30 days" },
    durationDays: 30,
    limits: {
      advanced_monthly: -1, advanced_daily: -1, free_daily: -1, seats: 1, clients: 3,
      pdf_daily: -1, docx: 1, total_daily: 0, total_period: 150, watermark: 0,
    },
    unlimitedUsage: false,
    tagline: bi("The full paperwork desk for a month", "एक महिनाको पूरा कागज कार्यालय"),
    highlight: true, badge: bi("Best value", "सस्तो छनोट"),
    features: [
      bi("Access to all document services", "सबै कागजात सेवाहरूमा पहुँच"),
      bi("Generate from both Free and Paid Service Cards", "निःशुल्क र शुल्क दुवै सेवा कार्डबाट उत्पादन"),
      bi("150 documents per subscription period", "प्रत्येक सदस्यता अवधिमा १५० कागजात"),
      bi("No additional per-document charge while active", "सदस्यता सक्रिय रहुन्जेल प्रति-कागजात शुल्क छैन"),
      bi("PDF and DOCX download", "PDF र DOCX डाउनलोड"),
      bi("Monthly quota and expiry display", "मासिक कोटा र म्याद देखाउने"),
    ],
    excluded: [bi("Per-document purchases beyond the period quota", "अवधि कोटाभन्दा बाहिरको प्रति-कागजात खरिद")],
  },
];

export const COMPARE_ROWS = [
  { f: bi("निःशुल्क कागजात / दिन", "Free documents / day"), v: ["1", "5", "150 / period"] },
  { f: bi("समावेश सेवा", "Included services"), v: ["Free cards", "All cards", "All cards"] },
  { f: bi("शुल्क लाग्ने सेवा कार्ड", "Paid service cards"), v: ["✕", "✔", "✔"] },
  { f: bi("वाटरमार्क", "Watermark"), v: ["✔", "✕", "✕"] },
  { f: bi("PDF निर्यात", "PDF export"), v: ["✔", "✔", "✔"] },
  { f: bi("DOCX निर्यात", "DOCX export"), v: ["✕", "✔", "✔"] },
  { f: bi("प्रति-कागजात थप शुल्क", "Extra per-document charge"), v: ["—", "✕ (कोटा भित्र)", "✕ (कोटा भित्र)"] },
  { f: bi("सदस्यता म्याद", "Subscription validity"), v: ["—", "1 day", "30 days"] },
  { f: bi("कोटा रिसेट", "Quota reset"), v: ["Daily (NPT)", "Daily (NPT)", "New period"] },
  { f: bi("प्रयोगकर्ता सिट", "User seats"), v: ["1", "1", "1"] },
];

export const PAYMENTS = [
  /* Khalti wallet/ePayment is NOT offered — payments run through the
     admin-verified Khalti QR (scan & pay) flow. */
  { name: "Khalti QR", color: "#5C2D91", note: bi("QR स्क्यान गरी भुक्तानी", "Scan & pay") },
  { name: "eSewa", color: "#5bab00", note: bi("Wallet · UPI-like", "वालेट") },
  { name: "Connect IPS", color: "#e8380d", note: bi("Direct bank debit", "बैंकबाट सिधै") },
  { name: "Mobile Banking", color: "#0f766e", note: bi("All 58+ banks", "सबै ५८+ बैंक") },
  { name: "PhonePay", color: "#f43f5e", note: bi("QR · Nepal", "क्यूआर · नेपाल") },
  { name: "IME Pay", color: "#0b6bcb", note: bi("Wallet", "वालेट") },
];

/* ── Testimonials ───────────────────────────────────────────── */
export const TESTIMONIALS = [
  { quote: bi("हामीले ४ वटा कम्पनीको शेयर हस्तान्तरण र एजीएमका कागजात एकै दिन तयार पार्‍यौं। पहिले दुई हप्ता लाग्थ्यो।", "We prepared share-transfer and AGM papers for four companies in a single day. This used to take us two weeks."), name: "CA Sunita Shrestha", role: bi("प्रबन्ध साझेदार, श्रेष्ठ एण्ड एसोसिएट्स, काठमाडौँ", "Managing Partner, Shrestha & Associates, Kathmandu"), initials: "SS", rating: 5 },
  { quote: bi("पोखरामा बसेर विराटनगरको शाखा कार्यालयको ठेगाना परिवर्तन गर्न सकियो — वडिको सिफारिस पत्र पनि सोहीबाट।", "Sitting in Pokhara I changed the registered address of our Biratnagar branch — even the ward recommendation came from the same flow."), name: "Bishal Gurung", role: bi("सञ्चालक, हिमालयन ट्रेक सप्लाइज प्रा.लि.", "Director, Himalayan Trek Supplies Pvt. Ltd."), initials: "BG", rating: 5 },
  { quote: bi("फारिसीको ढाँचा मुलुकी देवानी कार्यविधि अनुसार नै आउँछ। जूनियर अधिवक्ताहरूलाई तालिम दिन पनि सजिलो भयो।", "The plaint follows the Muluki Civil Procedure Code format exactly. It has even made training junior advocates easier."), name: "Adv. Anjali K.C.", role: bi("वरिष्ठ सहयोगी, न्याय पार्टनर्स, ललितपुर", "Senior Associate, Nyaya Partners, Lalitpur"), initials: "AK", rating: 5 },
  { quote: bi("वडा कार्यालयमा आउने निवेदनहरू अब एउटै ढाँचामा आउँछन् — अभिलेख राख्न र खोज्न सजिलो।", "Applications reaching our ward office now arrive in one consistent format — record-keeping and retrieval became simple."), name: "Rajesh Thapa", role: bi("वडा सचिव, वडा नं. १६, कागेश्वरी मनोहरा", "Ward Secretary, Ward No. 16, Kageshwari-Manohara"), initials: "RT", rating: 4 },
  { quote: bi("भन्सार र वारेजका कागजात वीरगन्जबाटै मिलाउन पाइयो। हिन्दी/नेपाली दुवैमा मस्यौदा तयार हुनु ठूलो कुरा हो।", "Customs and warehouse papers are handled from Birgunj itself. Getting drafts in both Nepali and English is a big deal."), name: "Mohd. Arif Ansari", role: bi("सञ्चालक, बीरगन्ज ट्रेडर्स, पर्सा", "Proprietor, Birgunj Traders, Parsa"), initials: "MA", rating: 5 },
  { quote: bi("Our hydropower SPV needed 40+ landowner agreements. Bulk generation saved roughly NPR 3 lakh in legal hours.", "हाम्रो जलविद्युत् कम्पनीलाई ४०+ जग्गाधनी सम्झौता चाहिन्थ्यो। बल्क जेनेरेसनले करिब रु. ३ लाख बचत गर्यो।"), name: "Prakash Dhungana", role: bi("कम्पनी सचिव, तल्लो सेती जलविद्युत्", "Company Secretary, Lower Seti Hydropower"), initials: "PD", rating: 5 },
];

/* ── Blog ───────────────────────────────────────────────────── */
export const POSTS = [
  { cat: bi("कम्पनी ऐन", "Companies Act"), title: bi("कम्पनी दर्ताको अनलाइन प्रक्रिया २०८२: के के परिवर्तन भयो?", "Company registration online process 2082: what actually changed?"), excerpt: bi("क्यामिस पोर्टलको नयाँ संस्करणमा नाम स्वीकृति, ई-हस्ताक्षर र दस्तुर भुक्तानीका चरणहरू के फरक छन् — पूरा विश्लेषण।", "Name approval, e-signature and fee payment in the new CAMIS release — a complete walkthrough of what shifted."), read: "7 min", date: bi("२०८२ मंसिर १४", "Dec 2025"), tone: "brand" },
  { cat: bi("कर", "Tax"), title: bi("भ्याट रिटर्न ढिलो भयो भने जरिवाना कति पर्छ?", "How much penalty for a late VAT return?"), excerpt: bi("प्रति महिना ०.०५% ब्याज वा रु. १,००० — जुन बढी हुन्छ, र थप शुल्कको गणना कसरी गरिन्छ।", "0.05% interest per month or Rs 1,000 — whichever is higher — plus how additional fees stack up."), read: "5 min", date: bi("२०८२ मंसिर ०२", "Dec 2025"), tone: "warn" },
  { cat: bi("अनुपालन", "Compliance"), title: bi("साधारण सभा नगरेका १,२०० कम्पनी कालोसूचीमा", "1,200 companies blacklisted for skipping the AGM"), excerpt: bi("कार्यालयले असोज मसान्तपछि कारबाही सुरु गर्यो। बर्लीक रिटर्न र सभाको मिति कसरी मिलान गर्ने।", "OCR began action after Ashwin. How to align your annual return with the AGM date."), read: "6 min", date: bi("२०८२ कात्तिक २८", "Nov 2025"), tone: "crimson" },
];

/* ── Citizen charter (OCR sample) ───────────────────────────── */
export const CHARTER = [
  { s: bi("कम्पनी नाम स्वीकृति", "Company name approval"), t: bi("१ कार्य दिन", "1 working day"), f: "Rs 100" },
  { s: bi("प्राइभेट लि. कम्पनी दर्ता", "Private Ltd. company registration"), t: bi("३ कार्य दिन", "3 working days"), f: bi("पुँजी अनुसार", "By capital") },
  { s: bi("ठेगाना / नाम परिमार्जन", "Address / name amendment"), t: bi("३ कार्य दिन", "3 working days"), f: "Rs 1,000" },
  { s: bi("प्रमाणित प्रतिलिपि", "Certified copy (प्रतिलिपि)"), t: bi("१ कार्य दिन", "1 working day"), f: "Rs 200" },
  { s: bi("शेयर हस्तान्तरण अभिलेख", "Share transfer record update"), t: bi("५ कार्य दिन", "5 working days"), f: "Rs 500" },
  { s: bi("खारेजी / परिसमापन", "Deregistration / liquidation"), t: bi("६०–१२० दिन", "60–120 days"), f: bi("दर्ता अनुसार", "As filed") },
];

/* ── Dashboard mock data ────────────────────────────────────── */
export const KPIS = [
  { k: bi("कागजात उत्पादन", "Documents generated"), v: 428, d: 12.4, icon: "file-stack", spark: [8, 12, 9, 16, 14, 22, 19, 28, 24, 33, 30, 41] },
  { k: bi("सक्रिय कम्पनी", "Active companies"), v: 12, d: 8.1, icon: "building", spark: [3, 4, 4, 5, 6, 6, 7, 8, 9, 10, 11, 12] },
  { k: bi("पेश बाँकी", "Pending submissions"), v: 7, d: -22.0, icon: "inbox", spark: [14, 12, 15, 11, 13, 10, 12, 9, 11, 8, 9, 7], neg: true },
  { k: bi("कोटा बाँकी", "Plan quota left"), v: 312, of: 400, d: 78, icon: "gauge", spark: [400, 380, 361, 340, 333, 320, 318, 315, 314, 313, 312, 312] },
];

export const MONTHLY = [
  { m: bi("पुष", "Poush"), v: 18 }, { m: bi("माघ", "Magh"), v: 26 }, { m: bi("फागुन", "Falgun"), v: 22 },
  { m: bi("चैत", "Chaitra"), v: 34 }, { m: bi("बैशाख", "Baisakh"), v: 31 }, { m: bi("जेठ", "Jestha"), v: 44 },
  { m: bi("असार", "Ashadh"), v: 62 }, { m: bi("साउन", "Shrawan"), v: 48 }, { m: bi("भदौ", "Bhadra"), v: 55 },
  { m: bi("असोज", "Ashwin"), v: 71 }, { m: bi("कात्तिक", "Kartik"), v: 66 }, { m: bi("मंसिर", "Mangsir"), v: 82 },
];

export const CATEGORY_SPLIT = [
  { l: bi("कम्पनी", "Company"), v: 38, c: "var(--brand)" },
  { l: bi("कर / राजस्व", "Tax & IRD"), v: 24, c: "var(--brand-2)" },
  { l: bi("अदालत / कानुनी", "Court & Legal"), v: 16, c: "var(--brand-3)" },
  { l: bi("सम्झौता", "Contracts"), v: 13, c: "#f59e0b" },
  { l: bi("स्थानीय तह", "Local level"), v: 9, c: "var(--crimson)" },
];

export const COMPANIES = [
  { name: "Himalayan Trek Supplies Pvt. Ltd.", reg: "OC-2078-07-01-04412", pan: "601234567", city: bi("पोखरा-४, कास्की", "Pokhara-4, Kaski"), health: 86, stage: 4, dirs: 3, shares: 5, docs: 42, cap: "Rs 40,00,000", risk: "ok", items: [bi("वार्षिक विवरण पेश बाँकी", "Annual return pending"), bi("लेखापरीक्षक नियुक्ति बाँकी", "Auditor appointment due")] },
  { name: "Nyaya Legal Partners Pvt. Ltd.", reg: "OC-2079-11-02-11208", pan: "604488219", city: bi("पुल्चोक, ललितपुर", "Pulchowk, Lalitpur"), health: 72, stage: 3, dirs: 2, shares: 2, docs: 28, cap: "Rs 10,00,000", risk: "warn", items: [bi("भ्याट रिटर्न ७ दिनमा", "VAT return in 7 days"), bi("ठेगाना परिमार्जन पेश गर्न बाँकी", "Address amendment to file")] },
  { name: "Seto River Agro Pvt. Ltd.", reg: "OC-2080-02-03-00913", pan: "607712004", city: bi("भरतपुर-१०, चितवन", "Bharatpur-10, Chitwan"), health: 93, stage: 5, dirs: 4, shares: 6, docs: 61, cap: "Rs 1,20,00,000", risk: "ok", items: [bi("सबै अनुपालन पूरा", "All compliance complete")] },
  { name: "Birgunj Traders", reg: "SO-2077-05-01-33012", pan: "599003218", city: bi("वीरगन्ज-११, पर्सा", "Birgunj-11, Parsa"), health: 54, stage: 2, dirs: 1, shares: 1, docs: 14, cap: "Rs 5,00,000", risk: "risk", items: [bi("नवीकरण २२ दिन ढिलो", "Renewal 22 days overdue"), bi("श्रम अडिट पेश भएन", "Labour audit not filed"), bi("प्यान नवीकरण बाँकी", "PAN renewal pending")] },
];

export const DEADLINES = [
  { t: bi("वार्षिक साधारण सभा (AGM)", "Annual General Meeting"), c: "Himalayan Trek Supplies", d: bi("२०८२ पौष १५", "15 Jan 2026"), days: 24, kind: "warn" as const },
  { t: bi("भ्याट मासिक रिटर्न", "Monthly VAT return"), c: "Nyaya Legal Partners", d: bi("२०८२ मंसिर २५", "25 Dec 2025"), days: 7, kind: "risk" as const },
  { t: bi("व्यवसाय नवीकरण", "Business renewal"), c: "Birgunj Traders", d: bi("२०८२ मंसिर १२", "12 Dec 2025"), days: -4, kind: "risk" as const },
  { t: bi("श्रम अडिट प्रतिवेदन", "Labour audit report"), c: "Seto River Agro", d: bi("२०८३ असार मसान्त", "Mid-July 2026"), days: 65, kind: "ok" as const },
];

export const RECENT_DOCS = [
  { n: bi("शेयर हस्तान्तरण सम्झौता", "Share Transfer Deed"), c: "Himalayan Trek Supplies", s: "generated", d: bi("आज, ११:२४", "Today, 11:24"), t: "PDF" },
  { n: bi("प्रतिलिपि निवेदन", "Certified Copy Application"), c: "Nyaya Legal Partners", s: "submitted", d: bi("हिजो, १६:०२", "Yesterday, 16:02"), t: "PDF" },
  { n: bi("सञ्चालक समिति निर्णय", "Board Meeting Minute"), c: "Seto River Agro", s: "signed", d: bi("२ दिन अघि", "2 days ago"), t: "DOCX" },
  { n: bi("ठेगाना परिवर्तन निवेदन", "Address Change Application"), c: "Birgunj Traders", s: "draft", d: bi("३ दिन अघि", "3 days ago"), t: "—" },
  { n: bi("भ्याट दर्ता प्याक", "VAT Registration Pack"), c: "Himalayan Trek Supplies", s: "submitted", d: bi("५ दिन अघि", "5 days ago"), t: "PDF" },
];

export const PROCESS_STAGES = [
  bi("कम्पनी दर्ता", "Registration"),
  bi("प्यान / भ्याट", "PAN / VAT"),
  bi("बैंक खाता", "Bank Account"),
  bi("स्थानीय दर्ता", "Local Registration"),
  bi("त्रैमासिक अद्यावधिक", "3-month Update"),
];

/* ── Admin ──────────────────────────────────────────────────── */
export const ADMIN_KPI = [
  { k: bi("आम्दानी (यो महिना)", "Revenue (this month)"), v: "Rs 18,42,500", d: 21.3, icon: "wallet" },
  { k: bi("सक्रिय प्रयोगकर्ता", "Active users"), v: "8,240", d: 9.6, icon: "users" },
  { k: bi("कागजात उत्पादन", "Documents generated"), v: "184,320", d: 14.1, icon: "file-stack" },
  { k: bi("भुक्तानी सफलता दर", "Payment success rate"), v: "97.4%", d: 0.8, icon: "shield-check" },
];

export const ADMIN_REVENUE = [
  { m: "Jul", v: 8.2 }, { m: "Aug", v: 9.4 }, { m: "Sep", v: 11.1 }, { m: "Oct", v: 12.6 },
  { m: "Nov", v: 15.2 }, { m: "Dec", v: 18.4 },
];

export const TOP_SERVICES = [
  { s: bi("प्रतिलिपि", "Certified Copy"), n: 31200, p: 92 },
  { s: bi("कम्पनी दर्ता", "Company Registration"), n: 24810, p: 78 },
  { s: bi("निवेदन", "General Application"), n: 42180, p: 100 },
  { s: bi("प्रवन्धपत्र / नियमावली", "MOA / AOA"), n: 15220, p: 54 },
  { s: bi("प्यान / भ्याट", "PAN / VAT"), n: 13420, p: 46 },
];

export const USERS_TABLE = [
  { n: "Sunita Shrestha", e: "sunita@shrestha-ca.com.np", p: "9841023456", plan: "Firm", st: "active", docs: 412, city: "Kathmandu" },
  { n: "Bishal Gurung", e: "bishal@himalayantrek.np", p: "9806611223", plan: "Starter", st: "active", docs: 88, city: "Pokhara" },
  { n: "Anjali K.C.", e: "anjali@nyayapartners.com", p: "9818774455", plan: "Firm", st: "active", docs: 267, city: "Lalitpur" },
  { n: "Rajesh Thapa", e: "ward16.ktm@gmail.com", p: "9851098765", plan: "Free", st: "trial", docs: 21, city: "Kathmandu" },
  { n: "Mohd. Arif Ansari", e: "arif@birgunjtraders.com", p: "9855012233", plan: "Starter", st: "suspended", docs: 64, city: "Birgunj" },
  { n: "Prakash Dhungana", e: "prakash@lowerseti.energy", p: "9849088812", plan: "Enterprise", st: "active", docs: 1204, city: "Butwal" },
];

export const ROLES = [
  { id: "super", name: bi("सुपर एडमिन", "Super Admin"), users: 2, color: "var(--crimson-fg)" },
  { id: "admin", name: bi("एडमिन", "Admin"), users: 5, color: "var(--admin)" },
  { id: "tech", name: bi("प्राविधिक / सामग्री सम्पादक", "Technician / Content Editor"), users: 9, color: "var(--brand-2)" },
  { id: "account", name: bi("लेखापाल", "Accountant"), users: 3, color: "var(--success)" },
  { id: "support", name: bi("सहायता एजेन्ट", "Support Agent"), users: 12, color: "var(--brand-3)" },
  { id: "partner", name: bi("साझेदार (अधिवक्ता / CA)", "Partner (Advocate / CA)"), users: 48, color: "var(--brand)" },
];

export const MODULES = ["Dashboard", "Services", "Templates", "Users", "Roles", "Billing", "Payments", "CMS", "Support", "Audit"];
export const PERMS = ["View", "Create", "Edit", "Delete", "Export", "Approve"];

export const PAY_TXNS = [
  { id: "TXN-82120-01", u: "Sunita Shrestha", p: "Firm · Monthly", m: "Khalti", amt: 3499, st: "success", d: bi("मंसिर १४", "Dec 01") },
  { id: "TXN-82120-02", u: "Bishal Gurung", p: "Starter · Weekly", m: "eSewa", amt: 449, st: "success", d: bi("मंसिर १४", "Dec 01") },
  { id: "TXN-82119-88", u: "Prakash Dhungana", p: "Enterprise · Yearly", m: "Connect IPS", amt: 89999, st: "pending", d: bi("मंसिर १३", "Nov 30") },
  { id: "TXN-82119-45", u: "Anjali K.C.", p: "Pay per document", m: "Mobile Banking", amt: 250, st: "success", d: bi("मंसिर १३", "Nov 30") },
  { id: "TXN-82118-12", u: "Mohd. Arif Ansari", p: "Starter · Monthly", m: "PhonePay", amt: 1499, st: "failed", d: bi("मंसिर १२", "Nov 29") },
  { id: "TXN-82117-09", u: "Rajesh Thapa", p: "Firm · Monthly", m: "Khalti", amt: 3499, st: "refunded", d: bi("मंसिर ११", "Nov 28") },
];

export const TICKETS = [
  { id: "#4821", s: bi("प्यान दर्तामा त्रुटि", "Error in PAN pack"), u: "Bishal Gurung", pri: "high", st: "open", a: bi("२ घण्टा अघि", "2h ago") },
  { id: "#4820", s: bi("खल्ती भुक्तानी असफल", "Khalti payment failed"), u: "Mohd. Arif Ansari", pri: "medium", st: "pending", a: bi("५ घण्टा अघि", "5h ago") },
  { id: "#4819", s: bi("टेम्प्लेट सम्पादन अनुरोध", "Template edit request"), u: "Anjali K.C.", pri: "low", st: "open", a: bi("१ दिन अघि", "1d ago") },
  { id: "#4818", s: bi("DOCX निर्यात ढाँचा बिग्रियो", "DOCX export broke formatting"), u: "Prakash Dhungana", pri: "high", st: "resolved", a: bi("२ दिन अघि", "2d ago") },
];

export const AUDIT_LOG = [
  { who: "admin@ekagajsetu.np", act: bi("सेवा 'ट्रेडमार्क' को मूल्य परिमार्जन", "Updated price of service 'Trademark'"), t: "10:42", ip: "103.69.12.44" },
  { who: "cms.editor@ekagajsetu.np", act: bi("नागरिक वडापत्र सामग्री प्रकाशन", "Published citizen charter content"), t: "09:58", ip: "103.69.12.51" },
  { who: "accountant@ekagajsetu.np", act: bi("रिफन्ड TXN-82117-09 स्वीकृत", "Approved refund TXN-82117-09"), t: "09:12", ip: "202.51.74.8" },
  { who: "superadmin@ekagajsetu.np", act: bi("नयाँ भूमिका 'साझेदार' सिर्जना", "Created new role 'Partner'"), t: bi("हिजो १७:३०", "Yesterday 17:30"), ip: "103.69.12.44" },
];

export const FAQS = [
  { q: bi("के कागज सेतु सरकारी कार्यालय हो?", "Is eKagajSetu a government office?"), a: bi("होइन। हामी प्राविधिक मञ्च हौं जसले सरकारी ढाँचा अनुसार कागजात तयार पार्छ। अन्तिम निर्णय सम्बन्धित सरकारी कार्यालयको हुन्छ।", "No. We are a technology platform that prepares documents in official government formats. The final decision always rests with the concerned government office.") },
  { q: bi("मेरो कागजात कहाँ सुरक्षित रहन्छ?", "Where is my data stored?"), a: bi("सबै डाटा नेपालमै रहेको डाटा सेन्टरमा भण्डारण गरिन्छ, AES-256 इनक्रिप्शन सहित। तपाईंले कुनै पनि बेला निर्यात वा मेटाउन सक्नुहुन्छ।", "All data is stored in a Nepal-based data centre with AES-256 encryption. You can export or permanently delete it at any time.") },
  { q: bi("कुन कागजात निःशुल्क छन्?", "Which documents are free?"), a: bi("कम्पनी दर्ता निवेदन, ठेगाना परिवर्तन, प्रतिलिपि, निवेदन, घोषणापत्र, बैठकको निर्णय र घर भाडा सम्झौता निःशुल्क सेवा कार्ड हुन् — निःशुल्क योजनामा दिनको एक कागजात। दैनिक वा मासिक सदस्यताले सबै सेवा कार्ड खोल्छ।", "Company registration application, address change, certified copy, general application, declaration, board minute and rent agreement are the free service cards — the Free plan covers one document per day. A Daily or Monthly subscription unlocks every service card.") },
  { q: bi("भुक्तानी कसरी गर्ने?", "How can I pay?"), a: bi("खल्ती, ईसेवा, फोनपे, कनेक्ट आईपीएस, मोबाइल बैंकिङ वा कार्डबाट। भुक्तानी असफल भएमा रकम ३ कार्य दिनभित्र फिर्ता।", "Khalti, eSewa, PhonePay, Connect IPS, mobile banking or card. Failed payments are refunded within 3 working days.") },
  { q: bi("नेपालीमा टाइप गर्न आउँदैन भने?", "What if I cannot type in Nepali?"), a: bi("अंग्रेजीमा टाइप गर्नुहोस् — प्रणालीले कानुनी शब्दहरू नेपालीमा रूपान्तरण सुझाव दिन्छ। तयार कागजात दुवै भाषामा निर्यात गर्न सकिन्छ।", "Type in English — the system suggests Devanagari transliterations for legal terms. Finished documents can be exported in either language.") },
  { q: bi("कागजात अदालतमा मान्य हुन्छ?", "Are the documents valid in court?"), a: bi("हामी मुलुकी देवानी कार्यविधि संहिता २०७४ र कम्पनी ऐन २०६३ का तोकिएका ढाँचा पालना गर्छौं। जटिल मुद्दामा अधिवक्ता समीक्षा सिफारिस गरिन्छ।", "We follow the formats prescribed by the Muluki Civil Procedure Code 2074 and Companies Act 2063. For complex litigation we recommend advocate review.") },
];
