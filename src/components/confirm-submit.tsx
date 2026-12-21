"use client";
import type { ComponentProps } from "react";
import { SubmitButton } from "./submit-button";

/** A submit button that asks before a destructive action (delete, archive). */
export function ConfirmSubmit({ message, ...props }: ComponentProps<typeof SubmitButton> & { message: string }) {
  return (
    <SubmitButton
      {...props}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    />
  );
}
