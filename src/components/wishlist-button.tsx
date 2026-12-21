"use client";
import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleWishlist } from "@/app/actions/cart";
import { HeartIcon } from "./icons";
import { cn } from "@/lib/utils";

export function WishlistButton({ productId, saved, signedIn, className, label }: { productId: string; saved: boolean; signedIn: boolean; className?: string; label?: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      aria-label={optimistic ? "Remove from wishlist" : "Save to wishlist"}
      onClick={() => {
        if (!signedIn) return router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
        start(async () => {
          setOptimistic(!optimistic);
          const fd = new FormData();
          fd.set("productId", productId);
          await toggleWishlist(fd);
          router.refresh();
        });
      }}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 transition-colors duration-150",
        optimistic ? "text-brand-600" : "text-ink-2 hover:text-ink",
        className,
      )}
    >
      <HeartIcon width={18} height={18} className={cn(optimistic && "fill-current")} />
      {label && <span className="text-sm font-semibold">{optimistic ? "Saved" : "Save"}</span>}
    </button>
  );
}
