import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/payments";
import { markPaymentCaptured } from "@/lib/orders";

export const runtime = "nodejs";

/**
 * Razorpay webhook (configure in Dashboard → Webhooks with RAZORPAY_WEBHOOK_SECRET).
 * Source of truth for payments when the buyer closes the tab before the client handler runs.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 1_000_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  let evt;
  try {
    evt = JSON.parse(raw) as { event: string; payload?: { payment?: { entity?: { id: string; order_id: string; error_description?: string } } } };
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const p = evt.payload?.payment?.entity;
  if (p?.order_id) {
    if (evt.event === "payment.captured" || evt.event === "order.paid") await markPaymentCaptured(p.order_id, p.id);
    else if (evt.event === "payment.failed")
      await db.payment.updateMany({ where: { providerOrderId: p.order_id, status: "CREATED" }, data: { errorReason: p.error_description?.slice(0, 200) ?? "failed" } });
  }
  return NextResponse.json({ received: true });
}
