# eKagajSetu — Keyword Research & Content Map

**Collected:** 2027-01-01
**Market:** Nepal (`gl=NP`)
**Method:** Google Autocomplete endpoint (`https://suggestqueries.google.com/complete/search?client=firefox&gl=NP`) queried with `hl=en` and `hl=ne`. Raw observed suggestions are saved in [`docs/seo-keyword-autocomplete-evidence.json`](./seo-keyword-autocomplete-evidence.json).

> **Evidence rule:** Only real query-completion observations are recorded here. No search volume, CPC, difficulty, traffic or trend numbers were retrieved, and none are estimated or invented. Absence of a suggestion means Autocomplete returned no completion for that exact query — it does **not** mean zero demand. Where a service query was sparse, related observed queries from the same cluster are used as supporting language, not as invented volume.

## 1. Primary clusters observed

### A. Company formation / incorporation

Observed English suggestions:

- `company registration nepal`, `company registration nepal check`, `company registration nepal login`, `company registration nepal online`
- `company register nepal`, `business registration nepal`, `firm registration nepal`
- `company registration office nepal`, `company registration search nepal`
- `company registration process nepal`, `company registration in nepal`, `company registration in nepal online`, `company registration in nepal cost`, `company registration in nepali`, `company registration in nepal check`
- `moa aoa in nepali`, `moa aoa meaning in nepali`, `moa and aoa in nepal`, `moa and aoa format nepal`

Observed Nepali suggestions:

- `कम्पनी दर्ता`, `कम्पनी दर्ता खारेजी`, `कम्पनी दर्ता शुल्क`, `कम्पनी दर्ता नियमावली`, `कम्पनी दर्ता कसरी गर्ने`, `कम्पनी दर्ता प्रक्रिया`, `कम्पनी दर्ता ऐन`, `कम्पनी दर्ता प्रमाणपत्र`, `कम्पनी दर्ता कार्यालय`, `नेपालमा कम्पनी दर्ता प्रक्रिया`

**Intent:** process education, document format (MOA/AOA), name check/CAMIS workflow, fee/office queries, and "how to register in Nepal" guides.

**Landing pages:**
`/service/company-registration`, `/service/company-registration-application`, `/service/initial-info-share`, `/service/business-registration`, `/service/industry-registration`, `/service/public-company-moa-aoa`

**Content angles (truthful, non-guaranteeing):**
step-by-step OCR/CAMIS process guides; what MOA/AOA contain; documents needed; difference between company registration and business/sole proprietorship registration; explanatory page for `?lang=ne` using the observed Nepali phrasing.

---

### B. Company changes & amendments

Observed English suggestions:

- `company name change in nepal`, `company name change process in nepal`, `name change process of private company`, `change of company name resolution`
- `share transfer nepal`, `share transfer in nepali`, `share transfer process in nepal`, `family share transfer process in nepal`
- `company liquidation in nepal`, `company liquidation process in nepal`, `company liquidation meaning`
- `company amendment nepal` / `registered address change nepal` / `share capital increase nepal` returned no exact completion on the query date; related wording comes from the observed name-change/share-transfer/company-registration clusters and statutory terms.

Observed Nepali suggestions:

- `कम्पनीको नाम परिवर्तन`, `कम्पनी खारेजी`, `कम्पनी खारेजीको सूचना`, `कम्पनी दर्ता खारेजी`
- `कम्पनी ऐन २०६३ संशोधन सहित`, `कम्पनी निर्देशिका दोश्रो संशोधन २०७८`

**Landing pages:**
`/service/name-change`, `/service/address-change`, `/service/capital-change`, `/service/share-transfer`, `/service/director-change`, `/service/director-appointment`, `/service/company-amendment`, `/service/company-cancellation`, `/service/liquidation`, `/service/company-merger`, `/service/public-to-private`, `/service/private-to-public`

**Content angles:** resolution/minute requirements, OCR forms, shareholder decision documents, timelines/fees as published by the concerned office, and what changes require amended MOA/AOA clauses.

---

### C. Tax, VAT and annual filings

Observed English suggestions:

- `pan and vat registration in nepal`, `difference between pan and vat in nepal`, `vat registration process in nepal`, `vat registration requirements in nepal`, `what is vat in nepal`
- `income tax return nepal`, `income tax filing nepal`, `income tax return in nepali`, `income tax return filing nepal`, `income tax e filing nepal`, `types of income tax return in nepal`, `what is income tax in nepal`, `income tax deduction in nepal`
- `income tax statement nepal`, `what is annual tax return`, `female tax rebate in nepal`

**Landing pages:**
`/service/pan-vat`, `/service/tax-return`, `/service/board-minute` (supporting compliance content)

**Content angles:** PAN vs VAT explanation, registration requirements, annual return pack checklist, document preparation vs filing; avoid claiming tax advice or guaranteed acceptance.

---

### D. Legal, court & everyday documents

Observed English suggestions:

- `rent agreement nepal`, `rent agreement nepali format`, `rent agreement nepali`, `rental agreement nepali`, `lease agreement nepal`, `house rent agreement nepal`, `rent agreement format nepal`, `house rent agreement nepali`, `house rent agreement format in nepali pdf`, `simple house rent agreement format in nepali pdf`
- `power of attorney nepal`, `power of attorney nepali meaning`, `power of attorney nepali`, `power of attorney nepal sample`, `power of attorney in nepali format`, `power of attorney form nepal`
- `employment contract nepal`, `employment contract nepali`, `employment contract sample nepal pdf`, `employment contract in nepali language`, `employment contract sample nepal`, `simple employment contract sample nepal pdf`, `labour laws in nepal`
- `labor audit nepal`, `labour audit format nepal`, `labour audit form nepal`, `labour laws in nepal`
- `ghoshna patra`, `ghoshna patra in nepali`, `ghoshna patra in english`, `ghoshna patra pdf`
- `nibedan format nepali`, `nibedan format in nepali pdf download`, `nibedan format in nepali for bank`, `nibedan format in nepali for job`, `nepali nibedan format in word`, `nepali nibedan lekhne tarika`

Observed Nepali suggestions:

- `निवेदन ढाँचा`, `निवेदन ढाँचा निबेदन लेख्ने तरिका`, `सरुवा निवेदन ढाँचा`, `रिट निवेदन ढाँचा`, `विदाको निवेदन ढाँचा`
- `भाडा सम्झौता`, `घर भाडा सम्झौता`, `घर भाडा सम्झौता पत्र नमुना`, `घर भाडा सम्झौता पत्र pdf`, `कोठा भाडा सम्झौता पत्र नमुना`, `जग्गा भाडा सम्झौता पत्र नमुना word`
- `अख्तियारनामा`, `रोजगार सम्झौता`, `रोजगार सम्झौता पत्र`
- `श्रम अडिट`, `श्रम अडिट फारम`, `श्रम अडिट प्रतिवेदन`, `श्रम अडिट मापदण्ड २०७५`
- `ट्रेडमार्क दर्ता` returned a completion; `अदालती फारिसी` / `घोषणा पत्र ढाँचा` returned none on the query date.

**Landing pages:**
`/service/rent-agreement`, `/service/power-of-attorney`, `/service/employment-contract`, `/service/labour-audit`, `/service/ghoshana-patra`, `/service/nibedan`, `/service/court-plaint`, `/service/board-minute`, `/service/prati-lipi`, `/service/business-agreements`, `/service/joint-venture`, `/service/empowerment-contract`

**Content angles:** sample structure explanations, required parties/fields, stamp/notary/registration notes where applicable, downloadable-format guidance, and related-document checklists. Do not present templates as legal advice or guarantee court acceptance.

---

### E. IP, foreign investment & specialist corporate work

Observed English suggestions:

- `trademark registration nepal`, `trademark registry nepal`, `register trademark nepal`, `trademark registration in nepal 2026`, `trademark registration process in nepal`, `trademark registration form in nepal`, `trademark registration fee in nepal`, `trademark registration office in nepal`, `foreign trademark registration in nepal`, `documents required for trademark registration in nepal`
- `foreign investment company in nepal`, `foreign companies in nepal`, `companies in nepal`
- `industry registration nepal`, `industry registration process in nepal`
- `sole proprietorship registration nepal`, `what is sole proprietorship registration`, `sole proprietorship registration fee`

**Landing pages:**
`/service/trademark`, `/service/foreign-investment`, `/service/foreign-company-branch-liaison`, `/service/joint-venture`, `/service/fdi-project-proposal-nepal`, `/service/industry-registration`, `/service/business-registration`

**Content angles:** process and document checklists for trademark, FDI approval/project proposal, joint venture and branch/liaison registration; distinguish platform document preparation from government approval.

---

### F. Nepali-language / bilingual queries

Observed Nepali completions show demand for:

- format/template intent: `ढाँचा`, `नमुना`, `pdf`, `word`
- process intent: `कसरी गर्ने`, `प्रक्रिया`
- office/legal intent: `कार्यालय`, `ऐन`, `दर्ता प्रमाणपत्र`, `शुल्क`
- document names: `अख्तियारनामा`, `घोषणा पत्र`, `निवेदन`, `भाडा सम्झौता`, `रोजगार सम्झौता`, `श्रम अडिट प्रतिवेदन`

**Implementation:** every public page has an `en-NP` canonical URL and a server-rendered `ne-NP` variant at `?lang=ne`, with reciprocal `hreflang` annotations and `x-default`. Nepali headings/descriptions use the observed vocabulary rather than literal English transliteration.

---

## 2. Service-to-keyword content map

| Service URL | Primary intent keyword | Supporting observed queries | Page focus |
|---|---|---|---|
| `/service/company-registration` | company registration Nepal | company registration process nepal; moa and aoa in nepal; कम्पनी दर्ता प्रक्रिया | MOA/AOA + OCR/CAMIS incorporation pack |
| `/service/company-registration-application` | company registration application Nepal | company registration in nepal online; company registration office nepal | OCR application letter and filing pack |
| `/service/initial-info-share` | company incorporation share allotment | company registration process nepal | Initial information, share distribution and minutes |
| `/service/name-change` | company name change Nepal | company name change process in nepal; कम्पनीको नाम परिवर्तन | Resolution, amended MOA/AOA and OCR filing |
| `/service/address-change` | registered address change company Nepal | company registration office nepal; दर्ता ठेगाना परिवर्तन | Address-change pack and supporting proof |
| `/service/capital-change` | share capital increase Nepal | company amendment nepal; पुँजी वृद्धि | Capital increase decision and amended clauses |
| `/service/share-transfer` | share transfer Nepal | share transfer process in nepal; शेयर हस्तान्तरण | Transfer deed, board approval and register update |
| `/service/director-change` | company director change Nepal | निर्देशक नियुक्ति / हटाइ | Appointment/removal consent, resolution and forms |
| `/service/company-amendment` | MOA AOA amendment Nepal | company amendment nepal; कम्पनी ऐन २०६३ संशोधन | Clause amendment pack |
| `/service/company-cancellation` | company registration cancellation Nepal | कम्पनी दर्ता खारेजी | Cancellation application and decisions |
| `/service/liquidation` | company liquidation Nepal | company liquidation process in nepal; कम्पनी खारेजी | Liquidation/deregistration checklist |
| `/service/prati-lipi` | certified copy company Nepal | प्रतिलिपि कम्पनी | Certified copy application (प्रतिलिपि) |
| `/service/nibedan` | application format Nepal | nibedan format nepali; निवेदन ढाँचा | General application (निवेदन) builder |
| `/service/ghoshana-patra` | declaration format Nepal | ghoshna patra in nepali; घोषणा पत्र ढाँचा | Declaration/affidavit builder |
| `/service/board-minute` | board meeting minute Nepal | board meeting minute format nepal | Board/AGM minutes |
| `/service/pan-vat` | PAN VAT registration Nepal | pan and vat registration in nepal; vat registration process in nepal | PAN/VAT registration pack |
| `/service/tax-return` | income tax return Nepal | annual tax return nepal; income tax return filing nepal | Annual return pack |
| `/service/trademark` | trademark registration Nepal | trademark registration process in nepal; ट्रेडमार्क दर्ता | Trademark application pack |
| `/service/court-plaint` | court plaint Nepal | अदालती फारिसी | Plaint/vakaspatra drafting |
| `/service/power-of-attorney` | power of attorney Nepal | power of attorney nepali format; अख्तियारनामा | General/special power of attorney |
| `/service/rent-agreement` | house rent agreement Nepal | rent agreement nepali format; भाडा सम्झौता | Rent/lease agreement |
| `/service/employment-contract` | employment contract Nepal | employment contract sample nepal pdf; रोजगार सम्झौता | Employment contract |
| `/service/labour-audit` | labour audit Nepal | labour audit format nepal; श्रम अडिट प्रतिवेदन | Labour audit report |
| `/service/business-registration` | sole proprietorship registration Nepal | business registration nepal | Business/sole proprietorship registration |
| `/service/industry-registration` | industry registration Nepal | industry registration process in nepal | Industry registration certificate |
| `/service/foreign-investment` | foreign investment company Nepal | foreign investment company in nepal | FDI company documents |
| `/service/joint-venture` | joint venture agreement Nepal | foreign investment company in nepal | JV agreement |
| `/service/business-agreements` | business agreement Nepal | supply/distribution/franchise agreements | Business agreements |
| `/service/company-merger` | company merger Nepal | company liquidation process in nepal | Merger documents |
| `/service/foreign-company-branch-liaison` | foreign company branch registration Nepal | foreign companies in nepal | Branch/liaison registration |
| `/service/public-company-moa-aoa` | public company MOA AOA Nepal | moa aoa format nepal | Public company incorporation documents |
| `/service/fdi-project-proposal-nepal` | FDI project proposal Nepal | foreign investment company in nepal | FDI project proposal |
| `/service/business-agreements` / `/service/empowerment-contract` | contract drafting Nepal | employment contract nepal; business agreement | Contract documents |

*Every active service page targets its own exact service topic; related links use descriptive anchors from the same cluster rather than generic "click here" links.*

---

## 3. Location and entity qualifiers

Observed/available qualifiers from the research date include:

- Country/locality: `Nepal`, `नेपाल`, `Kathmandu`, `Pokhara` (location pages are **not** auto-generated; location modifiers belong in natural copy only where the platform actually serves users across Nepal).
- Offices/institutions: `OCR`, `CAMIS`, `IRD`, `Office of the Company Registrar`, `Department of Industry`, `ward office`, `district court`.
- Language: `in Nepali`, `in nepali format`, `नेपालीमा`, `ढाँचा`, `नमुना`.

No city landing-page farm or thin tag pages were created.

---

## 4. Question / long-tail themes to cover in service FAQs

Observed or directly implied by real suggestions:

1. *How do I register a company in Nepal / what is the process?*
2. *What is MOA and AOA in Nepal / MOA AOA format?*
3. *How can I check or search company registration in Nepal?*
4. *What does company name change / share transfer / director change require?*
5. *What is the difference between PAN and VAT in Nepal / VAT registration requirements?*
6. *How is income tax return filing done in Nepal / what is an annual tax return?*
7. *What documents are required for trademark registration in Nepal?*
8. *What is the format of a house rent agreement / power of attorney / employment contract in Nepali?*
9. *What is labour audit format / श्रम अडिट फारम?*
10. *How do I write a nibedan / application in Nepali?*

These themes are answered on the matching service pages from the platform's own service content; no auto-published thin articles or invented FAQ facts were added.

---

## 5. Content production rules

- One indexable canonical URL per service (`/service/<slug>`), with unique title, meta description, H1, purpose, eligibility, requirements, steps, FAQs, related links and JSON-LD.
- Nepali variant at `?lang=ne` is server-rendered and self-canonical, with reciprocal `en-NP` / `ne-NP` / `x-default` hreflang.
- Do not mass-generate city pages, tag archives or thin blog posts.
- Do not publish fabricated reviews, ratings, prices, legal guarantees or office processing times; update facts only from verified product/API data.
- Sitemap includes only canonical content URLs; never hash URLs, auth/private screens, previews or `?lang=` duplicates as separate `<loc>` entries.
