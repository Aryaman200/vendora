import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ProductGrid, productCardSelect } from "@/components/product-card";
import { EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { HeartIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Wishlist" };

export default async function WishlistPage() {
  const user = await requireUser(undefined, "/wishlist");
  const items = await db.wishlistItem.findMany({
    where: { userId: user.id, product: { status: "ACTIVE" } },
    orderBy: { createdAt: "desc" },
    select: { product: { select: productCardSelect } },
  });
  return (
    <div>
      <PageHeader title="Wishlist" description={items.length ? `${items.length} saved ${items.length === 1 ? "item" : "items"}` : undefined} />
      {items.length ? (
        <ProductGrid products={items.map((i) => i.product)} />
      ) : (
        <EmptyState icon={<HeartIcon />} title="Nothing saved yet" description="Tap the heart on any product to keep it here." action={<Link href="/products" className={buttonClass("primary")}>Browse products</Link>} />
      )}
    </div>
  );
}
