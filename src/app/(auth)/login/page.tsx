import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "./login-form";
import { getCurrentUser } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/utils";

// Demo credentials are shown only in development, or when a demo deployment opts in.
const SHOW_DEMO = process.env.NODE_ENV !== "production" || process.env.SHOW_DEMO_ACCOUNTS === "true";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeRedirectPath(next, "/"));
  return (
    <>
      <h1 className="text-2xl font-semibold">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">
        New here? <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-brand-600 hover:underline">Create an account</Link>
      </p>
      <LoginForm next={next} />
      {SHOW_DEMO && <div className="mt-8 rounded-xl bg-sunk p-4 text-xs text-ink-2">
        <p className="font-medium text-ink">Demo accounts (password: <code>Password123</code>)</p>
        <p className="mt-1">admin@vendora.dev · seller@vendora.dev · buyer@vendora.dev</p>
      </div>}
    </>
  );
}
