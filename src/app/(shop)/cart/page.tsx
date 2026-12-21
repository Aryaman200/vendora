import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getCartDetails, SHIPPING_FREE_OVER } from "@/lib/cart";
import { discountPct, formatPrice } from "@/lib/utils";
import { getRecommendedForYou } from "@/lib/recommendations";
import { EmptyState, SectionHeader, buttonClass } from "@/components/ui";
import { ProductRail } from "@/components/product-card";
import { Totals } from "@/components/totals";
import { BagIcon, LockIcon } from "@/components/icons";
import { CartLineControls } from "./cart-line-controls";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const cart = await getCartDetails();
  if (!cart.items.length) {
    return (
      <div className="container-x space-y-14 pt-10">
        <EmptyState as="h1" icon={<BagIcon />} title="Your cart is empty" description="Add something from today’s best sellers." action={<Link href="/products?sort=popular" className={buttonClass("primary")}>Browse best sellers</Link>} />
        <Suspense fallback={null}><CartRecs /></Suspense>
      </div>
    );
  }
  const toFree = SHIPPING_FREE_OVER - cart.subtotalCents;

  return (
    <div className="container-x pt-8">
      <h1 className="font-display text-[30px] font-semibold">Cart</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <ul className="surface-flush divide-y divide-line">
          {cart.items.map((item) => {
            const off = discountPct(item.priceCents, item.compareAtCents);
            return (
              <li key={item.id} className="flex gap-4 p-4 sm:gap-5">
                <Link href={`/products/${item.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-[var(--r-inner)] border border-line bg-white sm:size-28">
                  <Image src={item.imageUrl} alt="" fill sizes="112px" className="object-contain p-2" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex justify-between gap-4">
                    <div className="min-w-0">
                      {item.brand && <p className="text-xs font-medium text-muted">{item.brand}</p>}
                      <Link href={`/products/${item.slug}`} className="line-clamp-2 text-[15px] font-medium hover:underline">{item.title}</Link>
                      <p className="mt-0.5 text-[13px] text-muted">Sold by {item.store.name}{item.stock <= 5 && <span className="text-brand-700"> · Only {item.stock} left</span>}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular font-bold">{formatPrice(item.lineCents)}</p>
                      {off > 0 && <p className="tabular text-xs text-muted line-through">{formatPrice(item.compareAtCents! * item.qty)}</p>}
                    </div>
                  </div>
                  <div className="mt-auto pt-3">
                    <CartLineControls productId={item.id} qty={item.qty} max={item.stock} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="surface pad-5 lg:sticky lg:top-24">
          <h2 className="mb-4 font-display text-lg font-semibold">Summary</h2>
          {toFree > 0 ? (
            <div className="mb-5">
              <p className="text-[13px] text-ink-2">Add <span className="tabular font-semibold">{formatPrice(toFree)}</span> more for free delivery</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunk">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (cart.subtotalCents / SHIPPING_FREE_OVER) * 100)}%` }} />
              </div>
            </div>
          ) : (
            <p className="mb-5 text-[13px] font-medium text-good">Your order qualifies for free delivery.</p>
          )}
          <Totals cart={cart} />
          <Link href="/checkout" className={buttonClass("brand", "lg", "mt-5 w-full")}>Proceed to checkout</Link>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted"><LockIcon width={13} height={13} /> Secure payment via Razorpay</p>
        </aside>
      </div>
      <div className="mt-14"><Suspense fallback={null}><CartRecs /></Suspense></div>
    </div>
  );
}

async function CartRecs() {
  const { products, personal } = await getRecommendedForYou(12);
  if (!products.length) return null;
  return (
    <section>
      <SectionHeader title={personal ? "You might also like" : "Popular right now"} />
      <ProductRail products={products} label="Recommendations" />
    </section>
  );
}
