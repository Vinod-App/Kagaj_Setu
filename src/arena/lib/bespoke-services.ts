/* Shared helpers for the dedicated bespoke document generators
   (Public to Private, Private to Public, Foreign Company Branch Liaison). */

export const BESPOKE_SERVICE_SLUGS = [
  "public-to-private",
  "private-to-public",
  "foreign-company-branch-liaison",
] as const;

export type BespokeServiceSlug = (typeof BESPOKE_SERVICE_SLUGS)[number];

export const BESPOKE_SERVICE_META: Record<
  BespokeServiceSlug,
  {
    titleNe: string;
    titleEn: string;
    meta: string;
    format: string;
    defaultTitle: string;
  }
> = {
  "public-to-private": {
    titleNe: "पब्लिकबाट प्राइभेट कम्पनीमा परिणत",
    titleEn: "Public to Private Conversion",
    meta: "public-to-private · Companies Act 2063 §14 & §21",
    format: "Kalimati · .docx",
    defaultTitle: "Public to Private Conversion",
  },
  "private-to-public": {
    titleNe: "प्राइभेटबाट पब्लिक कम्पनीमा परिणत",
    titleEn: "Private to Public Conversion",
    meta: "private-to-public · Companies Act 2063 §13 & §21",
    format: "Kalimati · .docx",
    defaultTitle: "Private to Public Conversion",
  },
  "foreign-company-branch-liaison": {
    titleNe: "विदेशी कम्पनीको शाखा / सम्पर्क कार्यालय दर्ता",
    titleEn: "Foreign Company Branch Liaison",
    meta: "foreign-company-branch-liaison · Companies Act 2063 §154 & Ch. 16",
    format: "Times New Roman · .docx",
    defaultTitle: "Foreign Company Branch Liaison",
  },
};

export function isBespokeServiceSlug(slug: string | null | undefined): slug is BespokeServiceSlug {
  return !!slug && (BESPOKE_SERVICE_SLUGS as readonly string[]).includes(slug);
}

export function asText(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

export function asRecordArray(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v)
    ? v.map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    : [];
}
