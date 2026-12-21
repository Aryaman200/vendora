"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { changePassword, saveAddress, updateProfile } from "@/app/actions/account";
import { Alert, Field, Input, Select, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { INDIAN_STATES } from "@/lib/india";
import { cn } from "@/lib/utils";
import type { FormState } from "@/lib/validators";

function Status({ state }: { state: FormState }) {
  if (!state?.message) return null;
  return (
    <p role="status" className={cn("text-sm", state.ok ? "text-good" : "text-red-700")}>
      {state.message}
    </p>
  );
}

export function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfile, undefined);
  const e = state?.errors;
  return (
    <form action={action} className="grid max-w-xl gap-4">
      <Field label="Full name" htmlFor="name" error={e?.name}>
        <Input id="name" name="name" autoComplete="name" defaultValue={state?.values?.name ?? name} required />
      </Field>
      <Field label="Email" htmlFor="email" hint="Your sign-in email can’t be changed here.">
        <Input id="email" value={email} readOnly disabled className="bg-sunk text-muted" />
      </Field>
      <Field label="Mobile number" htmlFor="phone" error={e?.phone} optional hint="Used for delivery updates and to fill checkout.">
        <Input id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" defaultValue={state?.values?.phone ?? phone} />
      </Field>
      <div className="flex items-center gap-4">
        <SubmitButton>Save changes</SubmitButton>
        <Status state={state} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(changePassword, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  const e = state?.errors;
  return (
    <form ref={ref} action={action} className="grid max-w-xl gap-4">
      <Field label="Current password" htmlFor="current" error={e?.current}>
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="New password" htmlFor="next" error={e?.next} hint="At least 10 characters, with a letter and a number.">
        <Input id="next" name="next" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={e?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton>Change password</SubmitButton>
        <Status state={state} />
      </div>
    </form>
  );
}

export type AddressData = {
  id: string; label: string; name: string; phone: string; line1: string; line2: string | null;
  city: string; state: string; postal: string; isDefault: boolean;
};

export function AddressForm({ address, onDone, isFirst }: { address?: AddressData; onDone: () => void; isFirst?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(saveAddress, undefined);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  const e = state?.errors;
  const v = state?.values;
  const id = address?.id ?? "new";
  const f = (k: string) => `${k}-${id}`;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {address && <input type="hidden" name="id" value={address.id} />}
      {state?.message && !state.ok && <div className="sm:col-span-2"><Alert>{state.message}</Alert></div>}
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium text-ink">Address type</legend>
        <div className="flex gap-2">
          {["Home", "Work", "Other"].map((l) => (
            <label key={l} className="cursor-pointer">
              <input type="radio" name="label" value={l} defaultChecked={(v?.label ?? address?.label ?? "Home") === l} className="peer sr-only" />
              <span className="block rounded-[var(--r-inner)] border border-field px-3.5 py-1.5 text-sm transition-colors hover:border-ink-2 peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500">
                {l}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Full name" htmlFor={f("shipName")} error={e?.shipName}>
        <Input id={f("shipName")} name="shipName" autoComplete="name" defaultValue={v?.shipName ?? address?.name} required autoFocus />
      </Field>
      <Field label="Mobile number" htmlFor={f("shipPhone")} error={e?.shipPhone}>
        <Input id={f("shipPhone")} name="shipPhone" type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={v?.shipPhone ?? address?.phone} required />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Flat, house no., building, street" htmlFor={f("shipLine1")} error={e?.shipLine1}>
          <Input id={f("shipLine1")} name="shipLine1" autoComplete="address-line1" defaultValue={v?.shipLine1 ?? address?.line1} required />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Area, landmark" htmlFor={f("shipLine2")} error={e?.shipLine2} optional>
          <Input id={f("shipLine2")} name="shipLine2" autoComplete="address-line2" defaultValue={v?.shipLine2 ?? address?.line2 ?? ""} />
        </Field>
      </div>
      <Field label="City" htmlFor={f("shipCity")} error={e?.shipCity}>
        <Input id={f("shipCity")} name="shipCity" autoComplete="address-level2" defaultValue={v?.shipCity ?? address?.city} required />
      </Field>
      <div className="grid grid-cols-[minmax(0,1fr)_116px] gap-3">
        <Field label="State" htmlFor={f("shipState")} error={e?.shipState}>
          <Select id={f("shipState")} name="shipState" autoComplete="address-level1" defaultValue={v?.shipState ?? address?.state ?? ""} required>
            <option value="" disabled>Choose</option>
            {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
        <Field label="PIN code" htmlFor={f("shipPostal")} error={e?.shipPostal}>
          <Input id={f("shipPostal")} name="shipPostal" inputMode="numeric" autoComplete="postal-code" maxLength={6} defaultValue={v?.shipPostal ?? address?.postal} required />
        </Field>
      </div>
      {!isFirst && !address?.isDefault && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="makeDefault" className="size-4 accent-[var(--color-brand-600)]" defaultChecked={v?.makeDefault === "on"} />
          Make this my default address
        </label>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{address ? "Save address" : "Add address"}</SubmitButton>
        <button type="button" onClick={onDone} className={buttonClass("ghost")}>Cancel</button>
      </div>
    </form>
  );
}

