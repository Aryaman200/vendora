/**
 * Builds a 10–20k product demo catalogue from the public "Amazon Reviews 2023" dataset
 * (McAuley Lab, UCSD; https://amazon-reviews-2023.github.io, research use).
 *
 *   npm run catalog:import                  # ~3,500 products per department
 *   npm run catalog:import -- --per=2000
 *
 * The category files are 0.2–18 GB, so this STREAMS each file from Hugging Face and stops as soon
 * as it has enough good products (or after --cap MB), keeping only the fields the seed needs.
 * Writes prisma/data/amazon-dataset.json. Prices in the dataset are USD; they are converted to INR
 * at a fixed demo rate and rounded to shelf prices. Not for commercial use: swap in the client's
 * own catalogue before launch.
 */
import { createWriteStream, mkdirSync } from "node:fs";
import path from "node:path";

const arg = (name: string, fallback: number) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const PER = arg("per", 3500);
const CAP_MB = arg("cap", 400);
const USD_INR = 83;
const BASE = "https://huggingface.co/datasets/McAuley-Lab/Amazon-Reviews-2023/resolve/main/raw/meta_categories";
const OUT = path.join(process.cwd(), "prisma", "data", "amazon-dataset.json");

type Raw = {
  main_category: string | null; title: string; average_rating: number; rating_number: number;
  features: string[]; description: string[]; price: number | string | null;
  images: { large: string; hi_res: string | null; variant: string }[]; store: string | null;
  categories: string[]; details: Record<string, unknown>; parent_asin: string;
};
export type DatasetItem = {
  asin: string; category: string; subcategory: string | null; path: string[]; title: string; brand: string | null;
  priceCents: number; rating: number; ratingCount: number; imageUrl: string; gallery: string[];
  highlights: string[]; description: string;
};

/** Which storefront department a record belongs to (null = skip). */
type Source = { file: string; cats: string[]; route: (r: Raw) => { category: string; subcategory: string | null } | null };
const SOURCES: Source[] = [
  {
    file: "meta_Electronics.jsonl",
    cats: ["Electronics", "Computers & Accessories"],
    route: (r) => {
      const [, c1, c2] = r.categories;
      if (!c1) return null;
      if (c1 === "Computers & Accessories") return { category: "Computers & Accessories", subcategory: c2 ?? null };
      return { category: "Electronics", subcategory: c1 };
    },
  },
  { file: "meta_Home_and_Kitchen.jsonl", cats: ["Home & Kitchen"], route: (r) => (r.categories[1] ? { category: "Home & Kitchen", subcategory: r.categories[1] } : null) },
  { file: "meta_Beauty_and_Personal_Care.jsonl", cats: ["Beauty"], route: (r) => (r.categories[1] ? { category: "Beauty", subcategory: r.categories[1] } : null) },
  {
    file: "meta_Clothing_Shoes_and_Jewelry.jsonl",
    cats: ["Clothing & Accessories"],
    route: (r) => {
      const [, who, kind] = r.categories;
      if (!who || !kind) return null;
      return { category: "Clothing & Accessories", subcategory: `${who} · ${kind}` };
    },
  },
];

/** $19.99 → ₹1,659 → shelf price ₹1,649 (ends in 9, like most Indian retail prices). */
function toInrCents(usd: number) {
  const inr = usd * USD_INR;
  const shelf = inr < 100 ? Math.ceil(inr / 10) * 10 - 1 : inr < 1000 ? Math.round(inr / 10) * 10 - 1 : Math.round(inr / 50) * 50 - 1;
  return Math.max(49, shelf) * 100;
}
const clean = (s: string) => s.replace(/\s+/g, " ").replace(/<[^>]+>/g, "").trim();

function accept(r: Raw): boolean {
  const price = typeof r.price === "number" ? r.price : Number(r.price);
  return (
    !!r.parent_asin && Number.isFinite(price) && price >= 1 && price <= 1500 &&
    r.rating_number >= 15 && r.average_rating >= 2.5 &&
    r.title?.length >= 12 && r.title.length <= 220 &&
    r.images?.some((i) => i.variant === "MAIN" && (i.hi_res || i.large))
  );
}

function toItem(r: Raw, dept: { category: string; subcategory: string | null }): DatasetItem {
  const main = r.images.find((i) => i.variant === "MAIN")!;
  const brandDetail = typeof r.details?.Brand === "string" ? (r.details.Brand as string) : null;
  const highlights = r.features.map(clean).filter((f) => f.length > 8 && f.length < 400 && !/^(UPC|Weight):/i.test(f)).slice(0, 6);
  const description = clean(r.description.join(" ")).slice(0, 2000) || highlights.join(" ") || clean(r.title);
  return {
    asin: r.parent_asin, category: dept.category, subcategory: dept.subcategory?.slice(0, 60) ?? null, path: r.categories.slice(1, 4),
    title: clean(r.title), brand: (brandDetail ?? r.store)?.slice(0, 60) || null,
    priceCents: toInrCents(Number(r.price)), rating: r.average_rating, ratingCount: r.rating_number,
    imageUrl: main.hi_res ?? main.large,
    gallery: r.images.filter((i) => i !== main).map((i) => i.hi_res ?? i.large).filter(Boolean).slice(0, 5),
    highlights, description,
  };
}

async function streamSource(src: Source, counts: Map<string, number>, out: DatasetItem[], seen: Set<string>) {
  const res = await fetch(`${BASE}/${src.file}`, { redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`${src.file}: HTTP ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let bytes = 0;
  let lines = 0;
  const wanted = (cat: string) => (counts.get(cat) ?? 0) < PER;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        lines++;
        let r: Raw;
        try { r = JSON.parse(line); } catch { continue; }
        if (!accept(r) || seen.has(r.parent_asin)) continue;
        const dept = src.route(r);
        if (!dept || !wanted(dept.category)) continue;
        seen.add(r.parent_asin);
        out.push(toItem(r, dept));
        counts.set(dept.category, (counts.get(dept.category) ?? 0) + 1);
      }
      const satisfied = src.cats.every((c) => !wanted(c));
      if (satisfied || bytes > CAP_MB * 1e6) break;
      if (lines % 20000 < 50) process.stdout.write(`\r${src.file}: ${(bytes / 1e6).toFixed(0)} MB read, ${out.length} kept   `);
    }
  } finally {
    await reader.cancel().catch(() => {}); // stop downloading the rest of the file
  }
  console.log(`\n${src.file}: read ${(bytes / 1e6).toFixed(0)} MB / ${lines} records`);
}
(async () => {
  const counts = new Map<string, number>();
  const items: DatasetItem[] = [];
  const seen = new Set<string>();
  for (const src of SOURCES) await streamSource(src, counts, items, seen);
  mkdirSync(path.dirname(OUT), { recursive: true });
  const ws = createWriteStream(OUT);
  ws.write(JSON.stringify({ source: "Amazon Reviews 2023 (McAuley Lab, UCSD) — research use", usdInr: USD_INR, importedAt: new Date().toISOString(), items }));
  ws.end();
  console.log(`Wrote ${items.length} products: ${[...counts].map(([c, n]) => `${c} ${n}`).join(", ")}`);
})();
