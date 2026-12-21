import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCartDetails } from "@/lib/cart";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/utils";
import { Totals } from "@/components/totals";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const user = await requireUser(undefined, "/checkout");
  const [cart, addresses, profile] = await Promise.all([
    getCartDetails(),
    db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], select: { id: true, label: true, name: true, phone: true, line1: true, line2: true, city: true, state: true, postal: true } }),
    db.user.findUnique({ where: { id: user.id }, select: { phone: true } }),
  ]);
  if (!cart.items.length) redirect("/cart");

  return (
    <div className="container-x pt-8">
      <h1 className="font-display text-[30px] font-semibold">Checkout</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <CheckoutForm defaultName={user.name} defaultPhone={profile?.phone ?? ""} addresses={addresses} total={cart.totalCents} />
        <aside className="surface pad-5 lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-semibold">Your order</h2>
          <ul className="my-4 space-y-3">
            {cart.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 text-sm">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-[var(--r-inner)] border border-line bg-white">
                  <Image src={i.imageUrl} alt="" fill sizes="56px" className="object-contain p-1" />
                </div>
                <p className="line-clamp-2 flex-1">{i.title}{i.qty > 1 && <span className="text-muted"> × {i.qty}</span>}</p>
                <p className="tabular font-medium">{formatPrice(i.lineCents)}</p>
              </li>
            ))}
          </ul>
          <Totals cart={cart} />
        </aside>
      </div>
    </div>
  );
}
