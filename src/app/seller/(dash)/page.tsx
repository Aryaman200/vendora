import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import { requireSeller } from "@/lib/auth";
import { formatCompact, formatPrice } from "@/lib/utils";
import { BarChart, StatCard } from "@/components/dashboard-shell";
import { BoxIcon, ChartIcon, PlusIcon, ReceiptIcon, TagIcon } from "@/components/icons";
import { Card, PageHeader, StatusBadge, buttonClass } from "@/components/ui";

export const metadata = { title: { absolute: "Overview · Seller · Vendora" } };

export default async function SellerOverview() {
  const { storeId, name } = await requireSeller();
  const since = new Date(Date.now() - 13 * 86_400_000);
  since.setHours(0, 0, 0, 0);

  const [revenueItems, productCount, openItems, lowStock, recent] = await Promise.all([
    db.orderItem.findMany({
      where: { storeId, fulfillment: { not: "CANCELLED" }, order: { status: { not: "PENDING" }, createdAt: { gte: since } } },
      select: { unitCents: true, quantity: true, order: { select: { createdAt: true } } },
    }),
    db.product.count({ where: { storeId, status: "ACTIVE" } }),
    db.orderItem.count({ where: { storeId, fulfillment: "PROCESSING", order: { status: "PAID" } } }),
    db.product.findMany({ where: { storeId, stock: { lte: 5 }, status: "ACTIVE" }, orderBy: { stock: "asc" }, take: 5, select: { id: true, title: true, stock: true, imageUrl: true } }),
    db.orderItem.findMany({
      where: { storeId },
      orderBy: { order: { createdAt: "desc" } },
      take: 6,
      select: { id: true, title: true, quantity: true, unitCents: true, fulfillment: true, order: { select: { number: true } } },
    }),
  ]);

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since.getTime() + i * 86_400_000);
    return { key: d.toDateString(), label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), value: 0 };
  });
  for (const r of revenueItems) {
    const day = days.find((d) => d.key === r.order.createdAt.toDateString());
    if (day) day.value += r.unitCents * r.quantity;
  }
  const revenue = days.reduce((s, d) => s + d.value, 0);
  const units = revenueItems.reduce((s, r) => s + r.quantity, 0);

  return (
    <>
      <PageHeader
        title={`Good to see you, ${name.split(" ")[0]}`}
        description="Here’s how your store is doing over the last 14 days."
        actions={<Link href="/seller/products/new" className={buttonClass("primary")}><PlusIcon width={16} height={16} /> New product</Link>}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue" value={formatPrice(revenue)} hint="Last 14 days" icon={<ChartIcon />} />
        <StatCard label="Units sold" value={formatCompact(units)} hint="Last 14 days" icon={<TagIcon />} />
        <StatCard label="To fulfill" value={String(openItems)} hint="Paid, awaiting shipment" icon={<ReceiptIcon />} />
        <StatCard label="Active products" value={String(productCount)} icon={<BoxIcon />} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card pad={6}>
          <h2 className="text-sm font-medium text-muted">Daily revenue</h2>
          <p className="mt-1 text-2xl font-semibold">{formatPrice(revenue)}</p>
          <div className="mt-8"><BarChart data={days} format={formatPrice} /></div>
          <div className="mt-2 flex justify-between text-xs text-muted"><span>{days[0]!.label}</span><span>{days.at(-1)!.label}</span></div>
        </Card>
        <Card pad={6}>
          <h2 className="font-semibold">Low stock</h2>
          {lowStock.length === 0 ? (
            <p className="mt-4 text-sm text-muted">All products are well stocked.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {lowStock.map((p) => (
                <li key={p.id}>
                  <Link href={`/seller/products/${p.id}`} className="flex items-center gap-3 rounded-xl p-1 hover:bg-sunk">
                    <div className="relative size-10 overflow-hidden rounded-lg bg-sunk"><Image src={p.imageUrl} alt="" fill sizes="40px" className="object-cover" /></div>
                    <span className="flex-1 truncate text-sm">{p.title}</span>
                    <span className={p.stock === 0 ? "text-sm font-medium text-red-600" : "text-sm font-medium text-amber-600"}>{p.stock} left</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card flush className="mt-6 overflow-hidden">
        <div className="flex items-center justify-between p-6 pb-2">
          <h2 className="font-semibold">Recent sales</h2>
          <Link href="/seller/orders" className="text-sm text-muted hover:text-ink">View all</Link>
        </div>
        <table className="table-base">
          <thead><tr><th>Order</th><th>Item</th><th>Qty</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>
            {recent.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">#{r.order.number}</td>
                <td className="max-w-xs truncate">{r.title}</td>
                <td>{r.quantity}</td>
                <td className="tabular-nums">{formatPrice(r.unitCents * r.quantity)}</td>
                <td><StatusBadge status={r.fulfillment} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
