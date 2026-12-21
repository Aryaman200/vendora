import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Logo } from "@/components/logo";
import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Open your store" };

export default async function Onboarding() {
  const user = await requireUser(undefined, "/seller/onboarding");
  if (user.storeId) redirect("/seller");
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-md animate-rise">
        <Logo />
        <h1 className="mt-10 text-2xl font-semibold">Open your store</h1>
        <p className="mt-1 text-sm text-muted">You can change these details any time.</p>
        <OnboardingForm />
      </div>
    </main>
  );
}
