/* Public-portal display helpers.
   The support mobile number is kept in the database/settings for the
   user and admin dashboards, but must not be shown on public pages. */

const PHONE_RE = /(?:\+?\s*(?:977|९७७)[\s\-]*)?(?:9863|९८६३)[\s\-]*(?:194761|१९४७६१)/g;

/** Remove the support mobile number (English/Nepali digits, with or
 *  without +977) from text rendered on the public portal. */
export function hidePublicPhone(text: string): string {
  if (!text || !/9863|९८६३/.test(text)) return text;
  const lines = text
    .replace(PHONE_RE, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").replace(/\s+([.,;:!?।])/g, "$1").trimEnd())
    .filter((line) => !/^\s*(?:[•\-*]\s*)?(?:Phone|फोन|Tel|Mobile|मोबाइल)\s*[:：]/i.test(line));
  return lines
    .join("\n")
    .replace(/You can also call\s+during/gi, "You can also contact us during")
    .replace(/\s+मा\s+मा पनि/g, " मा पनि")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
