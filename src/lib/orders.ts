import "server-only";
import { db } from "./db";

export type CaptureResult = { orderId: string; outcome: "paid" | "already-paid" | "order-cancelled" } | null;

/**
 * Idempotently marks a payment captured and its order paid. Safe to call from handler + webhook.
 * A payment that arrives after the order was cancelled (stock already released) is recorded but the
 * order is NOT revived; it is flagged for a refund instead.
 */
export async function markPaymentCaptured(providerOrderId: string, providerPaymentId: string): Promise<CaptureResult> {
  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { providerOrderId }, select: { id: true, orderId: true, status: true } });
    if (!payment) return null;
    if (payment.status === "CAPTURED") return { orderId: payment.orderId, outcome: "already-paid" as const };
    const paid = await tx.order.updateMany({ where: { id: payment.orderId, status: "PENDING" }, data: { status: "PAID", paymentRef: providerPaymentId } });
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "CAPTURED", providerPaymentId, errorReason: paid.count ? null : "captured after the order was cancelled: refund required" },
    });
    return { orderId: payment.orderId, outcome: paid.count ? ("paid" as const) : ("order-cancelled" as const) };
  });
}

/** Cancels an unpaid order and returns its stock. No-op if it was already paid or cancelled. */
export async function cancelUnpaidOrder(orderId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const res = await tx.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
    if (res.count === 0) return false;
    const items = await tx.orderItem.findMany({ where: { orderId }, select: { productId: true, quantity: true } });
    for (const i of items) if (i.productId) await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
    await tx.orderItem.updateMany({ where: { orderId }, data: { fulfillment: "CANCELLED" } });
    await tx.payment.updateMany({ where: { orderId, status: "CREATED" }, data: { status: "FAILED", errorReason: reason.slice(0, 200) } });
    return true;
  });
}

const STALE_AFTER_MS = 30 * 60_000;

/**
 * Releases stock held by checkouts that were never paid (tab closed, network lost). Runs before each
 * new checkout, so reserved stock cannot leak; a payment that still arrives later is flagged for refund.
 */
export async function releaseStaleOrders() {
  const stale = await db.order.findMany({
    where: { status: "PENDING", createdAt: { lt: new Date(Date.now() - STALE_AFTER_MS) } },
    select: { id: true },
    take: 50,
  });
  for (const o of stale) await cancelUnpaidOrder(o.id, "payment not completed within 30 minutes");
  return stale.length;
}
