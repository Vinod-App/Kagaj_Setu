import type { Metadata } from "next";
import SiteApp from "@/components/site-app";

interface Props {
  params: Promise<{ slug: string }>;
}

const PAGE_TITLES: Record<string, { title: string; description: string }> = {
  about: {
    title: "About us",
    description:
      "eKagajSetu is a Nepal-based bilingual document automation platform by B. and L. Corporate House Pvt. Ltd., Kathmandu.",
  },
  blog: {
    title: "Blog",
    description: "Guides and updates on Nepali government and legal documentation from eKagajSetu.",
  },
  careers: {
    title: "Careers",
    description: "Build Nepal's legal-tech future with the eKagajSetu team.",
  },
  partners: {
    title: "Partner advocates",
    description: "The eKagajSetu Partner Advocates Programme for Nepali legal professionals.",
  },
  press: {
    title: "Press kit",
    description: "eKagajSetu brand facts, boilerplate and media contact information.",
  },
  terms: {
    title: "Terms of service",
    description: "Terms of Service for using eKagajSetu documents and services.",
  },
  privacy: {
    title: "Privacy policy",
    description: "How eKagajSetu collects, uses and protects your information.",
  },
  refund: {
    title: "Refund policy",
    description: "Refund policy for eKagajSetu plans and paid services.",
  },
  data: {
    title: "Data residency (Nepal)",
    description: "Where eKagajSetu stores your data and our Nepal data-residency commitment.",
  },
  support: {
    title: "Support",
    description: "Contact the eKagajSetu help desk for product, billing and legal-policy support.",
  },
  "citizen-charter": {
    title: "Citizen Charter",
    description: "eKagajSetu Citizen Charter — our service commitments and standards.",
  },
  faq: {
    title: "Frequently Asked Questions",
    description: "Answers to common questions about eKagajSetu documents, pricing and accounts.",
  },
};

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const known = PAGE_TITLES[slug];
  const title = known?.title ?? titleFromSlug(slug);
  const description =
    known?.description ?? `${title} — information and policies from eKagajSetu.`;
  const path = `/page/${slug}`;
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

/* Real path alias for the hash route /#/page/:slug. */
export default function CmsPage() {
  return <SiteApp />;
}
