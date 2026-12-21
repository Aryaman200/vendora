import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireSeller } from "@/lib/auth";
import { FULFILLMENT_STATUSES, cn, formatDate, formatPrice } from "@/lib/utils";
import { updateFulfillment } from "@/app/actions/seller";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { Pagination } from "@/components/pagination";

export const metadata = { title: "Orders" };

const PER_PAGE = 50;

export default async function SellerOrders({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const { storeId } = await requireSeller();
  const { status, page: pageParam } = await searchParams;
  const filter = FULFILLMENT_STATUSES.find((s) => s === status);
  // Unpaid checkouts are not orders yet: they only appear once payment is captured.
  const where = { storeId, order: { status: { not: "PENDING" } }, ...(filter && { fulfillment: filter }) };
  const total = await db.orderItem.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam) || 1));
  const items = await db.orderItem.findMany({
    where,
    orderBy: [{ order: { createdAt: "desc" } }, { id: "asc" }],
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    // Sellers only see what they need to fulfil — no customer email or payment refs.
    select: {
      id: true, title: true, imageUrl: true, quantity: true, unitCents: true, fulfillment: true,
      order: { select: { number: true, createdAt: true, status: true, shipName: true, shipCity: true, shipCountry: true } },
    },
  });

  return (
    <>
      <PageHeader title="Orders" description="Fulfil items sold from your store." />
      <div className="mb-4 flex flex-wrap gap-2">
        {[undefined, ...FULFILLMENT_STATUSES].map((s) => (
          <Link key={s ?? "all"} href={s ? `?status=${s}` : "?"} className={cn("rounded-[var(--r-inner)] border px-3 py-1.5 text-sm font-medium", filter === s ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-line-strong")}>
            {s ? s.charAt(0) + s.slice(1).toLowerCase() : "All"}
          </Link>
        ))}
      </div>
      {items.length === 0 ? (
        <EmptyState title="No orders here" description="Orders containing your products will appear here." />
      ) : (
        <Card flush className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Order</th><th>Item</th><th>Ship to</th><th>Total</th><th>Status</th><th className="text-right">Update</th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td><p className="font-medium">#{i.order.number}</p><p className="text-xs text-muted">{formatDate(i.order.createdAt)}</p></td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-sunk"><Image src={i.imageUrl} alt="" fill sizes="36px" className="object-cover" /></div>
                      <span className="block max-w-56 truncate">{i.title} <span className="text-muted">×{i.quantity}</span></span>
                    </div>
                  </td>
                  <td className="text-ink-2">{i.order.shipName}<br /><span className="text-xs text-muted">{i.order.shipCity}, {i.order.shipCountry}</span></td>
                  <td className="tabular-nums">{formatPrice(i.unitCents * i.quantity)}</td>
                  <td><StatusBadge status={i.fulfillment} /></td>
                  <td>
                    {i.order.status === "CANCELLED" || i.fulfillment === "CANCELLED" ? (
                      <p className="text-right text-xs text-muted">Cancelled, no action needed</p>
                    ) : (
                    <form action={updateFulfillment} className="flex justify-end gap-2">
                      <input type="hidden" name="id" value={i.id} />
                      <select name="status" defaultValue={i.fulfillment} aria-label="Fulfillment status" className="h-8 rounded-[7px] border border-field bg-surface px-2 text-xs">
                        {FULFILLMENT_STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
                      </select>
                      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
                    </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Pagination page={page} totalPages={totalPages} params={{ status: filter }} />
    </>
  );
}
