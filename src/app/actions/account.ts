"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { hashPassword, requireUser, SESSION_COOKIE, sessionIdFromToken, verifyPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { addressSchema, fieldErrors, formValues, passwordChangeSchema, profileSchema, reviewSchema, type FormState } from "@/lib/validators";
import { rateLimit } from "@/lib/rate-limit";

export async function updateProfile(_: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/account");
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  await db.user.update({ where: { id: user.id }, data: parsed.data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

/** Creates or edits an address. Edits are scoped to the owner, so a forged id cannot touch another user’s row. */
export async function saveAddress(_: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/account/addresses");
  const parsed = addressSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  const a = parsed.data;
  const data = { label: a.label, name: a.shipName, phone: a.shipPhone, line1: a.shipLine1, line2: a.shipLine2, city: a.shipCity, state: a.shipState, postal: a.shipPostal };
  const count = await db.address.count({ where: { userId: user.id } });
  if (!a.id && count >= 10) return { ok: false, message: "You can save up to 10 addresses. Delete one first.", values: formValues(formData) };
  const ok = await db.$transaction(async (tx) => {
    const makeDefault = a.makeDefault === "on" || count === 0;
    if (makeDefault) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    if (a.id) {
      const r = await tx.address.updateMany({ where: { id: a.id, userId: user.id }, data: { ...data, ...(makeDefault ? { isDefault: true } : {}) } });
      return r.count === 1;
    }
    await tx.address.create({ data: { ...data, userId: user.id, isDefault: makeDefault } });
    return true;
  });
  if (!ok) return { ok: false, message: "That address no longer exists." };
  revalidatePath("/", "layout");
  revalidatePath("/checkout");
  return { ok: true, message: a.id ? "Address updated." : "Address saved." };
}

export async function changePassword(_: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/account/security");
  const limited = await rateLimit(`pw-change:${user.id}`, 5, 15 * 60_000);
  if (!limited.ok) return { ok: false, message: "Too many attempts. Try again in a few minutes." };
  const parsed = passwordChangeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, errors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(parsed.data.current, row.passwordHash))) return { ok: false, errors: { current: ["That’s not your current password"] } };
  const currentId = sessionIdFromToken((await cookies()).get(SESSION_COOKIE)?.value ?? "");
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.next), passwordChangedAt: new Date() } }),
    // A changed password should lock out anyone else holding a session.
    db.session.deleteMany({ where: { userId: user.id, id: { not: currentId } } }),
  ]);
  await audit(user.id, "user.password_changed", user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Password changed. Other devices were signed out." };
}

export async function revokeSession(formData: FormData) {
  const user = await requireUser(undefined, "/account/security");
  const id = z.string().regex(/^[\w-]{20,128}$/).safeParse(formData.get("id"));
  if (!id.success) return;
  const currentId = sessionIdFromToken((await cookies()).get(SESSION_COOKIE)?.value ?? "");
  if (id.data === currentId) return; // use Sign out for this device
  await db.session.deleteMany({ where: { id: id.data, userId: user.id } });
  await audit(user.id, "user.session_revoked", user.id);
  revalidatePath("/account/security");
}

const idSchema = z.string().cuid();

export async function deleteAddress(formData: FormData) {
  const user = await requireUser(undefined, "/account");
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return;
  // Scoped to the owner: deleteMany with userId never touches someone else's row.
  await db.address.deleteMany({ where: { id: id.data, userId: user.id } });
  revalidatePath("/", "layout");
  revalidatePath("/checkout");
}

export async function makeDefaultAddress(formData: FormData) {
  const user = await requireUser(undefined, "/account");
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return;
  await db.$transaction([
    db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } }),
    db.address.updateMany({ where: { id: id.data, userId: user.id }, data: { isDefault: true } }),
  ]);
  revalidatePath("/", "layout");
  revalidatePath("/checkout");
}

/** Only verified buyers (a paid order containing the product) can review it. */
export async function submitReview(_: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const limited = await rateLimit(`review:${user.id}`, 10, 60 * 60_000);
  if (!limited.ok) return { ok: false, message: "Too many reviews in a short time." };
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  const r = parsed.data;
  const bought = await db.orderItem.findFirst({ where: { productId: r.productId, order: { userId: user.id, status: { in: ["PAID", "SHIPPED", "DELIVERED"] } } } });
  if (!bought) return { ok: false, message: "Only customers who bought this item can review it." };
  // Keep the product aggregate (which includes imported ratings) in step with Vendora reviews.
  await db.$transaction(async (tx) => {
    const prev = await tx.review.findUnique({ where: { userId_productId: { userId: user.id, productId: r.productId } }, select: { rating: true } });
    await tx.review.upsert({
      where: { userId_productId: { userId: user.id, productId: r.productId } },
      create: { userId: user.id, productId: r.productId, rating: r.rating, title: r.title, body: r.body },
      update: { rating: r.rating, title: r.title, body: r.body },
    });
    const p = await tx.product.findUniqueOrThrow({ where: { id: r.productId }, select: { rating: true, ratingCount: true } });
    const total = p.rating * p.ratingCount + r.rating - (prev?.rating ?? 0);
    const count = p.ratingCount + (prev ? 0 : 1);
    await tx.product.update({ where: { id: r.productId }, data: { rating: Math.round((total / count) * 100) / 100, ratingCount: count } });
  });
  // The review form refreshes the product page itself; revalidating from here re-rendered the whole
  // page (with its streamed recommendation rails) inside the action response, which could hang.
  revalidatePath("/account/reviews");
  return { ok: true, message: "Thanks, your review is live." };
}

export async function deleteReview(formData: FormData) {
  const user = await requireUser();
  const productId = idSchema.safeParse(formData.get("productId"));
  if (!productId.success) return;
  const slug = await db.$transaction(async (tx) => {
    const review = await tx.review.findUnique({ where: { userId_productId: { userId: user.id, productId: productId.data } } });
    if (!review) return null;
    await tx.review.delete({ where: { id: review.id } });
    const p = await tx.product.findUniqueOrThrow({ where: { id: productId.data }, select: { rating: true, ratingCount: true, slug: true } });
    const count = Math.max(0, p.ratingCount - 1);
    const rating = count ? (p.rating * p.ratingCount - review.rating) / count : 0;
    await tx.product.update({ where: { id: productId.data }, data: { rating: Math.round(rating * 100) / 100, ratingCount: count } });
    return p.slug;
  });
  if (slug) revalidatePath("/account/reviews");
}
