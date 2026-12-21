"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { abandonCheckout, confirmMockPayment, confirmPayment, startCheckout, type CheckoutSession, type CheckoutState } from "@/app/actions/checkout";
import { Alert, Field, Input, Select, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { CardIcon, LockIcon } from "@/components/icons";
import { INDIAN_STATES } from "@/lib/india";
import { cn, formatPrice } from "@/lib/utils";

type Address = { id: string; label: string; name: string; phone: string; line1: string; line2: string | null; city: string; state: string; postal: string };

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(evt: string, cb: (r: { error?: { description?: string } }) => void): void };
  }
}

function loadRazorpay() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function CheckoutForm({ defaultName, defaultPhone, addresses, total }: { defaultName: string; defaultPhone: string; addresses: Address[]; total: number }) {
  const [state, action] = useActionState<CheckoutState, FormData>(startCheckout, undefined);
  const [selected, setSelected] = useState<string | "new">(addresses[0]?.id ?? "new");
  const [payError, setPayError] = useState<string>();
  const [mock, setMock] = useState<CheckoutSession | null>(null);
  const [finishing, startFinishing] = useTransition();
  const router = useRouter();
  const handled = useRef<string>(undefined);

  const addr = addresses.find((a) => a.id === selected);
  const e = state?.errors;
  const v = state?.values;

  // When the server returns a payment session, open Razorpay (or the placeholder sheet).
  useEffect(() => {
    const s = state?.session;
    if (!s || handled.current === s.providerOrderId) return;
    handled.current = s.providerOrderId;
    setPayError(undefined);
    if (s.mode === "mock") return setMock(s);
    void (async () => {
      if (!(await loadRazorpay()) || !window.Razorpay) {
        await abandonCheckout(s.orderId, "checkout.js failed to load");
        return setPayError("Couldn’t load the payment window. Check your connection and try again.");
      }
      const rzp = new window.Razorpay({
        key: s.keyId,
        order_id: s.providerOrderId,
        amount: s.amount,
        currency: s.currency,
        name: "Vendora",
        description: `Order #${s.orderNumber}`,
        prefill: s.prefill,
        theme: { color: "#c2410c" },
        handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
          startFinishing(async () => {
            const res = await confirmPayment({ orderId: s.orderId, ...r });
            if (res.ok) router.push(res.redirect);
            else setPayError(res.message);
          }),
        modal: {
          ondismiss: () => {
            void abandonCheckout(s.orderId, "dismissed");
            setPayError("Payment was cancelled. Your cart is unchanged.");
          },
        },
      });
      rzp.on("payment.failed", (r) => setPayError(r.error?.description ?? "Payment failed. You have not been charged."));
      rzp.open();
    })();
  }, [state?.session, router]);

  return (
    <>
      <form action={action} className="space-y-6">
        {(state?.message || payError) && <Alert>{payError ?? state?.message}</Alert>}

        <section className="surface pad-5 space-y-4">
          <h2 className="font-display text-lg font-semibold">Delivery address</h2>
          {addresses.length > 0 && (
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="sr-only">Saved addresses</legend>
              {[...addresses, null].map((a) => {
                const id = a?.id ?? "new";
                return (
                  <label
                    key={id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-[var(--r-inner)] border p-3 text-sm transition-colors",
                      selected === id ? "border-ink bg-sunk/60" : "border-line hover:border-line-strong",
                    )}
                  >
                    <input type="radio" name="addressChoice" checked={selected === id} onChange={() => setSelected(id)} className="mt-0.5 accent-[var(--color-brand-600)]" />
                    {a ? (
                      <span>
                        <span className="font-semibold">{a.name}</span> <span className="text-muted">· {a.label}</span>
                        <span className="block text-muted">{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.postal}</span>
                        <span className="tabular block text-muted">{a.phone}</span>
                      </span>
                    ) : (
                      <span className="font-semibold">Use a new address</span>
                    )}
                  </label>
                );
              })}
            </fieldset>
          )}

          <div key={selected} className={cn("grid gap-4 sm:grid-cols-2", addr && "sr-only")} aria-hidden={!!addr}>
            <Field label="Full name" htmlFor="shipName" error={e?.shipName}>
              <Input id="shipName" name="shipName" autoComplete="name" defaultValue={addr?.name ?? v?.shipName ?? defaultName} required aria-invalid={!!e?.shipName} tabIndex={addr ? -1 : undefined} />
            </Field>
            <Field label="Mobile number" htmlFor="shipPhone" error={e?.shipPhone} hint="For delivery updates">
              <Input id="shipPhone" name="shipPhone" type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={addr?.phone ?? v?.shipPhone ?? defaultPhone} required aria-invalid={!!e?.shipPhone} tabIndex={addr ? -1 : undefined} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Flat, house no., street" htmlFor="shipLine1" error={e?.shipLine1}>
                <Input id="shipLine1" name="shipLine1" autoComplete="street-address" defaultValue={addr ? [addr.line1, addr.line2].filter(Boolean).join(", ").slice(0, 160) : v?.shipLine1} required aria-invalid={!!e?.shipLine1} tabIndex={addr ? -1 : undefined} />
              </Field>
            </div>
            <Field label="City" htmlFor="shipCity" error={e?.shipCity}>
              <Input id="shipCity" name="shipCity" autoComplete="address-level2" defaultValue={addr?.city ?? v?.shipCity} required aria-invalid={!!e?.shipCity} tabIndex={addr ? -1 : undefined} />
            </Field>
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <Field label="State" htmlFor="shipState" error={e?.shipState}>
                <Select id="shipState" name="shipState" autoComplete="address-level1" defaultValue={addr?.state ?? v?.shipState ?? ""} required tabIndex={addr ? -1 : undefined}>
                  <option value="" disabled>Choose</option>
                  {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                </Select>
              </Field>
              <Field label="PIN code" htmlFor="shipPostal" error={e?.shipPostal}>
                <Input id="shipPostal" name="shipPostal" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={addr?.postal ?? v?.shipPostal} required aria-invalid={!!e?.shipPostal} tabIndex={addr ? -1 : undefined} />
              </Field>
            </div>
            {!addr && (
              <label className="flex items-center gap-2 text-sm text-ink-2 sm:col-span-2">
                <input type="checkbox" name="saveAddress" defaultChecked className="size-4 accent-[var(--color-brand-600)]" /> Save this address for next time
              </label>
            )}
          </div>
        </section>

        <section className="surface pad-5">
          <h2 className="font-display text-lg font-semibold">Payment</h2>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted">
            <CardIcon width={16} height={16} /> UPI, cards, netbanking and wallets. You’ll choose in the Razorpay window.
          </p>
          <SubmitButton size="lg" variant="brand" className="mt-5 w-full" pendingText="Starting secure payment" disabled={finishing}>
            <LockIcon width={16} height={16} /> Pay {formatPrice(total)}
          </SubmitButton>
          <p className="mt-3 text-center text-xs text-muted">Card details are entered with Razorpay and never reach our servers.</p>
        </section>
      </form>

      {mock && (
        <MockPaymentSheet
          session={mock}
          busy={finishing}
          onPay={() =>
            startFinishing(async () => {
              const res = await confirmMockPayment(mock.orderId);
              if (res.ok) router.push(res.redirect);
              else {
                setMock(null);
                setPayError(res.message);
              }
            })
          }
          onCancel={() => {
            void abandonCheckout(mock.orderId, "dismissed");
            setMock(null);
            setPayError("Payment was cancelled. Your cart is unchanged.");
          }}
        />
      )}
    </>
  );
}

/** Stand-in for the Razorpay modal while no API keys are configured (development only). */
function MockPaymentSheet({ session, busy, onPay, onCancel }: { session: CheckoutSession; busy: boolean; onPay: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      aria-labelledby="mock-pay-title"
      className="surface pad-6 m-auto w-[min(92vw,400px)] shadow-2xl backdrop:bg-ink/50"
    >
      <p id="mock-pay-title" className="font-display text-xl font-semibold">Razorpay test payment</p>
      <p className="mt-1 text-sm text-muted">
        Placeholder mode: no Razorpay keys are set, so no money moves. Add <code className="rounded bg-sunk px-1">RAZORPAY_KEY_ID</code> and{" "}
        <code className="rounded bg-sunk px-1">RAZORPAY_KEY_SECRET</code> to use the real checkout.
      </p>
      <dl className="mt-5 space-y-1.5 rounded-[var(--r-inner)] bg-sunk p-3 text-sm">
        <div className="flex justify-between"><dt className="text-muted">Order</dt><dd className="font-semibold">#{session.orderNumber}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Amount</dt><dd className="tabular font-semibold">{formatPrice(session.amount)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Reference</dt><dd className="truncate pl-4 font-mono text-xs leading-5">{session.providerOrderId}</dd></div>
      </dl>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={buttonClass("secondary", "lg", "flex-1")}>Cancel</button>
        <button type="button" onClick={onPay} disabled={busy} aria-busy={busy} className={buttonClass("brand", "lg", "flex-[2]")} autoFocus>
          {busy ? "Confirming…" : `Pay ${formatPrice(session.amount)}`}
        </button>
      </div>
    </dialog>
  );
}
