/* eslint-disable no-console */
/**
 * Applies the catalogue content policy (src/lib/content-policy.ts) to the live database without reseeding:
 * matching products are set to HIDDEN, removed from carts and wishlists, and recommendations are rebuilt.
 *
 *   npm run catalog:moderate            # apply
 *   npm run catalog:moderate -- --dry   # list what would be hidden
 */
import { PrismaClient } from "@prisma/client";
import { isSensitiveProduct } from "../src/lib/content-policy";
import { rebuildRecommendations } from "../src/lib/recommender/build";

const db = new PrismaClient();
const DRY = process.argv.includes("--dry");

async function main() {
  const products = await db.product.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, title: true, subcategory: true, category: { select: { name: true } } },
  });
  // Titles only: descriptions are marketing copy and produce false positives ("sexy summer dress").
  const hits = products.filter((p) => isSensitiveProduct({ title: p.title, category: p.category?.name, subcategory: p.subcategory }));
  console.log(`${hits.length} of ${products.length} active products match the content policy.`);
  for (const h of hits.slice(0, 20)) console.log(" -", h.title);
  if (DRY || !hits.length) return;
  const ids = hits.map((h) => h.id);
  await db.$transaction([
    db.product.updateMany({ where: { id: { in: ids } }, data: { status: "HIDDEN" } }),
    db.cartItem.deleteMany({ where: { productId: { in: ids } } }),
    db.wishlistItem.deleteMany({ where: { productId: { in: ids } } }),
  ]);
  const stats = await rebuildRecommendations(db);
  console.log(`Hidden ${ids.length}. Recommendations rebuilt: ${stats.pairs} pairs in ${(stats.ms / 1000).toFixed(1)}s.`);
}
main().finally(() => db.$disconnect());
