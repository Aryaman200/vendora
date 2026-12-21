/**
 * Scrapes the top-20 best sellers from 5 amazon.in categories (100 products) with Playwright
 * and writes them to prisma/data/amazon-bestsellers.json for the seed script.
 *
 *   npm run catalog:scrape            # list pages + product detail pages
 *   npm run catalog:scrape -- --fast  # list pages only (no descriptions/brand/MRP)
 *
 * Demo/dev data only: titles, prices and image URLs belong to their owners. Replace with your
 * client's own catalogue before launch. The script is deliberately polite (one tab, randomised
 * delays) and stops instead of trying to get around any bot check.
 */
import { chromium, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const CATEGORIES = [
  { slug: "electronics", name: "Electronics" },
  { slug: "computers", name: "Computers & Accessories" },
  { slug: "kitchen", name: "Home & Kitchen" },
  { slug: "beauty", name: "Beauty" },
  { slug: "apparel", name: "Clothing & Accessories" },
];
const PER_CATEGORY = 20;
const FAST = process.argv.includes("--fast");
const OUT = path.join(process.cwd(), "prisma", "data", "amazon-bestsellers.json");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (min: number, max: number) => sleep(min + Math.random() * (max - min));
const toPaise = (s?: string | null) => {
  if (!s) return null;
  const n = Number(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};
/** Ask Amazon's image CDN for a larger, square, un-cropped rendition. */
const bigImage = (url: string) => url.replace(/\._[^/]+_\.(jpg|png|webp)$/i, "._AC_SL1000_.$1");

async function isBlocked(page: Page) {
  return page.evaluate(() => !!document.querySelector("form[action*='validateCaptcha']") || /robot check/i.test(document.title));
}

type Item = {
  asin: string; rank: number; category: string; categorySlug: string; title: string;
  priceCents: number | null; rating: number | null; ratingCount: number | null; imageUrl: string;
  brand?: string | null; mrpCents?: number | null; bullets?: string[];
};

async function scrapeList(page: Page, cat: (typeof CATEGORIES)[number]): Promise<Item[]> {
  await page.goto(`https://www.amazon.in/gp/bestsellers/${cat.slug}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (await isBlocked(page)) throw new Error("BLOCKED");
  await page.waitForSelector("#gridItemRoot", { timeout: 20_000 });
  const raw = await page.$$eval("#gridItemRoot", (nodes) =>
    nodes.map((n) => {
      const asin = n.querySelector("[data-asin]")?.getAttribute("data-asin") ?? "";
      const rank = Number(n.querySelector(".zg-bdg-text")?.textContent?.replace("#", "") ?? 0);
      const title = (n.querySelector("[class*='line-clamp']")?.textContent ?? n.querySelector("img")?.getAttribute("alt") ?? "").trim();
      const ratingLabel = n.querySelector("a[aria-label*='out of 5 stars']")?.getAttribute("aria-label") ?? "";
      const price = n.querySelector("[class*='p13n-sc-price']")?.textContent ?? n.querySelector(".a-color-price")?.textContent ?? null;
      const img = n.querySelector("img")?.getAttribute("src") ?? "";
      return { asin, rank, title, ratingLabel, price, img };
    }),
  );
  return raw
    .filter((r) => r.asin && r.title && r.img && r.price) // skip services/gift cards with no price
    .slice(0, PER_CATEGORY)
    .map((r) => {
      const m = r.ratingLabel.match(/([\d.]+) out of 5 stars,\s*([\d,]+)/);
      return {
        asin: r.asin, rank: r.rank, category: cat.name, categorySlug: cat.slug, title: r.title,
        priceCents: toPaise(r.price), rating: m ? Number(m[1]) : null, ratingCount: m ? Number(m[2]!.replace(/,/g, "")) : null,
        imageUrl: bigImage(r.img),
      };
    });
}

async function scrapeDetail(page: Page, item: Item) {
  await page.goto(`https://www.amazon.in/dp/${item.asin}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (await isBlocked(page)) throw new Error("BLOCKED");
  const d = await page.evaluate(() => {
    const txt = (sel: string) => document.querySelector(sel)?.textContent?.replace(/\s+/g, " ").trim() ?? null;
    const byline = txt("#bylineInfo");
    const bullets = [...document.querySelectorAll("#feature-bullets li span.a-list-item, #productFactsDesktopExpander li span.a-list-item")]
      .map((e) => e.textContent?.replace(/\s+/g, " ").trim() ?? "")
      .filter((t) => t.length > 8)
      .slice(0, 6);
    const mrp = txt("#corePriceDisplay_desktop_feature_div .a-price.a-text-price .a-offscreen") ?? txt(".basisPrice .a-offscreen");
    const price = txt("#corePriceDisplay_desktop_feature_div .priceToPay .a-offscreen") ?? txt("#corePriceDisplay_desktop_feature_div .a-price-whole");
    const img = document.querySelector<HTMLImageElement>("#landingImage")?.getAttribute("data-old-hires") || null;
    const brandRow = txt("tr.po-brand td.a-span9");
    return { byline, bullets, mrp, price, img, brandRow };
  });
  const brand = d.brandRow ?? d.byline?.replace(/^Visit the /, "").replace(/ Store$/, "").replace(/^Brand: /, "") ?? null;
  item.brand = brand?.slice(0, 60) ?? null;
  item.bullets = d.bullets;
  item.mrpCents = toPaise(d.mrp);
  item.priceCents = toPaise(d.price) ?? item.priceCents;
  if (d.img?.startsWith("https://")) item.imageUrl = d.img;
}

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ locale: "en-IN", viewport: { width: 1366, height: 900 } });
  // tsx/esbuild wraps named functions with __name(); define it in the page so evaluate() works.
  await context.addInitScript({ content: "window.__name = (f) => f;" });
  // Resume support: reuse details already fetched in a previous run.
  const previous = new Map<string, Item>(
    existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")).items as Item[]).filter((i) => i.bullets?.length).map((i) => [i.asin, i]) : [],
  );
  const page = await context.newPage();
  const items: Item[] = [];
  const save = () => {
    mkdirSync(path.dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ source: "amazon.in best sellers", scrapedAt: new Date().toISOString(), items }, null, 2));
  };
  try {
    for (const cat of CATEGORIES) {
      const list = await scrapeList(page, cat);
      console.log(`${cat.name}: ${list.length} items`);
      items.push(...list);
      await jitter(2000, 4000);
    }
    if (!FAST) {
      for (const [i, item] of items.entries()) {
        const prev = previous.get(item.asin);
        if (prev) {
          Object.assign(item, { brand: prev.brand, bullets: prev.bullets, mrpCents: prev.mrpCents, imageUrl: prev.imageUrl, priceCents: prev.priceCents ?? item.priceCents });
          continue;
        }
        try {
          await scrapeDetail(page, item);
          process.stdout.write(`\rdetails ${i + 1}/${items.length}`);
          if (i % 5 === 4) save(); // checkpoint so an interrupted run can resume
        } catch (e) {
          if ((e as Error).message === "BLOCKED") {
            console.warn(`\nBot check shown at item ${i + 1}; stopping detail pages and keeping list data.`);
            break;
          }
          console.warn(`\nskip ${item.asin}: ${(e as Error).message}`);
        }
        await jitter(3000, 6000);
      }
      console.log();
    }
  } catch (e) {
    if ((e as Error).message === "BLOCKED") console.error("Bot check shown on a list page; nothing more scraped.");
    else throw e;
  } finally {
    await browser.close();
  }
  save();
  console.log(`Wrote ${items.length} products to ${path.relative(process.cwd(), OUT)}`);
})();
