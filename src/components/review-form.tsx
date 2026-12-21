"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { submitReview } from "@/app/actions/account";
import { Alert, Field, Input, StarShape, Textarea, buttonClass } from "./ui";
import { SubmitButton } from "./submit-button";
import type { FormState } from "@/lib/validators";
import { cn } from "@/lib/utils";

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/** Star picker is a real radio group: arrow keys work and screen readers announce "4 stars, Very good". */
function StarInput({ value, onChange, invalid }: { value: number; onChange: (n: number) => void; invalid?: boolean }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <fieldset>
      <legend className="text-sm font-medium">Your rating</legend>
      <div className="mt-1.5 flex items-center gap-3">
        <div className="flex" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-0.5" onMouseEnter={() => setHover(n)}>
              <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} className="peer sr-only" aria-label={`${n} star${n > 1 ? "s" : ""}, ${LABELS[n]}`} />
              <StarShape
                size={30}
                className={cn(
                  "block transition-colors peer-focus-visible:rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500",
                  n <= shown ? "text-star" : "text-line-strong",
                )}
              />
            </label>
          ))}
        </div>
        <span className="text-sm text-muted" aria-live="polite">{shown ? LABELS[shown] : "Choose 1 to 5 stars"}</span>
      </div>
      {invalid && <p className="mt-1 text-[13px] text-red-700">Choose a rating</p>}
    </fieldset>
  );
}

export function ReviewForm({ productId, existing, onDone }: { productId: string; existing?: { rating: number; title: string; body: string }; onDone?: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(submitReview, undefined);
  const [rating, setRating] = useState(existing?.rating ?? Number(state?.values?.rating ?? 0));
  const router = useRouter();
  useEffect(() => {
    if (!state?.ok) return;
    onDone?.();
    router.refresh(); // updates the rating summary and review list
  }, [state, onDone, router]);
  const e = state?.errors;
  const v = state?.values;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="productId" value={productId} />
      {state?.message && !state.ok && <Alert>{state.message}</Alert>}
      <StarInput value={rating} onChange={setRating} invalid={!!e?.rating} />
      <Field label="Title" htmlFor="review-title" error={e?.title}>
        <Input id="review-title" name="title" maxLength={80} placeholder="Sum it up in a line" defaultValue={v?.title ?? existing?.title} required aria-invalid={!!e?.title} />
      </Field>
      <Field label="Review" htmlFor="review-body" error={e?.body} hint="What did you like or dislike? How are you using it?">
        <Textarea id="review-body" name="body" rows={5} maxLength={2000} defaultValue={v?.body ?? existing?.body} required aria-invalid={!!e?.body} />
      </Field>
      <div className="flex gap-2">
        <SubmitButton pendingText="Posting review">{existing ? "Update review" : "Post review"}</SubmitButton>
        {onDone && existing && (
          <button type="button" onClick={onDone} className={buttonClass("ghost")}>Cancel</button>
        )}
      </div>
    </form>
  );
}
