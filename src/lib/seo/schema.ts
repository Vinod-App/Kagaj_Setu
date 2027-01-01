/* Truthful structured data (schema.org JSON-LD) builders.
 * Only facts present in the product/data are emitted — no invented
 * ratings, reviews, addresses or claims.
 */
import { FAQS } from "@/arena/lib/data";
import { SITE_NAME, SITE_URL, type SeoCmsPage, type SeoService } from "./catalog";

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const SITE_TITLE =
  "eKagajSetu — Nepal Government & Legal Document Platform";
export const SITE_DESCRIPTION =
  "eKagajSetu (कागज सेतु) is Nepal's bilingual platform for government and legal documents. Learn official processes, generate company registration, MOA/AOA, applications, declarations and court papers in statutory Nepali formats with Bikram Sambat dates, then export PDF/DOCX for OCR, IRD, courts and ward offices.";

export function organizationWebsiteGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: SITE_NAME,
        alternateName: ["कागज सेतु", "KagajSetu", "eKagaj Setu"],
        url: SITE_URL,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/apple-touch-icon.png`,
          width: 180,
          height: 180,
        },
        image: `${SITE_URL}/og-image.png`,
        description:
          "eKagajSetu is a Nepali/English SaaS that helps individuals, companies, lawyers and professionals prepare government and legal documents in official Nepali formats.",
        areaServed: { "@type": "Country", name: "Nepal" },
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: SITE_NAME,
        alternateName: ["कागज सेतु", "KagajSetu"],
        description: SITE_DESCRIPTION,
        inLanguage: ["en-NP", "ne-NP"],
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

export function homeGraph() {
  const pageUrl = `${SITE_URL}/`;
  const appId = `${SITE_URL}/#software`;
  const serviceId = `${SITE_URL}/#service`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: SITE_TITLE,
        description: SITE_DESCRIPTION,
        isPartOf: { "@id": WEBSITE_ID },
        about: [{ "@id": ORG_ID }, { "@id": serviceId }],
        inLanguage: ["en-NP", "ne-NP"],
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: `${SITE_URL}/og-image.png`,
          width: 1200,
          height: 630,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: pageUrl },
        ],
      },
      {
        "@type": "SoftwareApplication",
        "@id": appId,
        name: SITE_NAME,
        alternateName: ["कागज सेतु", "KagajSetu"],
        url: SITE_URL,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any modern web browser",
        description:
          "Bilingual web application for drafting Nepal government and legal documents with statutory Nepali formats, Bikram Sambat dates and PDF/DOCX export.",
        inLanguage: ["en-NP", "ne-NP"],
        publisher: { "@id": ORG_ID },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "NPR",
          description:
            "A free plan is available with one free document every day; paid plans cover additional documents and features.",
          url: SITE_URL,
        },
        featureList: [
          "Government process guides in Nepali and English",
          "Statutory document drafts with Bikram Sambat dates",
          "PDF and DOCX export",
          "Document numbering per office",
          "Secure account with optional two-factor authentication",
        ],
      },
      {
        "@type": "Service",
        "@id": serviceId,
        name: "Nepal government and legal document preparation",
        serviceType: "Government and legal document drafting platform",
        provider: { "@id": ORG_ID },
        areaServed: { "@type": "Country", name: "Nepal" },
        description:
          "Online preparation of applications, company registration documents (MOA/AOA), name and address changes, certified copies, declarations and court documents for submission to Nepali government offices, courts, OCR, IRD and ward offices.",
        url: SITE_URL,
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        mainEntity: FAQS.map((f) => ({
          "@type": "Question",
          name: f.q.en,
          acceptedAnswer: { "@type": "Answer", text: f.a.en },
        })),
      },
    ],
  };
}

export function serviceGraph(svc: SeoService, canonicalUrl: string, lang: "en" | "ne") {
  const name = lang === "ne" ? svc.title.ne || svc.title.en : svc.title.en || svc.title.ne;
  const description = lang === "ne" ? svc.desc.ne || svc.desc.en : svc.desc.en || svc.desc.ne;
  const serviceId = `${canonicalUrl}#service`;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebPage",
      "@id": `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name,
      description,
      isPartOf: { "@id": WEBSITE_ID },
      about: { "@id": serviceId },
      inLanguage: lang === "ne" ? "ne-NP" : "en-NP",
      breadcrumb: { "@id": `${canonicalUrl}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name, item: canonicalUrl },
      ],
    },
    {
      "@type": "Service",
      "@id": serviceId,
      name,
      description,
      serviceType: svc.office,
      provider: { "@id": ORG_ID },
      areaServed: { "@type": "Country", name: "Nepal" },
      url: canonicalUrl,
      offers: {
        "@type": "Offer",
        price: String(svc.free ? 0 : svc.price),
        priceCurrency: "NPR",
        url: canonicalUrl,
      },
    },
  ];
  if (svc.faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#faq`,
      mainEntity: svc.faq.map((f) => ({
        "@type": "Question",
        name: lang === "ne" ? f.q.ne || f.q.en : f.q.en || f.q.ne,
        acceptedAnswer: {
          "@type": "Answer",
          text: lang === "ne" ? f.a.ne || f.a.en : f.a.en || f.a.ne,
        },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

interface CmsFaq {
  q: { en: string; ne: string };
  a: { en: string; ne: string };
}

function readCmsFaq(data: unknown): CmsFaq | null {
  if (!data || typeof data !== "object") return null;
  const o = data as { q?: unknown; a?: unknown };
  const readBi = (v: unknown): { en: string; ne: string } | null => {
    if (!v || typeof v !== "object") return null;
    const b = v as { en?: unknown; ne?: unknown };
    if (typeof b.en !== "string" && typeof b.ne !== "string") return null;
    return {
      en: typeof b.en === "string" ? b.en : "",
      ne: typeof b.ne === "string" ? b.ne : "",
    };
  };
  const q = readBi(o.q);
  const a = readBi(o.a);
  if (!q || !a || (!q.en && !q.ne) || (!a.en && !a.ne)) return null;
  return { q, a };
}

export function cmsPageGraph(page: SeoCmsPage, canonicalUrl: string, lang: "en" | "ne") {
  const name = lang === "ne" ? page.title.ne || page.title.en : page.title.en || page.title.ne;
  const description = page.seoDescription ?? `${name} — eKagajSetu`;
  const type =
    page.schemaType && /^[A-Za-z]+Page$/.test(page.schemaType) ? page.schemaType : "WebPage";
  const faqs = page.sections
    .map((s) => readCmsFaq(s.data))
    .filter((f): f is CmsFaq => Boolean(f));

  const graph: Record<string, unknown>[] = [
    {
      "@type": type,
      "@id": `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name,
      description,
      isPartOf: { "@id": WEBSITE_ID },
      about: { "@id": ORG_ID },
      inLanguage: lang === "ne" ? "ne-NP" : "en-NP",
      breadcrumb: { "@id": `${canonicalUrl}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name, item: canonicalUrl },
      ],
    },
  ];

  if (faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#faq`,
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: lang === "ne" ? f.q.ne || f.q.en : f.q.en || f.q.ne,
        acceptedAnswer: {
          "@type": "Answer",
          text: lang === "ne" ? f.a.ne || f.a.en : f.a.en || f.a.ne,
        },
      })),
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}
