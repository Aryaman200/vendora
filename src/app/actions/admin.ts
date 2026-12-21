"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { categorySchema } from "@/lib/validators";
import { ORDER_STATUSES, PRODUCT_STATUSES, ROLES, slugify } from "@/lib/utils";

const cuid = z.string().cuid();

export async function setUserRole(formData: FormData) {
  const admin = await requireAdmin();
  const id = cuid.parse(formData.get("id"));
  const role = z.enum(ROLES).parse(formData.get("role"));
  if (id === admin.id) return; // admins cannot demote themselves (avoids lock-out)
  await db.user.update({ where: { id }, data: { role } });
  await db.session.deleteMany({ where: { userId: id } }); // force re-auth with new privileges
  await audit(admin.id, "admin.user.role", id, { role });
  revalidatePath("/admin/users");
}

export async function setUserStatus(formData: FormData) {
  const admin = await requireAdmin();
  const id = cuid.parse(formData.get("id"));
  const status = z.enum(["ACTIVE", "SUSPENDED"]).parse(formData.get("status"));
  if (id === admin.id) return;
  await db.user.update({ where: { id }, data: { status } });
  if (status === "SUSPENDED") await db.session.deleteMany({ where: { userId: id } });
  await audit(admin.id, "admin.user.status", id, { status });
  revalidatePath("/admin/users");
}

export async function setProductStatus(formData: FormData) {
  const admin = await requireAdmin();
  const id = cuid.parse(formData.get("id"));
  const status = z.enum(PRODUCT_STATUSES).parse(formData.get("status"));
  await db.product.update({ where: { id }, data: { status } });
  await audit(admin.id, "admin.product.status", id, { status });
  revalidatePath("/admin/products");
  revalidatePath("/products");
}

export async function toggleFeatured(formData: FormData) {
  const admin = await requireAdmin();
  const id = cuid.parse(formData.get("id"));
  const p = await db.product.findUniqueOrThrow({ where: { id }, select: { featured: true } });
  await db.product.update({ where: { id }, data: { featured: !p.featured } });
  await audit(admin.id, "admin.product.featured", id, { featured: !p.featured });
  revalidatePath("/admin/products");
  revalidatePath("/");
}

export async function setOrderStatus(formData: FormData) {
  const admin = await requireAdmin();
  const id = cuid.parse(formData.get("id"));
  const status = z.enum(ORDER_STATUSES).parse(formData.get("status"));
  await db.order.update({ where: { id }, data: { status } });
  await audit(admin.id, "admin.order.status", id, { status });
  revalidatePath("/admin/orders");
}

export async function createCategory(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const c = await db.category.upsert({
    where: { slug: slugify(parsed.data.name) },
    update: {},
    create: { name: parsed.data.name, slug: slugify(parsed.data.name) },
  });
  await audit(admin.id, "admin.category.create", c.id);
  revalidatePath("/admin/categories");
}

export async function deleteCategory(formData: FormData) {
  const admin = await requireAdmin();
  const id = cuid.parse(formData.get("id"));
  await db.category.delete({ where: { id } });
  await audit(admin.id, "admin.category.delete", id);
  revalidatePath("/admin/categories");
}

export async function rebuildRecs() {
  const admin = await requireAdmin();
  const { rebuildRecommendations } = await import("@/lib/recommender/build");
  const stats = await rebuildRecommendations(db);
  await audit(admin.id, "admin.recs.rebuild", undefined, stats);
  revalidatePath("/", "layout");
}
