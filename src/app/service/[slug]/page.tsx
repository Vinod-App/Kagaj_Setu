import type { Metadata } from "next";
import SiteApp from "@/components/site-app";
import { SERVICES } from "@/arena/lib/data";

interface Props {
  params: Promise<{ slug: string }>;
}

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const service = SERVICES.find((s) => s.slug === slug);
  const title = service?.title.en ?? titleFromSlug(slug);
  const description =
    service?.desc.en ??
    `Prepare the ${title} document in official Nepali format with eKagajSetu.`;
  const path = `/service/${slug}`;
  return {
    title: `${title} — eKagajSetu`,
    description,
    alternates: {
      canonical: path,
      languages: {
        "en-NP": path,
        "ne-NP": `${path}?lang=ne`,
      },
    },
  };
}

/* Real path alias for the hash route /#/service/:slug. */
export default function ServicePage() {
  return <SiteApp />;
}
