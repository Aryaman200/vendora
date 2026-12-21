"use client";
import { useActionState } from "react";
import { createStore } from "@/app/actions/seller";
import { Alert, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function OnboardingForm() {
  const [state, action] = useActionState(createStore, undefined);
  return (
    <form action={action} className="mt-8 space-y-4">
      {state?.message && <Alert>{state.message}</Alert>}
      <Field label="Store name" htmlFor="name" error={state?.errors?.name}>
        <Input id="name" name="name" required maxLength={60} />
      </Field>
      <Field label="Short description" htmlFor="description" error={state?.errors?.description}>
        <Textarea id="description" name="description" maxLength={500} />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Creating…">Create store</SubmitButton>
    </form>
  );
}
