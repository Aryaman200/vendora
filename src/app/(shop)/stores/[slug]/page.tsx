import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ProductGrid, productCardSelect } from "@/components/product-card";
import { EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const store = await db.store.findUnique({ where: { slug: (await params).slug }, select: { name: true, description: true } });
  return store ? { title: store.name, description: store.description ?? undefined } : { title: "Store not found" };
}

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await db.store.findUnique({
    where: { slug: (await params).slug },
    select: {
      name: true, description: true, createdAt: true,
      products: { where: { status: "ACTIVE" }, orderBy: [{ salesRank: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 60, select: productCardSelect },
    },
  });
  if (!store) notFound();
  return (
    <div className="container-x pt-8">
      <div className="surface pad-6 flex flex-wrap items-center gap-5">
        <div className="r-inner grid size-14 place-items-center bg-ink font-display text-xl font-semibold text-white">{store.name.charAt(0)}</div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[28px] font-semibold leading-tight">{store.name}</h1>
          {store.description && <p className="mt-1 max-w-2xl text-ink-2">{store.description}</p>}
        </div>
        <p className="text-sm text-muted">{store.products.length} products · Selling since {formatDate(store.createdAt)}</p>
      </div>
      <div className="mt-8">
        {store.products.length ? <ProductGrid products={store.products} priorityCount={4} /> : <EmptyState title="No products yet" />}
      </div>
    </div>
  );
}
