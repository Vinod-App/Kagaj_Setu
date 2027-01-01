import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteApp from "@/components/site-app";
import { SeoCmsPageView, JsonLd } from "@/components/seo/public-pages";
import { getCmsPageSeo, PAGE_META } from "@/lib/seo/catalog";
import { cmsPageGraph } from "@/lib/seo/schema";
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
  searchParams?: Promise<{ lang?: string | string[]; preview?: string | string[] }>;
}

async function getParams(searchParams: Props["searchParams"]): Promise<{
  lang: SeoLang;
  preview: boolean;
}> {
  const params = searchParams ? await searchParams : {};
  const rawLang = Array.isArray(params.lang) ? params.lang[0] : params.lang;
  const rawPreview = Array.isArray(params.preview) ? params.preview[0] : params.preview;
  return { lang: langFromParam(rawLang), preview: rawPreview === "1" };
}

function pageTitle(
  page: NonNullable<Awaited<ReturnType<typeof getCmsPageSeo>>>,
  lang: SeoLang,
): string {
  if (lang === "ne") return page.title.ne || page.title.en || "eKagajSetu";
  return page.seoTitle || page.title.en || page.title.ne || "eKagajSetu";
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { lang, preview } = await getParams(searchParams);
  if (preview) return { title: "Draft preview · eKagajSetu", robots: { index: false, follow: false } };
  const page = await getCmsPageSeo(slug);
  if (!page) return NOT_FOUND_METADATA;
  const fallbackDesc = PAGE_META[page.slug]?.description ?? `${page.title.en} — eKagajSetu`;
  const description = page.seoDescription || fallbackDesc;
  return buildPageMetadata({
    title: pageTitle(page, lang),
    description,
    path: `/page/${page.slug}`,
    lang,
  });
}

/* Real clean-path page for published CMS content (About, Terms, FAQ,
 * Blog, ...). Admin draft previews (?preview=1) render the SPA only
 * and remain noindex. */
export default async function CmsPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { lang, preview } = await getParams(searchParams);
  if (preview) return <SiteApp />;
  const page = await getCmsPageSeo(slug);
  if (!page) notFound();
  const canonical = canonicalFor(`/page/${page.slug}`, lang);
  return (
    <>
      <SiteApp fallback={<SeoCmsPageView page={page} lang={lang} />} />
      <JsonLd data={cmsPageGraph(page, canonical, lang)} />
    </>
  );
}
