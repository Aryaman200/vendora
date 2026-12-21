export { clsx as cn } from "clsx";

import { CURRENCY, LOCALE } from "./constants";

const currency = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, maximumFractionDigits: 0 });
/** Amounts are stored in minor units (paise). Whole-rupee display keeps prices scannable. */
export const formatPrice = (cents: number) => currency.format(Math.round(cents / 100));

const dateFmt = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium" });
export const formatDate = (d: Date) => dateFmt.format(d);

const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });
export const formatCompact = (n: number) => compact.format(n);

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 80);
}

export const ROLES = ["BUYER", "SELLER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_STATUSES = ["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const FULFILLMENT_STATUSES = ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "HIDDEN"] as const;

/** Only allow same-site relative redirects (prevents open-redirect via ?next=). */
export function safeRedirectPath(next: unknown, fallback = "/") {
  if (typeof next !== "string" || next.length > 512) return fallback;
  // Browsers drop tabs/newlines and treat "\" as "/", so "/\t/evil.com" would become "//evil.com".
  if (!next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next) || next.startsWith("//")) return fallback;
  try {
    const url = new URL(next, "http://vendora.invalid");
    return url.origin === "http://vendora.invalid" ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}

export const discountPct = (price: number, mrp: number | null | undefined) =>
  mrp && mrp > price ? Math.round((1 - price / mrp) * 100) : 0;

export function parseJsonArray(value: string | null | undefined): string[] {
  try {
    const v = JSON.parse(value ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** "Chrome on Windows"-style label from a user-agent string (display only, never for security decisions). */
export function describeDevice(ua: string | null | undefined) {
  if (!ua) return "Unknown device";
  const browser =
    /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" :
    /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /HeadlessChrome|Playwright/.test(ua) ? "Automated browser" : "Browser";
  const os =
    /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iOS" :
    /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "an unknown system";
  return `${browser} on ${os}`;
}
