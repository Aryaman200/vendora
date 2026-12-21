/* eslint-disable no-console */
/**
 * Offline evaluation on the live catalogue with simulated shoppers (seeds that differ from the demo data,
 * so nothing is memorised).
 *
 * Protocol: leave-last-purchase-out. Shoppers with ≥2 purchases have their final purchase hidden; every
 * other shopper's full history plus the earlier history of test shoppers is used for training. A hit is the
 * hidden item appearing in the top 10. The 3 most recently viewed items are excluded from the ranking,
 * exactly like the live "Recommended for you" rail (they already show under "Recently viewed").
 *
 *   npm run recs:eval            # report DEFAULT_PARAMS on 3 test seeds
 *   npm run recs:eval -- --tune  # grid-search a few parameters on a separate validation seed first
 */
import { PrismaClient } from "@prisma/client";
import { loadTrainingData } from "../src/lib/recommender/build";
import {
  DEFAULT_PARAMS, contentNeighbours, hybridNeighbours, popularityRanking, rankForUser,
  type CatalogItem, type ContentIndex, type Interaction, type Params,
} from "../src/lib/recommender/core";
import { simulateShoppers } from "../src/lib/recommender/simulate";

const db = new PrismaClient();
const K = 10;
const arg = (name: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? d);
const USERS = arg("users", 1500);

type Split = { train: Interaction[]; tests: { item: string; at: number; history: Interaction[] }[] };

function split(events: Interaction[]): Split {
  const byUser = new Map<string, Interaction[]>();
  for (const e of events) (byUser.get(e.user) ?? byUser.set(e.user, []).get(e.user)!).push(e);
  const train: Interaction[] = [];
  const tests: Split["tests"] = [];
  for (const evs of byUser.values()) {
    const purchases = evs.filter((e) => e.type === "PURCHASE");
    const last = purchases.at(-1);
    if (!last || purchases.length < 2) {
      train.push(...evs);
      continue;
    }
    // Everything up to the moment before the held-out item was first opened in that session step.
    const history = evs.filter((e) => e.at < last.at - 60_000);
    train.push(...history);
    tests.push({ item: last.item, at: last.at, history });
  }
  return { train, tests };
}

function score(items: CatalogItem[], s: Split, nb: ReturnType<typeof hybridNeighbours> | null, params: Partial<Params>) {
  const catalog = new Map(items.map((i) => [i.id, { category: i.category, subcategory: i.subcategory, popularity: i.popularity }]));
  let hits = 0;
  let ndcg = 0;
  for (const t of s.tests) {
    const bought = new Set(t.history.filter((h) => h.type === "PURCHASE").map((h) => h.item));
    const recent = [...new Set(t.history.filter((h) => h.type === "VIEW").map((h) => h.item).reverse())].slice(0, 3);
    const exclude = new Set([...bought, ...recent]);
    const ranked = nb ? rankForUser(t.history, nb, catalog, { ...params, k: K, exclude, now: t.at }) : popularityRanking(catalog, exclude, K);
    const pos = ranked.findIndex((r) => r.id === t.item);
    if (pos >= 0) {
      hits++;
      ndcg += 1 / Math.log2(pos + 2);
    }
  }
  return { hr: hits / s.tests.length, ndcg: ndcg / s.tests.length };
}

async function main() {
  const t0 = Date.now();
  const { items } = await loadTrainingData(db);
  const content: ContentIndex = contentNeighbours(items, 60);
  console.log(`${items.length} products · content index in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  let params: Partial<Params> = {};

  if (process.argv.includes("--tune")) {
    const val = split(simulateShoppers(items, { users: USERS, seed: 101, content }));
    // Stage 1: neighbour-graph parameters (each needs a rebuild). Stage 2: ranking parameters (cheap).
    let best = { p: {} as Partial<Params>, ndcg: -1 };
    for (const k of [30, 50]) for (const kappa of [3, 8, 20]) for (const beta of [0, 0.5, 1]) {
      const g = { k, kappa, beta, halfLifeDays: 0.25, reengage: 0, affinity: 0.5 };
      const r = score(items, val, hybridNeighbours(items, val.train, { ...g, content }), g);
      if (r.ndcg > best.ndcg) best = { p: g, ndcg: r.ndcg };
    }
    const nb = hybridNeighbours(items, val.train, { ...best.p, content });
    for (const halfLifeDays of [0.05, 0.25, 1, 3]) for (const reengage of [0, 0.2, 0.5]) for (const affinity of [0, 0.5, 1]) for (const diversity of [0, 0.08])
      for (const pop of [0, 0.05, 0.15]) {
        const g = { ...best.p, halfLifeDays, reengage, affinity, diversity, pop };
        const r = score(items, val, nb, g);
        if (r.ndcg > best.ndcg) best = { p: g, ndcg: r.ndcg };
      }
    params = best.p;
    console.log(`validation (seed 101) best NDCG@${K} ${best.ndcg.toFixed(3)} with`, params);
  }

  const results: Record<string, { hr: number; ndcg: number }[]> = {};
  for (const seed of [11, 23, 37]) {
    const s = split(simulateShoppers(items, { users: USERS, seed, content }));
    const p = { ...DEFAULT_PARAMS, ...params };
    const models: Record<string, ReturnType<typeof hybridNeighbours> | null> = {
      popularity: null,
      content: hybridNeighbours(items, s.train, { ...p, mode: "content", content }),
      collaborative: hybridNeighbours(items, s.train, { ...p, mode: "collab" }),
      "hybrid (no co-visit)": hybridNeighbours(items, s.train, { ...p, mode: "nocovis", content }),
      hybrid: hybridNeighbours(items, s.train, { ...p, content }),
    };
    for (const [name, nb] of Object.entries(models)) (results[name] ??= []).push(score(items, s, nb, p));
    // The previous release's ranking settings on the same neighbour graph, for comparison.
    const v1 = { kappa: 20, beta: 0, halfLifeDays: 2, affinity: 0, pop: 0.08, reengage: 0, diversity: 0.15 };
    (results["hybrid, v1 ranking"] ??= []).push(score(items, s, hybridNeighbours(items, s.train, { ...v1, content }), v1));
    console.log(`seed ${seed}: ${s.tests.length} held-out purchases, ${s.train.length} training events`);
  }
  console.log(`\n${USERS} simulated shoppers per seed\nModel                  HR@${K}    NDCG@${K}   (mean of 3 test seeds, ${items.length} products)`);
  for (const [name, runs] of Object.entries(results)) {
    const hr = runs.reduce((a, r) => a + r.hr, 0) / runs.length;
    const nd = runs.reduce((a, r) => a + r.ndcg, 0) / runs.length;
    console.log(`${name.padEnd(22)} ${(hr * 100).toFixed(1).padStart(5)}%   ${nd.toFixed(3)}`);
  }
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)}s total`);
}
main().finally(() => db.$disconnect());
