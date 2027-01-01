import type { Metadata } from "next";
import SiteApp from "@/components/site-app";
import { SeoHome, JsonLd } from "@/components/seo/public-pages";
import { getAllServicesSeo } from "@/lib/seo/catalog";
import { homeGraph } from "@/lib/seo/schema";
import { buildPageMetadata, langFromParam, type SeoLang } from "@/lib/seo/metadata";

export const dynamic = "force-dynamic";

interface Props {
  searchParams?: Promise<{ lang?: string | string[] }>;
}

async function getLang(searchParams: Props["searchParams"]): Promise<SeoLang> {
  const params = searchParams ? await searchParams : {};
  return langFromParam(Array.isArray(params.lang) ? params.lang[0] : params.lang);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const lang = await getLang(searchParams);
  const title =
    lang === "ne"
      ? "eKagajSetu — नेपालका सरकारी तथा कानुनी कागजात मञ्च"
      : "eKagajSetu — Nepal Government & Legal Document Platform";
  const description =
    lang === "ne"
      ? "eKagajSetu (कागज सेतु) नेपालको द्विभाषी मञ्च हो — सरकारी प्रक्रिया सिक्नुहोस्, प्रवन्धपत्र/नियमावली, निवेदन, घोषणापत्र, अदालती कागजात र कर फाइल आधिकारिक नेपाली ढाँचामा, वि.सं. मितिसहित तयार गरी PDF/DOCX मा निर्यात गर्नुहोस्।"
      : "eKagajSetu (कागज सेतु) is Nepal's bilingual platform for government and legal documents. Learn official processes, generate company registration, MOA/AOA, applications, declarations and court papers in statutory Nepali formats with Bikram Sambat dates, then export PDF/DOCX for OCR, IRD, courts and ward offices.";
  return buildPageMetadata({ title, description, path: "/", lang });
}

export default async function Home({ searchParams }: Props) {
  const lang = await getLang(searchParams);
  const services = await getAllServicesSeo();
  return (
    <>
      <SiteApp fallback={<SeoHome services={services} lang={lang} />} />
      <JsonLd data={homeGraph()} />
    </>
  );
}
