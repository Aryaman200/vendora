"use client";
import { buttonClass } from "@/components/ui";

// Never render error.message to users in production — it may leak internals. Show the digest instead.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-[60dvh] place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted">Please try again. {error.digest && <span className="font-mono">Ref: {error.digest}</span>}</p>
        <button onClick={reset} className={buttonClass("primary", "md", "mt-6")}>Try again</button>
      </div>
    </main>
  );
}
