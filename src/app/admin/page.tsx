import Link from "next/link";
import { db } from "@/lib/db";
import { formatCompact, formatDate, formatPrice } from "@/lib/utils";
import { BarChart, StatCard } from "@/components/dashboard-shell";
import { BoxIcon, ChartIcon, ReceiptIcon, UsersIcon } from "@/components/icons";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { rebuildRecs } from "@/app/actions/admin";

export const metadata = { title: { absolute: "Overview · Admin · Vendora" } };

export default async function AdminOverview() {
  const since = new Date(Date.now() - 29 * 86_400_000);
  since.setHours(0, 0, 0, 0);
  const [gmv, orders30, users, sellers, products, recentOrders, topStores, newUsers] = await Promise.all([
    db.order.aggregate({ _sum: { totalCents: true }, _count: true, where: { status: { notIn: ["PENDING", "CANCELLED"] } } }),
    db.order.findMany({ where: { createdAt: { gte: since }, status: { notIn: ["PENDING", "CANCELLED"] } }, select: { totalCents: true, createdAt: true } }),
    db.user.count(),
    db.user.count({ where: { role: "SELLER" } }),
    db.product.count({ where: { status: "ACTIVE" } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, number: true, totalCents: true, status: true, createdAt: true, user: { select: { name: true } } } }),
    db.orderItem.groupBy({ by: ["storeId"], _sum: { unitCents: true, quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 5 }),
    db.user.count({ where: { createdAt: { gte: since } } }),
  ]);
  const stores = await db.store.findMany({ where: { id: { in: topStores.map((t) => t.storeId) } }, select: { id: true, name: true } });

  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(since.getTime() + i * 86_400_000);
    return { key: d.toDateString(), label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), value: 0 };
  });
  for (const o of orders30) {
    const day = days.find((d) => d.key === o.createdAt.toDateString());
    if (day) day.value += o.totalCents;
  }
  const rev30 = days.reduce((s, d) => s + d.value, 0);

  return (
    <>
      <PageHeader
        title="Marketplace overview"
        description="Platform-wide performance and activity."
        actions={
          <form action={rebuildRecs}>
            <SubmitButton variant="secondary" size="sm" pendingText="Rebuilding">Rebuild recommendations</SubmitButton>
          </form>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="GMV (all-time)" value={formatPrice(gmv._sum.totalCents ?? 0)} hint={`${gmv._count} paid orders all-time`} icon={<ChartIcon />} />
        <StatCard label="Revenue (30d)" value={formatPrice(rev30)} hint={`${orders30.length} orders`} icon={<ReceiptIcon />} />
        <StatCard label="Users" value={formatCompact(users)} hint={`${sellers} sellers · +${newUsers} in 30d`} icon={<UsersIcon />} />
        <StatCard label="Live products" value={formatCompact(products)} icon={<BoxIcon />} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card pad={6}>
          <h2 className="text-sm font-medium text-muted">Revenue, last 30 days</h2>
          <p className="mt-1 text-2xl font-semibold">{formatPrice(rev30)}</p>
          <div className="mt-8"><BarChart data={days} format={formatPrice} /></div>
          <div className="mt-2 flex justify-between text-xs text-muted"><span>{days[0]!.label}</span><span>{days.at(-1)!.label}</span></div>
        </Card>
        <Card pad={6}>
          <h2 className="font-semibold">Top stores</h2>
          <ol className="mt-4 space-y-3">
            {topStores.map((t, i) => {
              const store = stores.find((s) => s.id === t.storeId);
              return (
                <li key={t.storeId} className="flex items-center gap-3 text-sm">
                  <span className="grid size-7 place-items-center rounded-lg bg-sunk text-xs font-semibold">{i + 1}</span>
                  <span className="flex-1 truncate">{store?.name}</span>
                  <span className="text-muted">{t._sum.quantity} units</span>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>

      <Card flush className="mt-6 overflow-hidden">
        <div className="flex items-center justify-between p-6 pb-2">
          <h2 className="font-semibold">Latest orders</h2>
          <Link href="/admin/orders" className="text-sm text-muted hover:text-ink">View all</Link>
        </div>
        <table className="table-base">
          <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {recentOrders.map((o) => (
              <tr key={o.id}>
                <td className="font-medium">#{o.number}</td>
                <td>{o.user.name}</td>
                <td className="text-muted">{formatDate(o.createdAt)}</td>
                <td className="tabular-nums">{formatPrice(o.totalCents)}</td>
                <td><StatusBadge status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
