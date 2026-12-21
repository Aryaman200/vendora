"use client";
import { useEffect } from "react";

const sent = new Map<string, number>(); // productId → last sent (ms)
const DEDUPE_MS = 10 * 60_000;

/** Records a product view at most once per 10 minutes per product (feeds "Recommended for you" and "Recently viewed"). */
export function ViewTracker({ productId }: { productId: string }) {
  useEffect(() => {
    if (Date.now() - (sent.get(productId) ?? 0) < DEDUPE_MS) return;
    const t = setTimeout(() => {
      sent.set(productId, Date.now());
      void fetch("/api/events/view", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId }),
        keepalive: true,
        credentials: "same-origin",
      }).catch(() => {});
    }, 800); // ignore bounces
    return () => clearTimeout(t);
  }, [productId]);
  return null;
}
