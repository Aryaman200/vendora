import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatPrice } from "@/lib/utils";
import { EmptyState, PageHeader, StatusBadge, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  const user = await requireUser(undefined, "/orders");
  const orders = await db.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { items: { select: { id: true, imageUrl: true, title: true }, take: 4 } },
  });
  return (
    <div>
      <PageHeader title="Orders" description="Track deliveries and review what you bought." />
      {orders.length === 0 ? (
        <div><EmptyState title="No orders yet" action={<Link href="/products" className={buttonClass()}>Start shopping</Link>} /></div>
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="flex items-center gap-3 surface pad-5 transition-colors hover:border-line-strong sm:gap-5">
                <div className="flex shrink-0 -space-x-3">
                  {o.items.map((i, n) => (
                    <div key={i.id} className={`relative size-12 overflow-hidden rounded-xl bg-sunk ring-2 ring-white ${n >= 2 ? "max-sm:hidden" : ""}`}>
                      <Image src={i.imageUrl} alt="" fill sizes="48px" className="object-cover" />
                    </div>
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-nowrap font-medium">Order #{o.number}</p>
                  <p className="whitespace-nowrap text-sm text-muted">{formatDate(o.createdAt)}</p>
                </div>
                {/* Stacked on phones so the total never clips; side by side from sm up. */}
                <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-5">
                  <StatusBadge status={o.status} />
                  <p className="text-right font-medium tabular-nums sm:w-24">{formatPrice(o.totalCents)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
