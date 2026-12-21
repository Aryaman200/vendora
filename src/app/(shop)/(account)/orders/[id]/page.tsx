import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatPrice } from "@/lib/utils";
import { Alert, StatusBadge } from "@/components/ui";
import { Totals } from "@/components/totals";

export const metadata = { title: "Order details" };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { id } = await params;
  const user = await requireUser(undefined, `/orders/${id}`);
  // Scope the lookup to the current user: other users' order IDs return 404 (no IDOR, no existence leak).
  const order = await db.order.findFirst({ where: { id, userId: user.id }, include: { items: { include: { store: { select: { name: true } } } } } });
  if (!order) notFound();
  const placed = (await searchParams).placed;

  return (
    <div>
      {placed && <div className="mb-6"><Alert tone="green">Thank you! Your order is placed and paid. You can follow it from this page.</Alert></div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[30px] font-semibold">Order #{order.number}</h1>
          <p className="mt-1 text-sm text-muted">Placed {formatDate(order.createdAt)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <div className="mt-8 grid gap-6 md:grid-cols-[1fr_300px] md:items-start">
        <ul className="divide-y divide-line surface-flush px-5">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center gap-4 py-4">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-sunk">
                <Image src={i.imageUrl} alt="" fill sizes="64px" className="object-cover" />
              </div>
              <div className="flex-1">
                <p className="font-medium">{i.title}</p>
                <p className="text-sm text-muted">{i.store.name} · Qty {i.quantity}</p>
              </div>
              <div className="text-right">
                <p className="tabular-nums">{formatPrice(i.unitCents * i.quantity)}</p>
                <div className="mt-1"><StatusBadge status={i.fulfillment} /></div>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-4">
          <div className="surface pad-5">
            <h2 className="text-sm font-semibold">Shipping to</h2>
            <address className="mt-2 text-sm not-italic text-ink-2">
              {order.shipName}<br />{order.shipLine1}<br />{order.shipCity}{order.shipState && `, ${order.shipState}`} {order.shipPostal}{order.shipPhone && <><br /><span className="tabular">{order.shipPhone}</span></>}
            </address>
          </div>
          <div className="surface pad-5">
            <h2 className="text-sm font-semibold">Payment</h2>
            <Totals cart={order} />
          </div>
        </div>
      </div>
    </div>
  );
}
