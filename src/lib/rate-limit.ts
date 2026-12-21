import "server-only";
import { headers } from "next/headers";

/**
 * Fixed-window in-memory rate limiter.
 * Fine for a single instance / dev. In production behind multiple instances,
 * swap the Map for Redis (e.g. Upstash `@upstash/ratelimit`) — the interface stays the same.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * The client's IP as seen by the nearest proxy. The left-most X-Forwarded-For entry is whatever the
 * client chose to send, so it is never used: a spoofed header would give every request a fresh bucket.
 * Prefer X-Real-IP (set by Vercel, nginx and most load balancers), else the right-most XFF hop.
 */
export async function clientIp() {
  const h = await headers();
  const real = h.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const hops = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return hops?.at(-1)?.slice(0, 64) || "local";
}

/** Limits per client IP; pass { global: true } to limit a key (e.g. an account) across all IPs. */
export async function rateLimit(key: string, limit: number, windowMs: number, opts: { global?: boolean } = {}) {
  const id = opts.global ? key : `${key}:${await clientIp()}`;
  const now = Date.now();
  const bucket = buckets.get(id);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(id, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    return { ok: true, retryAfter: 0 };
  }
  bucket.count++;
  return { ok: bucket.count <= limit, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
}
