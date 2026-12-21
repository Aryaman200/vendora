/**
 * Crawls amazon.in best-seller lists breadth-first through each department's subcategory tree
 * and writes a large demo catalogue to prisma/data/amazon-catalog.json.
 *
 *   npm run catalog:crawl                      # default target 15000 products
 *   npm run catalog:crawl -- --target=20000 --depth=3
 *
 * Every best-seller node lists up to 100 products (2 pages × 50, lazy-loaded). The crawl is
 * deliberately polite: one tab, randomised 2.5–5 s pauses, and it STOPS (saving its progress) the
 * moment Amazon shows a bot check. Re-run later to resume from the checkpoint; it never tries to
 * get around a check. Demo/dev data only: titles, prices and images belong to their owners.
 */
import { chromium, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const arg = (name: string, fallback: number) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const TARGET = arg("target", 15000);
const MAX_DEPTH = arg("depth", 3);
const OUT = path.join(process.cwd(), "prisma", "data", "amazon-catalog.json");
const STATE = path.join(process.cwd(), "prisma", "data", ".crawl-state.json");

/** Our five storefront departments and the amazon.in best-seller roots that feed them. */
const ROOTS = [
  { root: "computers", category: "Computers & Accessories" },
  { root: "electronics", category: "Electronics", skip: ["Computers & Accessories", "Warranties"] },
  { root: "kitchen", category: "Home & Kitchen" },
  { root: "beauty", category: "Beauty" },
  { root: "apparel", category: "Clothing & Accessories" },
] as const;

type Node = { url: string; id: string; root: string; category: string; path: string[]; depth: number };
type Item = {
  asin: string; rank: number; category: string; subcategory: string | null; path: string[];
  title: string; priceCents: number | null; rating: number | null; ratingCount: number | null; imageUrl: string;
};
type State = { queue: Node[]; visited: string[]; items: Item[]; perCategory: Record<string, number> };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (min: number, max: number) => sleep(min + Math.random() * (max - min));
const toPaise = (s?: string | null) => {
  if (!s) return null;
  const first = s.split(/[-–]/)[0]!; // price ranges: keep the lower bound
  const n = Number(first.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};
const bigImage = (url: string) => url.replace(/\._[^/]+_\.(jpg|png|webp)$/i, "._AC_SL1000_.$1");

async function isBlocked(page: Page) {
  return page.evaluate(() => !!document.querySelector("form[action*='validateCaptcha']") || /robot check|sorry/i.test(document.title));
}

async function readGrid(page: Page) {
  // The grid renders 30 items and lazy-loads the rest as you scroll.
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 2400);
    await page.waitForTimeout(350 + Math.random() * 300);
  }
  return page.$$eval("#gridItemRoot", (nodes) =>
    nodes.map((n) => ({
      asin: n.querySelector("[data-asin]")?.getAttribute("data-asin") ?? "",
      rank: Number(n.querySelector(".zg-bdg-text")?.textContent?.replace("#", "") ?? 0),
      title: (n.querySelector("[class*='line-clamp']")?.textContent ?? n.querySelector("img")?.getAttribute("alt") ?? "").trim(),
      ratingLabel: n.querySelector("a[aria-label*='out of 5 stars']")?.getAttribute("aria-label") ?? "",
      price: n.querySelector("[class*='p13n-sc-price']")?.textContent ?? n.querySelector(".a-color-price")?.textContent ?? null,
      img: n.querySelector("img")?.getAttribute("src") ?? "",
    })),
  );
}

async function visit(page: Page, node: Node, seen: Set<string>): Promise<{ items: Item[]; children: Node[] }> {
  const items: Item[] = [];
  let children: Node[] = [];
  for (const pg of [1, 2]) {
    await page.goto(`${node.url}?ie=UTF8&pg=${pg}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    if (await isBlocked(page)) throw new Error("BLOCKED");
    const ok = await page.waitForSelector("#gridItemRoot", { timeout: 15_000 }).then(() => true, () => false);
    if (!ok) break;
    for (const r of await readGrid(page)) {
      if (!r.asin || !r.title || !r.img || !r.price || seen.has(r.asin)) continue;
      const m = r.ratingLabel.match(/([\d.]+) out of 5 stars,\s*([\d,]+)/);
      const priceCents = toPaise(r.price);
      if (!priceCents) continue;
      seen.add(r.asin);
      items.push({
        asin: r.asin, rank: r.rank, category: node.category, subcategory: node.path[0] ?? null, path: node.path,
        title: r.title.replace(/\s+/g, " "), priceCents,
        rating: m ? Number(m[1]) : null, ratingCount: m ? Number(m[2]!.replace(/,/g, "")) : null, imageUrl: bigImage(r.img),
      });
    }
    if (pg === 1 && node.depth < MAX_DEPTH) {
      const links = await page.$$eval("[role='group'] a", (as) => as.map((a) => ({ name: a.textContent?.trim() ?? "", href: a.getAttribute("href") ?? "" })));
      const rootDef = ROOTS.find((r) => r.root === node.root);
      const skip: readonly string[] = rootDef && "skip" in rootDef ? rootDef.skip : [];
      children = links
        .map(({ name, href }) => ({ name, m: href.match(/\/gp\/bestsellers\/([^/]+)\/(\d+)/) }))
        .filter((l) => l.m && l.m[1] === node.root && l.m[2] !== node.id && !skip.includes(l.name))
        .map((l) => ({
          url: `https://www.amazon.in/gp/bestsellers/${node.root}/${l.m![2]}`, id: l.m![2]!, root: node.root,
          category: node.category, path: [...node.path, l.name], depth: node.depth + 1,
        }));
    }
    if (pg === 1) await jitter(1500, 3000);
  }
  return { items, children };
}

(async () => {
  mkdirSync(path.dirname(OUT), { recursive: true });
  const state: State = existsSync(STATE)
    ? JSON.parse(readFileSync(STATE, "utf8"))
    : {
        queue: ROOTS.map((r) => ({ url: `https://www.amazon.in/gp/bestsellers/${r.root}`, id: r.root, root: r.root, category: r.category, path: [], depth: 0 })),
        visited: [], items: [], perCategory: {},
      };
  const visited = new Set(state.visited);
  const seen = new Set(state.items.map((i) => i.asin));
  const perCatTarget = Math.ceil(TARGET / ROOTS.length);
  const save = () => {
    state.visited = [...visited];
    writeFileSync(STATE, JSON.stringify(state));
    writeFileSync(OUT, JSON.stringify({ source: "amazon.in best sellers (subcategory crawl)", scrapedAt: new Date().toISOString(), items: state.items }));
  };

  const browser = await chromium.launch();
  const context = await browser.newContext({ locale: "en-IN", viewport: { width: 1366, height: 900 } });
  await context.addInitScript({ content: "window.__name = (f) => f;" });
  const page = await context.newPage();
  let blocked = false;
  try {
    // Round-robin across departments so an early stop still leaves a balanced catalogue.
    while (state.items.length < TARGET && state.queue.length) {
      const counts = state.perCategory;
      const order = [...ROOTS].sort((a, b) => (counts[a.category] ?? 0) - (counts[b.category] ?? 0));
      const pick = order
        .filter((r) => (counts[r.category] ?? 0) < perCatTarget)
        .map((r) => state.queue.findIndex((n) => n.root === r.root))
        .find((i) => i >= 0) ?? state.queue.findIndex(() => true);
      const [node] = state.queue.splice(pick, 1);
      if (!node || visited.has(`${node.root}:${node.id}`)) continue;
      visited.add(`${node.root}:${node.id}`);
      try {
        const { items, children } = await visit(page, node, seen);
        state.items.push(...items);
        counts[node.category] = (counts[node.category] ?? 0) + items.length;
        state.queue.push(...children.filter((c) => !visited.has(`${c.root}:${c.id}`)));
        console.log(`${String(state.items.length).padStart(5)}  +${String(items.length).padStart(3)}  ${node.category} › ${node.path.join(" › ") || "(top)"}`);
      } catch (e) {
        if ((e as Error).message === "BLOCKED") { blocked = true; state.queue.unshift(node); visited.delete(`${node.root}:${node.id}`); break; }
        console.warn(`skip ${node.url}: ${(e as Error).message}`);
      }
      save();
      await jitter(2500, 5000);
    }
  } finally {
    await browser.close();
    save();
  }
  console.log(blocked
    ? `Bot check shown; stopped with ${state.items.length} products. Wait a while, then re-run to resume.`
    : `Done: ${state.items.length} products (${Object.entries(state.perCategory).map(([k, v]) => `${k} ${v}`).join(", ")}).`);
  process.exit(blocked ? 2 : 0);
})();
