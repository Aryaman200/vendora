"use client";
import { useActionState, useState } from "react";
import { register } from "@/app/actions/auth";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { cn } from "@/lib/utils";

export function RegisterForm({ defaultType, next }: { defaultType: "BUYER" | "SELLER"; next?: string }) {
  const [state, action] = useActionState(register, undefined);
  const [type, setType] = useState(defaultType);
  const e = state?.errors;
  const v = state?.values;
  return (
    <form action={action} className="mt-8 space-y-4">
      {state?.message && <Alert>{state.message}</Alert>}
      <input type="hidden" name="next" value={next ?? ""} />
      <fieldset className="grid grid-cols-2 gap-1 rounded-[calc(var(--r-inner)+4px)] bg-sunk p-1 text-sm">
        <legend className="sr-only">Account type</legend>
        {(["BUYER", "SELLER"] as const).map((t) => (
          <label key={t} className={cn("cursor-pointer rounded-[var(--r-inner)] py-2 text-center font-semibold transition-colors", type === t ? "bg-surface text-ink shadow-pill" : "text-muted hover:text-ink")}>
            <input type="radio" name="accountType" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
            {t === "BUYER" ? "I want to shop" : "I want to sell"}
          </label>
        ))}
      </fieldset>
      <Field label="Full name" htmlFor="name" error={e?.name}>
        <Input id="name" name="name" autoComplete="name" required defaultValue={v?.name} />
      </Field>
      {type === "SELLER" && (
        <Field label="Store name" htmlFor="storeName" error={e?.storeName}>
          <Input id="storeName" name="storeName" required defaultValue={v?.storeName} />
        </Field>
      )}
      <Field label="Email" htmlFor="email" error={e?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={v?.email} />
      </Field>
      <Field label="Password" htmlFor="password" error={e?.password} hint="At least 10 characters, with a letter and a number.">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Creating account…">Create account</SubmitButton>
    </form>
  );
}
