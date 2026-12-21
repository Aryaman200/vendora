import "server-only";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { getCurrentUser } from "./auth";
import { isSecureRequest } from "./http";

export type EventType = "VIEW" | "CART" | "WISHLIST" | "PURCHASE";
const VISITOR_COOKIE = "vendora_vid";

/** Anonymous first-party id so guests get personalised recommendations. No PII. */
export async function getVisitorId(create = false) {
  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  if (existing && /^[0-9a-f-]{36}$/.test(existing)) return existing;
  if (!create) return null;
  const id = randomUUID();
  jar.set(VISITOR_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: await isSecureRequest(), path: "/", maxAge: 60 * 60 * 24 * 365 });
  return id;
}

/** Fire-and-forget signal for the recommender. Never throws into the request path. */
export async function recordEvent(productId: string, type: EventType, opts: { canSetCookie?: boolean } = {}) {
  try {
    const user = await getCurrentUser();
    const visitorId = user ? null : await getVisitorId(opts.canSetCookie ?? true);
    if (!user && !visitorId) return;
    await db.productEvent.create({ data: { productId, type, userId: user?.id, visitorId } });
  } catch (e) {
    console.warn("recordEvent failed", e);
  }
}
