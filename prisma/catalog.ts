/** Turns scraped best-seller rows into catalogue fields (brand, highlights, description). */
export type RawItem = {
  asin: string; rank: number; category: string; categorySlug: string; title: string;
  priceCents: number | null; rating: number | null; ratingCount: number | null; imageUrl: string;
  brand?: string | null; mrpCents?: number | null; bullets?: string[];
};

const GENERIC = new Set(["the", "new", "original", "premium", "men's", "women's", "mens", "womens", "kids", "unisex", "pack", "set", "combo"]);

/** Amazon titles lead with the brand: take the first word that isn't a generic qualifier. */
export function brandFromTitle(title: string) {
  const words = title.split(/\s+/);
  const w = words.find((x) => !GENERIC.has(x.toLowerCase())) ?? words[0] ?? "";
  const clean = w.replace(/[^\p{L}\p{N}&'.-]/gu, "");
  if (!clean || /^\d/.test(clean)) return null;
  return clean.length <= 3 && clean === clean.toUpperCase() ? clean : clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Splits the long-tail of a marketplace title ("X | 7000mAh | 45W charging") into readable highlights. */
export function highlightsFromTitle(title: string) {
  // Only split on strong separators; commas inside specs ("Xiaomi, Motorola") are not separate points.
  const parts = title.split(/\s[|｜]\s|\s[-–]\s/).map((p) => p.trim()).filter((p) => p.length >= 12);
  return parts.slice(1, 7).map((p) => p.charAt(0).toUpperCase() + p.slice(1));
}

export function shortTitle(title: string) {
  const parts = title.split(/\s[|｜]\s|\s[-–—]\s/).map((p) => p.trim()).filter(Boolean);
  // "Amazon Brand - Solimo Steel Bottle": a lone brand or label is not a title, so keep the next segment too.
  let first = parts[0] ?? title;
  if (first.length < 28 && parts[1]) first = `${first} ${parts[1]}`;
  const comma = first.indexOf(", ", 45);
  if (comma > 0) first = first.slice(0, comma);
  return first.length > 100 ? first.slice(0, 97).replace(/\s+\S*$/, "") + "…" : first;
}

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 70);
