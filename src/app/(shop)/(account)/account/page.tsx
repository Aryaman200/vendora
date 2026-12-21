import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatPrice } from "@/lib/utils";
import { Card, StatusBadge, buttonClass } from "@/components/ui";
import { ChevronRightIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountOverview() {
  const user = await requireUser(undefined, "/account");
  const [profile, orders, defaultAddress, toReview] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { phone: true, createdAt: true, _count: { select: { orders: true, wishlist: true, reviews: true, addresses: true } } },
    }),
    db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 3,
      include: { items: { select: { id: true, imageUrl: true, title: true }, take: 3 }, _count: { select: { items: true } } },
    }),
    db.address.findFirst({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] }),
    db.orderItem.findMany({
      where: { order: { userId: user.id, status: { in: ["PAID", "SHIPPED", "DELIVERED"] } }, product: { reviews: { none: { userId: user.id } } } },
      distinct: ["productId"],
      take: 4,
      orderBy: { order: { createdAt: "desc" } },
      select: { id: true, title: true, imageUrl: true, product: { select: { slug: true } } },
    }),
  ]);
  const c = profile._count;
  const missing = [!profile.phone && "a mobile number", c.addresses === 0 && "a delivery address"].filter(Boolean) as string[];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight">Hi, {user.name.split(" ")[0]}</h1>
        <p className="mt-1 text-muted">Member since {formatDate(profile.createdAt)}</p>
      </div>

      {missing.length > 0 && (
        <div className="surface pad-4 flex flex-wrap items-center justify-between gap-3 border-brand-200 bg-brand-50">
          <p className="text-sm text-brand-700">Add {missing.join(" and ")} so checkout takes one tap.</p>
          <Link href={c.addresses === 0 ? "/account/addresses" : "/account/profile"} className={buttonClass("secondary", "sm")}>
            Finish setup
          </Link>
        </div>
      )}

      <nav aria-label="Shortcuts" className="grid grid-cols-3 gap-3">
        {[
          { href: "/orders", label: "Orders", n: c.orders },
          { href: "/wishlist", label: "Saved", n: c.wishlist },
          { href: "/account/reviews", label: "Reviews", n: c.reviews },
        ].map((s) => (
          <Link key={s.href} href={s.href} className="surface pad-4 group flex items-center justify-between gap-2 transition-colors hover:border-line-strong">
            <span>
              <span className="tabular block font-display text-xl font-semibold">{s.n}</span>
              <span className="text-sm text-muted">{s.label}</span>
            </span>
            <ChevronRightIcon className="text-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </nav>

      <Card pad={6}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Recent orders</h2>
          {orders.length > 0 && <Link href="/orders" className="text-sm font-medium text-ink underline">All orders</Link>}
        </div>
        {orders.length === 0 ? (
          <p className="text-sm text-muted">
            No orders yet. <Link href="/products?sort=popular" className="font-medium text-ink underline">Browse best sellers</Link>
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="-mx-2 flex items-center gap-4 rounded-[var(--r-inner)] px-2 py-3 transition-colors hover:bg-sunk/60">
                  <div className="flex -space-x-3">
                    {o.items.map((i) => (
                      <div key={i.id} className="relative size-11 overflow-hidden rounded-lg bg-white ring-2 ring-white">
                        <Image src={i.imageUrl} alt="" fill sizes="44px" className="object-contain" />
                      </div>
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      #{o.number} · {o._count.items} {o._count.items === 1 ? "item" : "items"}
                    </p>
                    <p className="text-sm text-muted">{formatDate(o.createdAt)}</p>
                  </div>
                  <span className="tabular hidden text-sm font-semibold sm:block">{formatPrice(o.totalCents)}</span>
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card pad={6} className="flex flex-col">
          <h2 className="font-display text-lg font-semibold">Delivery address</h2>
          {defaultAddress ? (
            <address className="mt-2 text-sm not-italic leading-relaxed text-ink-2">
              <span className="font-semibold text-ink">{defaultAddress.name}</span> · {defaultAddress.label}
              <br />
              {defaultAddress.line1}
              {defaultAddress.line2 ? `, ${defaultAddress.line2}` : ""}
              <br />
              {defaultAddress.city}, {defaultAddress.state} {defaultAddress.postal}
            </address>
          ) : (
            <p className="mt-2 text-sm text-muted">No saved address yet.</p>
          )}
          <Link href="/account/addresses" className={`${buttonClass("secondary", "sm")} mt-auto self-start`} style={{ marginTop: "1rem" }}>
            {defaultAddress ? `Manage ${c.addresses === 1 ? "address" : `${c.addresses} addresses`}` : "Add address"}
          </Link>
        </Card>

        <Card pad={6}>
          <h2 className="font-display text-lg font-semibold">Waiting for your review</h2>
          {toReview.length === 0 ? (
            <p className="mt-2 text-sm text-muted">You’ve reviewed everything you bought. Thanks!</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {toReview.map((i) => (
                <li key={i.id}>
                  <Link href={`/products/${i.product?.slug}#reviews`} className="-mx-2 flex items-center gap-3 rounded-[var(--r-inner)] px-2 py-1.5 text-sm hover:bg-sunk/60">
                    <span className="relative size-9 shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-line">
                      <Image src={i.imageUrl} alt="" fill sizes="36px" className="object-contain" />
                    </span>
                    <span className="line-clamp-1 flex-1">{i.title}</span>
                    <span className="shrink-0 font-medium text-brand-700">Rate</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
