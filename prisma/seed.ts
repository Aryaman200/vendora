/* eslint-disable no-console */
/**
 * Seeds Vendora with a ~18k product demo catalogue: amazon.in best sellers (npm run catalog:crawl) plus the
 * public Amazon Reviews 2023 dataset (npm run catalog:import), ten shops across five departments, demo
 * accounts, and 60 days of simulated shopper behaviour so the recommender has co-occurrence data to learn from.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { brandFromTitle, highlightsFromTitle, shortTitle, slugify, type RawItem } from "./catalog";
import { prng, simulateShoppers } from "../src/lib/recommender/simulate";
import { rebuildRecommendations } from "../src/lib/recommender/build";
import { isSensitiveProduct } from "../src/lib/content-policy";
import type { CatalogItem } from "../src/lib/recommender/core";
import type { DatasetItem } from "../scripts/import-amazon-dataset";

const db = new PrismaClient();
const rand = prng(42);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]!;
const DAY = 86_400_000;

/** Two shops per department (multi-vendor), products assigned by brand so each brand lives in one shop. */
const STORES: Record<string, { owner: string; email: string; store: string; desc: string }[]> = {
  Electronics: [
    { owner: "Sam Seller", email: "seller@vendora.dev", store: "Circuit House", desc: "Phones, audio and everyday electronics with GST invoice." },
    { owner: "Rhea Kapoor", email: "rhea@vendora.dev", store: "VoltMart", desc: "Cameras, TVs and smart gadgets, tested before dispatch." },
  ],
  "Computers & Accessories": [
    { owner: "Maya Iyer", email: "maya@vendora.dev", store: "ByteBazaar", desc: "Laptops, peripherals and accessories for work and play." },
    { owner: "Arjun Mehta", email: "arjun@vendora.dev", store: "Desk Setup Co.", desc: "Keyboards, storage and networking for home offices." },
  ],
  "Home & Kitchen": [
    { owner: "Diego Fernandes", email: "diego@vendora.dev", store: "Hearth & Home", desc: "Cookware, appliances and storage for Indian kitchens." },
    { owner: "Nisha Rao", email: "nisha@vendora.dev", store: "Nest & Linen", desc: "Bedding, décor and bath essentials." },
  ],
  Beauty: [
    { owner: "Priya Nair", email: "priya@vendora.dev", store: "Glow Lab", desc: "Skincare, haircare and grooming from brands you trust." },
    { owner: "Farah Khan", email: "farah@vendora.dev", store: "Shelf Care", desc: "Makeup, fragrance and nail care, 100% genuine." },
  ],
  "Clothing & Accessories": [
    { owner: "Kabir Shah", email: "kabir@vendora.dev", store: "Thread Story", desc: "Everyday clothing and accessories for the whole family." },
    { owner: "Leah DSouza", email: "leah@vendora.dev", store: "Stride & Style", desc: "Shoes, jewellery and bags for every occasion." },
  ],
};
const CITIES = [["Bengaluru", "Karnataka", "560001"], ["Mumbai", "Maharashtra", "400001"], ["New Delhi", "Delhi", "110001"], ["Pune", "Maharashtra", "411001"], ["Hyderabad", "Telangana", "500001"], ["Chennai", "Tamil Nadu", "600001"], ["Kolkata", "West Bengal", "700001"], ["Jaipur", "Rajasthan", "302001"]] as const;
const FIRST = ["Aarav", "Diya", "Vihaan", "Ananya", "Arjun", "Isha", "Kabir", "Meera", "Rohan", "Saanvi", "Aditya", "Kavya", "Ishaan", "Riya", "Neel", "Tara", "Dev", "Anika", "Yash", "Zoya"];
const LAST = ["Sharma", "Patel", "Reddy", "Iyer", "Gupta", "Singh", "Menon", "Das", "Kapoor", "Joshi", "Khan", "Rao"];

type Source = {
  asin: string; category: string; subcategory: string | null; title: string; brand: string | null; priceCents: number;
  mrpCents: number | null; rating: number; ratingCount: number; imageUrl: string; gallery: string[]; highlights: string[];
  description: string; rank: number | null; path: string[];
};

const readJson = <T,>(name: string): T | null => {
  const file = path.join(__dirname, "data", name);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;
};

/** amazon.in best sellers (real INR prices, ranked) first, then the public Amazon Reviews 2023 catalogue. */
function loadCatalogue(): Source[] {
  const out = new Map<string, Source>();
  const india = [
    ...(readJson<{ items: (RawItem & { subcategory?: string | null; path?: string[] })[] }>("amazon-catalog.json")?.items ?? []),
    ...(readJson<{ items: RawItem[] }>("amazon-bestsellers.json")?.items ?? []),
  ];
  for (const r of india) {
    if (!r.priceCents || !r.imageUrl || out.has(r.asin)) continue;
    const category = r.category === "Computers & Accessories" || r.category === "Electronics" || r.category === "Home & Kitchen" || r.category === "Beauty" ? r.category : "Clothing & Accessories";
    out.set(r.asin, {
      asin: r.asin, category, subcategory: (r as { subcategory?: string | null }).subcategory ?? null, title: r.title,
      brand: r.brand ?? brandFromTitle(r.title), priceCents: r.priceCents, mrpCents: r.mrpCents && r.mrpCents > r.priceCents ? r.mrpCents : null,
      rating: r.rating ?? 0, ratingCount: r.ratingCount ?? 0, imageUrl: r.imageUrl, gallery: [],
      highlights: r.bullets?.length ? r.bullets.slice(0, 6) : highlightsFromTitle(r.title), description: r.title, rank: r.rank,
      path: (r as { path?: string[] }).path ?? [],
    });
  }
  const indiaCount = out.size;
  for (const d of readJson<{ items: DatasetItem[] }>("amazon-dataset.json")?.items ?? []) {
    if (out.has(d.asin)) continue;
    out.set(d.asin, { ...d, mrpCents: null, rank: null, brand: d.brand ?? brandFromTitle(d.title) });
  }
  console.log(`Catalogue: ${indiaCount} amazon.in best sellers + ${out.size - indiaCount} from Amazon Reviews 2023`);
  return [...out.values()];
}

const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

async function main() {
  const t0 = Date.now();
  const raw = loadCatalogue();
  if (!raw.length) throw new Error("No catalogue data. Run npm run catalog:import (or catalog:crawl) first.");

  console.log("Clearing existing data…");
  await db.$transaction([
    db.productSimilarity.deleteMany(), db.productEvent.deleteMany(), db.payment.deleteMany(), db.review.deleteMany(),
    db.wishlistItem.deleteMany(), db.cartItem.deleteMany(), db.address.deleteMany(), db.auditLog.deleteMany(),
    db.orderItem.deleteMany(), db.order.deleteMany(), db.product.deleteMany(), db.category.deleteMany(),
    db.store.deleteMany(), db.session.deleteMany(), db.user.deleteMany(),
  ]);

  const passwordHash = await bcrypt.hash("Password123", 12);
  await db.user.create({ data: { email: "admin@vendora.dev", name: "Avery Admin", role: "ADMIN", passwordHash } });
  const demoBuyer = await db.user.create({
    data: {
      email: "buyer@vendora.dev", name: "Blake Buyer", phone: "9876543210", passwordHash,
      addresses: {
        create: [
          { label: "Home", name: "Blake Buyer", phone: "9876543210", line1: "42, 2nd Cross, Indiranagar", line2: "Near CMH Road metro", city: "Bengaluru", state: "Karnataka", postal: "560038", isDefault: true },
          { label: "Work", name: "Blake Buyer", phone: "9876543210", line1: "Level 5, Prestige Tech Park, Outer Ring Road", line2: "Marathahalli", city: "Bengaluru", state: "Karnataka", postal: "560103" },
        ],
      },
    },
  });

  // Departments and their shops
  const departments = new Map<string, { id: string; stores: string[]; names: string[] }>();
  for (const [name, sellers] of Object.entries(STORES)) {
    const category = await db.category.create({ data: { name, slug: slugify(name) } });
    const stores: string[] = [];
    for (const s of sellers) {
      const owner = await db.user.create({
        data: { email: s.email, name: s.owner, role: "SELLER", passwordHash, store: { create: { name: s.store, slug: slugify(s.store), description: s.desc } } },
        include: { store: true },
      });
      stores.push(owner.store!.id);
    }
    departments.set(name, { id: category.id, stores, names: sellers.map((s) => s.store) });
  }

  // Products (bulk insert)
  const usedSlugs = new Set<string>();
  const rows = raw.map((r, i) => {
    const dept = departments.get(r.category)!;
    const store = (r.brand ? hash(r.brand) : i) % dept.stores.length;
    const title = shortTitle(r.title);
    let slug = slugify(title) || r.asin.toLowerCase();
    if (usedSlugs.has(slug)) slug = `${slug.slice(0, 58)}-${r.asin.toLowerCase()}`;
    usedSlugs.add(slug);
    const description = r.description.length > title.length + 20 ? r.description : `${r.title}`;
    return {
      title, slug, brand: r.brand, subcategory: r.subcategory,
      description: `${description}\n\nSold by ${dept.names[store]} with a GST invoice. Free delivery on orders over ₹499.`,
      highlights: JSON.stringify(r.highlights), gallery: JSON.stringify(r.gallery),
      priceCents: r.priceCents, compareAtCents: r.mrpCents,
      stock: i % 23 === 4 ? 2 + Math.floor(rand() * 5) : i % 97 === 11 ? 0 : 20 + Math.floor(rand() * 180),
      imageUrl: r.imageUrl, categoryId: dept.id, storeId: dept.stores[store]!,
      // Content policy: sensitive women’s items are stored but hidden from the storefront (see src/lib/content-policy.ts).
      status: isSensitiveProduct({ title: r.title, category: r.category, subcategory: r.subcategory, path: r.path }) ? "HIDDEN" : "ACTIVE",
      featured: r.rank !== null && r.rank <= 2,
      rating: r.rating, ratingCount: r.ratingCount, salesRank: r.rank, sourceRef: r.asin,
      createdAt: new Date(Date.now() - (5 + Math.floor(rand() * 120)) * DAY),
    };
  });
  for (const c of chunk(rows, 1000)) await db.product.createMany({ data: c });
  const products = await db.product.findMany({
    select: { id: true, title: true, brand: true, subcategory: true, highlights: true, priceCents: true, ratingCount: true, storeId: true, imageUrl: true, stock: true, status: true, category: { select: { name: true } } },
  });
  console.log(`Hidden by content policy: ${products.filter((p) => p.status === "HIDDEN").length}`);
  console.log(`Inserted ${products.length} products in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

  // Simulated shoppers → behaviour + orders, so the collaborative and co-visitation models have data.
  const SHOPPERS = 1200;
  console.log(`Simulating ${SHOPPERS} shoppers over 60 days…`);
  const items: CatalogItem[] = products
    .filter((p) => p.stock > 0 && p.status === "ACTIVE")
    .map((p) => ({
      id: p.id, title: p.title, brand: p.brand, category: p.category?.name, subcategory: p.subcategory,
      highlights: JSON.parse(p.highlights), priceCents: p.priceCents, popularity: Math.log1p(p.ratingCount),
    }));
  const events = simulateShoppers(items, { users: SHOPPERS, seed: 2026, days: 60 });
  const simUserIds = [...new Set(events.map((e) => e.user))];
  // Give the demo buyer a history with a few purchases so the account pages and "For you" look lived-in.
  const demoSim = simUserIds.find((u) => events.filter((e) => e.user === u && e.type === "PURCHASE").length >= 3) ?? simUserIds[0]!;
  const others = simUserIds.filter((u) => u !== demoSim);
  await db.user.createMany({
    data: others.map((_, i) => ({
      email: `shopper${i + 1}@example.test`, name: `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`,
      passwordHash, createdAt: new Date(Date.now() - (70 - (i % 10)) * DAY),
    })),
  });
  const shopperRows = await db.user.findMany({ where: { email: { endsWith: "@example.test" } }, select: { id: true, name: true, email: true } });
  const byEmail = new Map(shopperRows.map((u) => [u.email, u]));
  const users = new Map<string, { id: string; name: string }>([[demoSim, demoBuyer]]);
  others.forEach((u, i) => users.set(u, byEmail.get(`shopper${i + 1}@example.test`)!));

  const eventRows = events
    .filter((e) => e.type !== "PURCHASE")
    .map((e) => ({ userId: users.get(e.user)!.id, productId: e.item, type: e.type, createdAt: new Date(e.at) }));
  for (const c of chunk(eventRows, 5000)) await db.productEvent.createMany({ data: c });

  // Purchases grouped into one order per shopper per day.
  const byId = new Map(products.map((p) => [p.id, p]));
  const groups = new Map<string, typeof events>();
  for (const e of events.filter((x) => x.type === "PURCHASE")) {
    const key = `${e.user}|${Math.floor(e.at / DAY)}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(e);
  }
  let number = 10001;
  const ordered = [...groups.entries()].sort((a, b) => a[1][0]!.at - b[1][0]!.at);
  for (const batch of chunk(ordered, 200)) {
    await db.$transaction(
      batch.map(([key, evs]) => {
        const user = users.get(key.split("|")[0]!)!;
        const lines = [...new Set(evs.map((e) => e.item))].map((id) => ({ p: byId.get(id)!, qty: rand() < 0.12 ? 2 : 1 }));
        const subtotal = lines.reduce((sum, l) => sum + l.p.priceCents * l.qty, 0);
        const shipping = subtotal >= 49900 ? 0 : 4900;
        const at = evs[0]!.at;
        const age = (Date.now() - at) / DAY;
        const status = age > 10 ? "DELIVERED" : age > 4 ? "SHIPPED" : "PAID";
        const [city, state, postal] = pick(CITIES);
        const n = number++;
        return db.order.create({
          data: {
            number: n, userId: user.id, status, subtotalCents: subtotal, shippingCents: shipping,
            taxCents: Math.round(subtotal - subtotal / 1.18), totalCents: subtotal + shipping, paymentRef: `pay_seed_${n}`,
            shipName: user.name, shipPhone: `9${Math.floor(100000000 + rand() * 899999999)}`,
            shipLine1: `${10 + Math.floor(rand() * 400)}, ${pick(["MG Road", "Park Street", "Linking Road", "Anna Salai", "FC Road", "Banjara Hills Rd 12"])}`,
            shipCity: city, shipState: state, shipPostal: postal, shipCountry: "IN", createdAt: new Date(at),
            items: {
              create: lines.map(({ p, qty }) => ({
                productId: p.id, storeId: p.storeId, title: p.title, imageUrl: p.imageUrl, unitCents: p.priceCents, quantity: qty,
                fulfillment: status === "PAID" ? "PROCESSING" : status,
              })),
            },
            payments: { create: { providerOrderId: `order_seed_${n}`, providerPaymentId: `pay_seed_${n}`, amountCents: subtotal + shipping, status: "CAPTURED", mode: "mock", createdAt: new Date(at) } },
          },
        });
      }),
    );
  }

  console.log("Building recommendations…");
  const stats = await rebuildRecommendations(db);
  console.log(`Seeded ${products.length} products, ${[...departments.values()].reduce((s, d) => s + d.stores.length, 0)} stores, ${users.size} shoppers, ${events.length} events, ${number - 10001} orders.`);
  console.log(`Recommender: ${stats.pairs} neighbour pairs from ${stats.interactions} interactions in ${(stats.ms / 1000).toFixed(1)}s.`);
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(0)}s. Demo logins (password Password123): admin@vendora.dev · seller@vendora.dev · buyer@vendora.dev`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
