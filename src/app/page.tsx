import SiteApp from "@/components/site-app";

/* eKagajSetu — public landing page (hash-routed SPA, client-rendered
   like the original Vite app; shared with /service/[slug] and
   /page/[slug] so sitemap paths work without a redirect). */
export default function Home() {
  return <SiteApp />;
}
