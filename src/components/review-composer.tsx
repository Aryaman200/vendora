"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteReview } from "@/app/actions/account";
import { ReviewForm } from "./review-form";
import { SubmitButton } from "./submit-button";
import { Stars, buttonClass } from "./ui";

type Existing = { rating: number; title: string; body: string };

/** Verified buyer box: write a review, or see/edit/delete the one you already wrote. */
export function ReviewComposer({ productId, existing }: { productId: string; existing: Existing | null }) {
  const [editing, setEditing] = useState(!existing);
  const [justPosted, setJustPosted] = useState(false);
  const router = useRouter();

  if (existing && !editing)
    return (
      <div>
        <p className="text-sm font-semibold">{justPosted ? "Thanks, your review is live." : "Your review"}</p>
        <div className="mt-2"><Stars rating={existing.rating} /></div>
        <p className="mt-1 font-semibold">{existing.title}</p>
        <p className="mt-1 line-clamp-3 text-sm text-ink-2">{existing.body}</p>
        <div className="mt-3 flex gap-1">
          <button type="button" onClick={() => setEditing(true)} className={buttonClass("secondary", "sm")}>Edit</button>
          <form
            action={async (fd) => {
              await deleteReview(fd);
              router.refresh();
            }}
          >
            <input type="hidden" name="productId" value={productId} />
            <SubmitButton variant="ghost" size="sm" className="text-red-700 hover:bg-red-50 hover:text-red-800">Delete</SubmitButton>
          </form>
        </div>
      </div>
    );

  return (
    <div>
      <p className="mb-4 font-display text-lg font-semibold">{existing ? "Edit your review" : "Review this product"}</p>
      <ReviewForm
        productId={productId}
        existing={existing ?? undefined}
        onDone={() => {
          setEditing(false);
          setJustPosted(true);
        }}
      />
    </div>
  );
}
