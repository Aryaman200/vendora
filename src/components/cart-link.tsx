"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BagIcon } from "./icons";

export const CART_EVENT = "vendora:cart";

/** Tell the header badge the cart changed without re-rendering the page on the server. */
export function announceCartCount(count: number) {
  window.dispatchEvent(new CustomEvent(CART_EVENT, { detail: count }));
}

/** Header cart link. Starts from the server count and follows add-to-cart updates live. */
export function CartLink({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState(initialCount);
  useEffect(() => setCount(initialCount), [initialCount]);
  useEffect(() => {
    const on = (e: Event) => setCount((e as CustomEvent<number>).detail);
    window.addEventListener(CART_EVENT, on);
    return () => window.removeEventListener(CART_EVENT, on);
  }, []);
  return (
    <Link href="/cart" className="relative flex h-10 items-center gap-2.5 rounded-[var(--r-inner)] px-2.5 text-sm font-semibold hover:bg-sunk" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
      <BagIcon />
      <span className="hidden lg:inline">Cart</span>
      {count > 0 && (
        <span className="tabular absolute left-[22px] top-0.5 grid min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold leading-[18px] text-white ring-2 ring-paper">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
