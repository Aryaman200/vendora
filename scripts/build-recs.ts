/* Recompute item-to-item recommendations from current behaviour. Schedule nightly (cron) in production. */
import { PrismaClient } from "@prisma/client";
import { rebuildRecommendations } from "../src/lib/recommender/build";

const db = new PrismaClient();
rebuildRecommendations(db)
  .then((s) => console.log(`Rebuilt ${s.pairs} pairs for ${s.products} products from ${s.interactions} interactions in ${s.ms}ms`))
  .finally(() => db.$disconnect());
