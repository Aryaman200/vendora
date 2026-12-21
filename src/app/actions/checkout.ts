"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { clearCart, getCartDetails } from "@/lib/cart";
import { createRazorpayOrder, paymentMode, publicKeyId, verifyPaymentSignature } from "@/lib/payments";
import { cancelUnpaidOrder, markPaymentCaptured, releaseStaleOrders, type CaptureResult } from "@/lib/orders";
import { rateLimit } from "@/lib/rate-limit";
import { checkoutSchema, fieldErrors, formValues, type FormState } from "@/lib/validators";
import { CURRENCY } from "@/lib/constants";

class StockError extends Error {}

export type CheckoutSession = {
  orderId: string;
  orderNumber: number;
  providerOrderId: string;
  keyId: string;
  amount: number;
  currency: string;
  mode: "live" | "test" | "mock";
  prefill: { name: string; email: string; contact: string };
};
export type CheckoutState = (FormState & { session?: CheckoutSession }) | undefined;

/** Step 1: reserve stock, create a PENDING order and a Razorpay order. Payment happens client-side. */
export async function startCheckout(_: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser(undefined, "/checkout");
  const limited = await rateLimit(`checkout:${user.id}`, 10, 10 * 60_000);
  if (!limited.ok) return { ok: false, message: "Too many checkout attempts. Please wait a moment." };

  const parsed = checkoutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  const a = parsed.data;

  await releaseStaleOrders();
  // Totals are recomputed from the DB, never taken from the client.
  const cart = await getCartDetails();
  if (!cart.items.length) return { ok: false, message: "Your cart is empty." };

  let order: { id: string; number: number };
  try {
    order = await db.$transaction(async (tx) => {
      // Conditional decrement = stock is reserved atomically; no overselling under concurrency.
      for (const item of cart.items) {
        const res = await tx.product.updateMany({
          where: { id: item.id, status: "ACTIVE", stock: { gte: item.qty } },
          data: { stock: { decrement: item.qty } },
        });
        if (res.count === 0) throw new StockError(`"${item.title}" no longer has enough stock.`);
      }
      const last = await tx.order.aggregate({ _max: { number: true } });
      return tx.order.create({
        data: {
          number: (last._max.number ?? 10000) + 1,
          userId: user.id,
          currency: CURRENCY,
          subtotalCents: cart.subtotalCents,
          shippingCents: cart.shippingCents,
          taxCents: cart.taxCents,
          totalCents: cart.totalCents,
          shipName: a.shipName,
          shipPhone: a.shipPhone,
          shipLine1: a.shipLine1,
          shipCity: a.shipCity,
          shipState: a.shipState,
          shipPostal: a.shipPostal,
          shipCountry: "IN",
          items: {
            create: cart.items.map((i) => ({ productId: i.id, storeId: i.storeId, title: i.title, imageUrl: i.imageUrl, unitCents: i.priceCents, quantity: i.qty })),
          },
        },
        select: { id: true, number: true },
      });
    });
  } catch (e) {
    if (e instanceof StockError) return { ok: false, message: e.message, values: formValues(formData) };
    console.error("checkout failed", e);
    return { ok: false, message: "We couldn't start checkout. You have not been charged.", values: formValues(formData) };
  }

  let providerOrder: { id: string; mode: CheckoutSession["mode"] };
  try {
    providerOrder = await createRazorpayOrder({ amountCents: cart.totalCents, currency: CURRENCY, receipt: `order_${order.number}`, notes: { orderId: order.id } });
  } catch (e) {
    console.error("razorpay order failed", e);
    await cancelUnpaidOrder(order.id, "provider order failed");
    return { ok: false, message: "Payment service is unavailable right now. You have not been charged.", values: formValues(formData) };
  }
  await db.payment.create({ data: { orderId: order.id, providerOrderId: providerOrder.id, amountCents: cart.totalCents, currency: CURRENCY, mode: providerOrder.mode } });

  if (formData.get("saveAddress") === "on") {
    const count = await db.address.count({ where: { userId: user.id } });
    const dup = await db.address.findFirst({ where: { userId: user.id, line1: a.shipLine1, postal: a.shipPostal } });
    if (!dup && count < 10)
      await db.address.create({
        data: { userId: user.id, name: a.shipName, phone: a.shipPhone, line1: a.shipLine1, city: a.shipCity, state: a.shipState, postal: a.shipPostal, isDefault: count === 0 },
      });
  }

  return {
    ok: true,
    session: {
      orderId: order.id,
      orderNumber: order.number,
      providerOrderId: providerOrder.id,
      keyId: publicKeyId(),
      amount: cart.totalCents,
      currency: CURRENCY,
      mode: providerOrder.mode,
      prefill: { name: a.shipName, email: user.email, contact: a.shipPhone },
    },
  };
}

/** Clears the cart and records purchases exactly once, when the order has just become paid. */
async function finishPayment(userId: string, result: CaptureResult) {
  if (!result) return { ok: false as const, message: "Order not found." };
  if (result.outcome === "order-cancelled")
    return { ok: false as const, message: "This order was cancelled before your payment arrived, so it has been flagged for a full refund." };
  if (result.outcome === "paid") await completeOrder(userId, result.orderId);
  return { ok: true as const, redirect: `/orders/${result.orderId}?placed=1` };
}

async function completeOrder(userId: string, orderId: string) {
  await clearCart();
  const items = await db.orderItem.findMany({ where: { orderId }, select: { productId: true } });
  await db.productEvent.createMany({
    data: items.filter((i) => i.productId).map((i) => ({ userId, productId: i.productId!, type: "PURCHASE" })),
  });
}

const confirmSchema = z.object({
  orderId: z.string().cuid(),
  razorpay_order_id: z.string().min(6).max(64),
  razorpay_payment_id: z.string().min(6).max(64),
  razorpay_signature: z.string().length(64),
});

/** Step 2 (real Razorpay): verify the handler signature server-side, then mark paid. */
export async function confirmPayment(input: z.infer<typeof confirmSchema>) {
  const user = await requireUser();
  const p = confirmSchema.safeParse(input);
  if (!p.success) return { ok: false as const, message: "Invalid payment response." };
  const payment = await db.payment.findFirst({ where: { providerOrderId: p.data.razorpay_order_id, orderId: p.data.orderId, order: { userId: user.id } } });
  if (!payment) return { ok: false as const, message: "Order not found." };
  if (!verifyPaymentSignature(p.data.razorpay_order_id, p.data.razorpay_payment_id, p.data.razorpay_signature)) {
    await db.payment.update({ where: { id: payment.id }, data: { errorReason: "signature mismatch" } });
    return { ok: false as const, message: "We couldn't verify this payment. If money was debited it will be refunded automatically." };
  }
  const result = await markPaymentCaptured(p.data.razorpay_order_id, p.data.razorpay_payment_id);
  return finishPayment(user.id, result);
}

/** Step 2 (placeholder mode only): simulates a successful Razorpay payment. Disabled once keys exist. */
export async function confirmMockPayment(orderId: string) {
  const user = await requireUser();
  if (paymentMode() !== "mock") return { ok: false as const, message: "Mock payments are disabled." };
  const id = z.string().cuid().safeParse(orderId);
  if (!id.success) return { ok: false as const, message: "Invalid order." };
  const payment = await db.payment.findFirst({ where: { orderId: id.data, order: { userId: user.id, status: "PENDING" }, mode: "mock" } });
  if (!payment) return { ok: false as const, message: "This order is no longer awaiting payment." };
  const result = await markPaymentCaptured(payment.providerOrderId, `pay_mock_${Date.now().toString(36)}`);
  return finishPayment(user.id, result);
}

/** Payment sheet closed or failed: release the reserved stock. */
export async function abandonCheckout(orderId: string, reason: string) {
  const user = await requireUser();
  const id = z.string().cuid().safeParse(orderId);
  if (!id.success) return;
  const order = await db.order.findFirst({ where: { id: id.data, userId: user.id, status: "PENDING" }, select: { id: true } });
  if (order) await cancelUnpaidOrder(order.id, String(reason).slice(0, 120));
}
