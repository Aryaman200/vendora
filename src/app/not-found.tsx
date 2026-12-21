import Link from "next/link";
import type { Metadata } from "next";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="font-display text-[30px] font-semibold">Page not found</h1>
        <p className="mt-2 text-muted">The page you’re looking for doesn’t exist or was moved.</p>
        <Link href="/" className={buttonClass("primary", "md", "mt-6")}>Back to store</Link>
      </div>
    </main>
  );
}
