import type { PrismaClient } from "@prisma/client";
import { hybridNeighbours, type CatalogItem, type Interaction } from "./core";
import { parseJsonArray } from "../utils";

/** Loads catalogue + behaviour from the DB in the shape the pure recommender expects. */
export async function loadTrainingData(db: PrismaClient) {
  const products = await db.product.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true, title: true, brand: true, subcategory: true, highlights: true, priceCents: true, ratingCount: true,
      category: { select: { name: true } }, _count: { select: { orderItems: true } },
    },
  });
  const items: CatalogItem[] = products.map((p) => ({
    id: p.id,
    title: p.title,
    brand: p.brand,
    category: p.category?.name,
    subcategory: p.subcategory,
    highlights: parseJsonArray(p.highlights),
    priceCents: p.priceCents,
    popularity: Math.log1p(p.ratingCount) + 2 * Math.log1p(p._count.orderItems),
  }));
  const [events, orders] = await Promise.all([
    db.productEvent.findMany({ select: { userId: true, visitorId: true, productId: true, type: true, createdAt: true } }),
    db.orderItem.findMany({
      where: { productId: { not: null }, order: { status: { not: "CANCELLED" } } },
      select: { productId: true, order: { select: { userId: true, createdAt: true } } },
    }),
  ]);
  const interactions: Interaction[] = [
    ...events.map((e) => ({ user: e.userId ?? `v:${e.visitorId}`, item: e.productId, type: e.type as Interaction["type"], at: e.createdAt.getTime() })),
    ...orders.map((o) => ({ user: o.order.userId, item: o.productId!, type: "PURCHASE" as const, at: o.order.createdAt.getTime() })),
  ];
  return { items, interactions };
}

/** Recomputes ProductSimilarity (≈30 neighbours per product). Sparse, so ~20k products take seconds, not hours. */
export async function rebuildRecommendations(db: PrismaClient) {
  const started = Date.now();
  const { items, interactions } = await loadTrainingData(db);
  const neighbours = hybridNeighbours(items, interactions);
  const rows = [...neighbours.entries()].flatMap(([productId, list]) =>
    list.map((n) => ({ productId, similarId: n.id, score: n.score, content: n.content, collab: n.collab })),
  );
  await db.productSimilarity.deleteMany();
  for (let i = 0; i < rows.length; i += 5000) await db.productSimilarity.createMany({ data: rows.slice(i, i + 5000) });
  return { products: items.length, interactions: interactions.length, pairs: rows.length, ms: Date.now() - started };
}
