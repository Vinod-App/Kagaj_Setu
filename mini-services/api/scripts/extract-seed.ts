/* ── One-shot seed extractor ─────────────────────────────────────
   Imports the approved frontend content dictionary (TypeScript,
   read-only reference) and writes src/db/seed-data.json so the API
   returns data in the exact same shapes the frontend expects.

   Usage:  bun run seed:extract        (from mini-services/api)
   Override the source with DATA_TS_PATH=/path/to/data.ts if needed.
   ─────────────────────────────────────────────────────────────── */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DATA_TS_PATH = process.env.DATA_TS_PATH ?? '/home/z/my-project/upload/ekagajsetu-audit/src/lib/data.ts';
const OUT_PATH = join(import.meta.dir, '..', 'src', 'db', 'seed-data.json');

interface Bi {
  en: string;
  ne: string;
}

interface DataModule {
  OFFICES: { name: Bi; short: string; icon: string; note: Bi }[];
  CATEGORIES: { id: string; label: Bi; icon: string }[];
  SERVICES: {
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
  }[];
  PLANS: unknown[];
  POSTS: unknown[];
  CHARTER: unknown[];
  FAQS: { q: Bi; a: Bi }[];
  MODULES: string[];
  PERMS: string[];
}

async function main(): Promise<void> {
  const mod = (await import(DATA_TS_PATH)) as unknown as DataModule;

  const payload = {
    offices: mod.OFFICES,
    // 'all' is a frontend pseudo-category — never a database row.
    categories: mod.CATEGORIES.filter((c) => c.id !== 'all'),
    services: mod.SERVICES,
    plans: mod.PLANS,
    posts: mod.POSTS,
    charter: mod.CHARTER,
    faqs: mod.FAQS,
    modules: mod.MODULES,
    perms: mod.PERMS
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  console.log(
    JSON.stringify(
      {
        message: 'seed-data.json written',
        path: OUT_PATH,
        source: DATA_TS_PATH,
        counts: {
          offices: payload.offices.length,
          categories: payload.categories.length,
          services: payload.services.length,
          plans: payload.plans.length,
          posts: payload.posts.length,
          charter: payload.charter.length,
          faqs: payload.faqs.length,
          modules: payload.modules.length,
          perms: payload.perms.length
        }
      },
      null,
      2
    )
  );
}

await main();
