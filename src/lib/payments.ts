import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Razorpay integration (Orders API + Checkout + signature verification).
 *
 * Placeholder-ready: with no keys set, the app runs in MOCK mode (dev only) and shows a simulated
 * Razorpay sheet. Add real test keys to .env to use Razorpay's own test checkout:
 *   RAZORPAY_KEY_ID=rzp_test_xxx
 *   RAZORPAY_KEY_SECRET=xxx
 *   RAZORPAY_WEBHOOK_SECRET=xxx   (Dashboard → Webhooks → payment.captured, payment.failed)
 *
 * Orders are marked PAID only after an HMAC-verified signature (client handler or webhook);
 * the client redirect alone is never trusted.
 */
const KEY_ID = process.env.RAZORPAY_KEY_ID ?? "";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET ?? "";

export type PaymentMode = "live" | "test" | "mock";

export function paymentMode(): PaymentMode {
  if (KEY_ID && KEY_SECRET) return KEY_ID.startsWith("rzp_live_") ? "live" : "test";
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_MOCK_PAYMENTS !== "true") {
    throw new Error("Razorpay keys are not configured. Set RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET.");
  }
  return "mock";
}

export const publicKeyId = () => KEY_ID || "rzp_test_placeholder";

export async function createRazorpayOrder(input: { amountCents: number; currency: string; receipt: string; notes?: Record<string, string> }) {
  if (input.amountCents < 100) throw new Error("Amount too small");
  const mode = paymentMode();
  if (mode === "mock") return { id: `order_mock_${randomBytes(7).toString("hex")}`, mode };

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString("base64")}`,
    },
    body: JSON.stringify({ amount: input.amountCents, currency: input.currency, receipt: input.receipt, notes: input.notes }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`);
  const json = (await res.json()) as { id: string };
  return { id: json.id, mode };
}

const safeEqualHex = (a: string, b: string) => {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

/** Verifies the checkout handler's razorpay_signature = HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  if (!KEY_SECRET) return false;
  const expected = createHmac("sha256", KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  return /^[0-9a-f]{64}$/.test(signature) && safeEqualHex(expected, signature);
}

/** Verifies X-Razorpay-Signature on webhooks = HMAC_SHA256(raw body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return /^[0-9a-f]{64}$/.test(signature) && safeEqualHex(expected, signature);
}
