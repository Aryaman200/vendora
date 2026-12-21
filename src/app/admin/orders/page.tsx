import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ORDER_STATUSES, formatDate, formatPrice } from "@/lib/utils";
import { setOrderStatus } from "@/app/actions/admin";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { AdminSearch } from "../search";
import { Pagination } from "@/components/pagination";

export const metadata = { title: "Orders" };

const PER_PAGE = 50;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireAdmin();
  const { q, status, page: pageParam } = await searchParams;
  const statusFilter = ORDER_STATUSES.find((s) => s === status);
  const num = q && /^\d+$/.test(q) ? Number(q) : undefined;
  const where = {
    ...(statusFilter && { status: statusFilter }),
    ...(q && (num ? { number: num } : { user: { email: { contains: q.slice(0, 100) } } })),
  };
  const total = await db.order.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam) || 1));
  const orders = await db.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    select: { id: true, number: true, status: true, totalCents: true, createdAt: true, paymentRef: true, user: { select: { name: true, email: true } }, _count: { select: { items: true } } },
  });
  return (
    <>
      <PageHeader title="Orders" description="All marketplace orders." />
      <AdminSearch
        q={q}
        placeholder="Order # or customer email"
        extra={
          <select name="status" defaultValue={statusFilter ?? ""} aria-label="Filter by status" className="h-10 rounded-[var(--r-inner)] border border-field bg-surface px-3 text-sm">
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
          </select>
        }
      />
      <Card flush className="overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th className="text-right">Update</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td><p className="font-medium">#{o.number}</p><p className="text-xs text-muted">{formatDate(o.createdAt)}</p></td>
                <td><p>{o.user.name}</p><p className="text-xs text-muted">{o.user.email}</p></td>
                <td>{o._count.items}</td>
                <td className="tabular-nums">{formatPrice(o.totalCents)}</td>
                <td className="font-mono text-xs text-muted">{o.paymentRef ?? "—"}</td>
                <td><StatusBadge status={o.status} /></td>
                <td>
                  <form action={setOrderStatus} className="flex justify-end gap-1">
                    <input type="hidden" name="id" value={o.id} />
                    <select name="status" defaultValue={o.status} aria-label="Order status" className="h-8 rounded-[7px] border border-field bg-surface px-2 text-xs">
                      {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
                    </select>
                    <SubmitButton size="sm" variant="secondary">Set</SubmitButton>
                  </form>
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
