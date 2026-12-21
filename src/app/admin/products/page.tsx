import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { PRODUCT_STATUSES, formatPrice } from "@/lib/utils";
import { setProductStatus, toggleFeatured } from "@/app/actions/admin";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { StarIcon } from "@/components/icons";
import { AdminSearch } from "../search";
import { Pagination } from "@/components/pagination";

export const metadata = { title: "Products" };

const PER_PAGE = 50;

export default async function AdminProducts({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireAdmin();
  const { q, status, page: pageParam } = await searchParams;
  const statusFilter = PRODUCT_STATUSES.find((s) => s === status);
  const where = { ...(q && { title: { contains: q.slice(0, 100) } }), ...(statusFilter && { status: statusFilter }) };
  const total = await db.product.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam) || 1));
  const products = await db.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: { id: true, title: true, slug: true, imageUrl: true, priceCents: true, stock: true, status: true, featured: true, store: { select: { name: true } } },
  });
  return (
    <>
      <PageHeader title="Products" description="Moderate listings across all stores. Hidden products can’t be re-published by sellers." />
      <AdminSearch
        q={q}
        placeholder="Search products"
        extra={
          <select name="status" defaultValue={statusFilter ?? ""} aria-label="Filter by status" className="h-10 rounded-[var(--r-inner)] border border-field bg-surface px-3 text-sm">
            <option value="">All statuses</option>
            {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
          </select>
        }
      />
      <Card flush className="overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Product</th><th>Store</th><th>Price</th><th>Stock</th><th>Status</th><th className="text-right">Moderation</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="flex items-center gap-3">
                    <div className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-sunk"><Image src={p.imageUrl} alt="" fill sizes="40px" className="object-cover" /></div>
                    <Link href={`/products/${p.slug}`} className="max-w-56 truncate font-medium hover:underline">{p.title}</Link>
                  </div>
                </td>
                <td className="text-ink-2">{p.store.name}</td>
                <td className="tabular-nums">{formatPrice(p.priceCents)}</td>
                <td>{p.stock}</td>
                <td><StatusBadge status={p.status} /></td>
                <td>
                  <div className="flex justify-end gap-1">
                    <form action={toggleFeatured}>
                      <input type="hidden" name="id" value={p.id} />
                      <SubmitButton size="sm" variant="ghost" aria-label={p.featured ? "Unfeature" : "Feature"} title={p.featured ? "Unfeature" : "Feature on homepage"}>
                        <StarIcon width={15} height={15} className={p.featured ? "fill-amber-400 stroke-amber-400" : ""} />
                      </SubmitButton>
                    </form>
                    <form action={setProductStatus}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="status" value={p.status === "HIDDEN" ? "ACTIVE" : "HIDDEN"} />
                      <SubmitButton size="sm" variant={p.status === "HIDDEN" ? "secondary" : "danger"}>{p.status === "HIDDEN" ? "Restore" : "Hide"}</SubmitButton>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Pagination page={page} totalPages={totalPages} params={{ q, status: statusFilter }} />
    </>
  );
}
