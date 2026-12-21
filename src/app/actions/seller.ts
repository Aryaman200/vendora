"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSeller, requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fieldErrors, productSchema, storeSchema, type FormState } from "@/lib/validators";
import { FULFILLMENT_STATUSES, slugify } from "@/lib/utils";

const suffix = () => Math.random().toString(36).slice(2, 7);

export async function createProduct(_: FormState, formData: FormData): Promise<FormState> {
  const seller = await requireSeller();
  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  const { price, compareAt, ...rest } = parsed.data;

  const product = await db.product.create({
    data: { ...rest, priceCents: price, compareAtCents: compareAt, storeId: seller.storeId, slug: `${slugify(rest.title)}-${suffix()}` },
  });
  await audit(seller.id, "product.create", product.id);
  revalidatePath("/seller/products");
  redirect("/seller/products?created=1");
}

export async function updateProduct(_: FormState, formData: FormData): Promise<FormState> {
  const seller = await requireSeller();
  const id = z.string().cuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid product." };
  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  const { price, compareAt, ...rest } = parsed.data;

  // Ownership check is part of the WHERE clause (prevents IDOR).
  // Sellers cannot un-hide a product an admin has moderated.
  const res = await db.product.updateMany({
    where: { id: id.data, storeId: seller.storeId, status: { not: "HIDDEN" } },
    data: { ...rest, priceCents: price, compareAtCents: compareAt },
  });
  if (res.count === 0) return { ok: false, message: "Product not found or locked by moderation." };
  await audit(seller.id, "product.update", id.data);
  revalidatePath("/seller/products");
  revalidatePath("/products");
  return { ok: true, message: "Saved." };
}

export async function deleteProduct(formData: FormData) {
  const seller = await requireSeller();
  const id = z.string().cuid().parse(formData.get("id"));
  const sold = await db.orderItem.count({ where: { productId: id } });
  // Products with order history are archived (DRAFT) rather than deleted to keep records intact.
  if (sold > 0) await db.product.updateMany({ where: { id, storeId: seller.storeId }, data: { status: "DRAFT" } });
  else await db.product.deleteMany({ where: { id, storeId: seller.storeId } });
  await audit(seller.id, sold > 0 ? "product.archive" : "product.delete", id);
  revalidatePath("/seller/products");
}

export async function updateFulfillment(formData: FormData) {
  const seller = await requireSeller();
  const id = z.string().cuid().parse(formData.get("id"));
  const status = z.enum(FULFILLMENT_STATUSES).parse(formData.get("status"));
  // Only paid orders can be fulfilled; unpaid or cancelled orders are locked (their stock was released).
  const res = await db.orderItem.updateMany({
    where: { id, storeId: seller.storeId, fulfillment: { not: "CANCELLED" }, order: { status: { in: ["PAID", "SHIPPED", "DELIVERED"] } } },
    data: { fulfillment: status },
  });
  if (res.count) {
    // Roll item fulfillment up to the order status.
    const item = await db.orderItem.findUnique({ where: { id }, select: { orderId: true } });
    if (item) {
      const items = await db.orderItem.findMany({ where: { orderId: item.orderId }, select: { fulfillment: true } });
      const live = items.filter((i) => i.fulfillment !== "CANCELLED");
      const next = live.length === 0 ? "CANCELLED" : live.every((i) => i.fulfillment === "DELIVERED") ? "DELIVERED" : live.every((i) => i.fulfillment !== "PROCESSING") ? "SHIPPED" : undefined;
      if (next) await db.order.update({ where: { id: item.orderId }, data: { status: next } });
    }
    await audit(seller.id, "order_item.fulfillment", id, { status });
  }
  revalidatePath("/seller/orders");
}

export async function updateStore(_: FormState, formData: FormData): Promise<FormState> {
  const seller = await requireSeller();
  const parsed = storeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  await db.store.update({ where: { id: seller.storeId }, data: parsed.data });
  await audit(seller.id, "store.update", seller.storeId);
  revalidatePath("/seller", "layout");
  return { ok: true, message: "Store updated." };
}

export async function createStore(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser(["SELLER", "ADMIN", "BUYER"], "/seller/onboarding");
  if (user.storeId) redirect("/seller");
  const parsed = storeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  await db.$transaction([
    db.store.create({ data: { ...parsed.data, ownerId: user.id, slug: `${slugify(parsed.data.name)}-${suffix()}` } }),
    ...(user.role === "BUYER" ? [db.user.update({ where: { id: user.id }, data: { role: "SELLER" } })] : []),
  ]);
  await audit(user.id, "store.create", user.id);
  redirect("/seller");
}
