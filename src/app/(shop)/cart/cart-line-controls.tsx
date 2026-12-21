"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { announceCartCount } from "@/components/cart-link";
import { removeFromCart, updateCartQty } from "@/app/actions/cart";
import { cn } from "@/lib/utils";

/** Quantity changes apply immediately (no separate "Update" button). */
export function CartLineControls({ productId, qty, max }: { productId: string; qty: number; max: number }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  // The action only writes; a router refresh then re-renders the cart (totals, lines) like a navigation.
  const run = (fn: (fd: FormData) => Promise<number | null>, q?: number) =>
    start(async () => {
      const fd = new FormData();
      fd.set("productId", productId);
      if (q !== undefined) fd.set("qty", String(q));
      const count = await fn(fd);
      if (typeof count === "number") announceCartCount(count);
      router.refresh();
    });
  return (
    <div className={cn("flex items-center gap-3 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <label className="sr-only" htmlFor={`qty-${productId}`}>Quantity</label>
      <select
        id={`qty-${productId}`}
        value={qty}
        disabled={pending}
        onChange={(e) => run(updateCartQty, Number(e.target.value))}
        className="h-9 cursor-pointer rounded-[var(--r-inner)] border border-field bg-surface px-2.5 text-sm font-semibold focus:border-brand-500 focus:outline-none"
      >
        {Array.from({ length: Math.max(qty, Math.min(10, max)) }, (_, i) => <option key={i + 1} value={i + 1}>Qty {i + 1}</option>)}
      </select>
      <span className="h-4 w-px bg-line" aria-hidden />
      <button type="button" disabled={pending} onClick={() => run(removeFromCart)} className="cursor-pointer text-sm font-medium text-muted hover:text-red-700 hover:underline">
        Remove
      </button>
    </div>
  );
}
