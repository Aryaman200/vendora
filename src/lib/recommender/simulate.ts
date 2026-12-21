/**
 * Synthetic shopper simulator used to seed demo behaviour and to evaluate the recommender offline.
 * Shoppers have latent tastes (a favourite sub-category, a second interest, favourite brands, a budget)
 * and browse in sessions that mix "more like this", complementary items (phone → case) and serendipity,
 * the same structure real clickstreams show, so collaborative, sequential and content signals all exist.
 * Sparse throughout, so it runs on catalogues of tens of thousands of products.
 */
import { contentNeighbours, type CatalogItem, type ContentIndex, type Interaction } from "./core";

export function prng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Source pattern → what people tend to look at next. Matched against title + sub-category. */
const COMPLEMENTS: [RegExp, RegExp][] = [
  [/smartphone|\biphone\b|galaxy s|5g phone|mobile phone|cell phone/, /phone case|screen protector|tempered glass|charger|charging cable|usb.?c cable|earbuds|power bank|phone holder|pop ?socket/],
  [/\blaptop\b|notebook|chromebook|macbook/, /laptop (bag|sleeve|stand|backpack)|wireless mouse|keyboard|usb.?c hub|docking|ssd|flash drive|webcam|cooling pad/],
  [/\bmouse\b/, /mouse pad|keyboard|wrist rest/],
  [/keyboard/, /\bmouse\b|wrist rest|keycap/],
  [/\btablet\b|\bipad\b|kindle|fire hd/, /tablet case|ipad case|stylus|screen protector|keyboard case|tablet stand/],
  [/camera|dslr|mirrorless|gopro/, /memory card|sd card|tripod|camera bag|lens|battery|ring light|gimbal/],
  [/\btv\b|television|projector|monitor/, /hdmi|wall mount|soundbar|streaming|remote|tv stand|display ?port/],
  [/earbuds|headphones|earphones/, /charging case|ear tips|headphone stand|bluetooth adapter|speaker/],
  [/smart ?watch|fitness tracker/, /watch band|watch strap|charger|screen protector/],
  [/printer/, /ink|toner|paper|usb cable/],
  [/router|wi.?fi|mesh/, /ethernet cable|network switch|extender/],
  [/coffee maker|espresso|keurig/, /coffee filter|mug|grinder|descaling|k.?cup/],
  [/cookware|frying pan|skillet|saucepan|pot set/, /spatula|utensil|cutting board|oven mitt|lid/],
  [/knife/, /cutting board|knife sharpener|knife block/],
  [/sheet set|bed sheet|duvet|comforter/, /pillow|pillowcase|mattress (topper|protector)|blanket/],
  [/shower curtain/, /bath mat|shower curtain (rings|hooks|liner)|towel/],
  [/shampoo/, /conditioner|hair mask|hair oil|scalp/],
  [/conditioner/, /shampoo|leave.?in|hair mask/],
  [/cleanser|face wash/, /moisturi[sz]er|toner|serum|sunscreen/],
  [/serum|retinol|vitamin c/, /moisturi[sz]er|sunscreen|eye cream/],
  [/foundation|concealer/, /makeup sponge|setting spray|powder|primer|brush/],
  [/nail polish|gel polish/, /top coat|base coat|nail lamp|nail file|remover/],
  [/hair dryer|flat iron|curling/, /heat protectant|hair brush|clips|diffuser/],
  [/dress\b|gown/, /heels|sandals|necklace|earrings|clutch|handbag/],
  [/jeans|trousers|pants/, /t.?shirt|belt|sneakers|shirt/],
  [/t.?shirt|polo|shirt\b/, /jeans|shorts|joggers|sneakers|cap/],
  [/sneakers|running shoes|boots/, /socks|insoles|shoe (cleaner|horn)/],
  [/necklace|bracelet|earrings|ring\b/, /jewelry (box|organizer)|earrings|necklace|bracelet/],
];

export type SimOptions = { users: number; seed?: number; now?: number; days?: number; content?: ContentIndex };

export function simulateShoppers(items: CatalogItem[], opts: SimOptions) {
  const rand = prng(opts.seed ?? 7);
  const now = opts.now ?? Date.now();
  const span = (opts.days ?? 60) * 86_400_000;
  const n = items.length;
  const content = opts.content ?? contentNeighbours(items, 40);
  const text = items.map((i) => `${i.title} ${i.subcategory ?? ""}`.toLowerCase());
  const maxPop = Math.max(1, ...items.map((i) => i.popularity));

  const bySub = new Map<string, number[]>();
  const byCat = new Map<string, number[]>();
  items.forEach((it, i) => {
    const s = it.subcategory ?? it.category ?? "";
    (bySub.get(s) ?? bySub.set(s, []).get(s)!).push(i);
    const c = it.category ?? "";
    (byCat.get(c) ?? byCat.set(c, []).get(c)!).push(i);
  });
  const subs = [...bySub.keys()];
  const subWeights = subs.map((s) => Math.pow(bySub.get(s)!.length, 0.7));
  const ruleTargets = COMPLEMENTS.map(([, b]) => items.map((_, j) => j).filter((j) => b.test(text[j]!)));
  const rulesFor = new Map<number, number[]>();
  const complementRules = (i: number) =>
    rulesFor.get(i) ?? rulesFor.set(i, COMPLEMENTS.map(([a], r) => (a.test(text[i]!) && ruleTargets[r]!.length ? r : -1)).filter((r) => r >= 0)).get(i)!;

  const pickIndex = (w: ArrayLike<number>) => {
    let total = 0;
    for (let i = 0; i < w.length; i++) total += w[i]!;
    let r = rand() * total;
    for (let i = 0; i < w.length; i++) if ((r -= w[i]!) <= 0) return i;
    return w.length - 1;
  };
  const median = (xs: number[]) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 100_000;

  const events: Interaction[] = [];
  for (let u = 0; u < opts.users; u++) {
    const user = `sim-${u}`;
    const main = subs[pickIndex(subWeights)]!;
    const mainItems = bySub.get(main)!;
    const dept = items[mainItems[0]!]!.category ?? "";
    const deptSubs = subs.filter((s) => s !== main && items[bySub.get(s)![0]!]!.category === dept);
    const second = rand() < 0.5 && deptSubs.length ? deptSubs[Math.floor(rand() * deptSubs.length)]! : subs[pickIndex(subWeights)]!;
    const brands = new Set([0, 1].map(() => items[mainItems[Math.floor(rand() * mainItems.length)]!]!.brand).filter(Boolean));
    const budget = median(mainItems.map((i) => items[i]!.priceCents)) * Math.exp((rand() - 0.5) * 1.2);

    // Taste over a personal candidate pool (main + second interest + the rest of the main department).
    const affinity = new Map<number, number>();
    const score = (j: number) => {
      const it = items[j]!;
      let a = (it.subcategory ?? it.category) === main ? 2.2 : (it.subcategory ?? it.category) === second ? 1.4 : it.category === dept ? 0.2 : -1;
      if (it.brand && brands.has(it.brand)) a += 1.2;
      a -= Math.abs(Math.log(it.priceCents / budget)) * 0.45;
      a += 0.9 * (it.popularity / maxPop);
      return Math.exp(a);
    };
    const pool = [...new Set([...mainItems, ...(bySub.get(second) ?? []), ...(byCat.get(dept) ?? [])])];
    const poolW = pool.map((j) => {
      const w = score(j);
      affinity.set(j, w);
      return w;
    });
    const aff = (j: number) => affinity.get(j) ?? score(j) * 0.5;

    const sessions = 2 + Math.floor(rand() * 6);
    const starts = Array.from({ length: sessions }, () => now - span + rand() * (span - 3_600_000)).sort((a, b) => a - b);
    for (const t of starts) {
      let current = pool[pickIndex(poolW)]!;
      const length = 2 + Math.floor(rand() * 6);
      for (let step = 0; step < length; step++) {
        const at = Math.min(now - 60_000, t + step * 90_000);
        const id = items[current]!.id;
        events.push({ user, item: id, type: "VIEW", at });
        const intent = rand();
        if (intent < 0.2) {
          events.push({ user, item: id, type: "CART", at: at + 30_000 });
          if (rand() < 0.55) events.push({ user, item: id, type: "PURCHASE", at: at + 60_000 });
        } else if (intent < 0.27) events.push({ user, item: id, type: "WISHLIST", at: at + 20_000 });

        // next hop
        const r = rand();
        const rules = complementRules(current);
        if (r < 0.25 && rules.length) {
          const targets = ruleTargets[rules[Math.floor(rand() * rules.length)]!]!;
          const sample = Array.from({ length: Math.min(40, targets.length) }, () => targets[Math.floor(rand() * targets.length)]!);
          current = sample[pickIndex(sample.map(aff))]!;
          continue;
        }
        if (r < 0.8 && content[current]!.length) {
          const row = content[current]!;
          current = row[pickIndex(row.map(({ j, s }) => s * s * aff(j)))]!.j;
          continue;
        }
        current = pool[pickIndex(poolW)]!;
      }
    }
  }
  void n;
  return events.sort((a, b) => a.at - b.at);
}
