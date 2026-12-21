import "server-only";
import { cache } from "react";
import { db } from "./db";
import { getCurrentUser } from "./auth";
import { getVisitorId } from "./events";
import { readCart } from "./cart";
import { rankForUser, type CatalogMeta, type Interaction, type Neighbour } from "./recommender/core";
import { productCardSelect } from "@/components/product-card";

async function productsInOrder(ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.product.findMany({ where: { id: { in: ids }, status: "ACTIVE" }, select: productCardSelect });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => !!p);
}

/** "More like this": hybrid neighbours of one product. */
export async function getSimilarProducts(productId: string, k = 8) {
  const rows = await db.productSimilarity.findMany({ where: { productId }, orderBy: { score: "desc" }, take: k * 2, select: { similarId: true } });
  return (await productsInOrder(rows.map((r) => r.similarId))).slice(0, k);
}

/** "Frequently bought together": pairs with real co-behaviour only (collab signal). */
export async function getBoughtTogether(productId: string, k = 4) {
  const rows = await db.productSimilarity.findMany({
    where: { productId, collab: { gt: 0.05 } },
    orderBy: { collab: "desc" },
    take: k * 2,
    select: { similarId: true },
  });
  return (await productsInOrder(rows.map((r) => r.similarId))).slice(0, k);
}

export const getPopularProducts = cache(async (k = 12, categoryId?: string) =>
  db.product.findMany({
    where: { status: "ACTIVE", ...(categoryId && { categoryId }) },
    orderBy: [{ salesRank: { sort: "asc", nulls: "last" } }, { ratingCount: "desc" }],
    take: k,
    select: productCardSelect,
  }),
);

/** Personalised feed for the signed-in user or anonymous visitor. Falls back to best sellers. */
export async function getRecommendedForYou(k = 12) {
  const user = await getCurrentUser();
  const visitorId = user ? null : await getVisitorId();
  if (!user && !visitorId) return { personal: false, products: await getPopularProducts(k) };

  const where = user ? { userId: user.id } : { visitorId: visitorId! };
  const [events, purchased, cart] = await Promise.all([
    db.productEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: 80, select: { productId: true, type: true, createdAt: true } }),
    user
      ? db.orderItem.findMany({ where: { order: { userId: user.id } }, select: { productId: true } })
      : Promise.resolve([] as { productId: string | null }[]),
    readCart(),
  ]);
  if (!events.length) return { personal: false, products: await getPopularProducts(k) };

  const historyIds = [...new Set(events.map((e) => e.productId))];
  const metaSelect = { status: true, ratingCount: true, subcategory: true, category: { select: { name: true } } } as const;
  const [nbRows, historyMeta] = await Promise.all([
    db.productSimilarity.findMany({
      where: { productId: { in: historyIds } },
      select: { productId: true, similarId: true, score: true, content: true, collab: true, similar: { select: metaSelect } },
    }),
    db.product.findMany({ where: { id: { in: historyIds } }, select: { id: true, ...metaSelect } }),
  ]);
  const neighbours = new Map<string, Neighbour[]>();
  const catalog = new Map<string, CatalogMeta>();
  const meta = (p: { ratingCount: number; subcategory: string | null; category: { name: string } | null }) => ({
    category: p.category?.name, subcategory: p.subcategory, popularity: Math.log1p(p.ratingCount),
  });
  const inactive = new Set(historyMeta.filter((p) => p.status !== "ACTIVE").map((p) => p.id));
  for (const p of historyMeta) catalog.set(p.id, meta(p));
  for (const r of nbRows) {
    if (r.similar.status !== "ACTIVE") continue;
    const list = neighbours.get(r.productId) ?? [];
    list.push({ id: r.similarId, score: r.score, content: r.content, collab: r.collab });
    neighbours.set(r.productId, list);
    catalog.set(r.similarId, meta(r.similar));
  }
  // Exclude what they own or have in the cart, and the last few pages they viewed (those already show
  // under "Recently viewed"). Older views stay eligible: "still thinking about it?" is a strong signal.
  const recentViews = [...new Set(events.filter((e) => e.type === "VIEW").map((e) => e.productId))].slice(0, 3);
  const exclude = new Set<string>([...purchased.map((p) => p.productId!).filter(Boolean), ...cart.map((c) => c.id), ...recentViews, ...inactive]);
  const ranked = rankForUser(
    events.map((e) => ({ item: e.productId, type: e.type as Interaction["type"], at: e.createdAt.getTime() })),
    neighbours,
    catalog,
    { k, exclude },
  );
  const products = await productsInOrder(ranked.map((r) => r.id));
  if (products.length < k) {
    const have = new Set([...products.map((p) => p.id), ...exclude]);
    products.push(...(await getPopularProducts(k * 2)).filter((p) => !have.has(p.id)).slice(0, k - products.length));
  }
  return { personal: true, products };
}

/** Recently viewed, newest first (deduplicated). */
export async function getRecentlyViewed(k = 8) {
  const user = await getCurrentUser();
  const visitorId = user ? null : await getVisitorId();
  if (!user && !visitorId) return [];
  const events = await db.productEvent.findMany({
    where: { type: "VIEW", ...(user ? { userId: user.id } : { visitorId: visitorId! }) },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { productId: true },
  });
  return productsInOrder([...new Set(events.map((e) => e.productId))].slice(0, k));
}
