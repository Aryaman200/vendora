"use client";
import { useActionState } from "react";
import { updateStore } from "@/app/actions/seller";
import { Alert, Card, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function StoreForm({ store }: { store: { name: string; description: string } }) {
  const [state, action] = useActionState(updateStore, undefined);
  return (
    <form action={action} className="max-w-2xl space-y-6">
      {state?.message && <Alert tone={state.ok ? "green" : "red"}>{state.message}</Alert>}
      <Card pad={6} className="space-y-5">
        <Field label="Store name" htmlFor="name" error={state?.errors?.name}>
          <Input id="name" name="name" defaultValue={state?.values?.name ?? store.name} required maxLength={60} />
        </Field>
        <Field label="Description" htmlFor="description" error={state?.errors?.description}>
          <Textarea id="description" name="description" defaultValue={state?.values?.description ?? store.description} maxLength={500} />
        </Field>
      </Card>
      <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
    </form>
  );
}
