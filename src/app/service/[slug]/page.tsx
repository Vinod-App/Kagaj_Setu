import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteApp from "@/components/site-app";
import { SeoServicePage, JsonLd } from "@/components/seo/public-pages";
import { getServiceSeo } from "@/lib/seo/catalog";
import { serviceGraph } from "@/lib/seo/schema";
import {
  buildPageMetadata,
  canonicalFor,
  langFromParam,
  NOT_FOUND_METADATA,
  type SeoLang,
} from "@/lib/seo/metadata";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ lang?: string | string[] }>;
}

async function getLang(searchParams: Props["searchParams"]): Promise<SeoLang> {
  const params = searchParams ? await searchParams : {};
  return langFromParam(Array.isArray(params.lang) ? params.lang[0] : params.lang);
}

function pickTitle(
  svc: NonNullable<Awaited<ReturnType<typeof getServiceSeo>>>,
  lang: SeoLang,
): string {
  const primary = lang === "ne" ? svc.title.ne || svc.title.en : svc.title.en || svc.title.ne;
  return primary;
}

function pickDescription(
  svc: NonNullable<Awaited<ReturnType<typeof getServiceSeo>>>,
  lang: SeoLang,
): string {
  const primary = lang === "ne" ? svc.desc.ne || svc.desc.en : svc.desc.en || svc.desc.ne;
  return primary;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const lang = await getLang(searchParams);
  const service = await getServiceSeo(slug);
  if (!service) return NOT_FOUND_METADATA;
  return buildPageMetadata({
    title: pickTitle(service, lang),
    description: pickDescription(service, lang),
    path: `/service/${service.slug}`,
    lang,
  });
}

/* Real clean-path landing page for every public service. The full
 * interactive SPA hydrates over the server-rendered content and the
 * original hash route /#/service/:slug remains supported. */
export default async function ServicePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const lang = await getLang(searchParams);
  const service = await getServiceSeo(slug);
  if (!service) notFound();
  const canonical = canonicalFor(`/service/${service.slug}`, lang);
  return (
    <>
      <SiteApp fallback={<SeoServicePage service={service} lang={lang} />} />
      <JsonLd data={serviceGraph(service, canonical, lang)} />
    </>
  );
}
