"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { cartCount, readCart, setCartQty } from "@/lib/cart";
import { recordEvent } from "@/lib/events";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser } from "@/lib/auth";

const idSchema = z.string().cuid();
const qtySchema = z.coerce.number().int().min(0).max(99);

export type CartActionState = { ok: boolean; message?: string; count?: number; nonce?: number } | undefined;

/** Adds to the cart and reports back so the UI can confirm (button state + header badge). */
export async function addToCart(_: CartActionState, formData: FormData): Promise<CartActionState> {
  const limited = await rateLimit("cart", 60, 60_000);
  if (!limited.ok) return { ok: false, message: "Slow down a little and try again." };
  const id = idSchema.safeParse(formData.get("productId"));
  const qty = qtySchema.safeParse(formData.get("qty") ?? 1);
  if (!id.success || !qty.success || qty.data < 1) return { ok: false, message: "Couldn’t add this item." };

  const product = await db.product.findFirst({ where: { id: id.data, status: "ACTIVE" }, select: { stock: true } });
  if (!product || product.stock < 1) return { ok: false, message: "This item is out of stock." };

  const current = (await readCart()).find((l) => l.id === id.data)?.qty ?? 0;
  const next = Math.min(current + qty.data, product.stock, 99);
  if (next === current) return { ok: false, message: `Only ${product.stock} available.` };
  await setCartQty(id.data, next);
  await recordEvent(id.data, "CART");
  // No revalidatePath here: re-rendering the whole page on every add made the button wait on
  // streamed product rails. The header badge updates from the returned count instead, and the
  // cart page is always rendered fresh on navigation.
  return { ok: true, count: await cartCount(), nonce: Date.now() };
}

export async function updateCartQty(formData: FormData) {
  const id = idSchema.safeParse(formData.get("productId"));
  const qty = qtySchema.safeParse(formData.get("qty"));
  if (!id.success || !qty.success) return null;
  const product = await db.product.findUnique({ where: { id: id.data }, select: { stock: true } });
  await setCartQty(id.data, Math.min(qty.data, product?.stock ?? 0));
  return cartCount(); // the client refreshes the cart page itself (see CartLineControls)
}

export async function removeFromCart(formData: FormData) {
  const id = idSchema.safeParse(formData.get("productId"));
  if (!id.success) return null;
  await setCartQty(id.data, 0);
  return cartCount();
}


export async function toggleWishlist(formData: FormData) {
  const user = await getCurrentUser();
  const id = idSchema.safeParse(formData.get("productId"));
  if (!user || !id.success) return { ok: false, signedIn: !!user };
  const product = await db.product.findFirst({ where: { id: id.data, status: "ACTIVE" }, select: { id: true } });
  if (!product) return { ok: false, signedIn: true };
  const existing = await db.wishlistItem.findUnique({ where: { userId_productId: { userId: user.id, productId: id.data } } });
  if (existing) await db.wishlistItem.delete({ where: { id: existing.id } });
  else {
    await db.wishlistItem.create({ data: { userId: user.id, productId: id.data } });
    await recordEvent(id.data, "WISHLIST");
  }
  // The button calls router.refresh(); /wishlist is dynamic and always rendered fresh.
  return { ok: true, saved: !existing, signedIn: true };
}
