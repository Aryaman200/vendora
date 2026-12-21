import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "./register-form";
import { getCurrentUser } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/utils";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ type?: string; next?: string }> }) {
  const { type, next } = await searchParams;
  // Signed-in visitors already have an account: send would-be sellers to store setup instead.
  const user = await getCurrentUser();
  if (user) redirect(type === "seller" ? (user.storeId ? "/seller" : "/seller/onboarding") : safeRedirectPath(next, "/"));
  return (
    <>
      <h1 className="text-2xl font-semibold">Create your account</h1>
      <p className="mt-1 text-sm text-muted">
        Already have one? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-brand-600 hover:underline">Sign in</Link>
      </p>
      <RegisterForm defaultType={type === "seller" ? "SELLER" : "BUYER"} next={next} />
    </>
  );
}
