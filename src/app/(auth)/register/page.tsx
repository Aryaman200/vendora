import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ type?: string; next?: string }> }) {
  const { type, next } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Create your account</h1>
      <p className="mt-1 text-sm text-muted">
        Already have one? <Link href="/login" className="font-medium text-brand-600 hover:underline">Sign in</Link>
      </p>
      <RegisterForm defaultType={type === "seller" ? "SELLER" : "BUYER"} next={next} />
    </>
  );
}
