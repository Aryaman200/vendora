"use client";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { addToCart, type CartActionState } from "@/app/actions/cart";
import { SubmitButton } from "./submit-button";
import { CheckIcon, BagIcon } from "./icons";
import { announceCartCount } from "./cart-link";
import { cn } from "@/lib/utils";

/**
 * Add-to-cart with visible confirmation: the button flips to "Added" for a moment and the header
 * badge updates (server revalidation). Errors (stock limits) are announced inline.
 */
export function AddToCart({
  productId,
  soldOut,
  size = "md",
  variant = "primary",
  className,
  showViewCart,
  children,
}: {
  productId: string;
  soldOut?: boolean;
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "secondary" | "brand";
  className?: string;
  showViewCart?: boolean;
  children?: ReactNode; // e.g. a quantity input placed inside the same form
}) {
  const [state, action] = useActionState<CartActionState, FormData>(addToCart, undefined);
  const [justAdded, setJustAdded] = useState(false);
  useEffect(() => {
    if (!state?.ok) return;
    if (typeof state.count === "number") announceCartCount(state.count);
    setJustAdded(true);
    const t = setTimeout(() => setJustAdded(false), 2200);
    return () => clearTimeout(t);
  }, [state?.nonce, state?.ok]);

  return (
    <form action={action} className={cn("w-full", className)}>
      <input type="hidden" name="productId" value={productId} />
      <div className="flex gap-2">
        {children}
        <SubmitButton size={size} variant={justAdded ? "secondary" : variant} className="flex-1" disabled={soldOut} pendingText="Adding to cart">
          {soldOut ? (
            "Out of stock"
          ) : justAdded ? (
            <>
              <CheckIcon width={16} height={16} className="text-good" /> Added
            </>
          ) : (
            <>
              <BagIcon width={16} height={16} /> Add to cart
            </>
          )}
        </SubmitButton>
      </div>
      <p aria-live="polite" className="min-h-0 text-[13px]">
        {state && !state.ok && <span className="mt-1.5 block text-red-700">{state.message}</span>}
        {showViewCart && state?.ok && (
          <span className="mt-1.5 block text-muted">
            In your cart ({state.count}).{" "}
            <Link href="/cart" className="font-medium text-ink underline">View cart</Link>
          </span>
        )}
      </p>
    </form>
  );
}
