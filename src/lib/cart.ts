import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "./db";
import { getCurrentUser } from "./auth";
import { isSecureRequest } from "./http";

/**
 * Cart storage:
 *  - signed-in users: CartItem rows (persist across devices)
 *  - guests: an httpOnly cookie holding only [{id, qty}], merged into the DB on sign-in.
 * Prices, stock and availability are ALWAYS re-read from the database, so tampering with the
 * cookie cannot change what a customer pays.
 */
const CART_COOKIE = "vendora_cart";
const MAX_LINES = 50;
const cartSchema = z.array(z.object({ id: z.string().max(40), qty: z.number().int().min(1).max(99) })).max(MAX_LINES);
export type CartLine = z.infer<typeof cartSchema>[number];

async function readCookieCart(): Promise<CartLine[]> {
  const raw = (await cookies()).get(CART_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed = cartSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function writeCookieCart(lines: CartLine[]) {
  (await cookies()).set(CART_COOKIE, JSON.stringify(lines.slice(0, MAX_LINES)), {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function readCart(): Promise<CartLine[]> {
  const user = await getCurrentUser();
  if (!user) return readCookieCart();
  const rows = await db.cartItem.findMany({ where: { userId: user.id }, orderBy: { addedAt: "asc" }, select: { productId: true, quantity: true } });
  return rows.map((r) => ({ id: r.productId, qty: r.quantity }));
}

/** Counts only lines that still exist and are buyable, so the badge always matches the cart page. */
export async function cartCount() {
  const lines = await readCart();
  if (!lines.length) return 0;
  const live = await db.product.findMany({ where: { id: { in: lines.map((l) => l.id) }, status: "ACTIVE", stock: { gt: 0 } }, select: { id: true } });
  const ok = new Set(live.map((p) => p.id));
  return lines.reduce((s, l) => s + (ok.has(l.id) ? l.qty : 0), 0);
}

/** Sets the absolute quantity of a line (0 removes it). */
export async function setCartQty(productId: string, qty: number) {
  const user = await getCurrentUser();
  if (user) {
    if (qty <= 0) await db.cartItem.deleteMany({ where: { userId: user.id, productId } });
    else
      await db.cartItem.upsert({
        where: { userId_productId: { userId: user.id, productId } },
        create: { userId: user.id, productId, quantity: qty },
        update: { quantity: qty },
      });
    return;
  }
  const lines = (await readCookieCart()).filter((l) => l.id !== productId);
  if (qty > 0) lines.push({ id: productId, qty });
  await writeCookieCart(lines);
}

export async function clearCart() {
  const user = await getCurrentUser();
  if (user) await db.cartItem.deleteMany({ where: { userId: user.id } });
  (await cookies()).delete(CART_COOKIE);
}

/** Called right after sign-in/sign-up: moves the guest cookie cart into the user's DB cart. */
export async function mergeGuestCart(userId: string) {
  const lines = await readCookieCart();
  if (!lines.length) return;
  const existing = await db.cartItem.findMany({ where: { userId }, select: { productId: true, quantity: true } });
  const have = new Map(existing.map((e) => [e.productId, e.quantity]));
  const valid = await db.product.findMany({ where: { id: { in: lines.map((l) => l.id) }, status: "ACTIVE" }, select: { id: true, stock: true } });
  const stock = new Map(valid.map((v) => [v.id, v.stock]));
  await db.$transaction(
    lines
      .filter((l) => stock.has(l.id))
      .map((l) => {
        const qty = Math.min((have.get(l.id) ?? 0) + l.qty, stock.get(l.id)!, 99);
        return db.cartItem.upsert({
          where: { userId_productId: { userId, productId: l.id } },
          create: { userId, productId: l.id, quantity: qty },
          update: { quantity: qty },
        });
      }),
  );
  (await cookies()).delete(CART_COOKIE);
}

export const SHIPPING_FREE_OVER = 49900; // ₹499
export const SHIPPING_FLAT = 4900; // ₹49
export const GST_RATE = 0.18; // displayed prices are GST-inclusive (Indian MRP convention)

export function computeTotals(subtotalCents: number) {
  const shippingCents = subtotalCents === 0 || subtotalCents >= SHIPPING_FREE_OVER ? 0 : SHIPPING_FLAT;
  // Tax is already inside the price; we only report the GST component for the invoice.
  const taxCents = Math.round(subtotalCents - subtotalCents / (1 + GST_RATE));
  return { subtotalCents, shippingCents, taxCents, totalCents: subtotalCents + shippingCents };
}

/** Hydrates cart lines with live product data and drops anything unavailable. */
export async function getCartDetails() {
  const lines = await readCart();
  if (!lines.length) return { items: [], ...computeTotals(0), count: 0 };
  const products = await db.product.findMany({
    where: { id: { in: lines.map((l) => l.id) }, status: "ACTIVE" },
    select: { id: true, title: true, slug: true, brand: true, priceCents: true, compareAtCents: true, imageUrl: true, stock: true, storeId: true, store: { select: { name: true } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const items = lines
    .map((l) => {
      const p = byId.get(l.id);
      if (!p || p.stock <= 0) return null;
      const qty = Math.min(l.qty, p.stock);
      return { ...p, qty, lineCents: qty * p.priceCents };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const subtotal = items.reduce((s, i) => s + i.lineCents, 0);
  return { items, ...computeTotals(subtotal), count: items.reduce((s, i) => s + i.qty, 0) };
}
