import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import { requireSeller } from "@/lib/auth";
import { formatPrice } from "@/lib/utils";
import { deleteProduct } from "@/app/actions/seller";
import { Alert, Card, EmptyState, Input, PageHeader, StatusBadge, buttonClass } from "@/components/ui";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Pagination } from "@/components/pagination";
import { PlusIcon } from "@/components/icons";

export const metadata = { title: "Products" };

const PER_PAGE = 50;

export default async function SellerProducts({ searchParams }: { searchParams: Promise<{ created?: string; page?: string; q?: string }> }) {
  const { storeId } = await requireSeller();
  const { created, page: pageParam, q: rawQ } = await searchParams;
  const q = rawQ?.trim().slice(0, 80) || undefined;
  const where = { storeId, ...(q && { title: { contains: q } }) };
  const total = await db.product.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam) || 1));
  const products = await db.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: { id: true, title: true, slug: true, imageUrl: true, priceCents: true, stock: true, status: true, category: { select: { name: true } }, _count: { select: { orderItems: true } } },
  });
  return (
    <>
      <PageHeader
        title="Products"
        description={`${total.toLocaleString("en-IN")} ${q ? `matching “${q}”` : "products in your catalog"}`}
        actions={<Link href="/seller/products/new" className={buttonClass("primary")}><PlusIcon width={16} height={16} /> New product</Link>}
      />
      {created && <div className="mb-4"><Alert tone="green">Product created.</Alert></div>}
      <form className="mb-4 flex max-w-md gap-2" role="search">
        <label htmlFor="seller-q" className="sr-only">Search your products</label>
        <Input id="seller-q" name="q" defaultValue={q} placeholder="Search your products" />
        <button className={buttonClass("secondary")}>Search</button>
      </form>
      {products.length === 0 ? (
        <EmptyState title={q ? "No matching products" : "No products yet"} description={q ? "Try a different word." : "Add your first product to start selling."} action={<Link href="/seller/products/new" className={buttonClass()}>Add product</Link>} />
      ) : (
        <Card flush className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Product</th><th>Status</th><th>Price</th><th>Stock</th><th>Sold</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-sunk"><Image src={p.imageUrl} alt="" fill sizes="40px" className="object-cover" /></div>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{p.title}</p>
                        <p className="text-xs text-muted">{p.category?.name ?? "Uncategorized"}</p>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={p.status} /></td>
                  <td className="tabular-nums">{formatPrice(p.priceCents)}</td>
                  <td className={p.stock <= 5 ? "font-medium text-amber-600" : ""}>{p.stock}</td>
                  <td>{p._count.orderItems}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Link href={`/seller/products/${p.id}`} className={buttonClass("ghost", "sm")}>Edit</Link>
                      <form action={deleteProduct}>
                        <input type="hidden" name="id" value={p.id} />
                        <ConfirmSubmit
                          message={p._count.orderItems ? `Archive “${p.title}”? It will be hidden from the store; its order history is kept.` : `Delete “${p.title}”? This cannot be undone.`}
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          {p._count.orderItems ? "Archive" : "Delete"}
                        </ConfirmSubmit>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Pagination page={page} totalPages={totalPages} params={{ q }} />
    </>
  );
}
