/**
 * Catalogue content policy: women's and girls' intimate and body-revealing apparel (lingerie, innerwear, hosiery,
 * swimwear) and intimate-care items are kept off the storefront. They are stored with status HIDDEN, so
 * they never appear in browse, search, recommendations or demo orders, and an admin can still see them.
 * Edit the lists below to change what a deployment treats as sensitive.
 */

/** Category-path segments that are always sensitive inside women's / girls' clothing. */
const SENSITIVE_PATHS = /swimsuits? & cover|swimwear|socks & hosiery|hosiery|intimates?|underwear|shapewear/i;

/** "Lingerie, Sleep & Lounge" mixes lingerie with ordinary pyjamas: hide it unless the title is clearly loungewear. */
const LINGERIE_PATH = /lingerie|nightwear/i;
const PLAIN_LOUNGEWEAR = /\b(pajamas?|pyjamas?|lounge (set|pants)|robes?|bathrobes?|joggers?|sweatpants|sweatshirts?|hoodies?|slippers?|palazzo|pants)\b/i;

/** Title words for the same kinds of products (catches listings filed under broader categories). */
const SENSITIVE_APPAREL =
  /\b(bras?|bralettes?|brassieres?|lingerie|panty|panties|thongs?|g-?strings?|hipsters?|boyshorts?|knickers|underwear|innerwear|shapewear|body ?shapers?|corsets?|bustiers?|bodysuits?|garters?|thigh[- ]highs?|stockings|pantyhose|fishnets?|bikinis?|swimsuits?|swimwear|bathing suits?|tankinis?|monokinis?|nighties?|negligees?|chemises?|pasties|nipple covers?|push[- ]up|sexy|seductive|boudoir|erotic|butt[- ]lift(ing)?|scrunch butt|booty)\b/i;

/** Intimate-care products, wherever they are filed. */
const SENSITIVE_CARE = /\b(intimate (wash|care|hygiene)|feminine (wash|hygiene)|vaginal|bikini (trimmer|line)|breast (lift|enhancement|pump|tape)|nipple)\b/i;

const WOMENS = /\b(women|womens|women's|women’s|ladies|girls|girl's|girl|female|maternity)\b/gi;
const MENS = /\b(men|mens|men's|men’s|boys?|boy's|male)\b/i;

export function isSensitiveProduct(p: { title: string; category?: string | null; subcategory?: string | null; path?: string[] | null }) {
  const where = [p.category ?? "", p.subcategory ?? "", ...(p.path ?? [])].join(" > ");
  const text = `${where} ${p.title}`;
  if (SENSITIVE_CARE.test(p.title)) return true;
  if (p.category !== "Clothing & Accessories") return false;
  // Women's and girls' items, plus unlabelled ones (lingerie listings often omit "women").
  // Clearly men's or boys' items are out of scope.
  const forWomen = new RegExp(WOMENS.source, "i").test(text);
  const forMen = MENS.test(text.replace(WOMENS, ""));
  if (forMen && !forWomen) return false;
  if (/shoes|jewelry|jewellery|watches|handbags/i.test(where)) return false;
  // Baby "bodysuits" are rompers; only swimwear counts there.
  if (/baby/i.test(where) && !/swim|bikini|bathing suit/i.test(p.title)) return false;
  if (SENSITIVE_PATHS.test(where) || SENSITIVE_APPAREL.test(p.title)) return true;
  return forWomen && LINGERIE_PATH.test(where) && !PLAIN_LOUNGEWEAR.test(p.title);
}
