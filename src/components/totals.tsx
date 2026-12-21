import { formatPrice } from "@/lib/utils";

export function Totals({ cart }: { cart: { subtotalCents: number; shippingCents: number; taxCents: number; totalCents: number; count?: number } }) {
  return (
    <dl className="space-y-2.5 text-sm">
      <div className="flex justify-between"><dt className="text-muted">Items{cart.count ? ` (${cart.count})` : ""}</dt><dd className="tabular">{formatPrice(cart.subtotalCents)}</dd></div>
      <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd className="tabular">{cart.shippingCents ? formatPrice(cart.shippingCents) : <span className="font-semibold text-good">Free</span>}</dd></div>
      <div className="flex justify-between border-t border-line pt-3 text-base font-bold"><dt>Order total</dt><dd className="tabular">{formatPrice(cart.totalCents)}</dd></div>
      <p className="tabular text-xs text-muted">Includes {formatPrice(cart.taxCents)} GST</p>
    </dl>
  );
}
