import "server-only";
import { headers } from "next/headers";

/**
 * True when the current request reached us over HTTPS (directly or via a proxy that sets
 * x-forwarded-proto). Cookies get the Secure flag only then, so the app also works over plain
 * http on a LAN IP during development, where browsers silently drop Secure cookies.
 */
export async function isSecureRequest() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return process.env.NODE_ENV === "production" && !/^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(h.get("host") ?? "");
}
