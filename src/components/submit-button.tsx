"use client";
import { useFormStatus } from "react-dom";
import { buttonClass } from "./ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Keeps its width while pending: the label stays in layout (hidden) under a centred spinner. */
export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { pendingText?: string; variant?: Parameters<typeof buttonClass>[0]; size?: Parameters<typeof buttonClass>[1] }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || props.disabled} aria-busy={pending} className={buttonClass(variant, size, className)} {...props}>
      <span className={cn("inline-flex items-center gap-2", pending && "invisible")}>{children}</span>
      {pending && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="sr-only">{pendingText ?? "Working…"}</span>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
        </span>
      )}
    </button>
  );
}
