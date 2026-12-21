/**
 * Hybrid recommender: pure functions (no DB), shared by the runtime, the build job and the
 * offline evaluation. All-sparse, so it stays fast on catalogues of 10–50k products.
 *
 *  1. Content model: TF-IDF over title words and bigrams, highlights, brand, department and
 *     sub-category. Candidates come from an inverted index (very common tokens are skipped while
 *     generating candidates), then the best few hundred are scored exactly, softened by price affinity.
 *  2. Collaborative model: item-item cosine over implicit feedback (view 1, wishlist 2, cart 3,
 *     purchase 5) with inverse-user-frequency weighting and significance shrinkage n/(n+λ).
 *  3. Co-visitation model: items looked at close together in one session (A then B), weighted by how
 *     close they were and how strong the second action was. Captures "viewed next" and complements
 *     (phone → case) that text similarity cannot see.
 *  4. Hybrid: score = α·(collab + β·covis) + (1−α)·content, with α = n/(n+κ) where n is the number of
 *     shoppers who touched both items. Cold items and new stores lean on content; well-observed pairs on behaviour.
 *  5. Personal ranking: recency-decayed neighbour scores over the shopper's history, a boost for items
 *     they engaged with but have not bought, a sub-category affinity term and a small popularity
 *     prior, then MMR re-ranking so one sub-category cannot fill the whole rail.
 *
 * DEFAULT_PARAMS are tuned offline with `npm run recs:eval` (grid search on a validation seed,
 * reported on separate test seeds).
 */

export type CatalogItem = {
  id: string;
  title: string;
  brand?: string | null;
  category?: string | null;
  subcategory?: string | null;
  highlights?: string[];
  priceCents: number;
  popularity: number; // any non-negative scale, e.g. log(ratingCount)
};

export type Interaction = { user: string; item: string; type: "VIEW" | "WISHLIST" | "CART" | "PURCHASE"; at: number };

export const EVENT_WEIGHT: Record<Interaction["type"], number> = { VIEW: 1, WISHLIST: 2, CART: 3, PURCHASE: 5 };

export type Params = {
  k: number; // neighbours kept per item
  kappa: number; // behaviour/content blend α = n/(n+κ)
  beta: number; // co-visitation weight
  lambda: number; // collaborative shrinkage
  halfLifeDays: number; // personal ranking recency half-life
  reengage: number; // boost for engaged-but-not-bought items
  affinity: number; // boost for sub-categories the shopper likes
  pop: number; // popularity prior
  diversity: number; // MMR penalty per repeat of a sub-category
};

export const DEFAULT_PARAMS: Params = {
  k: 30,
  kappa: 8,
  beta: 0.5,
  lambda: 4,
  halfLifeDays: 0.05, // ~1 hour: the current session dominates, older interests still count via affinity
  reengage: 0,
  affinity: 0.5,
  pop: 0.15,
  diversity: 0.08,
};

const STOP = new Set(
  (
    "a an and are as at be by for from has in is it its of on or the to with without this that your you our new pack set combo free size " +
    "men women mens womens unisex color colour black white blue grey gray pink red green india indian amazon brand best quality premium " +
    "ml g kg cm mm inch inches pcs pc piece pieces x lot count oz ft compatible"
  ).split(" "),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t));
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

// ─── Sparse vectors ────────────────────────────────────────────────────────────
type Vec = Map<number, number>; // L2-normalised

function dotVec(a: Vec, b: Vec) {
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  let d = 0;
  for (const [k, x] of s) {
    const y = l.get(k);
    if (y) d += x * y;
  }
  return d;
}

export function buildContentVectors(items: CatalogItem[]) {
  const vocab = new Map<string, number>();
  const tok = (t: string) => vocab.get(t) ?? vocab.set(t, vocab.size).get(t)!;
  const docs = items.map((it) => {
    const tf: Vec = new Map();
    const add = (t: string, w: number) => {
      const k = tok(t);
      tf.set(k, (tf.get(k) ?? 0) + w);
    };
    const words = tokenize(it.title).slice(0, 30);
    words.forEach((t) => add(t, 1));
    for (let i = 0; i + 1 < words.length && i < 12; i++) add(`${words[i]}_${words[i + 1]}`, 0.5);
    tokenize((it.highlights ?? []).join(" ").slice(0, 600)).forEach((t) => add(t, 0.3));
    // Brand is scoped to the department: a Swarovski necklace is not "similar" to Swarovski binoculars.
    if (it.brand) add(`brand:${slug(it.category ?? "")}:${slug(it.brand)}`, 3);
    if (it.category) add(`cat:${slug(it.category)}`, 1);
    if (it.subcategory) add(`sub:${slug(it.subcategory)}`, 2.5);
    return tf;
  });
  const df = new Int32Array(vocab.size);
  for (const d of docs) for (const k of d.keys()) df[k]!++;
  const N = docs.length;
  const vecs = docs.map((d) => {
    const v: Vec = new Map();
    let norm = 0;
    for (const [k, tf] of d) {
      const w = (1 + Math.log(tf)) * Math.log(1 + N / df[k]!);
      v.set(k, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [k, w] of v) v.set(k, w / norm);
    return v;
  });
  return { vecs, df, vocabSize: vocab.size };
}

const priceAffinity = (a: number, b: number) => Math.exp(-Math.abs(Math.log(Math.max(a, 1) / Math.max(b, 1))) / 1.5);

/** Top-k content neighbours for every item, without ever building an n×n matrix. */
export function contentNeighbours(items: CatalogItem[], k = 60) {
  const { vecs, df, vocabSize } = buildContentVectors(items);
  const n = items.length;
  const maxDf = Math.max(120, Math.round(n * 0.015)); // skip very common tokens when generating candidates
  const postings: { i: number; w: number }[][] = Array.from({ length: vocabSize }, () => []);
  vecs.forEach((v, i) => {
    for (const [t, w] of v) if (df[t]! <= maxDf) postings[t]!.push({ i, w });
  });
  const acc = new Float32Array(n);
  const touched: number[] = [];
  const out: { j: number; s: number }[][] = new Array(n);
  for (let i = 0; i < n; i++) {
    for (const [t, w] of vecs[i]!) {
      if (df[t]! > maxDf) continue;
      for (const p of postings[t]!) {
        if (p.i === i) continue;
        if (acc[p.i] === 0) touched.push(p.i);
        acc[p.i]! += w * p.w;
      }
    }
    // Exact rescoring of the strongest partial matches adds brand / sub-category / common-token overlap.
    touched.sort((a, b) => acc[b]! - acc[a]!);
    out[i] = touched
      .slice(0, k * 4)
      .map((j) => {
        const sameDept = items[i]!.category === items[j]!.category ? 1 : 0.6;
        return { j, s: sameDept * dotVec(vecs[i]!, vecs[j]!) * (0.75 + 0.25 * priceAffinity(items[i]!.priceCents, items[j]!.priceCents)) };
      })
      .filter((x) => x.s > 0.02)
      .sort((a, b) => b.s - a.s)
      .slice(0, k);
    for (const j of touched) acc[j] = 0;
    touched.length = 0;
  }
  return out;
}

/** Sparse item-item cosine over implicit feedback: per item, neighbour → { similarity, co-users }. */
export function collaborativeNeighbours(n: number, index: Map<string, number>, interactions: Interaction[], lambda = 4) {
  const byUser = new Map<string, Map<number, number>>();
  for (const e of interactions) {
    const i = index.get(e.item);
    if (i === undefined) continue;
    const m = byUser.get(e.user) ?? byUser.set(e.user, new Map()).get(e.user)!;
    m.set(i, Math.max(m.get(i) ?? 0, EVENT_WEIGHT[e.type]));
  }
  const norm = new Float64Array(n);
  const pair: Map<number, { dot: number; c: number }>[] = Array.from({ length: n }, () => new Map());
  const bump = (x: number, y: number, v: number) => {
    const cell = pair[x]!.get(y);
    if (cell) {
      cell.dot += v;
      cell.c++;
    } else pair[x]!.set(y, { dot: v, c: 1 });
  };
  for (const m of byUser.values()) {
    const iuf = 1 / Math.log(2 + m.size); // very active shoppers say less about any one pair
    const entries = [...m.entries()].slice(-60); // bound the quadratic cost per shopper
    for (const [i, wi] of entries) norm[i]! += (wi * iuf) ** 2;
    for (let a = 0; a < entries.length; a++)
      for (let b = a + 1; b < entries.length; b++) {
        const [i, wi] = entries[a]!;
        const [j, wj] = entries[b]!;
        const v = wi * wj * iuf * iuf;
        bump(i, j, v);
        bump(j, i, v);
      }
  }
  return pair.map((row, i) => {
    const res = new Map<number, { s: number; c: number }>();
    for (const [j, { dot, c }] of row) res.set(j, { s: (dot / (Math.sqrt(norm[i]! * norm[j]!) || 1)) * (c / (c + lambda)), c });
    return res;
  });
}

/** Session co-visitation: A followed closely by B in the same session. Row-normalised to [0, 1]. */
export function covisitNeighbours(n: number, index: Map<string, number>, interactions: Interaction[], sessionGapMs = 30 * 60_000, window = 4) {
  const byUser = new Map<string, Interaction[]>();
  for (const e of interactions) if (index.has(e.item)) (byUser.get(e.user) ?? byUser.set(e.user, []).get(e.user)!).push(e);
  const rows: Map<number, number>[] = Array.from({ length: n }, () => new Map());
  for (const evs of byUser.values()) {
    evs.sort((a, b) => a.at - b.at);
    // Collapse consecutive actions on one item (view → cart → buy) into a single step at its strongest weight.
    const steps: { i: number; w: number; at: number }[] = [];
    for (const e of evs) {
      const i = index.get(e.item)!;
      const last = steps.at(-1);
      if (last && last.i === i && e.at - last.at < sessionGapMs) {
        last.w = Math.max(last.w, EVENT_WEIGHT[e.type]);
        last.at = e.at;
      } else steps.push({ i, w: EVENT_WEIGHT[e.type], at: e.at });
    }
    for (let a = 0; a < steps.length; a++)
      for (let b = a + 1; b < Math.min(steps.length, a + 1 + window); b++) {
        if (steps[b]!.at - steps[b - 1]!.at > sessionGapMs) break;
        const i = steps[a]!.i;
        const { i: j, w } = steps[b]!;
        if (i === j) continue;
        const v = w / (b - a);
        rows[i]!.set(j, (rows[i]!.get(j) ?? 0) + v);
        rows[j]!.set(i, (rows[j]!.get(i) ?? 0) + 0.5 * v); // weaker backward link
      }
  }
  for (const r of rows) {
    let max = 0;
    for (const v of r.values()) max = Math.max(max, v);
    if (max > 0) for (const [j, v] of r) r.set(j, v / max);
  }
  return rows;
}

export type Neighbour = { id: string; score: number; content: number; collab: number };
export type ContentIndex = { j: number; s: number }[][];

export function hybridNeighbours(
  items: CatalogItem[],
  interactions: Interaction[],
  opts: Partial<Params> & { mode?: "hybrid" | "content" | "collab" | "nocovis"; content?: ContentIndex } = {},
) {
  const p = { ...DEFAULT_PARAMS, ...opts };
  const mode = opts.mode ?? "hybrid";
  const n = items.length;
  const index = new Map(items.map((it, i) => [it.id, i]));
  const content = mode === "collab" ? null : (opts.content ?? contentNeighbours(items, 60));
  const behaviour = mode === "content" ? [] : interactions;
  const collab = collaborativeNeighbours(n, index, behaviour, p.lambda);
  const covis = mode === "hybrid" ? covisitNeighbours(n, index, behaviour) : null;
  const out = new Map<string, Neighbour[]>();
  for (let i = 0; i < n; i++) {
    const cand = new Map<number, { content: number; collab: number; c: number; covis: number }>();
    const get = (j: number) => cand.get(j) ?? cand.set(j, { content: 0, collab: 0, c: 0, covis: 0 }).get(j)!;
    if (content) for (const { j, s } of content[i]!) get(j).content = s;
    for (const [j, { s, c }] of collab[i]!) Object.assign(get(j), { collab: s, c });
    if (covis) for (const [j, v] of covis[i]!) get(j).covis = v;
    const row: Neighbour[] = [];
    for (const [j, x] of cand) {
      if (j === i) continue;
      const alpha = mode === "collab" ? 1 : mode === "content" ? 0 : x.c / (x.c + p.kappa);
      // Behaviour (collaborative + co-visitation) is trusted in proportion to how many shoppers back the pair.
      const score = alpha * (x.collab + p.beta * x.covis) + (1 - alpha) * x.content;
      if (score > 0.01) row.push({ id: items[j]!.id, score, content: x.content, collab: Math.max(x.collab, 0.5 * x.covis) });
    }
    row.sort((a, b) => b.score - a.score);
    out.set(items[i]!.id, row.slice(0, p.k));
  }
  return out;
}

export type CatalogMeta = { category?: string | null; subcategory?: string | null; popularity: number };

/** Personal ranking from a shopper's history. `neighbours` may come from memory or the DB. */
export function rankForUser(
  history: { item: string; type: Interaction["type"]; at: number }[],
  neighbours: Map<string, Neighbour[]>,
  catalog: Map<string, CatalogMeta>,
  opts: Partial<Params> & { k?: number; exclude?: Set<string>; now?: number } = {},
) {
  const p = { ...DEFAULT_PARAMS, ...opts };
  const k = opts.k ?? 12;
  const now = opts.now ?? Date.now();
  const halfLife = p.halfLifeDays * 86_400_000;
  const exclude = opts.exclude ?? new Set<string>();
  const decay = (at: number) => Math.pow(0.5, Math.max(0, now - at) / halfLife);

  const scores = new Map<string, number>();
  const engaged = new Map<string, number>();
  const subAffinity = new Map<string, number>();
  let affTotal = 0;
  for (const h of history) {
    const w = EVENT_WEIGHT[h.type] * decay(h.at);
    engaged.set(h.item, (engaged.get(h.item) ?? 0) + w);
    const sub = catalog.get(h.item)?.subcategory;
    if (sub) {
      subAffinity.set(sub, (subAffinity.get(sub) ?? 0) + w);
      affTotal += w;
    }
    for (const nb of neighbours.get(h.item) ?? []) {
      if (exclude.has(nb.id)) continue;
      scores.set(nb.id, (scores.get(nb.id) ?? 0) + w * nb.score);
    }
  }
  let maxScore = 1e-9;
  for (const s of scores.values()) maxScore = Math.max(maxScore, s);
  let maxEng = 1e-9;
  for (const w of engaged.values()) maxEng = Math.max(maxEng, w);
  // Things they looked at, saved or carted but have not bought are strong candidates in their own right.
  if (p.reengage > 0)
    for (const [id, w] of engaged) if (!exclude.has(id)) scores.set(id, (scores.get(id) ?? 0) + p.reengage * maxScore * (w / maxEng));

  let maxPop = 1;
  for (const id of scores.keys()) maxPop = Math.max(maxPop, catalog.get(id)?.popularity ?? 0);
  const candidates = [...scores.entries()].map(([id, s]) => {
    const meta = catalog.get(id);
    const aff = meta?.subcategory && affTotal ? (subAffinity.get(meta.subcategory) ?? 0) / affTotal : 0;
    return { id, score: s / maxScore + p.affinity * aff + p.pop * ((meta?.popularity ?? 0) / maxPop) };
  });
  candidates.sort((a, b) => b.score - a.score);

  // MMR-style diversity: penalise repeating a sub-category already picked.
  const group = (id: string) => {
    const m = catalog.get(id);
    return m?.subcategory ?? m?.category ?? "";
  };
  const picked: { id: string; score: number }[] = [];
  const seen = new Map<string, number>();
  const pool = candidates.slice(0, k * 4);
  while (picked.length < k && pool.length) {
    let best = 0;
    let bestVal = -Infinity;
    pool.forEach((c, idx) => {
      const val = c.score - p.diversity * (seen.get(group(c.id)) ?? 0);
      if (val > bestVal) [best, bestVal] = [idx, val];
    });
    const [c] = pool.splice(best, 1);
    picked.push(c!);
    seen.set(group(c!.id), (seen.get(group(c!.id)) ?? 0) + 1);
  }
  return picked;
}

export function popularityRanking(catalog: Map<string, { popularity: number }>, exclude = new Set<string>(), k = 12) {
  return [...catalog.entries()]
    .filter(([id]) => !exclude.has(id))
    .sort((a, b) => b[1].popularity - a[1].popularity)
    .slice(0, k)
    .map(([id, c]) => ({ id, score: c.popularity }));
}
